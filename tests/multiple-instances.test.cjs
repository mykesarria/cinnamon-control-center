'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');
const uuid = 'control-center@cinnamon-dev';
const config = '/test/config/cinnamon/spices/' + uuid + '/';

test('legacy preferences migrate exactly once without losing or overwriting files', () => {
    const env = environment();
    const legacy = JSON.stringify({ 'popup-width': { value: 580 }, 'header-text': { value: 'Original' } });
    env.files.set(config + uuid + '.json', legacy);
    const first = env.applet('16');
    assert.equal(first.option('popup-width'), 580);
    assert.equal(first.option('header-text'), 'Original');
    assert.equal(env.files.get(config + '16.json'), legacy);
    assert.equal(env.files.get(config + uuid + '.json'), legacy, 'rollback retains original bytes');
    assert.equal(env.files.get(config + '.instances-migrated'), '16\n');
    const next = env.applet(17);
    assert.equal(next.option('popup-width'), 420, 'new instances use defaults');
    assert.equal(env.files.has(config + '17.json'), false, 'migration never copies settings into a later instance');
    first.on_applet_removed_from_panel(); next.on_applet_removed_from_panel();
    const env2 = environment();
    env2.files.set(config + uuid + '.json', legacy);
    env2.files.set(config + '16.json', JSON.stringify({ 'popup-width': { value: 640 } }));
    const existing = env2.files.get(config + '16.json');
    env2.CC.migrateInstancePreferences(16);
    assert.equal(env2.files.get(config + '16.json'), existing, 'existing instance preferences win');
    env2.CC.migrateInstancePreferences(17);
    assert.equal(env2.files.has(config + '17.json'), false);
});

test('malformed legacy settings leave new instances usable and preserve the original', () => {
    const env = environment();
    for (const contents of ['{broken', '[]', 'null', '42']) {
        env.files.set(config + uuid + '.json', contents);
        const app = env.applet(16);
        assert.equal(app.option('popup-width'), 420);
        assert.equal(env.files.get(config + uuid + '.json'), contents);
        assert.equal(env.files.has(config + '16.json'), false);
        assert.equal(env.files.has(config + '.instances-migrated'), false);
        assert.ok(env.logs.some(message => message.includes('legacy preferences migration')));
        app.on_applet_removed_from_panel();
    }
});

test('migration rejects invalid instance IDs before accessing preference files', () => {
    const env = environment();
    for (const id of [-1, NaN, Infinity, 1.5, '../outside']) assert.throws(() => env.CC.migrateInstancePreferences(id));
    assert.equal(env.files.size, 0);
});

test('multiple instances share system services but retain independent preferences, paging and hotkeys', () => {
    const env = environment({ wifi: true, battery: true, bluetooth: true });
    const a = env.applet(16), b = env.applet(17);
    assert.equal(a.services, b.services, 'one session service graph owns hardware operations');
    assert.notEqual(a.preferences, b.preferences); assert.notEqual(a.options, b.options);
    a.preferences.set('popup-width', 580); a.preferences.set('buttons-per-page', 2);
    a.preferences.set('header-custom', true); a.preferences.set('header-text', 'First');
    b.preferences.set('popup-width', 360); b.preferences.set('buttons-per-page', 6);
    assert.equal(a.view.width, 580); assert.equal(b.view.width, 360);
    assert.equal(a.option('header-text'), 'First'); assert.equal(b.option('header-text'), '');
    a.menu.open(); b.menu.open(); env.flush();
    a.view.tileNext.emit('clicked', 1);
    assert.equal(a.view.tilePage, 1); assert.equal(b.view.tilePage, 0);
    a.on_applet_added_to_panel(); b.on_applet_added_to_panel();
    a.preferences.set('key-open', '<Super>a'); b.preferences.set('key-open', '<Super>b');
    assert.equal(env.hotkeys.size, 2);
    a.on_applet_removed_from_panel(); env.flush();
    assert.equal(env.hotkeys.size, 1); assert.ok(env.hotkeys.has(uuid + '-toggle-17'));
    assert.equal(b.services.audio.scope.alive, true);
    b.on_applet_removed_from_panel(); env.flush();
    assert.equal(env.hotkeys.size, 0); assert.equal(b.services.audio.scope.alive, false);
});

