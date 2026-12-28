'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const variant = (env, value) => new env.context.imports.gi.GLib.Variant('', value);

function keyboardApp(options = {}) {
    const env = environment({ keyboardBrightness: true, ...options }); const app = env.applet(); app.menu.open(); env.flush();
    return { env, app, keyboard: app.services.power.keyboard };
}

test('three-level keyboard exposes 0%, 50% and 100% and sends raw supported integers', () => {
    const { env, app, keyboard } = keyboardApp();
    app.view.tiles.get('keyboard').arrow.emit('clicked');
    assert.equal(app.view.current, 'keyboard'); assert.equal(app.view.keyboardBrightness, undefined);
    assert.deepEqual(Array.from(keyboard.levels, l => l.name), ['0%', '50%', '100%']);
    assert.deepEqual(Array.from(app.view.list.items.keys()), ['0', '1', '2']);
    keyboard.setLevel(43); env.flush();
    assert.equal(keyboard.brightness, .5);
    app.view.list.items.get('2').actor.emit('clicked'); env.flush();
    assert.equal(keyboard.level, 2); assert.equal(app.view.tiles.get('keyboard').subtitle.text, '100%');
    const writes = env.calls.filter(c => c.method === 'SetBrightness');
    assert.equal(writes.length, 1); assert.equal(writes[0].params.deep_unpack()[0], 2);
    assert.equal(writes[0].iface, 'org.freedesktop.UPower.KbdBacklight');
    assert.equal(env.calls.some(c => c.method === 'SetPercentage'), false);
    app.on_applet_removed_from_panel();
});

test('the keyboard switch restores its last level and the card opens its details', () => {
    const { env, app, keyboard } = keyboardApp();
    keyboard.setLevel(2); env.flush();
    const tile = app.view.tiles.get('keyboard'); const before = env.calls.filter(c => c.method === 'SetBrightness').length;
    tile.arrow.emit('clicked'); env.flush(); assert.equal(env.calls.filter(c => c.method === 'SetBrightness').length, before);
    tile.main.emit('clicked'); env.flush(); assert.equal(keyboard.level, 0);
    assert.equal(tile.main.checked, false); assert.equal(tile.subtitle.text, 'Off');
    tile.main.emit('clicked'); env.flush(); assert.equal(keyboard.level, 2); assert.equal(tile.main.checked, true);
    app.on_applet_removed_from_panel();
});

test('hardware ranges determine level choices and fractional percentages never cause truncation', () => {
    for (const maximum of [1, 2, 3, 5, 6, 7, 20]) {
        const { env, app, keyboard } = keyboardApp({ keyboardMaximum: maximum });
        // Up to six choices are a list; finer hardware gets the slider instead of 7 to 21 rows.
        assert.deepEqual(Array.from(keyboard.levels, l => l.value), maximum <= 5 ? Array.from({ length: maximum + 1 }, (_, i) => i) : []);
        app.view.show('keyboard'); env.flush();
        assert.equal(app.view.keyboardLevel.actor.visible, maximum > 5);
        keyboard.setLevel(0); env.flush(); keyboard.setLevel(1); env.flush();
        assert.equal(keyboard.level, 1); assert.equal(keyboard.brightness, 1 / maximum);
        const writes = env.calls.filter(c => c.method === 'SetBrightness');
        assert.equal(writes.at(-1).params.signature, '(i)'); assert.equal(writes.at(-1).params.deep_unpack()[0], 1);
        app.on_applet_removed_from_panel();
    }
});

test('a keyboard first detected off turns on at the lowest native level', () => {
    const env = environment({ keyboardBrightness: true }); env.keyboardState.value = 0;
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('keyboard').main.emit('clicked'); env.flush();
    assert.equal(app.services.power.keyboard.level, 1);
    assert.equal(env.calls.filter(c => c.method === 'SetBrightness').at(-1).params.deep_unpack()[0], 1);
    app.on_applet_removed_from_panel();
});

test('high-resolution backlights quantize the detail adjustment to actual hardware integers', () => {
    for (const maximum of [255, 65535]) {
        const { env, app, keyboard } = keyboardApp({ keyboardMaximum: maximum }); app.view.show('keyboard');
        assert.equal(keyboard.levels.length, 0); assert.equal(app.view.keyboardLevel.actor.visible, true);
        app.view.keyboardLevel.slider.setValue(.8); app.view.keyboardLevel.slider.emit('value-changed', .8); env.flush();
        assert.equal(keyboard.level, Math.round(maximum * .8));
        assert.equal(env.calls.filter(c => c.method === 'SetBrightness').at(-1).params.deep_unpack()[0], Math.round(maximum * .8));
        app.on_applet_removed_from_panel();
    }
});

