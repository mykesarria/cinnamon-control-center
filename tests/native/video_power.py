#!/usr/bin/env python3
"""Read-only Cinnamon/Muffin/UPower checks. Never writes hardware or runs ddcutil."""
import json
import math
import shutil
import sys
from gi.repository import Gio, GLib

UP = 'org.freedesktop.UPower'
PROFILE_NAMES = (UP + '.PowerProfiles', 'net.hadess.PowerProfiles')
BATTERY_FIELDS = ('Type', 'IsPresent', 'PowerSupply', 'Percentage', 'BatteryLevel', 'State',
                  'ChargeThresholdSupported', 'ChargeThresholdSettingsSupported', 'ChargeThresholdEnabled')
MODEL = """JSON.stringify((()=>{
 const a=imports.ui.appletManager.get_object_for_uuid('control-center@mykesarria','control-center@mykesarria');
 if(!a)return null;const s=a.services,p=s.power,k=p.keyboard,m=s.powerMode,d=s.displays;
 return {screen:{available:p.brightnessAvailable,value:p.brightness,visible:a.menu.isOpen,pending:!!(p.writing||p.desired!=null||p.steps)},
 power:{available:p.hasBattery,percentageAvailable:p.batteryPercentAvailable,percentage:p.batteryPercent,charging:p.charging,
   pending:!!p.enumerating||[...p.devices.values()].some(x=>!x.proxy),rows:p.batteryRows.filter(r=>r.key!=='summary')
     .map(r=>({key:r.key,limited:r.limited,canLimit:r.canLimit,blocked:!!p.devices.get(r.key)?.limitUnavailable}))},
 keyboard:{available:k.brightnessAvailable,max:k.maxLevel,level:k.level,path:k.path,
   paths:k.devices.map(x=>x.path),pending:k.busy},
 profiles:{available:m.available,active:m.active,modes:m.modes.map(x=>x.id),owner:m.endpoint?.owner||null,pending:m.busy},
 displays:{ready:d.ready,monitors:d.monitors.map(x=>({connector:x.connector,active:x.active,builtin:x.builtin,primary:x.primary,detail:x.detail})),
   choices:d.choices.map(x=>x.mode),switchable:!!d.manager?.can_switch_config?.()},
 ddc:{available:s.ddc.available,values:s.ddc.displays.filter(x=>x.ready).map(x=>[x.value,x.maximum])}};
})())"""


def call(bus, destination, path, interface, method, arguments=None):
    return bus.call_sync(destination, path, interface, method, arguments, None,
                         Gio.DBusCallFlags.NO_AUTO_START, 5000, None).unpack()


def code(error):
    return (Gio.DBusError.get_remote_error(error) or 'LocalError').rsplit('.', 1)[-1]


def owner(bus, name):
    try:
        return call(bus, 'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
                    'GetNameOwner', GLib.Variant('(s)', (name,)))[0]
    except GLib.Error as error:
        if code(error) == 'NameHasNoOwner':
            return None
        raise


def properties(bus, destination, path, interface):
    return call(bus, destination, path, 'org.freedesktop.DBus.Properties', 'GetAll',
                GLib.Variant('(s)', (interface,)))[0]


def endpoint(bus, name, read):
    current = owner(bus, name)
    result = {'owner': current}
    if current:
        try:
            result.update(read(current))
        except GLib.Error as error:
            result['error'] = code(error)
    result['changed'] = owner(bus, name) != current
    return result


