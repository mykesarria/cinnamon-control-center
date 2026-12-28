'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('a discarded applet cannot launch its configuration window from a stale callback', () => {
    const env = environment(), app = env.applet();
    app.on_applet_removed_from_panel(); env.flush();
    const before = env.launched.length;
    app.configureApplet();
    assert.equal(env.launched.length, before);
});

test('a discarded applet cannot reset persisted preferences or touch its destroyed view', () => {
    const env = environment(), app = env.applet();
    app.preferences.set('popup-width', 580);
    app.on_applet_removed_from_panel(); env.flush();
    let writes = 0;
    app.preferences.setValue = () => { writes++; };
    app.view.fit = () => assert.fail('a disposed view cannot be fitted');
    app.resetPopupSize();
    assert.equal(writes, 0);
    assert.equal(app.option('popup-width'), 580);
});

test('a late panel-added callback cannot register a hotkey for a discarded applet', () => {
    const env = environment(), app = env.applet();
    app.preferences.set('key-open', '<Super>q');
    app.on_applet_removed_from_panel(); env.flush();
    app.on_applet_added_to_panel();
    assert.equal(env.hotkeys.size, 0);
    assert.equal(env.timers.size, 0);
});

test('opening the popup does not query an optional DDC module hidden by its preference', () => {
    const env = environment({ ddc: true }), app = env.applet();
    app.preferences.set('show-displays', false);
    let queries = 0;
    app.services.ddc.detect = () => { queries++; };
    app.menu.open(); env.flush();
    assert.equal(queries, 0);
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(env.timers.size, 0);
});

test('the panel advertises external brightness only after that monitor confirms a valid brightness range', () => {
    const env = environment({ ddc: true }), app = env.applet(), ddc = app.services.ddc;
    for (const [ready, maximum, expected] of [[false, 100, false], [true, 0, false], [true, 100, true]]) {
        ddc.displays = [{ key: 'bus-7', bus: 7, name: 'Monitor', value: 40, ready, maximum }];
        app.refreshPanel();
        assert.equal(app.panelIcons.has('brightness'), expected, `${ready}/${maximum}`);
    }
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('completed optional commands detach their resources rather than accumulating on their shared scope', () => {
    const env = environment(), scope = new env.CC.Scope();
    let completed = 0;
    for (let i = 0; i < 50; i++) {
        env.CC.commandAsync(['read-only-fixture'], scope, (_output, error) => {
            assert.equal(error, null); completed++;
        });
        env.flush();
        assert.equal(scope.disposers.length, 0);
        assert.equal(scope.timers.size, 0);
    }
    assert.equal(completed, 50);
    scope.destroy(); assert.equal(env.timers.size, 0);
});

test('a late D-Bus result is consumed but cannot notify a destroyed scope', () => {
    const env = environment(), scope = new env.CC.Scope(), bus = env.context.imports.gi.Gio.DBus.session;
    let request, finishes = 0;
    bus.call = (...args) => { request = args; };
    bus.call_finish = () => { finishes++; return new env.context.imports.gi.GLib.Variant('(b)', [true]); };
    env.CC.dbusCall(bus, 'org.example.ReadOnly', '/example', 'org.example.ReadOnly', 'Read', null,
        scope, () => assert.fail('disposed scopes cannot update callers'));
    scope.destroy(); request[9](bus, {});
    assert.equal(finishes, 1); assert.equal(env.timers.size, 0);
});

test('repeated popup navigation and instance removal keep resource counts bounded and preserve the surviving instance', () => {
    const env = environment({ wifi: true, bluetooth: true, brightness: true, battery: true });
    const a = env.applet(1), b = env.applet(2), services = a.services;
    const baseline = { app: a.scope.disposers.length, view: a.view.scope.disposers.length,
        labels: a.view.theme.dimmed.size, network: services.network.listeners.size };
    for (let i = 0; i < 30; i++) {
        a.menu.open(); a.view.show(i % 2 ? 'network' : 'bluetooth'); env.flush();
        a.menu.close(false); env.flush();
        assert.equal(a.scope.disposers.length, baseline.app);
        assert.equal(a.view.scope.disposers.length, baseline.view);
        assert.ok(a.view.theme.dimmed.size <= baseline.labels + 12);
        assert.equal(services.network.listeners.size, baseline.network);
    }
    a.on_applet_removed_from_panel(); env.flush();
    assert.equal(services.network.listeners.size, baseline.network - 1);
    assert.equal(services.audio.scope.alive, true);
    b.menu.open(); env.flush();
    assert.equal(b.view.output.valueLabel.text, '50%');
    b.on_applet_removed_from_panel(); env.flush();
    for (const service of Object.values(services)) {
        assert.equal(service.scope.alive, false); assert.equal(service.listeners.size, 0);
    }
    assert.equal(env.timers.size, 0); assert.equal(env.subscriptions.size, 0);
});
