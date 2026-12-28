'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t) {
    const env = environment(), app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    const drive = { is_removable: () => true, can_eject: () => false };
    const volume = { get_drive: () => drive, get_name: () => 'USB de avaliação',
        get_uuid: () => 'test-usb', get_mount: () => null, can_mount: () => true };
    env.monitor.volumes = [volume]; app.view.refresh();
    return { env, app, view: app.view };
}

test('the disappearing removable-device summary returns focus to a visible control', t => {
    const { env, view } = fixture(t);
    view.drivesRow.grab_key_focus(); env.monitor.volumes = []; view.refresh();
    assert.equal(view.drivesRow.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('an empty removable-device list does not retain focus in a zero-height list', t => {
    const { env, view } = fixture(t); view.show('drives');
    assert.equal(view.detailSectionTitle.text, 'Removable devices');
    view.list.items.values().next().value.actionButton.grab_key_focus();
    env.monitor.volumes = []; view.refresh();
    assert.equal(view.detailEmpty.visible, true);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('session action buttons are disabled while the native dialog request is pending', t => {
    const { env, app, view } = fixture(t), bus = env.context.imports.gi.Gio.DBus.session;
    const original = bus.call;
    bus.call = function (...args) { if (args[3] === 'Lock') return; return original.apply(this, args); };
    app.services.desktop.lock(); view.refresh();
    const buttons = view.footer.get_children();
    for (const index of [0, 2, 3]) assert.equal(buttons[index].reactive, false, String(index));
    assert.equal(buttons[1].reactive, true, 'settings remain available');
});

test('system policy disables custom command tiles and power capability controls the footer action', t => {
    const { app, view } = fixture(t), desktop = app.services.desktop;
    app.preferences.set('custom-shortcuts', [{ id: 'test', name: 'Teste', command: 'example-app', icon: 'system-run-symbolic', enabled: true }]);
    Object.defineProperty(desktop, 'canRunCustomCommand', { value: false, configurable: true });
    Object.defineProperty(desktop, 'canPowerDialog', { value: false, configurable: true });
    view.refresh();
    assert.equal(view.tiles.get('custom:test').main.reactive, false);
    assert.equal(view.footer.get_children()[3].reactive, false);
});

test('a partial native xlet registration is removed when registration throws', t => {
    const { env, app } = fixture(t), manager = env.context.imports.ui.main.keybindingManager;
    const registrations = new Set();
    manager.addXletHotKey = (owner) => { registrations.add(owner.instance_id); throw new Error('RegistrationFailed'); };
    manager.removeXletHotKey = owner => registrations.delete(owner.instance_id);
    app.on_applet_added_to_panel(); app.preferences.set('key-open', '<Super>q');
    assert.equal(registrations.size, 0);
    assert.equal(env.hotkeys.size, 0);
});

test('the captive-portal action follows the system policy for URL handlers', t => {
    const { app, view } = fixture(t);
    Object.defineProperty(app.services.network, 'portal', { value: true, configurable: true });
    Object.defineProperty(app.services.desktop, 'canOpenUri', { value: false, configurable: true });
    view.show('wifi'); view.refresh();
    assert.equal(view.networkLoginAction.visible, true);
    assert.equal(view.networkLoginAction.reactive, false);
});

test('a section heading that only repeats the page title is not shown', t => {
    const { view } = fixture(t);
    view.show('drives');
    assert.equal(view.title.text, 'Removable devices');
    assert.equal(view.detailSectionHeader.visible, false, '"Removable devices" twice in a row');
    assert.ok(view.list.items.size > 0, 'the devices are still listed');
    view.show('power-mode');
    assert.equal(view.detailSectionHeader.visible, false, '"Power mode" twice in a row');
    view.show('printers');
    assert.equal(view.detailSectionHeader.visible, true, 'a heading that adds information stays');
});
