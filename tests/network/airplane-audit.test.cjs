'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('leaving flight mode never powers a replacement Bluetooth daemon or adapter', () => {
    for (const replacement of ['daemon', 'adapter']) {
        const env = environment({ wifi: true, bluetooth: true });
        let owner = ':bluez.old'; env.manager.get_name_owner = () => owner;
        const app = env.applet(), s = app.services;
        s.airplane.toggle(); env.flush(); assert.equal(s.airplane.engaged, true);
        if (replacement === 'daemon') owner = ':bluez.new';
        else {
            const objects = env.manager.get_objects(), other = new env.Proxy({ Powered: false }, env.adapter.path);
            objects.splice(0, 1, { get_object_path: () => other.path,
                get_interface: name => name === 'org.bluez.Adapter1' ? other : null });
        }
        env.manager.emit('object-added'); env.flush();
        const before = env.calls.length;
        s.airplane.toggle(); env.flush();
        assert.equal(s.airplane.active, false); assert.equal(env.client.networking_enabled, true);
        const writes = env.calls.slice(before).filter(call => call.method === 'blueman.SetBluetoothStatus' ||
            (call.iface === 'org.freedesktop.DBus.Properties' && call.params?.deep_unpack()[0] === 'org.bluez.Adapter1'));
        assert.equal(writes.length, 0, replacement);
        app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    }
});

test('a failed Bluetooth shutdown reports partial flight mode and can recover', () => {
    const env = environment({ wifi: true, bluetooth: true });
    const app = env.applet(), s = app.services, original = env.bluemanProxy.call;
    env.bluemanProxy.call = function (method, ...args) {
        if (method !== 'SetBluetoothStatus') return original.call(this, method, ...args);
        const error = new Error(); error.name = 'PermissionDenied'; throw error;
    };
    s.airplane.toggle(); env.flush();
    assert.equal(env.client.wireless_enabled, false); assert.equal(env.client.networking_enabled, true);
    assert.equal(s.airplane.engaged, false); assert.equal(s.airplane.status, 'Partially disabled');
    assert.ok(s.bluetooth.error); assert.equal(s.bluetooth.busy, false);
    env.bluemanProxy.call = original;
    s.airplane.toggle(); env.flush(); assert.equal(s.airplane.active, false);
    s.airplane.toggle(); env.flush(); assert.equal(s.airplane.engaged, true);
    assert.equal(s.bluetooth.error, '');
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('full flight-mode exit retries a denied Bluetooth restore without replaying Wi-Fi', () => {
    const env = environment({ wifi: true, bluetooth: true });
    const app = env.applet(), { airplane, network, bluetooth } = app.services;
    const original = env.bluemanProxy.call;
    airplane.toggle(); env.flush();
    env.bluemanProxy.call = function (method, ...args) {
        if (method !== 'SetBluetoothStatus') return original.call(this, method, ...args);
        const error = new Error(); error.name = 'PermissionDenied'; throw error;
    };
    airplane.toggle(); env.flush();
    assert.equal(network.networkingEnabled, true); assert.equal(bluetooth.powered, false);
    assert.equal(airplane.status, 'Bluetooth off', 'names what is still off'); assert.match(airplane.error, /Permission denied/);
    assert.equal(airplane.canToggle, true); assert.equal(airplane.enableWifi(), false);
    let confirm;
    env.bluemanProxy.call = function (method, ...args) {
        if (method !== 'SetBluetoothStatus') return original.call(this, method, ...args);
        confirm = () => original.call(this, method, ...args);
    };
    const before = env.calls.length;
    airplane.toggle(); env.advance(200);
    assert.equal(airplane.status, 'Changing...'); assert.equal(bluetooth.powered, false);
    confirm(); env.flush();
    assert.equal(airplane.status, 'Off'); assert.equal(bluetooth.powered, true);
    assert.equal(airplane.error, '');
    assert.equal(env.calls.slice(before).some(call => call.destination === ':1.42' ||
        call.method === 'client.activate_connection_async'), false);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('a hardware Wi-Fi block during Airplane mode does not lose Wi-Fi: it returns with the switch', () => {
    const env = environment({ bluetooth: true, wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    const airplane = app.services.airplane;
    airplane.toggle(); env.flush();
    assert.equal(env.client.wireless_enabled, false);
    env.client.wireless_hardware_enabled = false; env.client.emit('notify'); env.flush();
    airplane.toggle(); env.flush(); for (let i = 0; i < 40; i++) env.advance(1000);
    assert.equal(airplane.active, false);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, true, 'the soft "on" is recorded while the switch blocks the radio');
    // Outside the exit, a hardware-blocked Wi-Fi still cannot be toggled from the applet.
    app.services.network.setWifiEnabled(false); env.flush();
    assert.equal(env.client.wireless_enabled, true);
    app.on_applet_removed_from_panel(); env.flush();
});
