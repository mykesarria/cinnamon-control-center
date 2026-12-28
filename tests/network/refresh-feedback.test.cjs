'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };
function runTimer(env, id) {
    const callback = env.timers.get(id); assert.ok(callback);
    env.timers.delete(id); callback();
}
function networkFixture() {
    const env = environment({ wifi: true });
    const service = new env.CC.NetworkService(); env.flush();
    const wifi = env.devices[1]; wifi.last_scan = 10;
    let requests = 0;
    wifi.request_scan_async = (_cancel, cb) => { requests++; env.queue.push(() => cb(wifi, {})); };
    const finish = () => { wifi.last_scan++; wifi.emit('notify::last-scan'); };
    const cleanup = () => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); };
    return { env, service, wifi, finish, cleanup, count: () => requests };
}

test('Wi-Fi reports completion from last-scan rather than accepting the asynchronous request', () => {
    const f = networkFixture(); const { env, service, wifi } = f;
    service.setListOpen(true); drain(env);
    assert.equal(service.wifiRefresh.phase, 'running'); assert.equal(service.busy, false);
    service.scan(true); assert.equal(f.count(), 1, 'manual clicks share the pending scan');
    wifi.emit('notify::strength'); assert.equal(service.wifiRefresh.phase, 'running');
    f.finish(); env.flush(); assert.equal(service.wifiRefresh.phase, 'done');
    assert.equal(service.scans.size, 0); f.cleanup();
});

test('a scan completed before the acceptance callback is still acknowledged correctly', () => {
    const f = networkFixture(); f.service.setListOpen(true); f.finish();
    assert.equal(f.service.wifiRefresh.phase, 'running'); drain(f.env);
    assert.equal(f.service.wifiRefresh.phase, 'done'); f.cleanup();
});

test('visible instances share scan ownership without adding a periodic polling timer', () => {
    const f = networkFixture(), a = {}, b = {}; const { env, service } = f;
    service.setListOpen(true, a); service.setListOpen(true, b); drain(env); f.finish(); env.flush();
    assert.equal(f.count(), 1); assert.equal(env.timers.size, 0);
    service.setListOpen(false, a); assert.equal(service.scanOpen, true);
    service.setListOpen(false, b); assert.equal(service.scanOpen, false);
    service.scan(true); assert.equal(f.count(), 1); f.cleanup();
});