test('invalid hardware reports and unsupported or battery-only RGB peripherals never enable keyboard controls', () => {
    for (const maximum of [0, -1, NaN, Infinity, 2.5, 2147483648]) {
        const { env, app, keyboard } = keyboardApp({ keyboardMaximum: maximum });
        assert.equal(keyboard.brightnessAvailable, false); assert.equal(app.view.tileKeys.includes('keyboard'), false);
        keyboard.toggle(); keyboard.setLevel(1); env.flush();
        assert.equal(env.calls.some(c => c.method === 'SetBrightness'), false); app.on_applet_removed_from_panel();
    }
    const { env, app, keyboard } = keyboardApp({ keyboardBrightness: false, powerDevices: [{
        path: '/org/freedesktop/UPower/devices/keyboard_rgb', Type: 6, Model: 'RGB keyboard', IsPresent: true, Percentage: 80
    }] });
    assert.equal(keyboard.brightnessAvailable, false); assert.equal(app.view.tileKeys.includes('keyboard'), false);
    assert.equal(env.subprocessCalls.filter(argv => !argv.includes('--capabilities')).length, 0); app.on_applet_removed_from_panel();
});

test('external keyboard changes update the tile, selected level and restore target', () => {
    const { env, app, keyboard } = keyboardApp(); app.view.show('keyboard');
    env.keyboardState.value = 2;
    env.keyboardProxy.emit('g-signal', ':upower', 'BrightnessChangedWithSource', variant(env, [2, 'internal'])); env.flush();
    assert.equal(keyboard.level, 2); assert.equal(app.view.tiles.get('keyboard').subtitle.text, '100%');
    env.keyboardState.value = 0;
    env.keyboardProxy.emit('g-signal', ':upower', 'BrightnessChanged', variant(env, [0])); env.flush();
    keyboard.toggle(); env.flush(); assert.equal(keyboard.level, 2);
    assert.equal(env.calls.filter(c => c.method === 'SetBrightness').at(-1).params.deep_unpack()[0], 2);
    assert.equal(env.calls.some(c => c.method === 'Toggle'), false);
    app.on_applet_removed_from_panel();
});

test('invalid level requests do not invoke the backend, and in-flight actions cannot overlap', () => {
    const { env, app, keyboard } = keyboardApp();
    for (const value of [-1, 3, 1.2, NaN, Infinity]) keyboard.setLevel(value);
    assert.equal(env.calls.some(c => c.method === 'SetBrightness'), false);
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let finish;
    bus.call = (...args) => args[3] === 'SetBrightness' ? finish = args[9] : original(...args);
    keyboard.setLevel(2); env.flush(); assert.equal(keyboard.busy, true);
    assert.equal(app.view.tiles.get('keyboard').arrow.reactive, true);
    assert.equal(app.view.tiles.get('keyboard').main.reactive, false);
    keyboard.setLevel(0); assert.equal(keyboard.target, 2);
    const error = new Error(); error.name = 'AccessDenied'; finish(bus, { error }); env.flush();
    assert.equal(keyboard.busy, false); assert.match(keyboard.error, /Permission denied/); assert.equal(keyboard.level, 1);
    app.on_applet_removed_from_panel();
});

test('daemon loss invalidates pending writes and old replies cannot touch a replacement', () => {
    const { env, app, keyboard } = keyboardApp();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let finish;
    bus.call = (...args) => args[3] === 'SetBrightness' ? finish = args[9] : original(...args);
    keyboard.setLevel(2); env.flush(); env.keyboardProxy.g_name_owner = null;
    env.keyboardProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(keyboard.brightnessAvailable, false); assert.equal(keyboard.busy, false);
    env.keyboardState.value = 0; env.keyboardProxy.g_name_owner = ':replacement'; env.keyboardProxy.emit('notify::g-name-owner'); env.flush();
    finish(bus, variant(env, [])); env.flush(); assert.equal(keyboard.level, 0); assert.equal(keyboard.brightnessAvailable, true);
    app.on_applet_removed_from_panel(); assert.equal(env.keyboardProxy.signals.size, 0); assert.equal(env.timers.size, 0);
});

