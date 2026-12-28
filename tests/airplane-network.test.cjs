'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function setup(t) {
    const env = environment({ wifi: true });
    const network = new env.CC.NetworkService(), bluetooth = new env.CC.BluetoothService(); env.flush();
    const airplane = new env.CC.AirplaneService(network, bluetooth);
    t.after(() => { airplane.destroy(); bluetooth.destroy(); network.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, airplane, network };
}

function vpn(env) {
    const profile = { get_uuid: () => 'manual-vpn', get_id: () => 'Work VPN', get_connection_type: () => 'vpn' };
    const active = new env.GObject(); active.state = 2;
    Object.assign(active, { get_uuid: profile.get_uuid, get_id: profile.get_id, get_connection: () => profile,
        get_devices: () => [], get_vpn: () => true, get_state: () => active.state });
    const get = env.client.get_active_connections.bind(env.client);
    env.client.get_active_connections = () => [...get(), ...(active.state === 2 ? [active] : [])];
    env.client.get_connections = () => [profile];
    const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call;
    bus.call = function (...args) {
        if (args[3] === 'Enable' && !args[4].deep_unpack()[0]) active.state = 4;
        return call.apply(this, args);
    };
    const activate = env.client.activate_connection_async;
    env.client.activate_connection_async = function (selected, ...args) {
        if (selected === profile) active.state = 2;
        return activate.call(this, selected, ...args);
    };
    return { active, profile };
}

test('unplugging the saved adapter never restores its profile on a replacement interface', t => {
    const { env, airplane } = setup(t), device = env.devices[0];
    airplane.toggle(); env.flush(); env.devices.splice(0, 1);
    const replacement = new device.constructor(); replacement.get_path = () => '/test/replacement'; replacement.state = 20;
    env.devices.push(replacement); env.client.emit('device-removed'); env.flush();
    airplane.toggle(); env.flush();
    assert.equal(env.calls.some(call => call.method === 'client.activate_connection_async'), false);
    assert.equal(airplane.error, '');
});

test('entering flight mode while networking was already off does not turn it on during full restoration', t => {
    const { env, airplane, network } = setup(t);
    network.setNetworkingEnabled(false); env.flush();
    airplane.toggle(); env.flush(); airplane.toggle(); env.flush();
    assert.equal(env.client.networking_enabled, false);
    assert.equal(env.calls.some(call => call.method === 'Enable' && call.params.deep_unpack()[0] === true), false);
});

test('a removed airplane controller ignores late commands', t => {
    const { env, airplane } = setup(t);
    airplane.toggle(); env.flush(); airplane.destroy(); const calls = env.calls.length;
    assert.doesNotThrow(() => airplane.toggle()); assert.equal(airplane.enableWifi(), false);
    assert.equal(env.calls.length, calls);
});

test('full flight-mode exit leaves airplane mode when radios are restored even if a stale connection fails', t => {
    const { env, airplane, network } = setup(t);
    airplane.toggle(); env.flush();
    assert.equal(airplane.engaged, true);
    const original = env.client.activate_connection_async;
    env.client.activate_connection_async = (_profile, _device, _path, _cancel, callback) => {
        const error = new Error(); error.code = 2; error.name = 'UnknownConnection';
        env.queue.push(() => callback(env.client, { error }));
    };
    env.client.activate_connection_finish = res => { if (res?.error) throw res.error; return original.call(env.client, res); };
    airplane.toggle(); env.flush();
    assert.equal(airplane.active, false);
    assert.equal(airplane.status, 'Off');
    assert.equal(airplane.error, '');
    assert.equal(network.networkingEnabled, true);
    assert.equal(network.wifiEnabled, true);
    assert.equal(network.recoveryPending, false);
});

test('hardware-blocked Wi-Fi skips Wi-Fi reactivation without timing out on full exit', t => {
    const { env, airplane, network } = setup(t);
    const wifi = env.devices[1]; wifi.state = 100;
    airplane.toggle(); env.flush();
    env.client.wireless_hardware_enabled = false;
    env.client.emit('notify'); env.flush();
    const before = env.now();
    airplane.toggle(); env.flush();
    assert.ok(env.now() - before < 1000);
    assert.equal(airplane.active, false);
    assert.equal(airplane.status, 'Off');
    assert.equal(airplane.error, '');
    assert.equal(network.networkingEnabled, true);
});


test('Airplane mode turns off only the radios: networking, Ethernet and a VPN on the cable stay up', t => {
    const { env, airplane, network } = setup(t);
    const ethernet = env.devices[0]; ethernet.state = 100;
    const { active } = vpn(env); env.client.emit('notify'); env.flush();
    const before = env.calls.length;
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.engaged, true); assert.equal(airplane.status, 'On');
    assert.equal(env.client.wireless_enabled, false);
    assert.equal(env.client.networking_enabled, true, 'a cable emits nothing: networking stays on');
    assert.equal(ethernet.state, 100); assert.equal(active.state, 2, 'the VPN over the cable is untouched');
    assert.equal(env.calls.slice(before).some(call => call.method === 'Enable'), false);
    assert.equal(env.calls.slice(before).some(call => /Autoconnect/.test(JSON.stringify(call.params?.deep_unpack?.() ?? ''))), false,
        'no runtime autoconnect guard is needed any more');
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false); assert.equal(env.client.wireless_enabled, true);
    assert.equal(ethernet.state, 100); assert.equal(network.recoveryPending, false);
});

test('a Wi-Fi radio that was off before the mode stays off when leaving it', t => {
    const { env, airplane } = setup(t);
    env.client.wireless_enabled = false; env.client.emit('notify'); env.flush();
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.engaged, true);
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false); assert.equal(env.client.wireless_enabled, false);
});
