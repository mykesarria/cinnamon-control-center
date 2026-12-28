'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('size preferences pin width while allowing natural vertical growth', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    app.preferences.set('popup-width', 520);
    app.preferences.set('footer-button-height', 80);
    assert.equal(view.width, 520);
    assert.equal(view.body.y_expand, false);
    assert.equal(view.home.y_expand, false, 'extra viewport space never stretches the cards');
    assert.equal(view.grid.y_expand, false);
    for (const button of view.footer.get_children()) {
        assert.match(button.style, /min-height: 72px;/);
        assert.equal(button.children[0].y_align, env.context.imports.gi.Clutter.ActorAlign.CENTER);
    }
    const styles = [view.root.style, view.pages.style, view.body.style];
    for (const page of ['wifi', 'network', 'power-mode', 'bluetooth', 'nightlight', 'notifications', 'home']) {
        view.show(page); env.flush();
        assert.equal(view.root.style.replace(/min-height: \d+px;/, ''), styles[0].replace(/min-height: \d+px;/, ''));
        assert.deepEqual([view.pages.style, view.body.style], styles.slice(1));
        assert.match(view.root.style, /min-height: 0px;/);
        assert.equal(app.menu.isOpen, true);
    }
    assert.match(view.root.style, /min-height: 0px;/);
    assert.doesNotMatch(view.root.style, /(?:^|;\s*)(?:height|max-height):/);
    assert.equal(view.body.style_class, 'cc-body');
    assert.equal(view.body.children[0], view.pages);
    app.on_applet_removed_from_panel();
});

test('monitor bounds and UI scale constrain dimensions without changing saved sizes', () => {
    const env = environment(); const app = env.applet();
    const monitor = env.context.imports.ui.main.layoutManager.primaryMonitor;
    app.preferences.set('popup-width', 800);
    monitor.width = 600; monitor.height = 700;
    app.view.fit(); app.view.refresh();
    assert.equal(app.view.width, 568);
    assert.equal(app.option('popup-width'), 800);
    monitor.width = 1920; monitor.height = 1080;
    env.context.global.ui_scale = 2;
    app.view.fit(); app.view.refresh();
    assert.equal(app.view.width, 800);
    monitor.width = 300;
    env.context.global.ui_scale = 1;
    app.view.fit(); app.view.refresh();
    assert.equal(app.view.columns, 1);
    app.on_applet_removed_from_panel();
});

test('flexible height is the default while custom minimum height remains optional', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.option('flexible-height'), true);
    app.preferences.set('popup-height', 780);
    assert.match(app.view.root.style, /min-height: 0px;/);
    const width = app.view.width;
    app.preferences.set('flexible-height', false);
    assert.match(app.view.root.style, /min-height: 780px;/);
    assert.equal(app.view.body.y_expand, true);
    app.view.show('network');
    assert.match(app.view.root.style, /min-height: 780px;/);
    app.preferences.set('popup-height', 500);
    assert.match(app.view.root.style, /min-height: 500px;/);
    app.preferences.set('flexible-height', true);
    assert.match(app.view.root.style, /min-height: 0px;/);
    assert.equal(app.view.body.y_expand, false);
    assert.equal(app.view.width, width);
    assert.equal(app.option('popup-height'), 500, 'manual size is remembered while flexible');
    assert.doesNotMatch(app.view.root.style, /(?:^|;\s*)(?:height|max-height):/);
    app.on_applet_removed_from_panel();
});

test('invalid dimensions fall back to defaults and out-of-range values are bounded', () => {
    const env = environment(); const app = env.applet();
    for (const value of [NaN, Infinity, null, '500', {}]) {
        app.preferences.set('popup-width', value);
        app.preferences.set('footer-button-height', value);
        assert.equal(app.view.width, 420);
        assert.match(app.view.lockButton.style, /min-height: 56px;/);
    }
    app.preferences.set('popup-width', 9000);
    assert.equal(app.view.width, 800);
    app.on_applet_removed_from_panel();
});