test('NM access point events refresh the open list without requesting another scan', () => {
    const f = networkFixture(); const { env, service, wifi } = f;
    service.setListOpen(true); drain(env); f.finish(); env.flush();
    const ap = new env.GObject(), bytes = Buffer.from('Test network');
    Object.assign(ap, { strength: 30, flags: 0, wpa_flags: 0, rsn_flags: 0,
        get_path: () => '/test/ap/event', get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    wifi.aps = [ap]; wifi.emit('access-point-added', ap); env.flush();
    assert.equal(service.rows.find(row => row.kind === 'wifi').strength, 30);
    ap.strength = 90; ap.emit('notify::strength'); env.flush();
    assert.equal(service.rows.find(row => row.kind === 'wifi').strength, 90);
    assert.equal(f.count(), 1); assert.equal(env.timers.size, 0);
    wifi.aps = []; wifi.emit('access-point-removed', ap); env.flush();
    assert.equal(service.rows.filter(row => row.kind === 'wifi').length, 0); f.cleanup();
});

test('opening scans respect authentication and manual scans are cleaned up on radio off or unplug', () => {
    const f = networkFixture(); const { env, service, wifi } = f;
    service.setListOpen(true); drain(env); f.finish(); env.flush();
    wifi.state = 60; service.lastScan.clear(); service.scan(); assert.equal(f.count(), 1);
    service.scan(true); drain(env); assert.equal(f.count(), 2, 'manual refresh remains available');
    env.client.wireless_enabled = false; env.client.emit('notify'); env.flush();
    assert.equal(service.scans.size, 0); assert.equal(service.wifiRefresh.phase, 'idle');
    wifi.state = 30; env.client.wireless_enabled = true; env.client.emit('notify'); env.flush();
    service.scan(true); drain(env); env.devices.pop(); env.client.emit('device-removed'); env.flush();
    assert.equal(service.scans.size, 0); assert.equal(service.wifiRefresh.phase, 'idle'); f.cleanup();
});

test('a stalled scan exposes a retryable timeout and frees its own observers only', () => {
    const f = networkFixture(); const { service, env, wifi } = f;
    service.setListOpen(true); drain(env); env.flush();
    assert.equal(service.wifiRefresh.phase, 'error'); assert.match(service.wifiRefresh.message, /timed out/);
    assert.equal(service.scans.size, 0); assert.equal(service.busy, false);
    assert.ok(service.wiredRows[0].enabled);
    service.scan(true); drain(env); f.finish(); env.flush();
    assert.equal(service.wifiRefresh.phase, 'done'); assert.equal(service.wifiRefresh.message, '');
    assert.ok(wifi.signals.size > 0, 'permanent device observation survives scan cleanup'); f.cleanup();
});

test('all adapters finish before feedback completes, including synchronous failure on the first radio', () => {
    for (const failFirst of [false, true]) {
        const f = networkFixture(); const { service, env, wifi } = f;
        const other = new wifi.constructor(); other.get_path = () => '/test/other-wifi'; other.last_scan = 1;
        env.devices.push(other); env.client.emit('device-added'); env.flush();
        if (failFirst) wifi.request_scan_async = () => { throw new Error('offline'); };
        service.setListOpen(true); drain(env);
        assert.equal(service.wifiRefresh.phase, 'running');
        if (!failFirst) { f.finish(); assert.equal(service.wifiRefresh.phase, 'running'); }
        other.last_scan++; other.emit('notify::last-scan'); env.flush();
        assert.equal(service.wifiRefresh.phase, failFirst ? 'error' : 'done'); f.cleanup();
    }
});

test('untracked legacy Wi-Fi API acknowledges the request without claiming completed results', () => {
    const f = networkFixture(); delete f.wifi.last_scan;
    f.service.setListOpen(true); f.env.flush();
    assert.equal(f.service.wifiRefresh.phase, 'done'); assert.equal(f.service.wifiRefresh.message, 'Scan requested'); f.cleanup();
});

test('recent NM results avoid redundant opening scans using the boot-time clock', () => {
    const f = networkFixture(); const { env, wifi, service } = f;
    let clock = 1000000;
    env.context.imports.gi.NM.utils_get_timestamp_msec = () => clock;
    wifi.get_last_scan = () => wifi.last_scan; wifi.last_scan = clock;
    service.setListOpen(true); assert.equal(f.count(), 0, 'recent daemon results are already fresh');
    clock += 20000; service.setListOpen(false); service.setListOpen(true); drain(env); assert.equal(f.count(), 1);
    f.finish(); env.flush(); f.cleanup();
});

test('refresh is icon-only with accessible feedback, useful errors and reduced motion', () => {
    const env = environment(); const status = new env.CC.RefreshStatus(() => {});
    const button = new env.CC.RefreshButton('Update list', status, () => status.start());
    assert.deepEqual(button.actor.get_children(), [button.glyph]);
    assert.equal(button.glyph.icon_name, 'view-refresh-symbolic');
    assert.equal(button.actor.accessible_name, 'Update list: Refresh');
    assert.equal(button.tooltip.text, 'Update list');
    button.actor.mapped = true; button.actor.emit('clicked');
    assert.equal(button.actor.accessible_name, 'Update list: Updating...');
    assert.equal(button.actor.accessibleStates.has(env.context.imports.gi.Atk.StateType.BUSY), true);
    assert.equal(button.glyph.icon_name, 'view-refresh-symbolic'); assert.equal(button.timeline.is_playing(), true);
    assert.equal(button.actor.reactive, true, 'no artificial lock during an update');
    button.timeline.tick(450); assert.equal(button.glyph.rotation_angle_z, 180);
    env.stSettings.animations_enabled = false; env.stSettings.emit('notify::animations-enabled');
    assert.equal(button.timeline.is_playing(), false); assert.equal(button.glyph.rotation_angle_z, 0);
    status.finish(); button.update(); assert.equal(button.actor.accessible_name, 'Update list: Updated');
    assert.equal(button.actor.accessibleStates.has(env.context.imports.gi.Atk.StateType.BUSY), false);
    assert.equal(button.glyph.icon_name, 'object-select-symbolic');
    const reset = [...env.timers.keys()];
    button.update(); assert.deepEqual([...env.timers.keys()], reset, 'unrelated refreshes do not extend confirmation');
    env.flush(); assert.equal(button.glyph.icon_name, 'view-refresh-symbolic');
    assert.equal(button.actor.accessible_name, 'Update list: Refresh');
    assert.equal(status.phase, 'done', 'visual confirmation does not change the backend result');
    button.update(); assert.equal(env.timers.size, 0, 'confirmation is not replayed');
    status.start(); const error = new Error(); error.name = 'PermissionDenied'; status.finish(error); button.update();
    assert.equal(button.glyph.icon_name, 'dialog-warning-symbolic');
    assert.match(button.actor.accessible_name, /Refresh failed/); assert.match(button.tooltip.text, /Permission denied/);
    assert.deepEqual(button.actor.get_children(), [button.glyph]);
    button.actor.destroy(); assert.equal(button.timeline.signals.size, 0); assert.equal(button.tooltip.destroyed, true);
    assert.equal(env.stSettings.signals.size, 0);
});

test('icon swaps fade out before replacing the glyph and fade back in without resetting visible rotation', () => {
    const env = environment(); const status = new env.CC.RefreshStatus(() => {});
    const button = new env.CC.RefreshButton('Update list', status, () => status.start());
    const fade = () => runTimer(env, button.glyph.transitions.get('opacity'));
    button.actor.mapped = true; button.actor.emit('clicked'); button.timeline.tick(225);
    status.finish(); button.update();
    assert.equal(button.glyph.icon_name, 'view-refresh-symbolic');
    assert.equal(button.glyph.rotation_angle_z, 90, 'old arrow does not snap upright');
    assert.equal(button.timeline.is_playing(), false);
    const transition = button.glyph.transitions.get('opacity'), reset = button.resetId;
    button.update(); assert.equal(button.glyph.transitions.get('opacity'), transition);
    assert.equal(button.resetId, reset, 'unrelated updates do not restart the transition or confirmation');
    fade(); assert.equal(button.glyph.icon_name, 'object-select-symbolic');
    assert.equal(button.glyph.opacity, 0); assert.equal(button.glyph.rotation_angle_z, 0);
    fade(); assert.equal(button.glyph.opacity, 255);
    runTimer(env, reset); assert.equal(button.glyph.icon_name, 'object-select-symbolic');
    fade(); assert.equal(button.glyph.icon_name, 'view-refresh-symbolic'); assert.equal(button.glyph.opacity, 0);
    fade(); assert.equal(button.glyph.opacity, 255); assert.equal(env.timers.size, 0);
    button.actor.destroy();
});

test('new refreshes, reduced motion, unmapping and destruction settle or cancel previous transitions', () => {
    const env = environment(); const status = new env.CC.RefreshStatus(() => {});
    const button = new env.CC.RefreshButton('Update list', status, () => status.start());
    const fade = () => runTimer(env, button.glyph.transitions.get('opacity'));
    button.actor.mapped = true;
    button.actor.emit('clicked'); status.finish(); button.update();
    const oldFade = button.glyph.transitions.get('opacity'), oldReset = button.resetId;
    button.actor.emit('clicked');
    assert.equal(env.timers.has(oldFade), false); assert.equal(env.timers.has(oldReset), false);
    fade(); fade(); assert.equal(env.timers.size, 0);
    assert.equal(button.timeline.is_playing(), true);
    const error = new Error(); error.name = 'PermissionDenied'; status.finish(error); button.update();
    env.stSettings.animations_enabled = false; env.stSettings.emit('notify::animations-enabled');
    assert.equal(button.glyph.transitions.size, 0); assert.equal(button.glyph.opacity, 255);
    env.flush(); assert.equal(button.glyph.icon_name, 'dialog-warning-symbolic');
    env.stSettings.animations_enabled = true; env.stSettings.emit('notify::animations-enabled');
    button.actor.emit('clicked'); status.finish(); button.update();
    button.actor.mapped = false; button.actor.emit('notify::mapped');
    assert.equal(button.glyph.icon_name, 'object-select-symbolic'); assert.equal(button.glyph.opacity, 255);
    assert.equal(button.glyph.transitions.size, 0);
    button.actor.mapped = true; button.actor.emit('notify::mapped');
    button.actor.emit('clicked');
    assert.ok(button.glyph.transitions.size); button.actor.destroy();
    assert.equal(env.timers.size, 0); env.flush();
});

test('destroying a button during success cancels both the reset and fade', () => {
    const env = environment(); const status = new env.CC.RefreshStatus(() => {});
    const button = new env.CC.RefreshButton('Update list', status, () => status.start());
    button.actor.mapped = true; button.actor.emit('clicked'); status.finish(); button.update();
    assert.ok(button.resetId); assert.equal(button.glyph.transitions.size, 1);
    button.actor.destroy(); assert.equal(env.timers.size, 0); env.flush();
});

test('Ethernet and paired Bluetooth refresh use read-only queries and do not block connection or power controls', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    for (const page of ['network', 'bluetooth']) {
        app.view.show(page); const action = app.view.refreshActions[0]; action.actor.emit('clicked');
        app.view.fit();
        assert.deepEqual(action.actor.get_children(), [action.glyph]);
        assert.equal(action.actor.get_x_align(), env.context.imports.gi.Clutter.ActorAlign.END);
        assert.doesNotMatch(action.actor.style || '', /width/);
        assert.match(action.actor.accessible_name, /Updating/);
        assert.equal(app.services.network.powerBusy, false); assert.equal(app.services.bluetooth.powerBusy, false);
        assert.ok(app.view.tiles.get('network').main.reactive); assert.ok(app.view.tiles.get('bluetooth').main.reactive);
        env.flush(); assert.equal(action.glyph.icon_name, 'view-refresh-symbolic');
    }
    const methods = env.calls.map(call => call.method);
    assert.ok(methods.includes('GetDevices')); assert.ok(methods.includes('GetManagedObjects'));
    assert.ok(!methods.includes('StartDiscovery'), 'pairing/discovery remains in the native manager');
    app.on_applet_removed_from_panel(); env.flush();
});

test('Wi-Fi empty state distinguishes active search from an empty result', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    const wifi = env.devices[1]; wifi.last_scan = 10;
    app.menu.open(); app.view.show('wifi'); drain(env); app.view.refresh();
    assert.equal(app.view.wifiEmptyTitle.text, 'Searching for Wi-Fi networks...');
    assert.equal(app.view.refreshNetworksAction.reactive, true);
    wifi.last_scan++; wifi.emit('notify::last-scan'); env.flush();
    assert.equal(app.view.wifiEmptyTitle.text, 'No nearby networks');
    app.menu.close();
    app.on_applet_removed_from_panel(); env.flush();
});

