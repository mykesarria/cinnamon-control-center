'use strict';
// cinnamon-settings-daemon rounds down when it reads the hardware back: after "set 43%" it reports 42%.
// Measured on a 96000-step panel, 80 of 100 values come back one lower, so the slider moved by itself.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function setup(t) {
    const env = environment({ brightness: true }), app = env.applet(), power = app.services.power;
    const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call, { Variant } = env.context.imports.gi.GLib;
    let raw = 1920 + 28224, refuse = false; // 30%
    const percent = () => Math.floor((raw - 1920) * 100 / 94080 + 1e-9);
    bus.call = function (...args) {
        if (args[2] !== 'org.cinnamon.SettingsDaemon.Power.Screen') return call.apply(this, args);
        let reply = percent();
        if (refuse && args[3] === 'SetPercentage') { args[9](bus, { error: new Error('refused') }); return; }
        if (args[3] === 'SetPercentage') { reply = args[4].deep_unpack()[0]; raw = 1920 + Math.floor(94080 * reply / 100 - (reply % 5 ? .5 : 0)); }
        args[9](bus, { value: new Variant('(u)', [reply]) });
    };
    const finish = bus.call_finish;
    bus.call_finish = result => result?.value && !result.error ? result.value : finish.call(bus, result);
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    env.flush();
    return { env, power, refuse(value) { refuse = value; }, outside(value) { raw = 1920 + 940.8 * value; power.readBrightness(); env.flush(); } };
}

test('the chosen brightness stays on the slider although the daemon reads one less', t => {
    const { env, power } = setup(t);
    for (const value of [43, 6, 99, 50]) {
        power.setBrightness(value / 100); env.flush();
        assert.equal(Math.round(power.brightness * 100), value);
        power.readBrightness(true); env.flush(); // reopening the popup
        assert.equal(Math.round(power.brightness * 100), value);
    }
});

test('a change made elsewhere still shows exactly what the daemon reports', t => {
    const { env, power, outside } = setup(t);
    power.setBrightness(.43); env.flush();
    outside(60); assert.equal(Math.round(power.brightness * 100), 60);
    outside(42); assert.equal(Math.round(power.brightness * 100), 42, 'the former choice no longer applies');
});

test('a refused change leaves the slider exactly where it was', t => {
    const { env, power, refuse } = setup(t);
    power.setBrightness(.69); env.flush();
    refuse(true); power.setBrightness(.9); env.flush();
    assert.ok(power.error);
    assert.equal(Math.round(power.brightness * 100), 69);
});