test('restoring sizes resets density and preserves shortcut order and all system controls', () => {
    const env = environment(); const app = env.applet();
    app.preferences.set('popup-width', 600);
    app.preferences.set('popup-height', 800);
    app.preferences.set('flexible-height', false);
    app.preferences.set('show-battery-percentage', false);
    app.preferences.set('footer-button-height', 100);
    app.preferences.set('tile-layout', 'tall');
    app.preferences.set('accent-source', 'none');
    const order = [{ id: 'microphone' }, { id: 'network' }];
    app.preferences.set('shortcut-order', order);
    const calls = env.calls.length, writes = env.settingsWrites.length;
    app.resetPopupSize();
    assert.equal(app.option('popup-width'), 420);
    assert.equal(app.option('popup-height'), 640);
    assert.equal(app.option('flexible-height'), true);
    assert.equal(app.option('show-battery-percentage'), false);
    assert.equal(app.option('footer-button-height'), 64);
    assert.equal(app.view.width, 420);
    assert.match(app.view.root.style, /min-height: 0px;/);
    assert.deepEqual(app.option('shortcut-order'), order);
    assert.equal(app.option('tile-layout'), 'auto');
    assert.equal(app.option('accent-source'), 'none');
    assert.equal(env.calls.length, calls);
    assert.equal(env.settingsWrites.length, writes);
    app.on_applet_removed_from_panel();
});

test('resetPopupSize batches preference writes and core runtime helpers skip redundant work', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    let fits = 0, refreshes = 0;
    const origFit = app.view.fit.bind(app.view), origRefresh = app.view.refresh.bind(app.view);
    app.view.fit = (...args) => { fits++; return origFit(...args); };
    app.view.refresh = (...args) => { refreshes++; return origRefresh(...args); };
    app.resetPopupSize();
    assert.equal(fits, 1); assert.equal(refreshes, 1);
    const service = new env.CC.Service();
    let changes = 0;
    const off = service.subscribe(() => { changes++; });
    service.clearError();
    assert.equal(changes, 0);
    service.destroy(); off();
    const GLib = env.context.imports.gi.GLib;
    let lookCount = 0;
    const origFind = GLib.find_program_in_path;
    GLib.find_program_in_path = name => { lookCount++; return name === 'system-config-printer' ? '/usr/bin/system-config-printer' : origFind(name); };
    assert.equal(env.CC.optionalTool('system-config-printer'), true);
    assert.equal(env.CC.optionalTool('system-config-printer'), true);
    assert.equal(lookCount, 1);
    GLib.find_program_in_path = name => (lookCount++, name === 'system-config-printer' ? null : origFind(name));
    assert.equal(env.CC.optionalTool('system-config-printer'), false);
    assert.equal(lookCount, 2);
    app.on_applet_removed_from_panel();
});

test('theme insets and work area bound the popup instead of a fixed margin estimate', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    assert.equal(app.menu.customStyleClass, 'cc-popup');
    assert.equal(app.menu.actor.classes.has('cc-popup'), true);
    app.menu.box = new env.Actor();
    app.menu.actor.get_theme_node = () => ({ get_horizontal_padding: () => 20, get_vertical_padding: () => 30,
        get_border_width: () => 2, get_margin: () => 8 });
    app.menu.box.get_theme_node = () => ({ get_horizontal_padding: () => 12, get_vertical_padding: () => 40,
        get_border_width: () => 1, get_margin: () => 0 });
    env.context.global.workspace_manager.get_active_workspace = () => ({
        get_work_area_for_monitor: () => ({ x: 0, y: 50, width: 600, height: 650 }) });
    app.preferences.set('popup-width', 800); v.fit(); v.refresh();
    assert.equal(v.width, 514, 'theme horizontal insets, root padding and safety margin are reserved');
    assert.equal(v.availableHeight, 554, 'theme vertical insets include margins, borders and padding');
    app.preferences.set('flexible-height', false); app.preferences.set('popup-height', 1000);
    assert.match(v.root.style, /min-height: 530px;/);
    assert.equal(app.option('popup-height'), 1000, 'saved dimensions are not rewritten');
    env.context.global.ui_scale = 2; v.fit(); v.refresh();
    assert.equal(v.availableHeight, 275, 'theme metrics are converted to logical pixels once');
    assert.match(v.root.style, /min-height: 251px;/);
    app.on_applet_removed_from_panel();
});

