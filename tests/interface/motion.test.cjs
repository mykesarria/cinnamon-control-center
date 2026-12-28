'use strict';
// Short, optional motion: pages slide in a few pixels and fade, new rows fade in, a connecting
// item pulses. Only opacity and translation move (never size), and nothing moves when the
// system turns animations off or the actor is not on screen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment, root } = require('../harness.cjs');

function openApp(options = { wifi: true }) {
    const env = environment(options); const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    for (const actor of [v.home, v.detail, v.grid, v.levelsBox, v.wifiList.actor, v.list.actor]) actor.mapped = true;
    const easesOf = actor => env.eases.filter(entry => entry.actor === actor);
    const cleanup = () => { app.on_applet_removed_from_panel(); env.flush(); };
    return { env, app, v, easesOf, cleanup };
}

test('a page opened from home slides in from the trailing side and fades in; Back slides from the other side', () => {
    const { env, v, easesOf, cleanup } = openApp();
    v.show('wifi');
    assert.equal(v.detail.opacity, 0); assert.equal(v.detail.translation_x, 16);
    const [entry] = easesOf(v.detail);
    assert.equal(entry.params.opacity, 255); assert.equal(entry.params.translation_x, 0);
    assert.ok(entry.params.duration >= 150 && entry.params.duration <= 200);
    env.flush();
    assert.equal(v.detail.opacity, 255); assert.equal(v.detail.translation_x, 0);
    v.back.emit('clicked');
    assert.equal(v.home.translation_x, -16);
    env.flush();
    assert.equal(v.home.opacity, 255); assert.equal(v.home.translation_x, 0);
    assert.equal(easesOf(v.home)[0].params.translation_x, 0);
    for (const entry of env.eases) assert.ok(!('width' in entry.params) && !('height' in entry.params), 'size is never animated');
    cleanup();
});

test('pages slide the same visible distance on a screen with doubled scale', () => {
    const { env, v, cleanup } = openApp();
    env.context.global.ui_scale = 2; v.show('wifi');
    assert.equal(v.detail.translation_x, 32); env.flush(); assert.equal(v.detail.translation_x, 0);
    cleanup();
});

test('with animations off, or before the popup is on screen, pages switch at once', () => {
    const { env, v, easesOf, cleanup } = openApp();
    env.stSettings.animations_enabled = false;
    v.show('wifi');
    assert.equal(easesOf(v.detail).length, 0);
    assert.equal(v.detail.opacity, 255); assert.equal(v.detail.translation_x || 0, 0);
    env.stSettings.animations_enabled = true;
    v.detail.mapped = false; v.home.mapped = false;
    v.back.emit('clicked');
    assert.equal(easesOf(v.home).length, 0);
    cleanup();
});

test('a page hidden in the middle of its entrance is left settled for the next opening', () => {
    const { env, v, cleanup } = openApp();
    v.show('wifi');
    assert.equal(v.detail.opacity, 0);
    v.detail.mapped = false; v.detail.emit('notify::mapped');
    assert.equal(v.detail.opacity, 255); assert.equal(v.detail.translation_x, 0);
    assert.equal(v.detail.transitions.size, 0);
    env.flush(); cleanup();
});

test('changing the page of buttons slides the grid in the direction of travel', () => {
    const { env, app, v, easesOf, cleanup } = openApp({ wifi: true, bluetooth: true });
    app.preferences.set('buttons-per-page', 2); env.flush();
    v.tileNext.emit('clicked', 1);
    assert.equal(easesOf(v.grid).length, 1); assert.equal(v.grid.translation_x, 16);
    env.flush();
    v.tilePrevious.emit('clicked', 1);
    assert.equal(v.grid.translation_x, -16);
    env.flush();
    assert.equal(v.grid.translation_x, 0); assert.equal(v.grid.opacity, 255);
    cleanup();
});

test('a row added to a list already on screen fades in; rows built with the page do not', () => {
    const env = environment(), CC = env.CC;
    const list = new CC.KeyedList(); list.actor.mapped = true;
    const row = key => ({ key, name: key, detail: '', icon: 'network-wireless-symbolic', rowAction: true });
    list.update([row('a')]);
    assert.equal(env.eases.length, 0, 'the first rows of a list arrive with their page');
    list.update([row('a'), row('b')]);
    const added = list.actor.get_children()[1];
    assert.equal(added.opacity, 0);
    assert.equal(env.eases.filter(entry => entry.actor === added).length, 1);
    env.flush(); assert.equal(added.opacity, 255);
    const kept = list.actor.get_children()[0];
    assert.equal(env.eases.filter(entry => entry.actor === kept).length, 0, 'rows already shown never blink');
    env.stSettings.animations_enabled = false;
    list.update([row('a'), row('b'), row('c')]);
    assert.equal(list.actor.get_children()[2].opacity, 255);
});

