'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const button = (id, command = 'app "two words"') => ({ id, name: 'My button', icon: 'system-run-symbolic', command, enabled: true });
const userLaunches = env => env.launched.filter(argv => !(argv[0] === 'python3' && argv[1] === '/test/applet/printer-status.py' && argv[2] === '--capabilities'));

test('custom buttons appear only when enabled and leave sliders, footer and viewport intact', () => {
    const env = environment({ wifi: true, bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, footer = view.footer.get_children(), style = view.root.style;
    app.preferences.set('custom-shortcuts', [button('first'), { ...button('hidden'), enabled: false }, button('last')]);
    assert.ok(view.tiles.has('custom:first'));
    assert.ok(!view.tiles.has('custom:hidden'));
    view.tileNext.emit('clicked');
    assert.deepEqual(view.grid.children.slice(-2), [view.tiles.get('custom:first').actor, view.tiles.get('custom:last').actor]);
    assert.equal(view.output.actor.visible, true);
    assert.deepEqual(view.footer.get_children(), footer);
    assert.equal(view.root.style, style);
    assert.deepEqual(userLaunches(env), [], 'saving never executes a custom command');
    assert.equal(view.tiles.get('custom:first').indicator, null);
    app.on_applet_removed_from_panel();
});

test('button click parses arguments once and runs the resolved program from home, without a shell', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    app.preferences.set('custom-shortcuts', [button('test')]);
    app.view.tiles.get('custom:test').main.emit('clicked');
    assert.deepEqual(userLaunches(env), [['/usr/bin/app', 'app', 'two words']]);
    const { cwd, flags } = env.spawned.at(-1), SpawnFlags = env.context.imports.gi.GLib.SpawnFlags;
    assert.equal(cwd, '/home/test');
    assert.ok(flags & SpawnFlags.FILE_AND_ARGV_ZERO, 'argv[0] keeps the typed name; the file is the resolved path');
    assert.equal(flags & SpawnFlags.SEARCH_PATH, 0, 'no second PATH lookup at spawn time');
    assert.equal(app.menu.isOpen, false);
    app.on_applet_removed_from_panel();
});

test('editing uses the current command and disabling invalidates stale callbacks', () => {
    const env = environment(); const app = env.applet();
    env.context.imports.gi.GLib.shell_parse_argv = command => [true, [command]];
    app.preferences.set('custom-shortcuts', [button('test', 'old-app')]);
    const tile = app.view.tiles.get('custom:test');
    app.preferences.set('custom-shortcuts', [button('test', 'new-app')]);
    tile.main.emit('clicked');
    assert.deepEqual(userLaunches(env), [['/usr/bin/new-app', 'new-app']]);
    app.preferences.set('custom-shortcuts', [{ ...button('test'), enabled: false }]);
    tile.main.emit('clicked');
    assert.deepEqual(userLaunches(env), [['/usr/bin/new-app', 'new-app']]);
    app.on_applet_removed_from_panel();
});

test('removing a focused custom button safely moves focus and preserves the menu', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    app.preferences.set('custom-shortcuts', [button('test')]);
    const tile = app.view.tiles.get('custom:test'); tile.main.grab_key_focus();
    app.preferences.set('custom-shortcuts', []);
    assert.equal(tile.actor.destroyed, true);
    assert.equal(app.menu.isOpen, true);
    assert.equal(env.context.global.stage.get_key_focus(), app.view.settingsButton);
    app.on_applet_removed_from_panel();
});

test('file icons use Gio.FileIcon and malformed data never creates executable buttons', () => {
    const env = environment(); const app = env.applet();
    const Gio = env.context.imports.gi.Gio;
    Gio.File = { new_for_path: path => ({ path }) }; Gio.FileIcon = { new: file => ({ file }) };
    app.preferences.set('custom-shortcuts', [{ ...button('image'), icon: '/tmp/my icon.svg' }]);
    assert.equal(app.view.tiles.get('custom:image').image.gicon.file.path, '/tmp/my icon.svg');
    for (const value of [null, {}, 'bad', [null, {}, { ...button('x'), command: '' }, button('bad/id')]])
        assert.equal(env.CC.customShortcuts(value).length, 0);
    assert.equal(env.CC.customShortcuts([button('same'), button('same')]).length, 1);
    assert.equal(env.CC.customShortcuts([{ ...button('x'), command: 'a\0b' }]).length, 0);
    assert.equal(env.CC.customShortcuts([{ ...button('x'), command: 'a'.repeat(4097) }]).length, 0);
    app.on_applet_removed_from_panel();
});

test('parse and launch failures name the button and a fixed reason, never the command', () => {
    const env = environment(); const app = env.applet();
    env.context.imports.gi.GLib.shell_parse_argv = () => { throw new Error('secret command argument'); };
    app.services.desktop.runCustom(button('x', 'app secret'));
    assert.equal(app.services.desktop.error, 'My button: The command could not be read.');
    assert.ok(env.logs.every(log => !log.includes('secret')));
    env.context.imports.gi.GLib.shell_parse_argv = () => [true, ['missing-app']];
    env.context.imports.gi.GLib.spawn_async = () => { throw new Error('secret executable path'); };
    app.services.desktop.runCustom(button('x', 'missing-app'));
    assert.equal(app.services.desktop.error, 'My button: Could not start.');
    assert.ok(env.logs.every(log => !log.includes('secret')));
    app.on_applet_removed_from_panel();
    app.services.desktop.runCustom(button('x', 'app'));
    assert.deepEqual(userLaunches(env), []);
});

test('disabling standard buttons leaves the devices and fixed controls unchanged', () => {
    const env = environment({ wifi: true, bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const calls = env.calls.length, writes = env.settingsWrites.length;
    for (const key of env.CC.DEFAULT_SHORTCUT_ORDER) app.preferences.set('show-' + key, false);
    assert.equal(app.view.grid.visible, false);
    assert.equal(app.view.output.actor.visible, true);
    assert.equal(app.view.footer.visible, true);
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.calls.length, calls);
    assert.equal(env.settingsWrites.length, writes);
    app.on_applet_removed_from_panel();
});