def native(system, session):
    def power(current):
        path = '/org/freedesktop/UPower'
        display = call(system, current, path, UP, 'GetDisplayDevice')[0]
        paths = call(system, current, path, UP, 'EnumerateDevices')[0]
        read = lambda p: {key: value for key, value in properties(system, current, p, UP + '.Device').items() if key in BATTERY_FIELDS}
        return {'display': read(display), 'devices': {p: read(p) for p in paths if p != display}}

    def keyboard(current):
        try:
            paths = call(system, current, '/org/freedesktop/UPower', UP, 'EnumerateKbdBacklights')[0]
        except GLib.Error as error:
            if code(error) not in ('UnknownMethod', 'UnknownInterface'):
                raise
            paths = ['/org/freedesktop/UPower/KbdBacklight']
        values = {}
        for path in paths:
            try:
                maximum = call(system, current, path, UP + '.KbdBacklight', 'GetMaxBrightness')[0]
                level = call(system, current, path, UP + '.KbdBacklight', 'GetBrightness')[0]
                if type(maximum) is int and 0 < maximum <= 2147483647 and type(level) is int and 0 <= level <= maximum:
                    values[path] = [maximum, level]
            except GLib.Error:
                continue
        return {'values': values}

    def displays(current):
        state = call(session, current, '/org/cinnamon/Muffin/DisplayConfig', 'org.cinnamon.Muffin.DisplayConfig', 'GetCurrentState')
        monitors = []
        for spec, _modes, props in state[1]:
            group = next((row for row in state[2] if list(spec) in [list(p) for p in row[5]]), None)
            monitors.append({'connector': spec[0], 'active': bool(group), 'builtin': props.get('is-builtin', False),
                             'primary': bool(group and group[4] and len(group[5]) == 1),
                             'scale': round(group[2] * 100) if group else None})
        return {'monitors': monitors, 'mirroring': state[3].get('supports-mirroring')}

    result = {
        'screen': endpoint(session, 'org.cinnamon.SettingsDaemon.Power', lambda current: {'percentage': call(session, current,
            '/org/cinnamon/SettingsDaemon/Power', 'org.cinnamon.SettingsDaemon.Power.Screen', 'GetPercentage')[0]}),
        'power': endpoint(system, UP, power), 'keyboard': endpoint(system, UP, keyboard),
        'profiles': [endpoint(system, name, lambda current, name=name: {'properties': {
            key: value for key, value in properties(system, current, '/' + name.replace('.', '/'), name).items()
            if key in ('ActiveProfile', 'Profiles')}}) for name in PROFILE_NAMES],
        'displays': endpoint(session, 'org.cinnamon.Muffin.DisplayConfig', displays),
        'ddc': {'available': bool(shutil.which('ddcutil'))}}
    return result


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def verify(before, model, after):
    checks = []
    check = lambda name, actual, expected: checks.append({'check': name, 'status': 'passed' if actual == expected else 'failed'})
    skip = lambda name, reason: checks.append({'check': name, 'status': 'skipped', 'reason': reason})
    for group in ('screen', 'power', 'keyboard', 'profiles', 'displays', 'ddc'):
        state, current = after[group], model[group]
        unstable = any(item['changed'] for item in state) if group == 'profiles' else state.get('changed', False)
        if before[group] != state or unstable or current.get('pending'):
            skip(group, 'state_changed_or_operation_pending'); continue
        if group not in ('profiles', 'ddc') and not state['owner']:
            check(group + '.unavailable', current['ready' if group == 'displays' else 'available'], False)
            skip(group + '.properties', 'service_absent'); continue
        if group not in ('profiles', 'ddc') and 'error' in state:
            skip(group, 'native_read_unavailable'); continue
        if group == 'screen':
            value = state['percentage']; valid = number(value) and 0 <= value <= 100
            check('screen.available', current['available'], valid)
            if current.get('visible') is False:
                skip('screen.percentage', 'menu_closed_cache_not_refreshed')
            elif valid: check('screen.percentage', abs(current['value'] * 100 - value) < 1e-6, True)
        elif group == 'power':
            battery = state['display']; present = battery.get('IsPresent') is True and battery.get('Type') in (2, 3)
            value = battery.get('Percentage'); valid = present and battery.get('BatteryLevel', 1) == 1 and number(value) and 0 <= value <= 100
            check('battery.available', current['available'], present)
            if present: check('battery.percentage_available', current['percentageAvailable'], valid)
            if valid: check('battery.percentage', abs(current['percentage'] - value) < 1e-6, True)
            if present: check('battery.charging', current['charging'], battery.get('State') == 1)
            visible = {p: v for p, v in state['devices'].items() if v.get('IsPresent') is True and v.get('Type', 0) > 1}
            check('battery.devices', sorted(row['key'] for row in current['rows']), sorted(visible))
            for row in current['rows']:
                props = visible.get(row['key'], {}); mask = props.get('ChargeThresholdSettingsSupported', 0)
                capable = props.get('Type') == 2 and props.get('PowerSupply') is True and props.get('ChargeThresholdSupported') is True and type(mask) is int and 0 < mask <= 0xffffffff and bool(mask & 7)
                check('battery.charge_limit_capability', row['canLimit'], capable and not row['blocked'])
                check('battery.charge_limit_state', row['limited'], props.get('ChargeThresholdEnabled') is True)
        elif group == 'keyboard':
            values = state['values']; check('keyboard.available', current['available'], bool(values))
            check('keyboard.devices', sorted(current['paths']), sorted(values))
            if current['available']:
                check('keyboard.selected_range', [current['max'], current['level']], values.get(current['path']))
        elif group == 'profiles':
            selected = None
            for item in state:
                if not item['owner']: continue
                if 'error' in item:
                    if item['error'] in ('UnknownMethod', 'UnknownInterface', 'UnknownObject'): continue
                    break
                props = item['properties']; names = [p.get('Profile') for p in props.get('Profiles', []) if isinstance(p, dict)]
                if props.get('ActiveProfile') in names and props.get('ActiveProfile') in ('balanced', 'power-saver', 'performance'):
                    selected = item; break
            check('profiles.available', current['available'], selected is not None)
            if selected:
                props = selected['properties']; check('profiles.owner', current['owner'], selected['owner'])
                check('profiles.active', current['active'], props['ActiveProfile'])
                check('profiles.supported', sorted(current['modes']), sorted(p['Profile'] for p in props['Profiles'] if p.get('Profile') in ('balanced', 'power-saver', 'performance')))
        elif group == 'displays':
            check('displays.ready', current['ready'], True)
            brief = lambda rows: sorted(({k: row[k] for k in ('connector', 'active', 'builtin', 'primary')} for row in rows), key=lambda r: r['connector'])
            check('displays.monitors', brief(current['monitors']), brief(state['monitors']))
            scales = {m['connector']: m['scale'] for m in state['monitors'] if m['active']}
            check('displays.scales', all(str(scales[m['connector']]) + '%' in m['detail'] for m in current['monitors'] if m['active']), True)
            if not current['switchable']: check('displays.projection_unavailable', current['choices'], [])
            if state['mirroring'] is False: check('displays.mirroring_unsupported', 'mirror' in current['choices'], False)
        else:
            check('ddc.command_available', current['available'], state['available'])
            check('ddc.confirmed_cache_ranges', all(type(v) is int and type(m) is int and 0 <= v <= m <= 65535 and m > 0 for v, m in current['values']), True)
            skip('ddc.physical_brightness', 'not_queried_no_i2c_access')
    failed = any(c['status'] == 'failed' for c in checks)
    return {'status': 'failed' if failed else 'passed', 'read_only': True,
            'counts': {s: sum(c['status'] == s for c in checks) for s in ('passed', 'failed', 'skipped')}, 'checks': checks}


def main():
    system = Gio.bus_get_sync(Gio.BusType.SYSTEM, None); session = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    before = native(system, session)
    ok, model = call(session, 'org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval', GLib.Variant('(s)', (MODEL,)))
    if not ok: raise RuntimeError('CinnamonEvalUnavailable')
    while isinstance(model, str): model = json.loads(model)
    if not model: raise RuntimeError('AppletNotLoaded')
    result = verify(before, model, native(system, session)); print(json.dumps(result, indent=2))
    return int(result['status'] == 'failed')


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (GLib.Error, RuntimeError, KeyError, TypeError, ValueError) as error:
        print(json.dumps({'status': 'failed', 'read_only': True, 'error': code(error) if isinstance(error, GLib.Error) else type(error).__name__}))
        sys.exit(1)
