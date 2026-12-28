'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };
const detected = serial => 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: TEST:Monitor:' + serial + '\n';

function ddcEnvironment(options = {}) {
    const env = environment({ ddc: true, ddcDetectOutput: detected('first'), ...options });
    const state = { output: detected('first'), holdReads: false, holdWrites: false, failWrites: false,
        reads: [], writes: [] };
    const prototype = env.context.imports.gi.Gio.Subprocess.prototype;
    const finish = prototype.communicate_utf8_finish, communicate = prototype.communicate_utf8_async;
    prototype.communicate_utf8_finish = function (...args) {
        if (this.argv.includes('detect')) return [true, state.output, ''];
        return finish.apply(this, args);
    };
    prototype.communicate_utf8_async = function (stdin, cancel, callback) {
        if (this.argv.includes('setvcp')) {
            this.success = !state.failWrites;
            if (state.holdWrites) { state.writes.push(() => callback(this, {})); return; }
        }
        if (this.argv.includes('getvcp') && state.holdReads) { state.reads.push(() => callback(this, {})); return; }
        return communicate.call(this, stdin, cancel, callback);
    };
    return { env, state };
}

function fixture(t) {
    const { env, state } = ddcEnvironment();
    const service = new env.CC.DdcService(); service.setEnabled(true, service); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, service, state };
}
const writes = env => env.subprocessCalls.filter(argv => argv.includes('setvcp'));
const topologyChanged = env => env.context.imports.ui.main.layoutManager.emit('monitors-changed');

test('DDC accepts the advertised minimum zero without substituting a higher brightness', t => {
    const { env, service } = fixture(t);
    service.setBrightness(7, 0); env.flush();
    assert.equal(writes(env).length, 1);
    assert.equal(writes(env)[0].at(-1), '0');
    assert.equal(service.displays[0].value, 0);
});

test('DDC clears an earlier write error after a successful retry', t => {
    const { env, service, state } = fixture(t);
    state.failWrites = true; service.setBrightness(7, .3); env.flush(); assert.ok(service.error);
    state.failWrites = false; service.setBrightness(7, .7); env.flush();
    assert.equal(service.error, ''); assert.equal(service.displays[0].value, 70);
});

test('ordinary rediscovery preserves a confirmed target but another serial on the same bus does not inherit it', t => {
    const { env, service, state } = fixture(t), original = service.displays[0];
    service.detect(true); env.flush();
    assert.equal(service.displays[0], original, 'unchanged hardware should not cancel normal gestures');
    state.output = detected('replacement'); state.holdReads = true;
    service.detect(true); drain(env);
    assert.notEqual(service.displays[0], original);
    assert.equal(service.displays[0].ready, false, 'another same-model monitor needs its own capability read');
    state.reads.shift()(); env.flush(); assert.equal(service.displays[0].ready, true);
});

test('a stale DDC control cannot write to a replacement monitor at the same bus', t => {
    const { env, service, state } = fixture(t), original = service.displays[0];
    state.output = detected('replacement'); service.detect(true); env.flush();
    service.setBrightness(7, .9, original); env.flush(); assert.equal(writes(env).length, 0);
    service.setBrightness(7, .4, service.displays[0]); env.flush();
    assert.equal(writes(env).length, 1); assert.equal(writes(env)[0].at(-1), '40');
});

test('topology invalidation discards queued gestures before rediscovering a reused bus', t => {
    const { env, service, state } = fixture(t), original = service.displays[0];
    service.setBrightness(7, .8, original); state.output = detected('replacement');
    topologyChanged(env); env.flush();
    assert.equal(writes(env).length, 0, 'a pending value for the old display is never replayed');
    assert.notEqual(service.displays[0], original); assert.equal(service.displays[0].ready, true);
    assert.equal(service.listRefresh.phase, 'done');
});