test('rows that arrive while their page is still sliding in do not fade on their own', () => {
    const { env, v, cleanup } = openApp();
    v.show('vpn');
    const before = env.eases.length;
    v.list.update([{ key: 'x', name: 'Work', detail: '', icon: 'network-vpn-symbolic', rowAction: true }]);
    v.list.update([{ key: 'x', name: 'Work', detail: '', icon: 'network-vpn-symbolic', rowAction: true },
        { key: 'y', name: 'Home', detail: '', icon: 'network-vpn-symbolic', rowAction: true }]);
    assert.equal(env.eases.slice(before).filter(entry => entry.actor !== v.detail).length, 0);
    env.flush(); cleanup();
});

test('a tile icon that changes fades in; the first icon and a hidden tile do not', () => {
    const env = environment(), CC = env.CC;
    const tile = new CC.Tile(() => {}, null, true);
    const image = tile.image; image.mapped = true;
    const state = icon => ({ title: 'Wi-Fi', subtitle: '', icon, active: false, enabled: true });
    tile.update(state('network-wireless-disabled-symbolic'));
    assert.equal(env.eases.length, 0);
    tile.update(state('network-wireless-symbolic'));
    assert.equal(image.opacity, 0); env.flush(); assert.equal(image.opacity, 255);
    image.mapped = false;
    tile.update(state('network-wireless-disabled-symbolic'));
    assert.equal(image.opacity, 255); assert.equal(env.eases.length, 1);
});

test('a connecting tile and row pulse until the connection settles, and stop without animations', () => {
    const env = environment(), CC = env.CC;
    const tile = new CC.Tile(() => {}, null, true), image = tile.image; image.mapped = true;
    const state = busy => ({ title: 'Wi-Fi', subtitle: '', icon: 'network-wireless-symbolic', active: true, enabled: true, busy });
    tile.update(state(true));
    const pulse = tile.pulse.timeline;
    assert.equal(pulse.is_playing(), true);
    pulse.tick(pulse.duration / 2);
    assert.ok(image.opacity < 160, 'half-way through the pulse the icon is dim');
    tile.update(state(false));
    assert.equal(pulse.is_playing(), false); assert.equal(image.opacity, 255);
    env.stSettings.animations_enabled = false; env.stSettings.emit('notify::animations-enabled');
    tile.update(state(true));
    assert.equal(pulse.is_playing(), false); assert.equal(image.opacity, 255);
    env.stSettings.animations_enabled = true; env.stSettings.emit('notify::animations-enabled');
    assert.equal(pulse.is_playing(), true);
    image.mapped = false; image.emit('notify::mapped');
    assert.equal(pulse.is_playing(), false, 'nothing runs while the popup is closed');
    tile.actor.destroy();

    const list = new CC.KeyedList();
    list.update([{ key: 'w', name: 'Home', detail: 'Connecting...', icon: 'network-wireless-symbolic', rowAction: true, connecting: true }]);
    const row = [...list.items.values()][0]; row.image.mapped = true; row.image.emit('notify::mapped');
    assert.equal(row.pulse.timeline.is_playing(), true);
    list.update([{ key: 'w', name: 'Home', detail: 'Connected', icon: 'network-wireless-symbolic', rowAction: true, active: true }]);
    assert.equal(row.pulse.timeline.is_playing(), false); assert.equal(row.image.opacity, 255);
});

test('the Wi-Fi tile and the Wi-Fi row being connected are marked busy', () => {
    const { env, app, v, cleanup } = openApp();
    const s = app.services.network;
    Object.defineProperty(s, 'wifiConnecting', { get: () => true, configurable: true });
    v.refresh(); env.flush();
    assert.equal(v.tiles.get('wifi').pulse?.timeline?.is_playing?.() ?? false, false, 'tile image is not on screen in the harness');
    assert.equal(v.tiles.get('wifi').busy, true);
    cleanup();
});

test('switching on and off eases colours a little longer than a hover', () => {
    const css = fs.readFileSync(path.join(root, 'package/stylesheet.css'), 'utf8');
    for (const selector of ['.cc-tile-shell', '.cc-tile', '.cc-tile-badge', '.cc-tile-arrow', '.cc-selectable-row']) {
        const block = css.match(new RegExp('^' + selector.replace(/[.-]/g, '\\$&') + ' \\{([^}]*)\\}', 'm'));
        assert.ok(block, selector);
        assert.match(block[1], /transition-duration: 150ms;/, selector);
    }
});