test('printer and monitor refresh feedback waits for backend results, including monitor reads', () => {
    const env = environment({ cups: true, ddc: true, ddcDetectOutput:
        'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:Test:SN\n' });
    const app = env.applet(); app.menu.open(); env.flush();
    for (const page of ['printers', 'displays']) {
        app.view.show(page);
        const action = page === 'displays' ? app.view.displayRefreshButton : app.view.printerRefreshButton;
        action.actor.emit('clicked');
        assert.match(action.actor.accessible_name, /Updating/); env.flush();
        assert.equal(action.glyph.icon_name, 'view-refresh-symbolic');
    }
    assert.equal(app.services.ddc.displays[0].ready, true);
    app.on_applet_removed_from_panel(); env.flush();
});

test('rejected and unavailable Wi-Fi scans provide immediate retryable feedback', () => {
    for (const unavailable of [false, true]) {
        const f = networkFixture(); const { service, wifi, env } = f;
        if (unavailable) { wifi.get_managed = () => false; service.setListOpen(true); service.scan(true); }
        else { wifi.request_scan_finish = () => false; service.setListOpen(true); drain(env); }
        assert.equal(service.wifiRefresh.phase, 'error'); assert.equal(service.scans.size, 0);
        assert.ok(service.wifiRefresh.message); f.cleanup();
    }
});

