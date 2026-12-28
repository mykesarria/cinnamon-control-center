#!/usr/bin/env python3
"""Read-only native settings, removable-volume and CUPS checks. No system actions."""
import json
import subprocess
import sys
from gi.repository import Gio, GLib

COLOR = 'org.cinnamon.SettingsDaemon.Color'
MODEL = """JSON.stringify((()=>{
 const a=imports.ui.appletManager.get_object_for_uuid('control-center@cinnamon-dev','control-center@cinnamon-dev');
 if(!a)return null;const s=a.services,d=s.desktop,p=s.printers;
 return {desktop:{hasNotifications:d.hasNotifications,dnd:d.dnd,canToggleNotifications:d.canToggleNotifications,
   hasNightLight:d.hasNightLight,nightEnabled:d.nightEnabled,canToggleNightLight:d.canToggleNightLight,
   nightActive:d.nightActive,nightHighlight:d.nightHighlight,canLock:d.canLock,canLogout:d.canLogout,
   canRunCustomCommand:typeof d.canRunCustomCommand==='boolean'?d.canRunCustomCommand:d.scope.alive,
   canOpenUri:typeof d.canOpenUri==='boolean'?d.canOpenUri:d.scope.alive},
 drives:{ready:s.drives.ready,pending:s.drives.busy,rows:s.drives.rows.map(r=>[r.mounted,r.eject,r.enabled])},
 printers:{available:p.available,ready:p.ready,pending:p.busy||!!p.eventTimer||p.queued,
   jobCount:p.jobCount,printerCount:p.printerCount,attention:p.needsAttention}};
})())"""


def call(bus, destination, path, interface, method, arguments=None):
    return bus.call_sync(destination, path, interface, method, arguments, None,
                         Gio.DBusCallFlags.NO_AUTO_START, 5000, None).unpack()


def code(error):
    return (Gio.DBusError.get_remote_error(error) or 'LocalError').rsplit('.', 1)[-1]


def setting(schema_id, key):
    source = Gio.SettingsSchemaSource.get_default()
    schema = source.lookup(schema_id, True) if source else None
    if not schema or not schema.has_key(key):
        return {'present': False, 'value': False, 'writable': False}
    settings = Gio.Settings.new_full(schema, None, None)
    return {'present': True, 'value': settings.get_boolean(key), 'writable': settings.is_writable(key)}


def desktop(session):
    result = {
        'notifications': setting('org.cinnamon.desktop.notifications', 'display-notifications'),
        'nightlight': setting('org.cinnamon.settings-daemon.plugins.color', 'night-light-enabled'),
        'lockdown': {key: setting('org.cinnamon.desktop.lockdown', key)['value']
                     for key in ('disable-lock-screen', 'disable-log-out', 'disable-command-line', 'disable-application-handlers')}}
    try:
        owner = call(session, 'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
                     'GetNameOwner', GLib.Variant('(s)', (COLOR,)))[0]
    except GLib.Error as error:
        if code(error) != 'NameHasNoOwner':
            raise
        owner = None
    result['color'] = {'owner': owner}
    if owner:
        try:
            props = call(session, owner, '/org/cinnamon/SettingsDaemon/Color',
                         'org.freedesktop.DBus.Properties', 'GetAll', GLib.Variant('(s)', (COLOR,)))[0]
            result['color'].update({key: props.get(key) if type(props.get(key)) is bool else None
                                    for key in ('NightLightActive', 'DisabledUntilTomorrow')})
        except GLib.Error as error:
            result['color']['error'] = code(error)
    return result


def drives(monitor):
    rows, seen = [], set()
    portable = lambda uri: uri.lower().startswith(('mtp://', 'gphoto2://', 'afc://'))
    removable = lambda drive: bool(drive and (drive.is_removable() or drive.is_media_removable() or drive.can_eject()))
    for volume in monitor.get_volumes():
        mount, drive = volume.get_mount(), volume.get_drive()
        root = mount.get_root() if mount else volume.get_activation_root()
        uri = root.get_uri() if root else ''
        if (not portable(uri) and not removable(drive)) or (mount and mount.is_shadowed()):
            continue
        key = volume.get_identifier('unix-device') or volume.get_uuid() or uri or id(volume)
        if key in seen:
            continue
        seen.add(key)
        eject = bool((drive and drive.can_eject()) or volume.can_eject() or (mount and mount.can_eject()))
        rows.append([bool(mount), eject, bool(eject or mount.can_unmount()) if mount else volume.can_mount()])
    for mount in monitor.get_mounts():
        if mount.get_volume() or mount.is_shadowed():
            continue
        uri, drive = mount.get_root().get_uri(), mount.get_drive()
        if not uri or uri in seen or (not portable(uri) and not removable(drive)):
            continue
        seen.add(uri)
        eject = bool((drive and drive.can_eject()) or mount.can_eject())
        rows.append([True, eject, bool(eject or mount.can_unmount())])
    return {'rows': sorted(rows)}


def warning(reasons):
    normal = {'none', 'job-incoming', 'job-data-insufficient', 'job-interpreting', 'job-outgoing',
              'job-printing', 'job-queued', 'job-queued-for-marker', 'job-spooling', 'job-transforming',
              'connecting-to-device', 'warming-up', 'cups-waiting-for-job-completed'}
    for reason in [reasons] if isinstance(reasons, str) else reasons or []:
        if isinstance(reason, str) and reason.strip() and not reason.strip().endswith('-report') and reason.strip() not in normal:
            return True
    return False