test('topology invalidation during a write drops its queued successor and rediscoveries once after completion', t => {
    const { env, service, state } = fixture(t), original = service.displays[0];
    state.holdWrites = true; service.setBrightness(7, .2, original); env.advance(400);
    assert.equal(state.writes.length, 1); service.setBrightness(7, .9, original);
    state.output = detected('replacement'); topologyChanged(env);
    state.writes.shift()(); env.flush();
    assert.equal(writes(env).length, 1, 'the request already dispatched cannot be undone, but its successor is discarded');
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 2);
    assert.equal(service.displays[0].ready, true); assert.notEqual(service.displays[0], original);
    assert.equal(service.scanning, false); assert.equal(service.listRefresh.phase, 'done');
});

test('late capability reads from the previous topology cannot restore a stale monitor', t => {
    const { env, service, state } = fixture(t);
    state.holdReads = true; service.detect(true); drain(env); const oldRead = state.reads.shift();
    state.output = detected('replacement'); topologyChanged(env);
    oldRead(); env.advance(1);
    assert.equal(state.reads.length, 1, 'one event-driven discovery follows the invalidated read');
    assert.equal(service.displays[0].ready, false);
    state.reads.shift()(); env.flush();
    assert.equal(service.displays[0].ready, true); assert.equal(service.scanning, false);
});

test('duplicate topology notifications trigger one rediscovery', t => {
    const { env, service } = fixture(t);
    topologyChanged(env); topologyChanged(env); topologyChanged(env); env.flush();
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 2, 'one initial discovery plus one coalesced topology update');
    assert.equal(service.scanning, false); assert.equal(service.displays[0].ready, true);
    assert.equal(writes(env).length, 0);
});

test('hidden brightness controls invalidate stale targets without scanning until an instance is enabled', t => {
    const { env, state } = ddcEnvironment({ brightness: true });
    const first = env.applet(1), second = env.applet(2), service = first.services.ddc;
    t.after(() => {
        first.on_applet_removed_from_panel(); second.on_applet_removed_from_panel(); env.flush();
        assert.equal(env.timers.size, 0);
    });
    assert.equal(second.services.ddc, service);
    const original = service.displays[0];
    const discoveryCount = () => env.subprocessCalls.filter(argv => argv.includes('detect')).length;
    assert.equal(discoveryCount(), 1);

    first.menu.open(); env.flush();
    first.view.brightness.selector.emit('clicked');
    assert.equal(first.view.levelsPage, 'brightness');
    state.holdReads = true;
    topologyChanged(env); env.advance(100);
    first.preferences.set('show-displays', false);
    assert.equal(service.scanning, true, 'the other instance keeps discovering');
    assert.equal(first.view.levelsPage, '', 'this instance exits the hidden brightness page immediately');
    state.holdReads = false; state.reads.shift()(); env.flush();
    assert.equal(discoveryCount(), 2, 'one visible instance still receives updates');

    const previous = service.displays[0];
    service.setBrightness(7, .8, previous);
    second.preferences.set('show-displays', false);
    state.output = detected('replacement');
    topologyChanged(env); env.flush();
    assert.equal(discoveryCount(), 2);
    assert.equal(service.displays.length, 0);
    assert.equal(service.scanning, false);
    assert.equal(writes(env).length, 0);

    first.preferences.set('show-displays', true); env.flush();
    assert.equal(discoveryCount(), 3);
    assert.equal(service.displays[0].identity, 'TEST:Monitor:replacement');
    assert.equal(service.displays[0].ready, true);
    service.setBrightness(7, .8, original); service.setBrightness(7, .8, previous); env.flush();
    assert.equal(writes(env).length, 0);
    service.setBrightness(7, .4, service.displays[0]); env.flush();
    assert.equal(writes(env).length, 1);
    assert.equal(writes(env)[0].at(-1), '40');
});

test('hiding the last control settles an invalidated refresh and still allows an explicit monitor refresh', t => {
    const { env, state } = ddcEnvironment();
    const app = env.applet(), service = app.services.ddc;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });

    state.holdReads = true; service.detect(true); drain(env);
    state.output = detected('replacement'); topologyChanged(env);
    state.reads.shift()();
    app.preferences.set('show-displays', false); env.flush();
    assert.equal(service.listRefresh.phase, 'idle');
    assert.equal(service.displays.length, 0);
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 2);

    state.holdReads = false; app.menu.open(); app.view.show('displays'); env.flush();
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 2);
    app.view.displayRefreshButton.actor.emit('clicked'); env.flush();
    assert.equal(service.listRefresh.phase, 'done');
    assert.equal(service.displays[0].identity, 'TEST:Monitor:replacement');
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 3);
});