test('different popup palettes never recolor another instance, including detached and newly created widgets', () => {
    const env = environment({ wifi: true }); const a = env.applet(16), b = env.applet(17);
    const viewA = a.view, viewB = b.view;
    viewA.root.get_theme_node = () => ({ get_foreground_color: () => ({ red: 48, green: 48, blue: 48 }) });
    viewB.root.get_theme_node = () => ({ get_foreground_color: () => ({ red: 225, green: 225, blue: 225 }) });
    a.menu.open(); b.menu.open(); env.flush();
    a.preferences.set('accent-source', 'custom'); a.preferences.set('accent-color', '#0088ff');
    b.preferences.set('accent-source', 'custom'); b.preferences.set('accent-color', '#ff8800');
    a.preferences.set('buttons-per-page', 1); b.preferences.set('buttons-per-page', 2);
    const aTile = viewA.tiles.get('network'), bTile = viewB.tiles.get('network');
    assert.match(aTile.subtitle.style, /rgba\(48,48,48,0\.\d+\)/);
    assert.match(bTile.subtitle.style, /rgba\(225,225,225,0.68\)/);
    const original = { dim: aTile.subtitle.style, glyph: aTile.image.style, badge: aTile.badge.style };
    viewB.applyTheme(); viewB.refresh();
    assert.equal(aTile.subtitle.style, original.dim); assert.equal(aTile.image.style, original.glyph);
    assert.equal(aTile.badge.style, original.badge);
    assert.notDeepEqual(viewA.theme.accent, viewB.theme.accent);
    viewB.theme.setDimColor('rgba(200,210,220,0.68)');
    const late = viewA.theme.label('Late row', 'cc-meta-text', true);
    assert.match(late.style, /rgba\(48,48,48,0\.\d+\)/, 'new rows use their owning palette');
    viewB.show('network');
    const wiredRow = [...viewB.wiredList.items.values()][0];
    assert.match(wiredRow.actionButton.style, /rgba\(225,225,225,1\)/);
    a.on_applet_removed_from_panel(); viewB.applyTheme(); viewB.refresh();
    assert.match(bTile.subtitle.style, /rgba\(225,225,225,0.68\)/);
    late.destroy(); b.on_applet_removed_from_panel();
});

test('system changes and airplane restore state remain shared after removing the originating instance', () => {
    const env = environment({ wifi: true, bluetooth: true }); const a = env.applet(16), b = env.applet(17);
    a.menu.open(); b.menu.open(); env.flush();
    env.sink.volume = 16384; env.sink.emit('notify::volume'); env.flush();
    assert.equal(a.view.output.valueLabel.text, b.view.output.valueLabel.text);
    a.services.airplane.toggle(); env.flush();
    assert.equal(b.services.airplane.active, true); assert.equal(b.services.airplane.engaged, true);
    const shared = b.services;
    a.on_applet_removed_from_panel(); env.flush();
    assert.equal(shared.network.scope.alive, true);
    b.services.airplane.toggle(); env.flush();
    assert.equal(b.services.airplane.active, false);
    assert.equal(b.services.network.networkingEnabled, true);
    assert.equal(b.services.bluetooth.powered, true);
    b.on_applet_removed_from_panel(); env.flush();
    assert.equal(shared.network.scope.alive, false);
    const fresh = env.applet(18);
    assert.notEqual(fresh.services, shared, 'the last removal releases resources and a later instance starts fresh');
    fresh.on_applet_removed_from_panel();
});