test('monitor feedback waits for the brightness query and exposes malformed results', () => {
    const env = environment({ ddc: true, ddcDetectOutput:
        'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:Test:SN\n' });
    const prototype = env.context.imports.gi.Gio.Subprocess.prototype;
    const original = prototype.communicate_utf8_async, finish = prototype.communicate_utf8_finish;
    let release;
    prototype.communicate_utf8_async = function (stdin, cancel, callback) {
        if (!this.argv.includes('getvcp')) return original.call(this, stdin, cancel, callback);
        release = () => callback(this, {});
    };
    prototype.communicate_utf8_finish = function () {
        return this.argv.includes('getvcp') ? [true, 'invalid reading', ''] : finish.call(this);
    };
    const service = new env.CC.DdcService(); service.detect(); drain(env);
    assert.equal(service.scanning, true); assert.equal(service.listRefresh.phase, 'running');
    assert.equal(service.displays[0].ready, false);
    release(); env.flush(); assert.equal(service.scanning, false); assert.equal(service.listRefresh.phase, 'error');
    service.pending.set(7, 20); service.detect(true);
    assert.match(service.listRefresh.message, /current operation/);
    service.destroy(); env.flush(); assert.equal(env.timers.size, 0);
});

test('failed read-only refresh leaves connections and paired devices available for retry', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call;
    bus.call = function (...args) {
        if (!['GetDevices', 'GetManagedObjects'].includes(args[3])) return original.apply(this, args);
        const error = new Error(); error.name = 'PermissionDenied';
        env.queue.push(() => args[9](bus, { error }));
    };
    for (const page of ['network', 'bluetooth']) {
        app.view.show(page); const action = app.view.refreshActions[0]; action.actor.emit('clicked'); env.flush();
        assert.equal(action.glyph.icon_name, 'dialog-warning-symbolic'); assert.match(action.tooltip.text, /Permission denied/);
        assert.equal(action.actor.reactive, true); assert.equal(app.menu.isOpen, true);
        assert.ok(page === 'network' ? app.services.network.wiredRows.length : app.services.bluetooth.devices.length);
    }
    bus.call = original;
    const action = app.view.refreshActions[0]; action.actor.emit('clicked'); env.flush();
    assert.equal(action.glyph.icon_name, 'view-refresh-symbolic');
    app.on_applet_removed_from_panel(); env.flush();
});

test('native scan throttling reports a temporary wait instead of a generic failure', () => {
    const f = networkFixture(); const { env, wifi, service } = f;
    env.context.imports.gi.NM.DeviceError = { NOTALLOWED: 7 };
    env.context.imports.gi.NM.device_error_quark = () => 500;
    wifi.request_scan_finish = () => { throw { matches: (domain, code) => domain === 500 && code === 7 }; };
    service.setListOpen(true); drain(env);
    assert.equal(service.wifiRefresh.phase, 'error'); assert.match(service.wifiRefresh.message, /current operation/);
    assert.equal(service.scans.size, 0); f.cleanup();
});
