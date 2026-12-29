'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function iconEnvironment() {
    const env = environment({ battery: true });
    env.context.imports.gi.St.IconType.FULLCOLOR = 2;
    env.context.global.settings.get_string = () => 'distribution-logo';
    env.context.imports.gi.Gtk.IconTheme = { get_default: () => ({ lookup_icon: name =>
        ['distribution-logo', 'custom-symbolic', 'menu-logo', 'other-menu-logo', 'start-here-symbolic'].includes(name) ? {} : null }) };
    env.context.imports.ui.appletManager = { getRunningInstancesForUuid: () => [] };
    return env;
}

/** The look-up answers later, as on a slow or network folder. */
const waiting = [];
function pictureFile(path, exists, asked) {
    return { path, query_info_async(_attributes, _flags, _priority, _cancellable, callback) { asked(); waiting.push(() => callback(this, {})); },
        query_info_finish() { if (!exists) throw new Error('No such file'); return {}; } };
}
const answer = () => { for (const callback of waiting.splice(0)) callback(); };

test('home shows the automatic distribution icon without Quick controls and details keep their titles', () => {
    const env = iconEnvironment(), app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    assert.equal(app.option('header-custom'), false);
    assert.equal(view.title.text, ''); assert.equal(view.homeIcon.visible, true);
    assert.equal(view.homeIcon.icon_name, 'distribution-logo'); assert.equal(view.homeIcon.icon_size, 24);
    assert.equal(view.homeIcon.icon_type, env.context.imports.gi.St.IconType.FULLCOLOR);
    const width = view.root.style;
    view.show('network'); assert.equal(view.homeIcon.visible, false); assert.equal(view.title.text, 'Ethernet');
    view.show('home'); assert.equal(view.homeIcon.visible, true); assert.equal(view.title.text, '');
    assert.equal(view.root.style, width);
    app.on_applet_removed_from_panel();
});

test('automatic icon uses the native menu on the same panel and follows its changes on refresh', () => {
    const env = iconEnvironment(), app = env.applet(); const panel = {};
    app.panel = panel;
    const menu = { panel, menuCustom: true, menuIcon: 'menu-logo' };
    env.context.imports.ui.appletManager.getRunningInstancesForUuid = uuid => {
        assert.equal(uuid, 'menu@cinnamon.org');
        return [{ panel: {}, menuCustom: true, menuIcon: 'other-menu-logo' }, menu];
    };
    app.view.refresh(); assert.equal(app.view.homeIcon.icon_name, 'menu-logo');
    menu.menuIcon = 'custom-symbolic'; app.view.refresh();
    assert.equal(app.view.homeIcon.icon_name, 'custom-symbolic');
    assert.equal(app.view.homeIcon.icon_type, env.context.imports.gi.St.IconType.SYMBOLIC);
    menu.menuCustom = false; app.view.refresh();
    assert.equal(app.view.homeIcon.icon_name, 'distribution-logo');
    app.on_applet_removed_from_panel();
});

test('header customization changes icon and plain text immediately and can return to automatic mode', () => {
    const env = iconEnvironment(), app = env.applet(); app.menu.open(); env.flush();
    const writes = env.settingsWrites.length, calls = env.calls.length;
    app.preferences.set('header-custom', true);
    app.preferences.set('header-icon', 'custom-symbolic'); app.preferences.set('header-text', 'My system');
    assert.equal(app.view.title.text, 'My system'); assert.equal(app.view.homeIcon.icon_name, 'custom-symbolic');
    app.view.show('network'); assert.equal(app.view.title.text, 'Ethernet');
    app.preferences.set('header-text', '<b>Plain text</b>'); assert.equal(app.view.title.text, 'Ethernet');
    app.view.show('home'); assert.equal(app.view.title.text, '<b>Plain text</b>');
    app.preferences.set('header-text', ''); assert.equal(app.view.title.text, '');
    assert.equal(app.view.homeIcon.visible, true);
    app.preferences.set('header-custom', false);
    assert.equal(app.view.homeIcon.icon_name, 'distribution-logo'); assert.equal(app.view.title.text, '');
    assert.equal(app.option('header-text'), ''); assert.equal(app.option('header-icon'), 'custom-symbolic');
    assert.equal(env.settingsWrites.length, writes); assert.equal(env.calls.length, calls);
    app.on_applet_removed_from_panel();
});

test('file icons are bounded by the St icon size and are not queried on unrelated refreshes', () => {
    const env = iconEnvironment(); let queries = 0;
    env.context.imports.gi.Gio.File = { new_for_path: path => pictureFile(path, path === '/tmp/logo.png', () => queries++) };
    env.context.imports.gi.Gio.FileIcon = class { constructor({ file }) { this.file = file; } };
    const app = env.applet(); app.preferences.set('header-custom', true);
    app.preferences.set('header-icon', '/tmp/logo.png'); answer();
    assert.equal(app.view.homeIcon.gicon.file.path, '/tmp/logo.png'); assert.equal(app.view.homeIcon.icon_size, 24);
    const count = queries; app.view.refresh(); app.view.refresh(); assert.equal(queries, count);
    app.preferences.set('header-icon', '/tmp/deleted-logo.png'); answer();
    assert.equal(app.view.homeIcon.gicon, null); assert.equal(app.view.homeIcon.icon_name, 'start-here-symbolic');
    app.preferences.set('header-icon', 'custom-symbolic');
    assert.equal(app.view.homeIcon.gicon, null); assert.equal(app.view.homeIcon.icon_name, 'custom-symbolic');
    app.on_applet_removed_from_panel();
});

