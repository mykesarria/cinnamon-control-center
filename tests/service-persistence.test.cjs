'use strict';
// Service audit (Dec 2026): state kept across Cinnamon restarts and lighter optional tools.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };
const STATE = '/test/config/control-center@cinnamon-dev-state.json';
const state = env => JSON.parse(env.files.get(STATE) || '{}');

function airplaneSetup(t, options = {}, prepare = () => {}) {
    const env = environment({ wifi: true, ...options });
    prepare(env);
    const network = new env.CC.NetworkService(), bluetooth = new env.CC.BluetoothService(); env.flush();
    const airplane = new env.CC.AirplaneService(network, bluetooth); env.flush();
    t.after(() => { airplane.destroy(); bluetooth.destroy(); network.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, airplane, network, bluetooth };
}

test('Airplane mode is saved when turned on and cleared when turned off', t => {
    const { env, airplane } = airplaneSetup(t);
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, true);
    assert.deepEqual(state(env).airplane, { wifi: true, bluetooth: [] });
    assert.doesNotMatch(env.files.get(STATE), /ssid|Home|Office/i, 'no network names are stored');
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false);
    assert.equal(state(env).airplane, undefined);
});

test('Airplane mode left on before a Cinnamon restart is resumed and can be turned off', t => {
    const { env, airplane, network } = airplaneSetup(t, {}, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: true, wifi: true, bluetooth: [] } }));
        env.client.networking_enabled = false; env.client.wireless_enabled = false;
    });
    assert.equal(airplane.active, true, 'the tile does not claim Off while the radios are still off');
    assert.equal(airplane.engaged, true);
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false);
    assert.equal(network.networkingEnabled, true, 'leaving restores networking');
    assert.equal(env.client.wireless_enabled, true, 'and the Wi-Fi radio that was on before');
    assert.equal(state(env).airplane, undefined);
});

test('a saved Airplane mode is discarded when the user already turned networking back on', t => {
    const { env, airplane } = airplaneSetup(t, {}, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: true, wifi: true, bluetooth: [] } }));
    });
    assert.equal(airplane.active, false);
    assert.equal(state(env).airplane, undefined);
});

test('an invalid saved Airplane record is ignored', t => {
    const { env, airplane } = airplaneSetup(t, {}, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: 'yes', wifi: true, bluetooth: ['../../etc'] } }));
        env.client.networking_enabled = false;
    });
    assert.equal(airplane.active, false);
});

test('the power-mode quick toggle remembers the last non-balanced profile across restarts', t => {
    const env = environment({ powerProfiles: true });
    env.files.set(STATE, JSON.stringify({ 'power-mode-last': 'performance' }));
    const service = new env.CC.PowerModeService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); });
    const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call, writes = [];
    bus.call = function (...args) { if (args[3] === 'Set') writes.push(args[4].deep_unpack()[2].deep_unpack()); return call.apply(this, args); };
    assert.equal(service.active, 'balanced');
    service.toggle(); drain(env);
    assert.deepEqual(writes, ['performance']);
    env.powerProfilesProxy.properties.ActiveProfile = 'power-saver';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(state(env)['power-mode-last'], 'power-saver');
});