def printer_snapshot(connection):
    printers = connection.getPrinters()
    jobs = connection.getJobs(which_jobs='not-completed', my_jobs=False,
                              requested_attributes=['job-id', 'job-state', 'job-state-reasons'])
    def rejected(printer):
        value = printer.get('printer-is-accepting-jobs')
        if type(value) in (bool, int) and value in (0, 1):
            return not bool(value)
        flags = printer.get('printer-type', 0)
        return type(flags) is int and bool(flags & 0x80000)
    attention = any(p.get('printer-state') == 5 or rejected(p) or warning(p.get('printer-state-reasons'))
                    for p in printers.values()) or any(j.get('job-state') in (4, 6) or warning(j.get('job-state-reasons'))
                                                      for j in jobs.values())
    return {'available': True, 'jobCount': len(jobs), 'printerCount': len(printers), 'attention': attention}


def printers():
    try:
        result = subprocess.run([sys.executable, __file__, '--cups'], capture_output=True, text=True, timeout=10, check=True)
        return json.loads(result.stdout)
    except (subprocess.SubprocessError, ValueError):
        return {'available': False, 'reason': 'native_cups_read_unavailable'}


def native(session, monitor):
    return {'desktop': desktop(session), 'drives': drives(monitor), 'printers': printers()}


def dispatch_pending(context):
    for _ in range(100):
        if not context.pending():
            return True
        context.iteration(False)
    return not context.pending()


def verify(before, model, after):
    checks = []
    check = lambda name, actual, expected: checks.append({'check': name, 'status': 'passed' if actual == expected else 'failed'})
    skip = lambda name, reason: checks.append({'check': name, 'status': 'skipped', 'reason': reason})
    for group in ('desktop', 'drives', 'printers'):
        state, current = after[group], model[group]
        if before[group] != state or current.get('pending') or state.get('pending'):
            skip(group, 'state_changed_or_operation_pending'); continue
        if group == 'desktop':
            notifications, night = state['notifications'], state['nightlight']
            check('notifications.available', current['hasNotifications'], notifications['present'])
            check('notifications.state', current['dnd'], notifications['present'] and not notifications['value'])
            check('notifications.writable', current['canToggleNotifications'], notifications['present'] and notifications['writable'])
            check('nightlight.available', current['hasNightLight'], night['present'])
            check('nightlight.enabled', current['nightEnabled'], night['present'] and night['value'])
            check('nightlight.writable', current['canToggleNightLight'], night['present'] and night['writable'])
            color = state['color']
            if color.get('error'):
                skip('nightlight.runtime', 'native_color_read_unavailable')
            else:
                active = color.get('NightLightActive')
                check('nightlight.active', current['nightActive'], active)
                check('nightlight.highlight', current['nightHighlight'], night['present'] and night['value'] and
                      active is not False and color.get('DisabledUntilTomorrow') is not True)
            for key, capability in (('disable-command-line', 'canRunCustomCommand'), ('disable-application-handlers', 'canOpenUri')):
                check('lockdown.' + capability, current[capability], not state['lockdown'][key])
            for key, capability in (('disable-lock-screen', 'canLock'), ('disable-log-out', 'canLogout')):
                if state['lockdown'][key]:
                    check('lockdown.' + capability, current[capability], False)
                else:
                    skip('lockdown.' + capability, 'policy_does_not_deny_endpoint_not_checked')
        elif group == 'drives':
            check('drives.ready', current['ready'], True)
            check('drives.announced_controls', sorted(current['rows']), state['rows'])
        elif not state['available']:
            skip('printers', state.get('reason', 'native_cups_read_unavailable'))
        elif not current['ready']:
            skip('printers', 'cache_not_ready_no_query_requested')
        else:
            for key in ('jobCount', 'printerCount', 'attention'):
                check('printers.' + key, current[key], state[key])
    return {'status': 'failed' if any(c['status'] == 'failed' for c in checks) else 'passed', 'read_only': True,
            'counts': {s: sum(c['status'] == s for c in checks) for s in ('passed', 'failed', 'skipped')}, 'checks': checks}


def main():
    session, monitor = Gio.bus_get_sync(Gio.BusType.SESSION, None), Gio.VolumeMonitor.get()
    context = GLib.MainContext.default()
    settled = dispatch_pending(context)
    before = native(session, monitor)
    before['drives']['pending'] = not settled
    ok, model = call(session, 'org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval', GLib.Variant('(s)', (MODEL,)))
    if not ok:
        raise RuntimeError('CinnamonEvalUnavailable')
    while isinstance(model, str):
        model = json.loads(model)
    if not model:
        raise RuntimeError('AppletNotLoaded')
    settled = dispatch_pending(context)
    after = native(session, monitor)
    after['drives']['pending'] = not settled
    result = verify(before, model, after)
    print(json.dumps(result, indent=2))
    return int(result['status'] == 'failed')


if __name__ == '__main__':
    if sys.argv[1:] == ['--cups']:
        try:
            import cups
            print(json.dumps(printer_snapshot(cups.Connection())))
        except ImportError:
            print(json.dumps({'available': False, 'reason': 'native_cups_bindings_absent'}))
        except Exception:
            print(json.dumps({'available': False, 'reason': 'native_cups_read_unavailable'}))
    else:
        try:
            sys.exit(main())
        except (GLib.Error, RuntimeError, KeyError, TypeError, ValueError) as error:
            print(json.dumps({'status': 'failed', 'read_only': True,
                              'error': code(error) if isinstance(error, GLib.Error) else type(error).__name__}))
            sys.exit(1)
