#!/usr/bin/env python3
"""Read-only live check: python3 tests/native/connectivity.py (active Cinnamon session).

No scans, setters, activation, menu interaction or preference writes. Native state
must be unchanged around the applet read; changing services are reported skipped.
This observes current hardware only; regression fixtures cover other scenarios.
"""
import json
import sys
from gi.repository import Gio, GLib

NM = 'org.freedesktop.NetworkManager'
PROPS = 'org.freedesktop.DBus.Properties'
FLAGS = Gio.DBusCallFlags.NO_AUTO_START
VIRTUAL_TYPES = {11, 13, 16, 17, 19, 26}  # VLAN, bridge, tun, IP tunnel, VXLAN, OVS bridge
MODEL = """JSON.stringify((()=>{
 const a=imports.ui.appletManager.get_object_for_uuid('control-center@cinnamon-dev','control-center@cinnamon-dev');
 if(!a)return null;
 const n=a.services.network,b=a.services.bluetooth;
 return {network:{ready:n.ready,networking:n.networkingEnabled,wifi:n.wifiEnabled,
   hardware:n.hardwareEnabled,hasWifi:n.hasWifi,hasInterfaces:n.hasInterfaces,
   connected:n.connected,portal:n.portal,owner:n.client?.get_dbus_name_owner?.()||null,
   devices:n.client?.get_devices().map(d=>[imports.gi.NM.Object.prototype.get_path.call(d),d.get_device_type(),d.state])||[],
   wiredKeys:n.wiredRows.map(r=>r.key),otherKeys:n.otherInterfaces.map(r=>r.key),
   virtualKeys:n.virtualRows.map(r=>r.key)},
   bluetooth:{ready:b.ready,available:b.available,powered:b.powered,adapters:b.adapterCount,
   owner:b.manager?.get_name_owner()||null,blueman:b.bluemanAvailable,
   powerReady:b.powerApiReady,powerState:b.bluemanState,
   devices:b.devices.map(d=>[d.path,d.adapter,d.paired,d.connected,d.blocked,d.available,d.battery])}};
})())"""


def call(bus, owner, path, iface, method, arguments=None):
    return bus.call_sync(owner, path, iface, method, arguments, None, FLAGS, 5000, None).unpack()


def remote_error(error):
    return Gio.DBusError.get_remote_error(error) or 'LocalDBusError'


def owner(bus, name):
    try:
        return call(bus, 'org.freedesktop.DBus', '/org/freedesktop/DBus',
                    'org.freedesktop.DBus', 'GetNameOwner', GLib.Variant('(s)', (name,)))[0]
    except GLib.Error as error:
        if remote_error(error) == 'org.freedesktop.DBus.Error.NameHasNoOwner':
            return None
        raise


def properties(bus, destination, path, iface):
    return call(bus, destination, path, PROPS, 'GetAll', GLib.Variant('(s)', (iface,)))[0]


def native(system, session):
    result = {'network': {'owner': owner(system, NM)},
              'bluetooth': {'owner': owner(system, 'org.bluez')},
              'blueman': {'owner': owner(session, 'org.blueman.Applet')}}
    network = result['network']
    if network['owner']:
        path = '/org/freedesktop/NetworkManager'
        network['properties'] = properties(system, network['owner'], path, NM)
        paths = call(system, network['owner'], path, NM, 'GetDevices')[0]
        network['devices'] = sorted((p, properties(system, network['owner'], p, NM + '.Device')) for p in paths)
        connections = {d['ActiveConnection'] for _, d in network['devices']
                       if d['DeviceType'] in VIRTUAL_TYPES and d['State'] == 100 and d.get('ActiveConnection', '/') != '/'}
        network['virtual_connections'] = {p: properties(system, network['owner'], p, NM + '.Connection.Active')
                                          for p in connections}
    bluetooth = result['bluetooth']
    if bluetooth['owner']:
        objects = call(system, bluetooth['owner'], '/', 'org.freedesktop.DBus.ObjectManager', 'GetManagedObjects')[0]
        adapters = {p: interfaces['org.bluez.Adapter1'] for p, interfaces in objects.items() if 'org.bluez.Adapter1' in interfaces}
        bluetooth['adapters'] = adapters
        bluetooth['devices'] = []
        for path, interfaces in objects.items():
            device = interfaces.get('org.bluez.Device1', {})
            parent = device.get('Adapter')
            if parent in adapters and (device.get('Paired', False) or device.get('Connected', False)):
                charge = interfaces.get('org.bluez.Battery1', {}).get('Percentage')
                charge = charge if type(charge) is int and 0 <= charge <= 100 else None
                bluetooth['devices'].append([path, parent, device.get('Paired', False), device.get('Connected', False),
                                             device.get('Blocked', False), adapters[parent].get('Powered', False), charge])
        bluetooth['devices'].sort()
    blueman = result['blueman']
    if blueman['owner']:
        for iface in ('org.blueman.Applet', 'org.blueman.Applet.PowerManager'):
            try:
                status = call(session, blueman['owner'], '/org/blueman/Applet', iface, 'GetBluetoothStatus')
                blueman['status'] = status[0] if len(status) == 1 and type(status[0]) is bool else None
                break
            except GLib.Error as error:
                code = remote_error(error)
                if code not in ('org.freedesktop.DBus.Error.UnknownMethod', 'org.freedesktop.DBus.Error.UnknownInterface'):
                    blueman['unreadable'] = True
                    break
        else:
            blueman['unsupported'] = True
    # Unique owners also prevent an old daemon's object paths from reaching its replacement.
    for key, bus, name in (('network', system, NM), ('bluetooth', system, 'org.bluez'),
                           ('blueman', session, 'org.blueman.Applet')):
        result[key]['ownerChanged'] = owner(bus, name) != result[key]['owner']
    return result