test('removing a failed DDC target does not leave its old write error on an empty page', t => {
    const { env, service, state } = fixture(t);
    state.failWrites = true; service.setBrightness(7, .3); env.flush(); assert.ok(service.error);
    state.output = ''; topologyChanged(env); env.flush();
    assert.equal(service.displays.length, 0); assert.equal(service.error, '');
    assert.equal(service.listRefresh.phase, 'done');
});

test('display state reads never apply projection commands and reject a stale owner response', t => {
    const env = environment({ displays: true }), service = new env.CC.DisplaysService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call, replies = [];
    bus.call = function (...args) {
        if (args[3] === 'GetCurrentState') { replies.push(() => args[9](bus, new env.context.imports.gi.GLib.Variant('()', env.displayData.state))); return; }
        return call.apply(this, args);
    };
    service.refresh(true); env.displayProxy.g_name_owner = null; env.displayProxy.emit('notify::g-name-owner');
    replies.shift()(); env.flush();
    assert.equal(service.ready, false); assert.equal(service.monitors.length, 0);
    assert.equal(service.listRefresh.phase, 'error'); assert.deepEqual(env.displaySwitches, []);
});

test('a DDC/CI monitor takes the name Cinnamon shows for it, matched by EDID vendor, product and serial', () => {
    const output = 'Display 1\n   I2C bus:  /dev/i2c-7\n   DRM connector:    card0-HDMI-A-1\n   Monitor:   Test:Monitor:external\n' +
        '\nDisplay 2\n   I2C bus:  /dev/i2c-8\n   Monitor:   DEL:U2415:UNKNOWN\n';
    const { env } = ddcEnvironment({ brightness: true, displays: true, ddcDetectOutput: output });
    const prototype = env.context.imports.gi.Gio.Subprocess.prototype, finish = prototype.communicate_utf8_finish;
    prototype.communicate_utf8_finish = function (...args) {
        if (this.argv.includes('detect')) return [true, output, ''];
        return finish.apply(this, args);
    };
    const app = env.applet(); app.menu.open(); env.flush();
    const { displays, ddc } = app.services;
    app.view.show('displays'); ddc.detect(true); env.flush(); drain(env); env.flush();
    assert.equal(ddc.displays.length, 2);
    assert.equal(displays.monitors.find(m => m.connector === 'HDMI-1').identity, 'Test:Monitor:external');
    assert.equal(displays.nameFor(ddc.displays[0].identity), 'External monitor');
    assert.equal(displays.nameFor(ddc.displays[1].identity), '', 'no Muffin monitor with that EDID');
    app.view.refresh(); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify([...app.view.monitorLevels.values()].map(control => control.titleText))),
        ['External monitor', 'U2415'], 'unknown monitors keep the ddcutil model name');
    app.view.show('home'); env.flush();
    assert.equal(app.view.brightness.caption, 'Monitors', 'short enough for the narrow level column');
    app.on_applet_removed_from_panel(); env.flush();
});

test('ddcutil detect output variants: invalid and phantom displays, USB transport, repeated buses and odd names', () => {
    const { CC } = environment();
    const output = [
        'Invalid display', '   I2C bus:  /dev/i2c-12', '   DRM connector:    card0-eDP-1', '   Monitor:          BOE::', '',
        'Display 1', '   I2C bus:  /dev/i2c-4', '   DRM connector:    card0-HDMI-A-1', '   Monitor:          LEN:T23i-30:SERIAL01', '',
        'Phantom display', '   I2C bus:  /dev/i2c-5', '   Monitor:          LEN:T23i-30:SERIAL01', '',
        'Display 2', '   USB bus:  /dev/usb/hiddev0', '   Monitor:          APP:Studio Display:1', '',
        'Display 3', '   I2C bus:  /dev/i2c-4', '   Monitor:          DUP:Repeat:0', '',
        'Display 4', '   I2C bus:  /dev/i2c-9', '   Monitor:          ‮ACR::', ''].join('\n');
    const displays = CC.parseDdcDisplays(output);
    assert.deepEqual(JSON.parse(JSON.stringify(displays.map(d => [d.bus, d.name, d.identity]))), [
        [4, 'T23i-30', 'LEN:T23i-30:SERIAL01'],
        [9, displays[1].name, '‮ACR::']]);
    assert.equal(/‮/.test(displays[1].name), false, 'control characters never reach a label');
    assert.deepEqual(JSON.parse(JSON.stringify(CC.parseDdcBrightness('VCP 10 C 10 100'))), { value: 10, maximum: 100 });
    for (const bad of ['VCP 10 C 120 100', 'VCP 10 C 5 0', 'VCP 10 ERR', 'VCP 12 C 10 100', ''])
        assert.equal(CC.parseDdcBrightness(bad), null, bad);
});

