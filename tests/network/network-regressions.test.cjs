'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function pendingActivation() {
    const env = environment();
    const NM = env.context.imports.gi.NM;
    Object.assign(NM.ActiveConnectionState, { ACTIVATING: 1, DEACTIVATING: 3, DEACTIVATED: 4 });
    NM.ActiveConnectionStateReason = { NO_SECRETS: 9, LOGIN_FAILED: 10, CONNECT_TIMEOUT: 6,
        SERVICE_START_TIMEOUT: 7, USER_DISCONNECTED: 2 };
    const profile = new env.GObject();
    profile.name = 'Work VPN';
    profile.get_connection_type = () => 'vpn'; profile.get_uuid = () => 'vpn-test';
    profile.get_id = () => profile.name;
    env.client.get_connections = () => [profile];
    const active = new env.GObject(); active.state = 1;
    active.get_state = () => active.state;
    env.client.activate_connection_async = (_profile, _device, _path, _cancel, callback) =>
        env.queue.push(() => callback(env.client, active));
    env.client.activate_connection_finish = result => result;
    const service = new env.CC.NetworkService(); env.flush();
    return { env, service, active, profile };
}

function addAdapter(env, path, powered) {
    const adapter = new env.GObject();
    const Variant = env.context.imports.gi.GLib.Variant;
    adapter.properties = { Powered: powered, PowerState: powered ? 'on' : 'off' };
    adapter.get_object_path = () => path;
    adapter.get_cached_property = name => name in adapter.properties ? new Variant('', adapter.properties[name]) : null;
    const objects = env.manager.get_objects();
    env.manager.get_objects = () => [...objects, { get_interface: name => name === 'org.bluez.Adapter1' ? adapter : null }];
    return adapter;
}

function bluezPowerWrites(env, adapters = [env.adapter]) {
    const bus = env.context.imports.gi.Gio.DBus.system;
    const original = bus.call;
    bus.call = function (...args) {
        original.apply(this, args);
        const [destination, path, iface, method, params] = args;
        if (destination !== env.manager.get_name_owner() || iface !== 'org.freedesktop.DBus.Properties' || method !== 'Set') return;
        const [target, property, value] = params.deep_unpack();
        if (target !== 'org.bluez.Adapter1' || property !== 'Powered') return;
        const adapter = adapters.find(a => a.get_object_path() === path);
        if (!adapter) return;
        adapter.properties.Powered = value.deep_unpack();
        env.manager.emit('interface-proxy-properties-changed');
    };
}

test('NM activation stays busy until the active connection succeeds', () => {
    const { env, service, active } = pendingActivation();
    service.activate(service.vpnRows[0], () => {});
    while (env.queue.length) env.queue.shift()();
    assert.equal(service.busy, true, 'D-Bus acceptance does not mean connected');
    active.state = 2; active.emit('state-changed', 2, 1);
    assert.equal(service.busy, false);
    assert.equal(service.error, '');
    assert.equal(active.signals.size, 0, 'temporary activation observer is detached');
    service.destroy(); env.flush(); assert.equal(env.timers.size, 0);
});

test('NM reports authentication failure after accepting activation', () => {
    const { env, service, active } = pendingActivation();
    service.activate(service.vpnRows[0], () => {});
    while (env.queue.length) env.queue.shift()();
    active.state = 4; active.emit('state-changed', 4, 9);
    assert.equal(service.busy, false);
    assert.match(service.error, /Authentication failed/);
    assert.equal(active.signals.size, 0);
    service.destroy(); env.flush();
});

test('NM cancellation stays silent and activation timeout releases observers', () => {
    for (const timeout of [false, true]) {
        const { env, service, active } = pendingActivation();
        service.activate(service.vpnRows[0], () => {});
        while (env.queue.length) env.queue.shift()();
        if (!timeout) { active.state = 4; active.emit('state-changed', 4, 2); }
        env.flush();
        assert.equal(service.busy, false);
        assert.equal(active.signals.size, 0);
        if (timeout) assert.match(service.error, /timed out/);
        else assert.equal(service.error, '');
        service.destroy(); env.flush();
    }
});