test('theme changes refresh visible palette and layout and disconnect on removal', () => {
    const env = environment({ wifi: true }); const main = env.context.imports.ui.main;
    main.themeManager = new env.GObject();
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    let positions = 0;
    app.menu.shiftToPosition = alignment => { assert.equal(alignment, v.popupAnchor); positions++; };
    const counts = { applyTheme: 0, fit: 0, refresh: 0 };
    for (const key of Object.keys(counts)) {
        const original = v[key].bind(v); v[key] = (...args) => { counts[key]++; return original(...args); };
    }
    main.themeManager.emit('theme-set');
    assert.equal(positions, 0, 'wait for the theme stylesheet to settle'); env.flush();
    assert.ok(positions > 0, 'reposition even if the allocated size did not change');
    for (const n of Object.values(counts)) assert.ok(n > 0, 'theme changes apply without reopening');
    const previous = counts.applyTheme;
    app.menu.actor.emit('style-changed'); app.menu.actor.emit('style-changed'); env.flush();
    assert.equal(counts.applyTheme, previous + 1, 'late stylesheet changes coalesce into one final update');
    app.menu.close(); for (const key of Object.keys(counts)) counts[key] = 0;
    main.themeManager.emit('theme-set'); env.flush();
    assert.deepEqual(counts, { applyTheme: 0, fit: 0, refresh: 0 }, 'closed menus wait until the next open');
    app.menu.open(); env.flush();
    assert.ok(counts.applyTheme > 0);
    main.themeManager.emit('theme-set');
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(main.themeManager.signals.size, 0, 'no stale theme subscription');
    assert.equal(env.logs.filter(s => /resource cleanup/.test(s)).length, 0);
});

test('all footer action icons are larger and consistently aligned across popup widths and button heights', () => {
    const env = environment(), app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    for (const width of [320, 420, 800]) for (const height of [56, 64, 104]) {
        app.preferences.set('popup-width', width); app.preferences.set('footer-button-height', height);
        const buttons = v.footer.children; assert.equal(buttons.length, 4);
        for (const button of buttons) {
            const [glyph, text] = button.children[0].children;
            assert.equal(glyph.icon_size, 24);
            assert.equal(glyph.icon_type, env.context.imports.gi.St.IconType.SYMBOLIC);
            assert.equal(glyph.x_align, env.context.imports.gi.Clutter.ActorAlign.CENTER);
            assert.equal(text.x_align, env.context.imports.gi.Clutter.ActorAlign.CENTER);
            assert.equal(text.x_expand, false);
            assert.equal(button.can_focus, true); assert.ok(button.accessible_name);
        }
        assert.equal(v.width, width, 'larger icons preserve the selected popup width');
    }
    app.on_applet_removed_from_panel();
});

test('smart indicators keep the popup opening anchor on every panel orientation', () => {
    for (const orientation of [0, 1, 2, 3]) {
        const env = environment({ powerProfiles: true }), app = env.applet(16, orientation);
        const vertical = orientation === 1 || orientation === 3;
        Object.assign(app.actor, { x: 1000, y: 500, width: 180, height: 44 });
        const positions = [];
        app.menu.shiftToPosition = value => positions.push(value);
        app.menu.open(); env.flush();
        const anchor = vertical ? 500 : 1090;
        assert.equal(positions.at(-1), anchor);
        const calls = env.calls.length, writes = env.settingsWrites.length;
        Object.assign(app.actor, { x: 978, y: 478, width: 202, height: 66 });
        env.source.is_muted = true; env.source.emit('notify::is-muted');
        env.powerProfilesProxy.properties.ActiveProfile = 'performance';
        env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
        assert.equal(app.panelIcons.get('microphone').icon_name, 'microphone-sensitivity-muted-symbolic');
        assert.equal(app.panelIcons.has('power-mode'), true);
        app.view.show('power-mode'); app.view.show('home');
        app.preferences.set('popup-width', 520);
        assert.ok(positions.every(value => value === anchor), 'status, pages and width changes keep the opening anchor');
        assert.match(app.view.root.style, /min-height: 0px;/, 'height remains flexible');
        assert.equal(env.calls.length, calls); assert.equal(env.settingsWrites.length, writes);
        app.menu.close(); app.menu.open(); env.flush();
        assert.equal(positions.at(-1), anchor, 'reopening preserves the anchor despite indicator width changes');
        app.menu.close();
        env.source.is_muted = false; env.source.emit('notify::is-muted');
        env.powerProfilesProxy.properties.ActiveProfile = 'balanced';
        env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
        Object.assign(app.actor, { x: 950, y: 450, width: 230 });
        app.menu.open(); env.flush();
        assert.equal(positions.at(-1), anchor, 'status changes while closed also preserve the anchor');
        app.on_applet_removed_from_panel();
    }
});