test('DDC re-reads only brightness on later openings and probes the bus again only on topology changes', t => {
    const env = environment({ ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\n' });
    const service = new env.CC.DdcService(); service.setEnabled(true, {}); env.flush();
    t.after(() => { service.destroy(); env.flush(); });
    const count = word => env.subprocessCalls.filter(argv => argv[0] === 'ddcutil' && argv.includes(word)).length;
    assert.equal(count('detect'), 1); assert.equal(count('getvcp'), 1);
    service.detect(); env.flush();
    assert.equal(count('getvcp'), 1, 'within two minutes nothing is read again');
    env.advance(121000); service.detect(); env.flush();
    assert.equal(count('detect'), 1, 'the I2C buses are not probed again');
    assert.equal(count('getvcp'), 2, 'brightness changed on the monitor is still picked up');
    service.detect(true); env.flush();
    assert.equal(count('detect'), 2, 'the manual refresh still rediscovers monitors');
});

test('DDC without any DDC/CI monitor does not probe the I2C buses on every opening', t => {
    const env = environment({ ddc: true, ddcDetectOutput: '' });
    const service = new env.CC.DdcService(); service.setEnabled(true, {}); env.flush();
    t.after(() => { service.destroy(); env.flush(); });
    const detects = () => env.subprocessCalls.filter(argv => argv[0] === 'ddcutil' && argv.includes('detect')).length;
    env.advance(121000); service.detect(); env.flush();
    env.advance(121000); service.detect(); env.flush();
    assert.equal(detects(), 1);
});

test('CUPS events are throttled and ignored while no instance shows printers', t => {
    const env = environment({ cups: true });
    const service = new env.CC.PrintersService('/test/applet'); env.flush();
    t.after(() => { service.destroy(); env.flush(); });
    const notifier = [...env.subscriptions.values()].find(fn => fn.iface === 'org.cups.cupsd.Notifier');
    assert.ok(notifier, 'subscribed to CUPS notifications');
    const helpers = () => env.subprocessCalls.filter(argv => argv.some(arg => String(arg).includes('printer-status'))).length;
    const owner = {};
    service.setEnabled(true, owner);
    notifier(); env.advance(400); env.flush();
    assert.equal(helpers(), 1);
    const start = env.now();
    for (let i = 0; i < 5; i++) { notifier(); env.advance(300); }
    assert.equal(helpers(), 1, 'a burst of job events within two seconds waits');
    env.flush();
    assert.equal(helpers(), 2, 'then the queue is read once');
    assert.ok(env.now() - start >= 1500);
    const before = helpers();
    service.setEnabled(false, owner);
    notifier(); env.advance(3000); env.flush();
    assert.equal(helpers(), before, 'hidden module: no helper process');
});

test('a saved Airplane mode that still holds Bluetooth off survives a restart with the network back on', t => {
    const { env, airplane, bluetooth } = airplaneSetup(t, { bluetooth: true }, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: true, wifi: true, bluetooth: [env.adapter.path] } }));
        env.adapter.properties.Powered = false; env.bluemanProxy.state = false;
    });
    assert.equal(airplane.active, true); assert.equal(airplane.status, 'Bluetooth off');
    assert.equal(airplane.holdsWifi, false);
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false); assert.equal(bluetooth.powered, true, 'leaving the mode turns Bluetooth back on');
    assert.equal(state(env).airplane, undefined);
});

test('a saved Bluetooth hold ends by itself when Bluetooth is already on after the restart', t => {
    const { env, airplane } = airplaneSetup(t, { bluetooth: true }, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: true, wifi: true, bluetooth: [env.adapter.path] } }));
    });
    assert.equal(airplane.active, false); assert.equal(state(env).airplane, undefined);
});

test('a mode saved by a version that turned networking off brings networking back and keeps the radios off', t => {
    const { env, airplane, network } = airplaneSetup(t, {}, env => {
        env.files.set(STATE, JSON.stringify({ airplane: { networking: true, wifi: true, bluetooth: [] } }));
        env.client.networking_enabled = false; env.client.wireless_enabled = false;
    });
    drain(env); env.flush();
    assert.equal(network.networkingEnabled, true, 'the cable is no longer part of the mode');
    assert.equal(env.client.wireless_enabled, false);
    assert.equal(airplane.active, true); assert.equal(airplane.engaged, true);
    assert.deepEqual(state(env).airplane, { wifi: true, bluetooth: [] }, 'the record is rewritten in the new form');
    airplane.toggle(); drain(env); env.flush();
    assert.equal(airplane.active, false); assert.equal(env.client.wireless_enabled, true);
});