test('malformed activation completion cannot leave the network operation busy', () => {
    const { env, service } = pendingActivation();
    env.client.activate_connection_finish = () => null;
    service.activate(service.vpnRows[0], () => {}); env.flush();
    assert.equal(service.busy, false);
    assert.match(service.error, /Could not connect/);
    service.destroy(); env.flush();
});

test('removal cancels a pending NM activation subscription and timeout', () => {
    const { env, service, active } = pendingActivation();
    service.activate(service.vpnRows[0], () => {});
    while (env.queue.length) env.queue.shift()();
    service.destroy();
    assert.equal(active.signals.size, 0);
    assert.equal(env.timers.size, 0);
});

test('profile changes notify views and networking-off VPN rows cannot activate', () => {
    const { env, service, profile } = pendingActivation();
    let updates = 0; service.subscribe(() => updates++);
    profile.name = 'Renamed VPN'; profile.emit('changed'); env.flush();
    assert.equal(updates, 1);
    assert.equal(service.vpnRows[0].name, 'Renamed VPN');
    const stale = service.vpnRows[0];
    service.setNetworkingEnabled(false);
    assert.equal(service.vpnRows[0].enabled, false);
    service.activate(stale, () => {});
    assert.equal(env.queue.length, 1, 'no VPN request is queued during network power change');
    env.flush(); service.destroy(); env.flush();
});

test('global network power waits for a pending radio write without dropping the requested state', () => {
    const env = environment({ wifi: true });
    const service = new env.CC.NetworkService(); env.flush();
    service.setWifiEnabled(false);
    const before = env.calls.length;
    service.setNetworkingEnabled(false);
    service.activate({ kind: 'wired', enabled: true, active: true, device: env.devices[0] }, () => {});
    assert.equal(env.calls.length, before);
    env.flush(); assert.equal(env.client.networking_enabled, false);
    service.destroy(); env.flush();
});

test('a stale network row cannot disconnect a different current connection', () => {
    const env = environment();
    const service = new env.CC.NetworkService(); env.flush();
    const stale = service.rows[0];
    assert.equal(stale.active, true);
    env.devices[0].state = 30;
    const before = env.calls.length;
    service.activate(stale, () => {});
    assert.equal(env.calls.length, before);
    assert.equal(service.busy, false);
    service.destroy(); env.flush();
});

test('WPA3 Enterprise Suite-B uses the native advanced configuration dialog', () => {
    const env = environment({ wifi: true });
    const NM = env.context.imports.gi.NM;
    NM['80211ApSecurityFlags'].KEY_MGMT_EAP_SUITE_B_192 = 8192;
    const ap = new env.GObject();
    const ssid = new Uint8Array([83, 117, 105, 116, 101, 66]);
    Object.assign(ap, { flags: 1, wpa_flags: 0, rsn_flags: 8192, strength: 70 });
    ap.get_ssid = () => ({ get_size: () => ssid.length, get_data: () => ssid });
    ap.get_path = () => '/org/test/ap/suiteb';
    env.devices[1].aps = [ap];
    const service = new env.CC.NetworkService(); env.flush();
    const row = service.rows.find(row => row.kind === 'wifi');
    let configured = false;
    service.activate(row, (device, accessPoint) => {
        assert.equal(device, env.devices[1]); assert.equal(accessPoint, ap); configured = true;
    });
    assert.equal(configured, true);
    assert.equal(service.busy, false);
    assert.equal(service.error, '');
    service.destroy(); env.flush();
});

test('Bluetooth uses BlueZ state when Blueman reports a mixed adapter state as off', () => {
    const env = environment({ bluetooth: true });
    const other = addAdapter(env, '/org/bluez/hci1', false);
    env.bluemanProxy.state = false;
    bluezPowerWrites(env, [env.adapter, other]);
    const service = new env.CC.BluetoothService(); env.flush();
    assert.equal(service.powered, true);
    service.setPower(false); env.flush();
    assert.equal(service.powered, false);
    assert.equal(env.adapter.properties.Powered, false);
    assert.equal(service.busy, false);
    assert.ok(env.calls.some(c => c.destination === env.manager.get_name_owner() && c.method === 'Set'));
    service.destroy(); env.flush();
});

