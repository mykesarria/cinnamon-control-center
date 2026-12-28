'use strict';
// With two wired adapters the Ethernet tile turned both off but only the first one back on, even when
// the second was the only one in use before.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, states) {
    const env = environment({ wifi: true }), NM = env.context.imports.gi.NM, base = env.devices[0], requests = [];
    const devices = states.map((active, index) => {
        const name = 'eth' + index, device = new base.constructor();
        const profile = Object.assign(new env.GObject(), { get_uuid: () => 'uuid-' + name, get_id: () => name,
            get_connection_type: () => '802-3-ethernet', get_setting_connection: () => ({ timestamp: 1 }) });
        Object.assign(device, { state: active ? 100 : 30, carrier: true, capabilities: 3, get_iface: () => name,
            get_path: () => '/org/test/device/' + name, get_device_type: () => NM.DeviceType.ETHERNET, get_managed: () => true,
            is_software: () => false, get_available_connections: () => [profile],
            get_active_connection: () => device.state === 100 ? { get_uuid: profile.get_uuid, get_id: profile.get_id } : null,
            // As NetworkManager does: the answer comes just before the state changes, one adapter at a time.
            disconnect_async(_cancel, callback) {
                env.context.imports.mainloop.timeout_add(10 + index * 10, () => { callback(device, {}); return false; });
                env.context.imports.mainloop.timeout_add(15 + index * 10, () => { device.state = 30; device.emit('notify'); return false; });
            }, disconnect_finish: () => true });
        return device;
    });
    env.client.get_devices = () => devices;
    env.client.activate_connection_async = (profile, device) => { requests.push(profile.get_id()); device.state = 100; device.emit('notify'); };
    const service = new env.CC.NetworkService(); env.flush();
    t.after(() => service.destroy());
    return { env, service, devices, requests, press() { requests.length = 0; service.toggleWired(); env.advance(60); return [...requests]; } };
}

test('the tile turns back on every adapter it turned off', t => {
    const f = fixture(t, [true, true]);
    assert.deepEqual(f.press(), []);
    assert.deepEqual(f.devices.map(device => device.state), [30, 30]);
    assert.deepEqual(f.press(), ['eth0', 'eth1']);
});

test('only the second adapter was in use: only the second returns', t => {
    const f = fixture(t, [false, true]);
    f.press();
    assert.deepEqual(f.press(), ['eth1']);
});

test('an adapter turned off in the list is also the one that returns', t => {
    const f = fixture(t, [false, true]);
    f.service.activate(f.service.wiredRows[1], () => {}); f.env.advance(60);
    assert.deepEqual(f.press(), ['eth1']);
});

test('turned off one by one in the list: the last one returns', t => {
    const f = fixture(t, [true, true]);
    for (const index of [0, 1]) { f.service.activate(f.service.wiredRows[index], () => {}); f.env.advance(60); }
    assert.deepEqual(f.press(), ['eth1']);
});

test('turned off outside the applet: the one seen in use returns', t => {
    const f = fixture(t, [false, true]);
    f.devices[1].state = 30; f.devices[1].emit('notify');
    assert.deepEqual(f.press(), ['eth1']);
});

test('an adapter whose cable was pulled meanwhile is left out', t => {
    const f = fixture(t, [true, true]);
    f.press(); f.devices[0].carrier = false; f.devices[0].emit('notify');
    assert.deepEqual(f.press(), ['eth1']);
});

test('a choice made in the list replaces what the tile had turned off', t => {
    const f = fixture(t, [true, true]);
    f.press();
    f.service.activate(f.service.wiredRows[0], () => {}); f.env.advance(60);
    f.service.activate(f.service.wiredRows[0], () => {}); f.env.advance(60);
    assert.deepEqual(f.press(), ['eth0']);
});

test('without any history one usable adapter is turned on', t => {
    const f = fixture(t, [false, false]);
    assert.deepEqual(f.press(), ['eth0']);
});
