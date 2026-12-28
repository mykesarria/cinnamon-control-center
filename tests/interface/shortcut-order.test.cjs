'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const defaults = ['network', 'wifi', 'virtual-networks', 'bluetooth', 'vpn', 'airplane', 'power-mode',
    'microphone', 'notifications', 'nightlight', 'keyboard', 'monitors'];
const entries = ids => ids.map(id => ({ id }));
const order = view => Array.from(view.tileKeys);
const unavailableInFixture = ['virtual-networks', 'monitors'];

test('available default shortcuts use the requested row-major order', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true, keyboardBrightness: true });
    const app = env.applet(); app.menu.open(); env.flush();
    assert.deepEqual(Array.from(env.CC.DEFAULT_SHORTCUT_ORDER), defaults);
    assert.deepEqual(app.option('shortcut-order'), entries(defaults));
    assert.deepEqual(order(app.view), defaults.filter(id => !['vpn', ...unavailableInFixture].includes(id)));
    app.view.grid.children.forEach((actor, index) => {
        assert.equal(actor.layoutCell.row, Math.floor(index / 2));
        assert.equal(actor.layoutCell.col, index % 2);
    });
    app.on_applet_removed_from_panel();
});

test('configured VPN follows Bluetooth and precedes Airplane mode by default', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true, keyboardBrightness: true });
    env.client.get_connections = () => [{
        get_connection_type: () => 'vpn', get_uuid: () => 'test-uuid', get_id: () => 'Work VPN'
    }];
    const app = env.applet(); app.menu.open(); env.flush();
    assert.deepEqual(order(app.view), defaults.filter(id => !unavailableInFixture.includes(id)));
    app.on_applet_removed_from_panel();
});

test('reordering is immediate, preserves focus and never operates system controls', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true, keyboardBrightness: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const focused = app.view.tiles.get('network').main;
    focused.grab_key_focus();
    const calls = env.calls.length;
    const writes = env.settingsWrites.length;
    const custom = [...defaults].reverse();
    app.preferences.set('shortcut-order', entries(custom));
    assert.deepEqual(order(app.view), custom.filter(id => !['vpn', ...unavailableInFixture].includes(id)));
    assert.equal(env.context.global.stage.get_key_focus(), app.view.settingsButton,
        'focus moves safely when the reordered item leaves the visible page');
    assert.equal(app.menu.isOpen, true);
    assert.equal(env.calls.length, calls);
    assert.equal(env.settingsWrites.length, writes);
    app.on_applet_removed_from_panel();
});

test('hidden shortcuts keep their saved position when enabled again', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true, keyboardBrightness: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const custom = ['nightlight', 'wifi', ...defaults.filter(id => !['nightlight', 'wifi'].includes(id))];
    app.preferences.set('shortcut-order', entries(custom));
    app.preferences.set('show-wifi', false);
    assert.deepEqual(order(app.view), custom.filter(id => !['wifi', 'vpn', ...unavailableInFixture].includes(id)));
    assert.deepEqual(app.option('shortcut-order'), entries(custom));
    app.preferences.set('show-wifi', true);
    assert.deepEqual(order(app.view), custom.filter(id => !['vpn', ...unavailableInFixture].includes(id)));
    app.on_applet_removed_from_panel();
});

test('invalid, duplicate and incomplete saved orders keep every known shortcut once', () => {
    const { CC } = environment();
    for (const value of [undefined, null, 'wifi', {}, 42])
        assert.deepEqual(Array.from(CC.shortcutOrder(value)), defaults);
    assert.deepEqual(Array.from(CC.shortcutOrder([
        { id: 'nightlight' }, { id: 'nightlight' }, null, 5, {}, { id: 'unknown' }, { id: false }
    ])), ['nightlight', ...defaults.filter(id => id !== 'nightlight')]);
});

test('an unavailable VPN appears in its saved position when a profile is added', () => {
    const env = environment();
    const app = env.applet(); app.menu.open(); env.flush();
    app.preferences.set('shortcut-order', entries(['vpn', ...defaults.filter(id => !['vpn', 'monitors'].includes(id))]));
    assert.equal(order(app.view).includes('vpn'), false);
    env.client.get_connections = () => [{
        get_connection_type: () => 'vpn', get_uuid: () => 'test-uuid', get_id: () => 'Work VPN'
    }];
    env.client.emit('connection-added'); env.flush();
    assert.equal(order(app.view)[0], 'vpn');
    app.on_applet_removed_from_panel();
});