test('Wi-Fi scan ownership survives closing or removing a different popup', () => {
    const env = environment({ wifi: true }); const a = env.applet(16), b = env.applet(17);
    a.menu.open(); b.menu.open(); a.view.show('wifi'); b.view.show('wifi'); env.flush();
    const network = a.services.network;
    assert.equal(network.scanViews.size, 2);
    a.menu.close(); env.flush(); assert.equal(network.scanOpen, true); assert.equal(network.scanViews.size, 1);
    a.on_applet_removed_from_panel(); env.flush(); assert.equal(network.scanOpen, true);
    b.view.show('home'); env.flush(); assert.equal(network.scanOpen, false);
    b.on_applet_removed_from_panel();
});

test('a failed extra instance cannot dispose the services of a healthy instance', () => {
    const env = environment(); const a = env.applet(16), Table = env.context.imports.gi.St.Table;
    env.context.imports.gi.St.Table = class { constructor() { throw new Error('table startup failure'); } };
    assert.throws(() => env.applet(17), /table startup failure/);
    assert.equal(a.services.audio.scope.alive, true);
    env.context.imports.gi.St.Table = Table;
    const b = env.applet(18); assert.equal(a.services, b.services);
    a.on_applet_removed_from_panel(); assert.equal(b.services.audio.scope.alive, true);
    b.on_applet_removed_from_panel(); assert.equal(b.services.audio.scope.alive, false);
});

test('instances adapt indicator orientation independently and identify their own configuration window', () => {
    const env = environment({ battery: true }); const S = env.context.imports.gi.St;
    const horizontal = env.applet(16, S.Side.BOTTOM), vertical = env.applet(17, S.Side.LEFT);
    assert.equal(horizontal.panelBox.vertical, false); assert.equal(vertical.panelBox.vertical, true);
    vertical.on_orientation_changed(S.Side.RIGHT); assert.equal(vertical.panelBox.vertical, true);
    vertical.on_orientation_changed(S.Side.TOP); assert.equal(vertical.panelBox.vertical, false);
    assert.equal(horizontal.panelBox.vertical, false);
    vertical.configureApplet();
    assert.deepEqual(env.launched.at(-1), ['xlet-settings', 'applet', uuid, '-i', '17']);
    horizontal.on_applet_removed_from_panel(); vertical.on_applet_removed_from_panel();
});

test('startup avoids measuring detached panel actors and uses the owning panel monitor', () => {
    const env = environment({ battery: true }); const main = env.context.imports.ui.main;
    const originalNode = env.Actor.prototype.get_theme_node;
    let percentageMeasurements = 0;
    env.Actor.prototype.get_stage = () => null;
    env.Actor.prototype.get_theme_node = function () {
        if (this.style_class === 'applet-label') {
            assert.ok(this.get_stage(), 'battery label must be on stage before measuring');
            percentageMeasurements++;
        }
        return originalNode.call(this);
    };
    main.layoutManager.findMonitorForActor = actor => {
        assert.ok(actor.get_stage(), 'detached applet actors must not be queried');
        return main.layoutManager.primaryMonitor;
    };
    const app = env.applet(16);
    assert.equal(percentageMeasurements, 0);
    env.Actor.prototype.get_stage = () => env.context.global.stage;
    app.on_applet_added_to_panel(); assert.ok(percentageMeasurements > 0);
    const panelActor = new env.Actor(); app.panel = { actor: panelActor };
    let used;
    main.layoutManager.findMonitorForActor = actor => { used = actor; return { index: 1, width: 600, height: 900 }; };
    env.context.global.workspace_manager.get_active_workspace = () => ({ get_work_area_for_monitor: index => {
        assert.equal(index, 1); return { width: 600, height: 900 };
    } });
    app.view.fit(); assert.equal(used, panelActor, 'owning panel handles hidden panels and monitor edges');
    app.on_applet_removed_from_panel();
});