test('Blueman without PowerManager supports direct BlueZ power control', () => {
    const env = environment({ bluetooth: true });
    env.bluemanProxy.call = (_method, _params, _flags, _timeout, _cancel, callback) =>
        env.queue.push(() => callback(env.bluemanProxy, {}));
    env.bluemanProxy.call_finish = () => { const error = new Error(); error.name = 'UnknownMethod'; throw error; };
    bluezPowerWrites(env);
    const service = new env.CC.BluetoothService(); env.flush();
    assert.equal(service.bluemanAvailable, true);
    assert.equal(service.canTogglePowerDirect, true);
    service.setPower(false); env.flush();
    assert.equal(service.powered, false);
    assert.equal(service.error, '');
    service.destroy(); env.flush();
});

test('a stale Bluetooth device row uses the current connection and blocked state', () => {
    const env = environment({ bluetooth: true });
    const service = new env.CC.BluetoothService(); env.flush();
    const old = service.devices[0];
    env.btDevice.properties.Connected = true;
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    service.toggleDevice(old); env.flush();
    assert.equal(env.calls.at(-1).method, 'Disconnect');
    const before = env.calls.length;
    env.btDevice.properties.Blocked = true;
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    service.toggleDevice(old);
    assert.equal(env.calls.length, before);
    service.destroy(); env.flush();
});

test('airplane mode restores only the adapters that were previously powered', () => {
    const env = environment({ bluetooth: true });
    const other = addAdapter(env, '/org/bluez/hci1', false);
    const adapters = [env.adapter, other];
    bluezPowerWrites(env, adapters);
    const Variant = env.context.imports.gi.GLib.Variant;
    const original = env.bluemanProxy.call;
    env.bluemanProxy.state = false;
    env.bluemanProxy.call = function (method, params, flags, timeout, cancel, callback) {
        if (method !== 'SetBluetoothStatus') return original.call(this, method, params, flags, timeout, cancel, callback);
        env.calls.push({ method: 'blueman.' + method, params });
        env.queue.push(() => {
            this.state = params.deep_unpack()[0];
            for (const adapter of adapters) adapter.properties.Powered = this.state;
            env.manager.emit('interface-proxy-properties-changed');
            this.emit('g-signal', this.g_name_owner, 'BluetoothStatusChanged', new Variant('(b)', [this.state]));
            callback(this, new Variant('()', []));
        });
    };
    const network = new env.CC.NetworkService(), bluetooth = new env.CC.BluetoothService(); env.flush();
    const airplane = new env.CC.AirplaneService(network, bluetooth); env.flush();
    airplane.toggle(); env.flush();
    assert.equal(airplane.engaged, true);
    assert.deepEqual(adapters.map(a => a.properties.Powered), [false, false]);
    airplane.toggle(); env.flush();
    assert.equal(airplane.active, false);
    assert.deepEqual(adapters.map(a => a.properties.Powered), [true, false]);
    assert.equal(bluetooth.busy, false);
    assert.equal(bluetooth.error, '');
    airplane.destroy(); bluetooth.destroy(); network.destroy(); env.flush();
});


test('a pending VPN can be cancelled even before the NM client list catches up', () => {
    const { env, service, active } = pendingActivation(); let deactivated = false;
    env.client.deactivate_connection_async = (selected, _cancel, cb) => {
        assert.equal(selected, active); deactivated = true; env.queue.push(() => cb(env.client, {}));
    };
    env.client.deactivate_connection_finish = () => true;
    service.activate(service.vpnRows[0], () => {}); while (env.queue.length) env.queue.shift()();
    assert.equal(service.vpnRows[0].connecting, true); assert.equal(service.vpnRows[0].enabled, true);
    service.activate(service.vpnRows[0], () => {}); env.flush();
    assert.equal(deactivated, true); assert.equal(service.busy, false); assert.equal(service.error, '');
    service.destroy(); env.flush();
});