test('keyboard visibility has its own preference and preserves configured order', () => {
    const { env, app } = keyboardApp();
    const saved = [{ id: 'keyboard' }, { id: 'wifi' }]; app.preferences.set('shortcut-order', saved);
    assert.equal(app.view.tileKeys[0], 'keyboard');
    app.preferences.set('show-brightness', false); assert.equal(app.view.tileKeys.includes('keyboard'), true);
    app.preferences.set('show-keyboard', false); assert.equal(app.view.tileKeys.includes('keyboard'), false);
    app.preferences.set('show-keyboard', true); assert.equal(app.view.tileKeys[0], 'keyboard');
    assert.deepEqual(app.option('shortcut-order'), saved); app.on_applet_removed_from_panel();
});

test('battery tooltip stays inside each monitor at all edges and UI scales', () => {
    for (const scale of [1, 2]) for (const area of [
        { x: 0, y: 0, width: 400, height: 300 },
        { x: -600, y: -100, width: 400, height: 300 },
        { x: 1920, y: 200, width: 400, height: 300 }
    ]) for (const [dx, dy] of [[0, 0], [340, 0], [0, 265], [340, 265]]) {
        const env = environment(); env.context.global.ui_scale = scale;
        env.context.imports.ui.main.layoutManager.findMonitorForActor = () => area;
        const item = new env.Actor({ x: area.x + dx, y: area.y + dy, width: 60, height: 30, mapped: true });
        const tooltip = new env.CC.BatteryTooltip(item, 'Battery summary');
        tooltip._tooltip.naturalWidth = 320; tooltip._tooltip.naturalHeight = 35;
        tooltip.mousePosition = [area.x + dx, area.y + dy]; tooltip.show();
        const bubble = tooltip._tooltip;
        assert.ok(bubble.x >= area.x); assert.ok(bubble.y >= area.y);
        assert.ok(bubble.x + bubble.width <= area.x + area.width);
        assert.ok(bubble.y + bubble.height <= area.y + area.height);
        assert.equal(bubble.clutter_text.line_wrap, undefined); assert.equal(bubble.style, undefined); tooltip.destroy();
    }
});

test('battery tooltip keeps native pointer positioning and hides on navigation or an unmapped button', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.context.imports.ui.main.layoutManager.primaryMonitor.x = 0; env.context.imports.ui.main.layoutManager.primaryMonitor.y = 0;
    const tooltip = app.view.batteryTooltip, item = app.view.batteryBox;
    Object.assign(item, { x: 1700, y: 1000, width: 60, height: 30, mapped: true });
    tooltip._tooltip.naturalWidth = 240; tooltip._tooltip.naturalHeight = 40;
    tooltip.mousePosition = [1500, 900]; tooltip.show();
    assert.equal(tooltip.visible, true); assert.equal(tooltip._tooltip.x, 1512); assert.equal(tooltip._tooltip.y, 916);
    tooltip.set_text('New battery summary'); assert.equal(tooltip.visible, true);
    app.view.show('power'); assert.equal(tooltip.visible, false);
    item.mapped = false; tooltip.show(); assert.equal(tooltip.visible, false);
    app.on_applet_removed_from_panel();
});

test('oversized native tooltip is bounded without custom wrapping or styling', () => {
    const env = environment();
    const area = { x: -400, y: -300, width: 400, height: 300 };
    env.context.imports.ui.main.layoutManager.findMonitorForActor = () => area;
    const tooltip = new env.CC.BatteryTooltip(new env.Actor({ mapped: true }), 'Long battery summary');
    tooltip._tooltip.naturalWidth = 800; tooltip._tooltip.naturalHeight = 35;
    tooltip.mousePosition = [-1, -1]; tooltip.show();
    assert.equal(tooltip._tooltip.x, -400); assert.equal(tooltip._tooltip.width, 400);
    assert.ok(tooltip._tooltip.y + tooltip._tooltip.height <= 0);
    assert.equal(tooltip._tooltip.clutter_text.line_wrap, undefined);
    assert.equal(tooltip._tooltip.style, undefined); tooltip.destroy();
});

test('native theme margins are excluded from explicit tooltip sizes', () => {
    const env = environment();
    env.context.imports.ui.main.layoutManager.findMonitorForActor = () => ({ x: 0, y: 0, width: 1920, height: 1080 });
    const tooltip = new env.CC.BatteryTooltip(new env.Actor({ mapped: true }), 'Battery');
    Object.assign(tooltip._tooltip, { naturalWidth: 317, naturalHeight: 50, margins: [4,4,4,4] });
    tooltip.mousePosition = [1918, 1078]; tooltip.show();
    assert.equal(tooltip._tooltip.width, 309); assert.equal(tooltip._tooltip.height, 42);
    assert.equal(tooltip._tooltip.x, 1603); assert.equal(tooltip._tooltip.y, 1030);
    tooltip.destroy();
});