test('real monitor and panel geometry changes renew only the owning popup anchor', () => {
    const env = environment(), app = env.applet(16), other = env.applet(17);
    const main = env.context.imports.ui.main, S = env.context.imports.gi.St;
    Object.assign(app.actor, { x: 1000, y: 500, width: 180 });
    Object.assign(other.actor, { x: 100, y: 0, width: 100 });
    app.menu.open(); other.menu.open(); env.flush();
    Object.assign(app.actor, { x: 600, y: 200, width: 120 });
    main.layoutManager.emit('monitors-changed');
    assert.equal(app.view.popupAnchor, 660); assert.equal(other.view.popupAnchor, 150);
    app.actor.x = 400; app.on_panel_height_changed(); assert.equal(app.view.popupAnchor, 460);
    app.on_orientation_changed(S.Side.LEFT); assert.equal(app.view.popupAnchor, 200);
    app.actor.y = 120; app.view.refresh(); assert.equal(app.view.popupAnchor, 200);
    app.on_orientation_changed(S.Side.TOP); assert.equal(app.view.popupAnchor, 460);
    app.on_applet_removed_from_panel(); other.on_applet_removed_from_panel();
});

test('closed popups renew their anchor after actual panel and monitor changes', () => {
    const env = environment(), app = env.applet(), S = env.context.imports.gi.St;
    const positions = []; app.menu.shiftToPosition = value => positions.push(value);
    app.menu.open(); env.flush(); app.menu.close(); positions.length = 0;
    for (const change of [
        () => env.context.imports.ui.main.layoutManager.emit('monitors-changed'),
        () => app.on_panel_height_changed(),
        () => app.on_orientation_changed(S.Side.LEFT),
        () => app.on_applet_added_to_panel()
    ]) {
        change();
        assert.equal(app.view.popupAnchor, -1, 'invalidate without measuring a hidden or moving source');
        assert.equal(positions.length, 0, 'closed popup is not repositioned');
        Object.assign(app.actor, { x: 700, y: 300, width: 120 });
        app.menu.open(); env.flush();
        assert.equal(positions.at(-1), app.orientation === S.Side.LEFT ? 300 : 760);
        app.menu.close(); positions.length = 0;
    }
    app.on_applet_removed_from_panel();
});

test('reopening constrains a stale anchor to the actual indicator group without shifting an open popup', () => {
    for (const orientation of [0, 1, 2, 3]) {
        const env = environment(), app = env.applet(16, orientation);
        const vertical = orientation === 1 || orientation === 3;
        Object.assign(app.actor, { x: 1000, y: 500, width: 180, height: 100 });
        app.menu.open(); env.flush();
        const initial = app.view.popupAnchor;
        Object.assign(app.actor, { x: 1150, y: 650, width: 30, height: 30 });
        app.view.refresh(); assert.equal(app.view.popupAnchor, initial, 'open popup never follows status rearrangements');
        app.menu.close(); app.menu.open(); env.flush();
        assert.equal(app.view.popupAnchor, vertical ? 650 : 1150, 'new opening remains attached to the actual group');
        app.menu.close();
        Object.assign(app.actor, { x: 700, y: 200, width: 30, height: 30 });
        app.menu.open(); env.flush();
        assert.equal(app.view.popupAnchor, vertical ? 230 : 730, 'source bounds constrain both directions');
        app.on_applet_removed_from_panel();
    }
});

test('distance changes apply immediately, preserve alignment and reserve room on the opening axis', () => {
    const env = environment(), app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    const anchor = v.popupAnchor, width = v.width, height = v.availableHeight;
    const calls = env.calls.length, writes = env.settingsWrites.length;
    for (const gap of [0, 12, 32]) {
        app.preferences.set('popup-gap', gap);
        assert.equal(v.popupAnchor, anchor); assert.equal(v.width, width);
        assert.equal(v.availableHeight, height - Math.max(0, gap - 2));
        assert.match(v.root.style, /min-height: 0px;/);
    }
    app.on_orientation_changed(env.context.imports.gi.St.Side.LEFT);
    app.preferences.set('popup-width', 800);
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 700;
    app.preferences.set('popup-gap', 2); const normalWidth = v.width, normalHeight = v.availableHeight;
    app.preferences.set('popup-gap', 32);
    assert.equal(v.width, normalWidth - 30); assert.equal(v.availableHeight, normalHeight);
    assert.equal(env.calls.length, calls); assert.equal(env.settingsWrites.length, writes);
    app.on_applet_removed_from_panel();
});
