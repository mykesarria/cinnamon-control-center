'use strict';
// Many actions close the popup before they run (custom buttons, settings, managers, Bluetooth
// connections). Their failure used to be written only in the closed popup, so a click seemed to do
// nothing, and the banner then stayed for hours. An error is now shown where the user is looking,
// once, and goes away after it was seen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');

function setup(t, options = {}) {
    const env = environment({ wifi: true, bluetooth: true, ...options }), app = env.applet();
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, view: app.view, s: app.services, NM: env.context.imports.gi.NM };
}
const missing = { id: 'b', name: 'Tool', icon: 'system-run-symbolic', command: 'a && b', enabled: true };

test('a custom button that cannot run says so after the popup closed', t => {
    const { env, app, s } = setup(t);
    app.menu.close(); s.desktop.runCustom(missing); env.flush();
    assert.deepEqual(env.notifications.map(args => args[0]), ['Control Center']);
    assert.match(env.notifications[0][1], /^Tool: Shell syntax/);
    app.menu.open(); env.flush();
    assert.equal(app.view.errorBox.visible, true, 'still explained in the popup for who missed the notification');
    assert.equal(env.notifications.length, 1, 'and announced only once');
});

test('launch and Bluetooth failures behind a closed popup are announced', t => {
    const { env, app, s } = setup(t);
    app.menu.close();
    env.context.imports.misc.util.trySpawn = () => { throw new Error('gone'); };
    s.desktop.settings('network'); env.flush();
    assert.equal(env.notifications.length, 1);
    s.bluetooth.fail('Bluetooth device', new Error('page-timeout')); env.flush();
    assert.match(env.notifications[1][1], /Bluetooth device/);
});

test('an error the open popup shows is not also a notification', t => {
    const { env, view, s } = setup(t);
    s.desktop.runCustom(missing); env.flush();
    assert.equal(view.errorBox.visible, true);
    assert.equal(env.notifications.length, 0);
});

test('background problems never notify by themselves', t => {
    const { env, app, s } = setup(t);
    app.menu.close();
    for (const context of ['audio initialization', 'desktop settings initialization', 'network recovery', 'printer queue'])
        s.desktop.fail(context, new Error('x'));
    env.flush();
    assert.equal(env.notifications.length, 0);
});

test('repeating the same failure without a new action notifies once', t => {
    const { env, app, s } = setup(t);
    app.menu.close();
    for (let i = 0; i < 3; i++) { s.audio.fail('audio volume', new Error('x')); env.flush(); }
    assert.equal(env.notifications.length, 1);
});

test('an error already seen in the popup is gone the next time it opens', t => {
    const { env, app, view, s } = setup(t);
    s.desktop.runCustom(missing); env.flush();
    app.menu.close(); env.flush(); app.menu.open(); env.flush();
    assert.equal(s.desktop.error, ''); assert.equal(view.errorBox.visible, false);
});

test('a problem that still exists stays in the popup', t => {
    const { env, app, view, s } = setup(t);
    s.audio.fail('audio initialization', new Error('x')); env.flush();
    app.menu.close(); env.flush(); app.menu.open(); env.flush();
    assert.equal(view.errorBox.visible, true);
});

test('an automatic connection failure is announced once per episode and forgotten when it connects', t => {
    const { env, app, s, NM } = setup(t);
    app.menu.close();
    const device = env.devices[0];
    const go = (state, reason = 0) => { const old = device.state; device.state = state; device.emit('state-changed', state, old, reason); env.flush(); };
    const failure = () => { go(NM.DeviceState.IP_CONFIG); go(NM.DeviceState.FAILED, NM.DeviceStateReason.DHCP_FAILED); go(30); };
    failure(); failure(); failure();
    assert.equal(env.notifications.length, 1, 'NetworkManager retries by itself');
    assert.match(s.network.error, /network address/);
    go(100);
    assert.equal(s.network.error, '', 'connected: the old failure no longer applies');
    failure();
    assert.equal(env.notifications.length, 2, 'a new episode is announced again');
});

test('a failed attempt by the user stays explained when NetworkManager returns to the former network', t => {
    const { env, s, NM } = setup(t);
    s.network.fail('network connection', Object.assign(new Error(), { name: 'NoSecrets' }));
    const device = env.devices[1], old = device.state; device.state = 100;
    device.emit('state-changed', NM.DeviceState.ACTIVATED, old === 100 ? 90 : old, 0); env.flush();
    assert.match(s.network.error, /Authentication failed/);
});