test('a late answer about a picture cannot replace a newer choice or touch a removed applet', () => {
    const env = iconEnvironment();
    env.context.imports.gi.Gio.File = { new_for_path: path => pictureFile(path, path === '/tmp/logo.png', () => {}) };
    const app = env.applet(); app.preferences.set('header-custom', true);
    for (const path of ['/tmp/logo.png', '/tmp/deleted-logo.png']) {
        app.preferences.set('header-icon', path); app.preferences.set('header-icon', 'custom-symbolic'); answer();
        assert.equal(app.view.homeIcon.icon_name, 'custom-symbolic'); assert.equal(app.view.homeIcon.gicon, null);
    }
    app.preferences.set('header-icon', '/tmp/logo.png'); const icon = app.view.homeIcon;
    app.on_applet_removed_from_panel(); answer(); assert.equal(icon.gicon, null);
});

test('missing menu APIs and invalid icons fall back safely without changing popup dimensions', () => {
    const env = iconEnvironment(); delete env.context.imports.ui.appletManager;
    const app = env.applet(); app.menu.open(); env.flush(); const width = app.view.root.style;
    assert.equal(app.view.homeIcon.icon_name, 'distribution-logo');
    env.context.global.settings.get_string = () => { throw new Error('No menu settings'); };
    app.view.refresh();
    assert.equal(app.view.homeIcon.icon_name, 'start-here-symbolic');
    app.preferences.set('header-custom', true);
    for (const value of ['does-not-exist', '\0bad', 'A'.repeat(4097), null, 42]) {
        app.preferences.set('header-icon', value);
        assert.equal(app.view.homeIcon.icon_name, 'start-here-symbolic');
        assert.equal(app.view.root.style, width);
    }
    app.preferences.set('header-text', 'A'.repeat(1000));
    assert.equal(app.view.title.text.length, 160); assert.equal(app.view.root.style, width);
    app.on_applet_removed_from_panel();
});

test('custom header icon size updates independently of the icon source and clamps invalid settings', () => {
    const env = iconEnvironment(), app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    assert.equal(app.option('header-icon-size'), 24);
    app.preferences.set('header-icon-size', 48);
    assert.equal(v.homeIcon.icon_size, 24, 'automatic header retains its default size');
    app.preferences.set('header-custom', true);
    app.preferences.set('header-icon', 'custom-symbolic');
    const source = v.homeIcon.icon_name, width = v.root.style;
    for (const [requested, expected] of [[16,16],[32,32],[48,48],[999999,48],[-999,16],[25.7,26],
        [NaN,24],[Infinity,24],[null,24],['48',24],[undefined,24]]) {
        app.preferences.set('header-icon-size', requested);
        assert.equal(v.homeIcon.icon_size, expected);
        assert.equal(v.homeIcon.icon_name, source);
        assert.equal(v.root.style, width, 'size does not change the fixed popup width');
    }
    app.preferences.set('header-icon-size', 48);
    app.preferences.set('header-custom', false); assert.equal(v.homeIcon.icon_size, 24);
    app.preferences.set('header-custom', true); assert.equal(v.homeIcon.icon_size, 48);
    v.show('network'); assert.equal(v.homeIcon.visible, false); assert.equal(v.title.text, 'Ethernet');
    v.show('home'); assert.equal(v.homeIcon.icon_size, 48);
    app.on_applet_removed_from_panel();
});

test('large header icons reserve extra title space and file icons stay bounded', () => {
    const env = iconEnvironment(); let queries = 0;
    env.context.imports.gi.Gio.File = { new_for_path: path => pictureFile(path, path.startsWith('/tmp/'), () => queries++) };
    env.context.imports.gi.Gio.FileIcon = class { constructor({ file }) { this.file = file; } };
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('popup-width', 320); app.preferences.set('header-custom', true);
    app.preferences.set('header-text', 'A'.repeat(160)); app.preferences.set('header-icon', '/tmp/wide-logo.svg'); answer();
    const budget = () => Number(/max-width: (\d+)px/.exec(v.title.style)[1]);
    const initial = budget(), count = queries;
    app.preferences.set('header-icon-size', 999999);
    assert.equal(v.homeIcon.icon_size, 48);
    assert.equal(budget(), initial - 24, 'text makes room for the larger icon');
    assert.equal(queries, count, 'size changes do not reload the image');
    assert.equal(v.homeIcon.gicon.file.path, '/tmp/wide-logo.svg');
    assert.equal(v.title.clutter_text.ellipsize, env.context.imports.gi.Pango.EllipsizeMode.END);
    app.on_applet_removed_from_panel();
});