// A monitor just plugged in, or waking up with the PC, is seen by its name before it answers brightness requests.
const block = (head, connector, monitor) => [head, '   I2C bus:  /dev/i2c-7', '   DRM connector:    card1-' + connector, '   Monitor:          ' + monitor, ''].join('\n');
const silent = block('Invalid display', 'HDMI-A-1', 'LEN:T23i-30:SERIAL01'), answering = block('Display 1', 'HDMI-A-1', 'LEN:T23i-30:SERIAL01');
const panel = block('Invalid display', 'eDP-1', 'BOE::');
const count = (env, word) => env.subprocessCalls.filter(argv => argv.includes(word)).length;

test('a monitor that was still waking up gets its brightness control at a later opening', t => {
    const { env, service, state } = fixture(t);
    state.output = panel + silent; topologyChanged(env); env.flush();
    assert.equal(service.displays.length, 0);
    const before = count(env, 'detect');
    env.advance(3000); service.detect(); env.flush();
    assert.equal(count(env, 'detect'), before, 'opening twice in a row does not probe twice');
    state.output = panel + answering; env.advance(12000); service.detect(); env.flush();
    assert.equal(count(env, 'detect'), before + 1); assert.equal(service.displays[0]?.ready, true);
});

test('monitors that never answer and notebook panels do not make every opening probe the bus', t => {
    for (const [output, extra] of [[silent, 2], [block('Busy display', 'DP-2', 'X:Y:Z'), 2], [panel, 0], ['', 0]]) {
        const { env, service, state } = fixture(t);
        state.output = output; topologyChanged(env); env.flush();
        const before = count(env, 'detect');
        for (let i = 0; i < 12; i++) { env.advance(200000); service.detect(); env.flush(); }
        assert.equal(count(env, 'detect') - before, extra, output.split('\n')[0]);
        topologyChanged(env); env.flush(); env.advance(12000); service.detect(); env.flush();
        assert.equal(count(env, 'detect') - before, extra + 1 + (extra ? 1 : 0), 'plugging again starts over');
    }
});

test('a brightness that could not be read is read again soon, not two minutes later', t => {
    const { env, service, state } = fixture(t), display = service.displays[0];
    const finish = env.context.imports.gi.Gio.Subprocess.prototype.communicate_utf8_finish;
    env.context.imports.gi.Gio.Subprocess.prototype.communicate_utf8_finish = function (...args) {
        if (state.asleep && this.argv.includes('getvcp')) return [true, 'VCP 10 ERR\n', ''];
        return finish.apply(this, args);
    };
    state.asleep = true; env.advance(130000); service.detect(); env.flush(); assert.equal(display.ready, false);
    state.asleep = false; env.advance(12000); service.detect(); env.flush();
    assert.equal(service.displays[0], display); assert.equal(display.ready, true);
    const reads = count(env, 'getvcp'); env.advance(12000); service.detect(); env.flush();
    assert.equal(count(env, 'getvcp'), reads, 'a good reading still lasts two minutes');
    state.asleep = true; env.advance(130000);
    for (let i = 0; i < 6; i++) { service.detect(); env.flush(); env.advance(12000); }
    assert.ok(count(env, 'getvcp') - reads <= 4, 'a monitor that keeps refusing is not asked at every opening');
});
