'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const battery = '/org/freedesktop/UPower/devices/battery_test';
const batteryDevice = (path = battery, extra = {}) => ({ path, IsPresent: true, PowerSupply: true, Type: 2,
    Percentage: 80, State: 5, BatteryLevel: 1, ChargeThresholdSupported: true,
    ChargeThresholdSettingsSupported: 3, ChargeThresholdEnabled: false, ChargeEndThreshold: 80, ...extra });
const variant = (env, value) => new env.context.imports.gi.GLib.Variant('', value);

function fixture(t, options = {}) {
    const env = environment(options), power = new env.CC.PowerService(); env.flush();
    t.after(() => { power.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, power };
}

test('screen writes target the discovered daemon and an obsolete gesture cannot wake a replacement', t => {
    const { env, power } = fixture(t, { brightness: true });
    const target = power.brightnessTarget;
    power.setBrightness(.7, target); env.flush();
    assert.equal(env.calls.find(c => c.method === 'SetPercentage').destination, ':test');
    env.screenProxy.g_name_owner = ':replacement';
    const before = env.calls.length;
    power.setBrightness(.2, target); power.stepBrightness(true, target); env.flush();
    assert.equal(env.calls.length, before, 'the old visible control cannot operate another daemon');
});

test('losing the screen daemon cancels pending writes and ignores their late failures', t => {
    const { env, power } = fixture(t, { brightness: true }), bus = env.context.imports.gi.Gio.DBus.session;
    const original = bus.call; let request;
    bus.call = function (...args) { if (args[3] === 'SetPercentage') { request = args; return; } return original.apply(this, args); };
    power.setBrightness(.8); env.flush();
    env.screenProxy.g_name_owner = ':replacement'; env.screenProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(request[8].cancelled, true);
    request[9](bus, { error: Object.assign(new Error(), { name: 'PermissionDenied' }) }); env.flush();
    assert.equal(power.error, ''); assert.equal(power.brightness, .6);
});

test('a debounced brightness request is not replayed on a new owner before its notification is delivered', t => {
    const { env, power } = fixture(t, { brightness: true });
    power.setBrightness(.8);
    env.screenProxy.g_name_owner = ':replacement'; env.advance(100);
    assert.equal(env.calls.some(c => c.method === 'SetPercentage'), false);
    env.screenProxy.emit('notify::g-name-owner'); env.flush();
    power.setBrightness(.7, power.brightnessTarget); env.flush();
    const request = env.calls.find(c => c.method === 'SetPercentage');
    assert.equal(request.destination, ':replacement'); assert.equal(power.brightness, .7);
});

test('keyboard device replacement cancels old reads and refuses its old brightness target', t => {
    const a = '/org/freedesktop/UPower/KbdBacklight/internal', b = '/org/freedesktop/UPower/KbdBacklight/usb';
    const { env, power } = fixture(t, { keyboardBrightness: true, keyboardBacklights: [
        { path: a, maximum: 255, value: 50 }, { path: b, maximum: 255, value: 90 }] });
    const keyboard = power.keyboard, target = keyboard.brightnessTarget, bus = env.context.imports.gi.Gio.DBus.system;
    const original = bus.call; let request;
    bus.call = function (...args) { if (args[1] === a && args[3] === 'GetBrightness') { request = args; return; } return original.apply(this, args); };
    keyboard.readBrightness(); env.flush(); keyboard.selectDevice(b); env.flush();
    assert.equal(request[8].cancelled, true); assert.equal(keyboard.level, 90);
    const before = env.calls.length;
    keyboard.setBrightness(.8, target); keyboard.setLevel(0, target); keyboard.toggle(target); env.flush();
    assert.equal(env.calls.length, before);
    request[9](bus, variant(env, [1])); env.flush(); assert.equal(keyboard.level, 90);
});

test('UPower replacement does not restore a level remembered for the previous owner at the same path', t => {
    const path = '/org/freedesktop/UPower/KbdBacklight/internal';
    const { env, power } = fixture(t, { keyboardBrightness: true,
        keyboardBacklights: [{ path, maximum: 255, value: 200 }] });
    const keyboard = power.keyboard;
    env.keyboardStates.get(path).value = 0;
    env.upowerProxy.g_name_owner = ':replacement';
    env.keyboardProxies.get(path).g_name_owner = ':replacement';
    env.upowerProxy.emit('notify::g-name-owner'); env.flush();
    keyboard.toggle(keyboard.brightnessTarget); env.flush();
    assert.equal(keyboard.level, 1, 'a newly announced endpoint starts at its first supported level');
});

test('keyboard removal immediately invalidates its target and pending gesture before discovery completes', t => {
    const path = '/org/freedesktop/UPower/KbdBacklight/internal';
    const { env, power } = fixture(t, { keyboardBrightness: true,
        keyboardBacklights: [{ path, maximum: 255, value: 200 }] });
    const keyboard = power.keyboard, target = keyboard.brightnessTarget;
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let discovery;
    bus.call = function (...args) {
        if (args[3] === 'EnumerateKbdBacklights') { discovery = args; return; }
        return original.apply(this, args);
    };
    keyboard.setBrightness(.9, target);
    env.upowerProxy.emit('g-signal', ':test', 'DeviceRemoved', variant(env, [path]));
    assert.equal(keyboard.brightnessAvailable, false);
    assert.equal(keyboard.devices.some(device => device.path === path), false);
    keyboard.setLevel(255, target); env.advance(100);
    assert.equal(env.calls.some(c => c.method === 'SetBrightness'), false);
    env.keyboardStates.get(path).value = 0;
    env.keyboardProxies.set(path, new env.Proxy({}, path));
    original.apply(bus, discovery); env.flush();
    assert.notEqual(keyboard.brightnessTarget, target);
    keyboard.toggle(keyboard.brightnessTarget); env.flush(); assert.equal(keyboard.level, 1);
});

test('removing an unrelated keyboard preserves the selected device and its remembered brightness', t => {
    const a = '/org/freedesktop/UPower/KbdBacklight/internal', b = '/org/freedesktop/UPower/KbdBacklight/usb';
    const { env, power } = fixture(t, { keyboardBrightness: true,
        keyboardBacklights: [{ path: a, maximum: 255, value: 200 }, { path: b, maximum: 2, value: 1 }] });
    const keyboard = power.keyboard, target = keyboard.brightnessTarget;
    keyboard.toggle(target); env.flush(); assert.equal(keyboard.level, 0);
    env.keyboardStates.delete(b);
    env.upowerProxy.emit('g-signal', ':test', 'DeviceRemoved', variant(env, [b])); env.flush();
    assert.equal(keyboard.brightnessTarget, target);
    keyboard.toggle(target); env.flush(); assert.equal(keyboard.level, 200);
});

test('UPower keyboard backlights support the advertised positive int32 range', t => {
    for (const maximum of [65536, 2147483647]) {
        const { env, power } = fixture(t, { keyboardBrightness: true, keyboardMaximum: maximum });
        const keyboard = power.keyboard;
        assert.equal(keyboard.brightnessAvailable, true); assert.equal(keyboard.maxLevel, maximum);
        assert.equal(keyboard.levels.length, 0, 'large ranges never allocate a level list');
        keyboard.setLevel(maximum); env.flush();
        assert.equal(keyboard.level, maximum);
        const write = env.calls.find(c => c.method === 'SetBrightness');
        assert.equal(write.params.signature, '(i)'); assert.equal(write.params.deep_unpack()[0], maximum);
    }
});

test('invalid battery percentages remain unavailable instead of becoming an invented zero or full level', t => {
    const { env, power } = fixture(t, { battery: true });
    for (const value of [undefined, null, NaN, Infinity, -1, 101, '42']) {
        env.batteryProxy.properties.Percentage = value;
        assert.equal(power.batteryPercentAvailable, false, String(value));
        assert.match(power.batterySummary, /Battery level unavailable/);
        assert.equal(power.icon, 'battery-missing-symbolic');
    }
    for (const value of [0, 99, 100]) {
        env.batteryProxy.properties.Percentage = value;
        assert.equal(power.batteryPercentAvailable, true); assert.match(power.batterySummary, new RegExp('^' + value + '%'));
    }
});

test('removing a battery cancels charge-limit work without releasing an operation on another battery', t => {
    const other = '/org/freedesktop/UPower/devices/battery_other';
    const { env, power } = fixture(t, { powerDevices: [batteryDevice(), batteryDevice(other)] });
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call, requests = [];
    bus.call = function (...args) { if (args[3] === 'EnableChargeThreshold') { requests.push(args); return; } return original.apply(this, args); };
    power.setChargeLimit(battery, true); env.flush(); assert.equal(power.busy, true);
    env.upowerProxy.emit('g-signal', ':test', 'DeviceRemoved', variant(env, [battery])); env.flush();
    assert.equal(power.busy, false); assert.equal(requests[0][8].cancelled, true);
    power.setChargeLimit(other, true); env.flush(); assert.equal(power.busy, true);
    requests[0][9](bus, { error: Object.assign(new Error(), { name: 'PermissionDenied' }) }); env.flush();
    assert.equal(power.busy, true); assert.equal(power.error, '');
    original.apply(bus, requests[1]); env.flush();
    assert.equal(power.busy, false); assert.equal(power.batteryRows.find(r => r.key === other).limited, true);
});

test('a charge-limit setting alone never claims that a lower battery has reached its limit', t => {
    const { env, power } = fixture(t, { battery: true, powerDevices: [batteryDevice(battery, { Percentage: 50, ChargeThresholdEnabled: true })] });
    Object.assign(env.batteryProxy.properties, { Percentage: 50, State: 5 });
    assert.doesNotMatch(power.batterySummary, /charge limit reached/);
    assert.match(power.batterySummary, /Not charging/);
    assert.doesNotMatch(power.batteryRows.find(r => r.key === battery).detail, /charge limit reached/);
    env.powerDeviceProxies.get(battery).properties.Percentage = 80;
    assert.match(power.batteryRows.find(r => r.key === battery).detail, /charge limit reached/);
});

test('aggregate charge-limit status requires every present system battery to have reached its own announced threshold', t => {
    const other = '/org/freedesktop/UPower/devices/battery_other';
    const { env, power } = fixture(t, { battery: true, powerDevices: [
        batteryDevice(battery, { ChargeThresholdEnabled: true }),
        batteryDevice(other, { Percentage: 70, ChargeEndThreshold: 90, ChargeThresholdEnabled: true })] });
    Object.assign(env.batteryProxy.properties, { State: 5, Percentage: 75 });
    assert.doesNotMatch(power.batterySummary, /charge limit reached/);
    env.powerDeviceProxies.get(other).properties.Percentage = 90;
    assert.match(power.batterySummary, /charge limit reached/);
    env.powerDeviceProxies.get(other).properties.ChargeEndThreshold = 4294967295;
    assert.doesNotMatch(power.batterySummary, /charge limit reached/, 'firmware-selected thresholds are not invented');
});

test('AC line-power supply does not block chargeLimited and unrelated percentage ticks do not fail setChargeLimit', t => {
    const ac = '/org/freedesktop/UPower/devices/line_power_AC';
    const { env, power } = fixture(t, { battery: true, powerDevices: [
        { path: ac, IsPresent: true, PowerSupply: true, Type: 1, State: 0 },
        batteryDevice(battery, { ChargeThresholdEnabled: true })] });
    Object.assign(env.batteryProxy.properties, { State: 5, Percentage: 80 });
    assert.match(power.batterySummary, /charge limit reached/);
    env.powerDeviceProxies.get(battery).properties.ChargeThresholdEnabled = false;
    env.powerDeviceProxies.get(battery).emit('g-properties-changed', variant(env, { ChargeThresholdEnabled: false }), []);
    env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call;
    let releaseGet;
    bus.call = function (...args) {
        if (args[3] === 'Get' && args[4].deep_unpack()[1] === 'ChargeThresholdEnabled') {
            releaseGet = () => original.apply(this, args); return;
        }
        return original.apply(this, args);
    };
    power.setChargeLimit(battery, true); env.flush();
    const devProxy = env.powerDeviceProxies.get(battery);
    devProxy.properties.Percentage = 81;
    devProxy.emit('g-properties-changed', variant(env, { Percentage: 81 }), []);
    releaseGet(); env.flush();
    assert.equal(power.error, '');
    assert.equal(power.batteryRows.find(r => r.key === battery).limited, true);
});
