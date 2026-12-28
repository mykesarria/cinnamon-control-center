'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function setup(t, options = {}) {
    const env = environment({ wifi: true, bluetooth: true, ...options });
    const app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, network: app.services.network, NM: env.context.imports.gi.NM };
}
function profile(env, id, timestamp, type = '802-3-ethernet') {
    const p = new env.GObject();
    p.get_uuid = () => id; p.get_id = () => id; p.get_connection_type = () => type;
    p.get_setting_connection = () => ({ timestamp });
    return p;
}
function accessPoint(env) {
    const ap = new env.GObject(), bytes = Buffer.from('Network');
    Object.assign(ap, { flags: 1, wpa_flags: 0, rsn_flags: 256, strength: 70,
        get_path: () => '/test/ap', connection_valid: () => true,
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    env.devices[1].aps = [ap];
    return ap;
}
function activations(env) {
    const requests = [];
    env.client.activate_connection_async = (profile, device, path, cancellable, callback) => {
        const active = new env.GObject(); active.state = 1; active.get_state = () => active.state;
        const request = { profile, device, active, cancellable, complete: () => callback(env.client, active) };
        requests.push(request);
    };
    env.client.activate_connection_finish = active => active;
    return requests;
}

test('Ethernet reconnect prefers the last used profile and exposes explicit profile choices', t => {
    const { env, app, network } = setup(t);
    const old = profile(env, 'Static old', 1), recent = profile(env, 'DHCP recent', 100);
    const device = env.devices[0]; device.state = 30;
    device.get_available_connections = () => [old, recent];
    device.get_active_connection = () => null;
    const requests = activations(env);
    network.toggleWired(); assert.equal(requests[0].profile, recent);
    requests[0].complete(); requests[0].active.state = 4; requests[0].active.emit('state-changed', 4, 2);
    app.view.show('network');
    const choices = network.profileRows(network.wiredRows[0]);
    assert.equal(choices.length, 2);
    const chosen = choices.find(row => row.profile === old);
    assert.ok(app.view.wiredList.items.has(chosen.key));
    app.view.wiredList.items.get(chosen.key).actor.emit('clicked');
    assert.equal(requests[1].profile, old);
    assert.deepEqual(device.get_available_connections(), [old, recent], 'does not reorder the native array');
});

test('Wi-Fi profile choices can switch an active network without disconnecting the adapter', t => {
    const { env, app, network } = setup(t);
    const ap = accessPoint(env), device = env.devices[1];
    const first = profile(env, 'Office account', 1, '802-11-wireless');
    const second = profile(env, 'Other account', 100, '802-11-wireless');
    device.state = 100; device.get_active_access_point = () => ap;
    device.get_active_connection = () => ({ get_uuid: () => first.get_uuid() });
    let available = [first, second]; device.get_available_connections = () => available;
    const requests = activations(env); app.view.show('wifi');
    const base = network.rows.find(row => row.kind === 'wifi');
    const choices = network.profileRows(base);
    assert.equal(choices.filter(row => row.active).length, 1);
    assert.equal(choices[0].active, true, 'active profile precedes a more recently used saved profile');
    const chosen = choices.find(row => row.profile === second);
    assert.equal(chosen.active, false);
    app.view.wifiList.items.get(chosen.key).actor.emit('clicked');
    assert.equal(requests[0].profile, second);
    assert.equal(env.calls.filter(call => call.method === 'device.disconnect_async').length, 0);
    requests[0].complete(); requests[0].active.state = 2; requests[0].active.emit('state-changed', 2, 1);
    available = [first]; network.activate(chosen, () => {});
    assert.equal(requests.length, 1, 'removed profile cannot activate from an old row');
});

test('network devices describe unavailable and unmanaged states and reject activation', t => {
    const { env, network, NM } = setup(t);
    const wired = env.devices[0], wifi = env.devices[1]; accessPoint(env);
    for (const device of [wired, wifi]) {
        device.state = NM.DeviceState.UNMANAGED; device.get_managed = () => false;
    }
    assert.equal(network.wiredRows[0].detail, 'Unmanaged');
    assert.equal(network.wifiAdapters[0].detail, 'Unmanaged');
    for (const device of [wired, wifi]) {
        device.state = NM.DeviceState.UNAVAILABLE; device.get_managed = () => true; device.firmware_missing = true;
    }
    assert.equal(network.wiredRows[0].detail, 'Firmware missing');
    assert.equal(network.wifiAdapters[0].detail, 'Firmware missing');
    assert.equal(network.wiredRows[0].enabled, false);
    assert.equal(network.rows.find(row => row.kind === 'wifi').enabled, false);
    wired.firmware_missing = false; wired.carrier = false;
    assert.equal(network.wiredRows[0].detail, 'Cable unplugged');
    wired.state = NM.DeviceState.FAILED; wired.carrier = true;
    assert.equal(network.wiredRows[0].detail, 'Connection failed');
});

test('an inaccessible active profile keeps its disconnect action beside the saved choices', t => {
    const { env, app, network } = setup(t);
    const device = env.devices[0];
    device.get_active_connection = () => ({ get_uuid: () => 'Private connection' });
    device.get_available_connections = () => [profile(env, 'One', 1), profile(env, 'Two', 2)];
    const choices = network.profileRows(network.wiredRows[0]);
    assert.equal(choices.length, 3);
    assert.equal(choices.filter(row => row.active).length, 1);
    app.view.show('network');
    const active = choices.find(row => row.active);
    assert.equal(app.view.wiredList.items.get(active.key).actionName, 'Disconnect');
    network.activate(active, () => {}); drain(env);
    assert.equal(env.calls.filter(call => call.method === 'device.disconnect_async').length, 1);
});

test('automatic activation failures notify once outside the closed menu without daemon details', t => {
    const { env, app, network, NM } = setup(t);
    app.menu.close();
    const device = env.devices[0]; device.state = NM.DeviceState.FAILED;
    device.emit('state-changed', NM.DeviceState.FAILED, NM.DeviceState.IP_CONFIG, NM.DeviceStateReason.DHCP_FAILED);
    device.emit('notify'); env.flush();
    assert.match(network.error, /network address/);
    assert.equal(env.notifications.length, 1);
    assert.equal(env.notifications[0][1], network.error);
    network.clearError(); device.state = 30;
    device.emit('state-changed', 30, NM.DeviceState.FAILED, NM.DeviceStateReason.USER_REQUESTED);
    env.flush(); assert.equal(env.notifications.length, 1);
});

test('a local failure emits one notification even when device and active connection both fail', t => {
    const { env, network, NM } = setup(t);
    accessPoint(env); const requests = activations(env);
    const saved = profile(env, 'Saved Wi-Fi', 1, '802-11-wireless');
    env.devices[1].get_available_connections = () => [saved];
    network.activate(network.rows.find(row => row.kind === 'wifi'), () => {}); requests[0].complete();
    const device = env.devices[1]; device.state = NM.DeviceState.FAILED;
    device.emit('state-changed', NM.DeviceState.FAILED, NM.DeviceState.NEED_AUTH, NM.DeviceStateReason.NO_SECRETS);
    requests[0].active.state = 4; requests[0].active.emit('state-changed', 4, 9);
    assert.equal(env.notifications.length, 1); assert.match(network.error, /Authentication failed/);
});

test('VPN authentication suspends its watchdog and resumes it after credentials are supplied', t => {
    const { env, network, NM } = setup(t);
    const vpn = profile(env, 'VPN', 1, 'vpn'); env.client.get_connections = () => [vpn];
    const requests = activations(env);
    network.activate(network.vpnRows[0], () => {});
    requests[0].active.vpn_state = NM.VpnConnectionState.NEED_AUTH; requests[0].complete(); env.flush();
    assert.equal(network.busy, true); assert.equal(network.error, '');
    assert.equal(network.vpnRows[0].detail, 'Authentication required');
    requests[0].active.vpn_state = NM.VpnConnectionState.CONNECT;
    requests[0].active.emit('vpn-state-changed', NM.VpnConnectionState.CONNECT, 0); env.flush();
    assert.equal(network.busy, false); assert.match(network.error, /timed out/);
});

test('initial Wi-Fi and Ethernet activation use an acquiring icon instead of offline', t => {
    const { env, network } = setup(t);
    env.client.get_primary_connection = () => null;
    env.devices[0].state = 30; env.devices[1].state = 40;
    assert.equal(network.summary, 'Connecting...');
    assert.equal(network.icon, 'network-wireless-acquiring-symbolic');
    env.devices[0].state = 40; env.devices[1].state = 30;
    assert.equal(network.icon, 'network-wired-acquiring-symbolic');
});

test('cancelling VPN during its authentication wait stays silent and removes the watchdog', t => {
    const { env, network, NM } = setup(t);
    const vpn = profile(env, 'VPN', 1, 'vpn'); env.client.get_connections = () => [vpn];
    const requests = activations(env);
    env.client.deactivate_connection_async = (active, _cancel, callback) => {
        assert.equal(active, requests[0].active); env.queue.push(() => callback(env.client, true));
    };
    env.client.deactivate_connection_finish = result => result;
    network.activate(network.vpnRows[0], () => {});
    requests[0].active.vpn_state = NM.VpnConnectionState.NEED_AUTH; requests[0].complete();
    network.activate(network.vpnRows[0], () => {}); env.flush();
    assert.equal(network.busy, false); assert.equal(network.error, '');
    assert.equal(env.notifications.length, 0); assert.equal(requests[0].active.signals.size, 0);
});

test('Bluetooth connects independently, cancels a device request and allows flight mode to interrupt it', t => {
    const { env, app } = setup(t); const service = app.services.bluetooth;
    const other = new env.GObject(); other.path = '/org/bluez/hci0/dev_other';
    other.get_cached_property = name => new env.context.imports.gi.GLib.Variant('',
        ({ Paired: true, Connected: false, Blocked: false, Alias: 'Other headset', Adapter: '/org/bluez/hci0' })[name]);
    const objects = env.manager.get_objects();
    env.manager.get_objects = () => [...objects, { get_object_path: () => other.path,
        get_interface: name => name === 'org.bluez.Device1' ? other : null }];
    env.manager.emit('object-added'); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call, replies = [];
    bus.call = function (...args) {
        if (args[2] === 'org.bluez.Device1') {
            const callback = args[9]; args[9] = (...result) => replies.push(() => callback(...result));
        }
        return original.apply(this, args);
    };
    service.toggleDevice(service.devices[0]); drain(env); app.view.refresh();
    assert.equal(app.view.tiles.get('bluetooth').main.reactive, true);
    assert.equal(app.view.tiles.get('airplane').main.reactive, true);
    service.toggleDevice(service.devices[1]); drain(env);
    assert.equal(env.calls.filter(call => call.iface === 'org.bluez.Device1' && call.method === 'Connect').length, 2);
    app.view.show('bluetooth');
    const key = service.devices[0].path;
    assert.match(app.view.list.items.get(key).actor.accessible_name, /Cancel$/);
    service.toggleDevice(service.devices[0]); drain(env);
    assert.ok(env.calls.some(call => call.iface === 'org.bluez.Device1' && call.method === 'Disconnect'));
    app.services.airplane.toggle(); drain(env);
    assert.equal(env.bluemanProxy.state, false); assert.equal(service.busy, false);
    for (const reply of replies) reply();
    assert.equal(service.error, '', 'late replies cannot change a cancelled operation');
});

test('toggle cards and switch hit targets expose their real checked state', t => {
    const { env, app } = setup(t);
    const { Role, StateType } = env.context.imports.gi.Atk;
    for (const key of ['wifi', 'bluetooth', 'microphone', 'notifications', 'nightlight']) {
        const tile = app.view.tiles.get(key);
        assert.equal(tile.arrow.accessible_role, Role.PUSH_BUTTON, key);
        assert.equal(tile.main.accessible_role, Role.TOGGLE_BUTTON, key);
        assert.equal(tile.main.accessibleStates.has(StateType.CHECKED), tile.main.checked, key);
    }
    const wifi = app.view.tiles.get('wifi');
    assert.equal(wifi.main.checked, true);
    app.services.network.setWifiEnabled(false); env.flush(); app.view.refresh();
    assert.equal(wifi.main.checked, false);
    assert.equal(wifi.main.accessibleStates.has(StateType.CHECKED), false);
    app.view.show('wifi');
    assert.equal(app.view.wifiSwitch.button.checked, false);
    app.services.network.setWifiEnabled(true); env.flush(); app.view.refresh();
    assert.equal(app.view.wifiSwitch.button.accessibleStates.has(StateType.CHECKED), true);
    assert.equal(app.view.tiles.get('vpn').main.accessible_role, Role.TOGGLE_BUTTON);
    assert.equal(app.view.tiles.get('vpn').arrow.accessible_role, Role.PUSH_BUTTON);
});



test('a VPN whose service cannot start or stops says so, instead of the generic network failure', t => {
    for (const reason of ['SERVICE_START_FAILED', 'SERVICE_STOPPED']) {
        const { env, network, NM } = setup(t);
        const vpn = profile(env, 'Office VPN ' + reason, 1, 'vpn'); env.client.get_connections = () => [vpn];
        const requests = activations(env);
        network.activate(network.vpnRows[0], () => {});
        requests[0].complete();
        requests[0].active.state = NM.ActiveConnectionState.DEACTIVATED;
        requests[0].active.emit('state-changed', NM.ActiveConnectionState.DEACTIVATED, NM.ActiveConnectionStateReason[reason]); env.flush();
        assert.equal(network.busy, false, reason);
        assert.match(network.error, /VPN service/, reason);
        assert.match(network.error, /plugin/, reason);
    }
});
