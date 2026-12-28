'use strict';
// A cable that is a port of a bridge (virtual machines) usually has two saved profiles: the port
// and the old plain one. Turning the cable off and on must return to the one that was in use.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture({ active = null } = {}) {
    const env = environment({ wifi: true }), device = env.devices[0];
    const profile = (id, timestamp, controller = null) => Object.assign(new env.GObject(), {
        get_uuid: () => 'uuid-' + id, get_id: () => id, get_connection_type: () => '802-3-ethernet',
        get_setting_connection: () => ({ timestamp, get_controller: () => controller }) });
    // libnm keeps the timestamp it read when the profile appeared: 0 for one created this session.
    const plain = profile('plain', 500), port = profile('port', 0, 'br0');
    let current = active === 'port' ? port : null;
    device.get_available_connections = () => [plain, port];
    device.get_active_connection = () => current && { get_uuid: current.get_uuid, get_id: current.get_id };
    device.state = current ? 100 : 30;
    const bridge = new env.devices[0].constructor();
    Object.assign(bridge, { state: 100, get_iface: () => 'br0', get_path: () => '/org/test/device/br0',
        get_device_type: () => env.context.imports.gi.NM.DeviceType.BRIDGE, is_software: () => true });
    let devices = [device, env.devices[1]];
    env.client.get_devices = () => devices;
    device.disconnect_async = (_cancel, callback) => { current = null; device.state = 30; device.emit('notify'); callback(device, {}); };
    const requests = [];
    env.client.activate_connection_async = selected => requests.push(selected.get_id());
    return { env, device, bridge, requests, addBridge: () => { devices = [...devices, bridge]; },
        use: which => { current = which === 'plain' ? plain : port; device.state = 100; device.emit('notify'); },
        start: () => { const service = new env.CC.NetworkService(); env.flush(); return service; } };
}

test('turning the cable off and on returns to the profile that was in use, not to an older one', () => {
    const f = fixture({ active: 'port' }), service = f.start();
    service.toggleWired(); f.env.flush();
    assert.equal(service.wiredRows[0].active, false);
    service.toggleWired();
    assert.deepEqual(f.requests, ['port']);
    service.destroy();
});

test('the profile in use is followed when it changes outside the applet', () => {
    const f = fixture({ active: 'port' }), service = f.start();
    f.use('plain'); service.toggleWired(); f.env.flush(); service.toggleWired();
    assert.deepEqual(f.requests, ['plain']);
    service.destroy();
});

test('with a bridge up and waiting for the cable, its port profile is preferred', () => {
    const f = fixture(); f.addBridge();
    const service = f.start(); service.toggleWired();
    assert.deepEqual(f.requests, ['port']);
    service.destroy();
});

test('without a running bridge the last used profile is still preferred', () => {
    const f = fixture(), service = f.start(); service.toggleWired();
    assert.deepEqual(f.requests, ['plain']);
    service.destroy();
});

test('a bridge port that lost its cable says so instead of "Connected"', () => {
    // NetworkManager keeps a port activated without a carrier, so its state alone is not enough.
    const f = fixture({ active: 'port' }), service = f.start();
    const texts = () => [service.wiredRows[0].detail, service.profileRows(service.wiredRows[0]).find(row => row.active).detail];
    assert.deepEqual(texts(), ['Connected', 'port · Connected']);
    f.device.carrier = false; f.device.emit('notify');
    assert.deepEqual(texts(), ['Cable unplugged', 'port · Cable unplugged']);
    assert.equal(service.wiredRows[0].active, true, 'it can still be turned off');
    f.device.carrier = true; f.device.emit('notify');
    assert.deepEqual(texts(), ['Connected', 'port · Connected']);
    service.destroy();
});