test('VPN cancellation before activation is accepted is remembered without disabling its row', () => {
    const { env, service, active } = pendingActivation(); let deactivated = 0;
    env.client.deactivate_connection_async = (selected, _cancel, cb) => {
        assert.equal(selected, active); deactivated++; env.queue.push(() => cb(env.client, {}));
    };
    env.client.deactivate_connection_finish = () => true;
    service.activate(service.vpnRows[0], () => {});
    assert.equal(service.vpnRows[0].enabled, true);
    service.activate(service.vpnRows[0], () => {});
    assert.equal(service.vpnRows[0].enabled, true);
    assert.equal(service.vpnRows[0].connecting, false);
    env.flush(); assert.equal(deactivated, 1); assert.equal(service.busy, false); assert.equal(service.error, '');
    service.destroy(); env.flush();
});

test('failed network power-on drops queued wifi power and power-off discards pending activations', () => {
    const env = environment({ wifi: true }), service = new env.CC.NetworkService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call, wifiSets = [];
    service.setNetworkingEnabled(false); env.flush();
    bus.call = function (...args) {
        if (args[3] === 'Enable' && args[4].deep_unpack()[0]) {
            const error = new Error(); error.name = 'PermissionDenied';
            env.queue.push(() => args[9](bus, { error })); return;
        }
        if (args[3] === 'Set' && args[4].deep_unpack()[1] === 'WirelessEnabled') wifiSets.push(args[4].deep_unpack()[2].deep_unpack());
        return original.apply(this, args);
    };
    service.setNetworkingEnabled(true); service.setWifiEnabled(true);
    env.flush();
    assert.deepEqual(wifiSets, [], 'queued wifi power-on must not run when Enable(true) fails');
    bus.call = original; service.setNetworkingEnabled(true); env.flush();
    const wired = service.wiredRows[0];
    let heldEnable;
    bus.call = function (...args) {
        if (args[3] === 'Enable' && !args[4].deep_unpack()[0]) { heldEnable = () => original.apply(this, args); return; }
        return original.apply(this, args);
    };
    service.setNetworkingEnabled(false);
    service.activate(wired, () => {});
    heldEnable(); env.flush();
    assert.equal(service.pendingActivations.size, 0);
    service.setNetworkingEnabled(true); env.flush();
    assert.equal(env.calls.some(call => call.method === 'client.activate_connection_async'), false);
    service.destroy(); env.flush();
});

test('networking-off clears VPN status, WireGuard follows underlying connectivity and refreshInterfaces requires owner', () => {
    const { env, service, active } = pendingActivation();
    const NM = env.context.imports.gi.NM;
    NM.DeviceType.WIREGUARD = 29;
    active.state = 2;
    service.setNetworkingEnabled(false); env.flush();
    assert.equal(service.vpnActive, false);
    assert.equal(service.vpnRows[0].active, false);
    service.setNetworkingEnabled(true); env.flush();
    const wifi = new env.devices[0].constructor(2);
    wifi.get_path = () => '/test/wifi'; wifi.state = 100;
    const ap = new env.GObject(), bytes = Buffer.from('Corp');
    Object.assign(ap, { strength: 80, flags: 1, wpa_flags: 0, rsn_flags: 0,
        get_path: () => '/test/ap/corp', get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    wifi.get_active_access_point = () => ap;
    const wg = new env.devices[0].constructor(29);
    wg.get_path = () => '/test/wg0'; wg.state = 100;
    env.devices.push(wifi, wg); env.client.connectivity = 2;
    const underlying = { get_path: () => '/test/active/wifi', get_devices: () => [wifi] };
    const wgPrimary = { get_devices: () => [wg], get_specific_object: () => '/test/active/wifi' };
    env.client.get_active_connections = () => [active, underlying];
    env.client.get_primary_connection = () => wgPrimary;
    assert.equal(service.connectivityStatusFor('wifi'), 'Sign in to network');
    assert.equal(service.icon, 'network-wireless-no-route-symbolic');
    env.client.get_nm_running = () => false; env.client.emit('notify'); env.flush();
    service.refreshInterfaces();
    assert.equal(service.wiredRefresh.phase, 'error');
    service.destroy(); env.flush();
});
