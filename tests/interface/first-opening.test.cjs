'use strict';
// Measured on Cinnamon 6.8 (Mint 27): the first opening after a login took 0.6 s, nearly all of it St working out the
// style of each widget for the first time. It is done beforehand, a few milliseconds at a time.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const COST = 2, SLICE = 6; // ms per widget here; the longest the shell may be held
function fixture(t) {
    const env = environment({ wifi: true, brightness: true, audioPorts: 2, defer: true }), { GLib, St } = env.context.imports.gi;
    env.context.imports.ui.main.themeManager = new env.GObject();
    let spent = 0;
    const slices = [], styled = new Map(), clock = GLib.get_monotonic_time;
    GLib.get_monotonic_time = () => clock.call(GLib) + spent * 1000;
    St.Widget.prototype.ensure_style = function () { spent += COST; styled.set(this, (styled.get(this) || 0) + 1); };
    const app = env.applet(), view = app.view, menu = app.menu;
    const wait = ms => { for (let i = 0; i < ms; i++) { const before = spent; env.advance(1); if (spent > before) slices.push(spent - before); } };
    const shown = () => { const all = []; const visit = actor => { if (!actor.visible) return; all.push(actor); actor.get_children().forEach(visit); };
        view.root.get_children().forEach(visit); return all; };
    let removed = false;
    const remove = () => { if (!removed) { removed = true; app.on_applet_removed_from_panel(); env.flush(); } };
    t.after(remove);
    return { env, app, view, menu, wait, shown, slices, styled, remove };
}

test('the home is styled before the first opening, in short slices, and only what it shows', t => {
    const { view, wait, shown, slices, styled } = fixture(t);
    wait(500);
    assert.equal(slices.length, 0, 'loading and logging in come first');
    wait(12000);
    const missing = shown().filter(actor => !styled.has(actor));
    assert.equal(missing.length, 0, missing.map(actor => actor.style_class).join(', '));
    assert.ok(shown().length > 60, 'the tiles and levels are there: ' + shown().length);
    assert.ok(slices.length > 5 && Math.max(...slices) <= SLICE + COST, 'slices of ' + Math.max(...slices) + ' ms');
    assert.equal([...styled.values()].filter(times => times > 2).length, 0, 'once, and once more after the fit');
    assert.equal(styled.has(view.wifiList.actor), false, 'pages that may never be opened are left alone');
    const total = slices.length;
    wait(20000);
    assert.equal(slices.length, total, 'and it ends there');
});

test('a short screen is already fitted when the popup is first asked for', t => {
    const { env, app, view, wait } = fixture(t);
    env.context.imports.ui.main.layoutManager.primaryMonitor.height = 600;
    const read = []; for (const key of ['applyTheme', 'fit']) { const own = view[key]; view[key] = function (...args) { read.push(key); return own.apply(this, args); }; }
    wait(12000);
    assert.deepEqual(read, ['applyTheme', 'fit'], 'with the theme already known, as an opening does');
    assert.ok(view.availableHeight < 600, 'room of this screen: ' + view.availableHeight);
    read.length = 0; app.menu.open();
    assert.deepEqual(read.filter(key => key === 'applyTheme'), [], 'the opening has nothing left to read');
});

test('an opening takes over: nothing is left running behind the popup', t => {
    const { menu, wait, slices } = fixture(t);
    for (let i = 0; i < 12000 && slices.length < 2; i++) wait(1);
    assert.equal(slices.length, 2, 'half way');
    menu.open(); const before = slices.length;
    wait(12000); menu.close(); wait(12000);
    assert.equal(slices.length, before);
});

test('a theme change while closed prepares the new styles, once for a burst of signals', t => {
    const { env, menu, wait, slices } = fixture(t);
    wait(12000); const first = slices.length / 2; // loading also styles again after the fit
    const manager = env.context.imports.ui.main.themeManager;
    manager.emit('theme-set'); wait(5); manager.emit('theme-set');
    wait(12000);
    assert.ok(Math.abs(slices.length - first * 3) <= 1, first + ' then ' + (slices.length - first * 2));
    menu.open(); wait(100); const opened = slices.length;
    manager.emit('theme-set'); wait(12000);
    assert.equal(slices.length, opened, 'an open popup is restyled by St itself');
});

test('a theme change during the preparation starts it over and still ends with the fit', t => {
    const { env, view, wait, slices } = fixture(t);
    for (let i = 0; i < 12000 && slices.length < 2; i++) wait(1);
    let read = 0; const own = view.applyTheme; view.applyTheme = function () { read++; return own.call(this); };
    env.context.imports.ui.main.themeManager.emit('theme-set'); wait(12000);
    assert.equal(read, 1);
});

test('removing the applet half way stops it', t => {
    const { wait, slices, remove } = fixture(t);
    for (let i = 0; i < 12000 && slices.length < 2; i++) wait(1);
    remove(); const before = slices.length;
    wait(12000);
    assert.equal(slices.length, before);
});
