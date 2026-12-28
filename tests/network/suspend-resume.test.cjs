'use strict';
// What changes under the applet while the PC sleeps: USB radios are detected again and Wi-Fi takes a few tries.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

/** The kernel detects the radio again after waking up: BlueZ publishes a new object at the same path. */
function replugAdapter(env, address) {
    const adapter = new env.Proxy({ Powered: false, Address: address }, env.adapter.path);
    env.manager.get_objects().splice(0, 1, { get_object_path: () => adapter.path,
        get_interface: name => name === 'org.bluez.Adapter1' ? adapter : null });
    env.manager.emit('object-removed'); env.manager.emit('object-added'); env.flush();
}
const bluetoothWrites = (env, from) => env.calls.slice(from).filter(call => call.method === 'blueman.SetBluetoothStatus' ||
    (call.iface === 'org.freedesktop.DBus.Properties' && call.params?.deep_unpack()[0] === 'org.bluez.Adapter1')).length;

for (const [name, address, restored] of [['the same radio', '00:11:22:33:44:55', true], ['another radio', '66:77:88:99:AA:BB', false]])
    test('leaving airplane mode after a suspend ' + (restored ? 'turns ' : 'does not turn ') + name + ' on', () => {
        const env = environment({ wifi: true, bluetooth: true }); env.adapter.properties.Address = '00:11:22:33:44:55';
        const app = env.applet(), { airplane } = app.services;
        airplane.toggle(); env.flush(); assert.equal(airplane.engaged, true);
        replugAdapter(env, address);
        const before = env.calls.length;
        airplane.toggle(); env.flush();
        assert.equal(bluetoothWrites(env, before) > 0, restored);
        app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    });

function waking(t) {
    const env = environment({ wifi: true, defer: true }), NM = env.context.imports.gi.NM;
    Object.assign(NM.DeviceStateReason ??= {}, { SSID_NOT_FOUND: 53, DHCP_FAILED: 17 });
    const app = env.applet(); env.advance(5000);
    const device = env.devices.find(item => item.get_device_type() === NM.DeviceType.WIFI);
    const go = (state, reason = 0) => { const old = device.state; device.state = state; device.emit('state-changed', state, old, reason); env.advance(1); };
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, NM, go, network: app.services.network };
}

test('a first try that fails right after waking up is not announced when the next one connects', t => {
    const { env, NM, go, network } = waking(t);
    go(50); go(NM.DeviceState.FAILED, 53); go(30); env.advance(3000);
    assert.equal(env.notifications.length, 0); assert.equal(network.error, '');
    go(50); go(NM.DeviceState.ACTIVATED); env.advance(60000);
    assert.equal(env.notifications.length, 0); assert.equal(network.error, '');
});

test('a connection that keeps failing is announced once, within seconds, with the latest reason', t => {
    const { env, NM, go, network } = waking(t);
    go(50); go(NM.DeviceState.FAILED, 53); go(30); env.advance(3000);
    go(70); go(NM.DeviceState.FAILED, 17); go(30); env.advance(8000);
    assert.equal(env.notifications.length, 1); assert.match(network.error, /network address/);
    go(70); go(NM.DeviceState.FAILED, 17); go(30); env.advance(30000);
    assert.equal(env.notifications.length, 1);
});

test('nothing is announced while another try is still running', t => {
    const { env, NM, go, network } = waking(t);
    go(50); go(NM.DeviceState.FAILED, 53); go(30); go(50); env.advance(25000);
    assert.equal(env.notifications.length, 0, 'still connecting'); assert.equal(network.error, '');
    go(NM.DeviceState.ACTIVATED); env.advance(60000);
    assert.equal(env.notifications.length, 0); assert.equal(network.error, '');
    go(70); go(NM.DeviceState.FAILED, 17); go(30); go(50); env.advance(25000);
    go(NM.DeviceState.FAILED, 17); go(30); env.advance(12000);
    assert.equal(env.notifications.length, 1, 'the last try failed too');
});

test('a failure waiting to be announced is dropped when the radio goes off, sleeps or is unplugged', t => {
    for (const state of ['UNAVAILABLE', 'UNMANAGED']) {
        const { env, NM, go, network } = waking(t);
        go(50); go(NM.DeviceState.FAILED, 53); go(NM.DeviceState[state]); env.advance(60000);
        assert.equal(env.notifications.length, 0, state); assert.equal(network.error, '');
    }
});