def main():
    system = Gio.bus_get_sync(Gio.BusType.SYSTEM, None)
    session = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    try:
        before = native(system, session)
    except GLib.Error as error:
        if remote_error(error).rsplit('.', 1)[-1] not in ('NameHasNoOwner', 'ServiceUnknown', 'UnknownObject', 'NoReply', 'Timeout'):
            raise
        print(json.dumps({'status': 'skipped', 'read_only': True, 'reason': 'native_read_unavailable'}))
        return 0
    ok, model = call(session, 'org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval', GLib.Variant('(s)', (MODEL,)))
    if not ok:
        raise RuntimeError('CinnamonEvalUnavailable')
    while isinstance(model, str):
        model = json.loads(model)
    if not model:
        raise RuntimeError('AppletNotLoaded')
    try:
        after = native(system, session)
    except GLib.Error as error:
        if remote_error(error).rsplit('.', 1)[-1] not in ('NameHasNoOwner', 'ServiceUnknown', 'UnknownObject', 'NoReply', 'Timeout'):
            raise
        print(json.dumps({'status': 'skipped', 'read_only': True, 'reason': 'native_read_unavailable'}))
        return 0
    checks = []

    def check(name, actual, expected):
        checks.append({'check': name, 'status': 'passed' if actual == expected else 'failed'})

    for group in ('network', 'bluetooth', 'blueman'):
        state = after[group]
        if before[group] != state or state['ownerChanged']:
            checks.append({'check': group, 'status': 'skipped', 'reason': 'state_changed_during_read'})
            continue
        present = bool(state['owner'])
        current = model['network' if group == 'network' else 'bluetooth']
        check(group + '.available_service', current['blueman' if group == 'blueman' else 'ready'], present)
        if group != 'blueman':
            check(group + '.owner', current['owner'], state['owner'])
        if not present:
            checks.append({'check': group + '.properties', 'status': 'skipped', 'reason': 'service_absent'})
            continue
        if group == 'network':
            props, devices = state['properties'], state['devices']
            enabled = props['NetworkingEnabled']
            active = enabled and any(d['DeviceType'] != 32 and (d['DeviceType'] != 30 or d['State'] == 100)
                                     and d['State'] == 100 for _, d in devices)
            for key, expected in {'networking': enabled, 'wifi': props['WirelessEnabled'],
                                  'hardware': props['WirelessHardwareEnabled'],
                                  'hasWifi': any(d['DeviceType'] == 2 for _, d in devices),
                                  'hasInterfaces': any(d['DeviceType'] != 32 for _, d in devices),
                                  'connected': active, 'portal': bool(active and props.get('ConnectivityCheckEnabled', True)
                                                                    and props['Connectivity'] == 2)}.items():
                check(group + '.' + key, current[key], expected)
            check(group + '.devices', sorted(current['devices'], key=lambda d: str(d[0])),
                  [[p, d['DeviceType'], d['State']] for p, d in devices])
            check(group + '.wired_row_keys', sorted(current['wiredKeys'], key=str),
                  [p for p, d in devices if d['DeviceType'] == 1])
            check(group + '.other_row_keys', sorted(current['otherKeys'], key=str),
                  [p for p, d in devices if d['DeviceType'] not in (1, 2, 29, 32) and d['DeviceType'] not in VIRTUAL_TYPES and
                   (d['DeviceType'] != 30 or d['State'] == 100)])
            virtual_keys = []
            for path, device in devices:
                if device['DeviceType'] not in VIRTUAL_TYPES or device['State'] != 100:
                    continue
                connection = state['virtual_connections'].get(device.get('ActiveConnection'), {})
                if not connection.get('Vpn') and connection.get('Type') not in ('vpn', 'wireguard'):
                    virtual_keys.append(path)
            check(group + '.virtual_row_keys', sorted(current['virtualKeys'], key=str), virtual_keys)
        elif group == 'bluetooth':
            check(group + '.adapters', current['adapters'], len(state['adapters']))
            check(group + '.available', current['available'], bool(state['adapters']))
            check(group + '.powered', current['powered'], any(a.get('Powered', False) for a in state['adapters'].values()))
            check(group + '.devices', sorted(current['devices'], key=lambda d: str(d[0])), state['devices'])
        elif 'status' in state and state['status'] is not None:
            check(group + '.power_ready', current['powerReady'], True)
            check(group + '.power_state', current['powerState'], state['status'])
        else:
            checks.append({'check': group + '.power', 'status': 'skipped', 'reason': 'power_api_unavailable'})
    failed = any(c['status'] == 'failed' for c in checks)
    print(json.dumps({'status': 'failed' if failed else 'passed', 'read_only': True,
                      'observed': {'network_service': bool(after['network']['owner']),
                                   'network_devices': len(after['network'].get('devices', [])),
                                   'model_devices_without_path': sum(d[0] is None for d in model['network']['devices']),
                                   'bluetooth_service': bool(after['bluetooth']['owner']),
                                   'bluetooth_adapters': len(after['bluetooth'].get('adapters', {})),
                                   'bluetooth_devices': len(after['bluetooth'].get('devices', [])),
                                   'blueman_service': bool(after['blueman']['owner'])},
                      'counts': {s: sum(c['status'] == s for c in checks) for s in ('passed', 'failed', 'skipped')},
                      'checks': checks}, indent=2))
    return int(failed)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (GLib.Error, RuntimeError, KeyError, TypeError, ValueError) as error:
        print(json.dumps({'status': 'failed', 'read_only': True, 'error':
                          remote_error(error) if isinstance(error, GLib.Error) else
                          str(error) if isinstance(error, RuntimeError) else type(error).__name__}))
        sys.exit(1)
