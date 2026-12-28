'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const highlighted = button => Boolean(button.reactive && (button.hover || button.pseudo.has('focus')));

function nativeFocusEvents(env) {
    const stage = env.context.global.stage;
    env.context.imports.gi.St.Button.prototype.grab_key_focus = function () {
        const previous = stage.get_key_focus();
        if (previous === this) return;
        previous?.emit('key-focus-out');
        stage.focus = this;
        this.emit('key-focus-in');
    };
}

test('pagination mouse hover clears after clicking while keyboard focus stays visible', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const dot = app.view.tilePageDots.children[1];
    dot.hover = true; dot.emit('notify::hover');
    assert.equal(highlighted(dot), true);
    dot.emit('clicked', 1);
    dot.hover = false; dot.emit('notify::hover');
    assert.equal(highlighted(dot), false);
    assert.equal(dot.pseudo.has('checked'), true, 'selection remains on the small dot');
    env.context.global.stage.emit('captured-event', { type: () => env.context.imports.gi.Clutter.EventType.KEY_PRESS, get_source: () => app.view.root });
    dot.emit('key-focus-in');
    assert.equal(highlighted(dot), true, 'Tab focus is visible');
    dot.emit('clicked', 0);
    assert.equal(highlighted(dot), true, 'keyboard activation preserves its focus indication');
    dot.emit('key-focus-out');
    assert.equal(highlighted(dot), false);
    app.on_applet_removed_from_panel();
});

test('mouse pagination does not leave a focus highlight on recreated page dots', () => {
    const env = environment(); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('custom-shortcuts', Array.from({ length: 20 }, (_, n) =>
        ({ id: 'mine' + n, name: 'Mine ' + n, icon: 'system-run-symbolic', command: 'app' })));
    app.preferences.set('buttons-per-page', 1);
    const dot = v.tilePageDots.children[6];
    dot.hover = true; dot.emit('notify::hover');
    env.context.global.stage.emit('captured-event', { type: () => env.context.imports.gi.Clutter.EventType.BUTTON_PRESS, get_source: () => v.root });
    dot.grab_key_focus(); dot.emit('clicked', 1);
    const selected = v.tilePageDots.children.find(item => item.pageIndex === v.tilePage);
    assert.equal(dot.destroyed, true, 'changing the visible range replaces the clicked dot');
    assert.notEqual(selected, dot);
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
    selected.hover = false; selected.emit('notify::hover');
    assert.equal(highlighted(selected), false, 'the new button does not retain mouse focus styling');
    assert.equal(selected.pseudo.has('checked'), true, 'page selection remains visible on its mark');
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('Tab focus remains visible when the pointer leaves a page dot it was hovering', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true }); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    const dot = v.tilePageDots.children[1];
    v.settingsButton.grab_key_focus();
    dot.hover = true; dot.emit('notify::hover');
    env.context.global.stage.emit('captured-event', { type: () => env.context.imports.gi.Clutter.EventType.KEY_PRESS, get_source: () => v.root });
    dot.grab_key_focus();
    dot.hover = false; dot.emit('notify::hover');
    assert.equal(env.context.global.stage.get_key_focus(), dot);
    assert.equal(highlighted(dot), true, 'keyboard focus survives pointer departure');
    dot.emit('clicked', 0);
    assert.equal(highlighted(dot), true, 'keyboard activation also keeps its highlight');
    v.settingsButton.grab_key_focus();
    assert.equal(highlighted(dot), false, 'leaving keyboard focus removes its highlight');
    app.on_applet_removed_from_panel();
});
test('pagination arrows clear mouse focus highlights including focus transfer at page boundaries', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true }); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('buttons-per-page', 2);
    const pointer = () => env.context.global.stage.emit('captured-event', {
        type: () => env.context.imports.gi.Clutter.EventType.BUTTON_PRESS, get_source: () => v.root });
    const click = button => {
        button.hover = true; button.emit('notify::hover');
        assert.equal(highlighted(button), true);
        pointer(); button.grab_key_focus(); button.emit('clicked', 1);
        button.hover = false; button.emit('notify::hover');
        assert.equal(highlighted(button), false);
        assert.equal(highlighted(env.context.global.stage.get_key_focus()), false);
    };
    while (v.tileNext.can_focus) click(v.tileNext);
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
    while (v.tilePrevious.can_focus) click(v.tilePrevious);
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('pagination arrows retain keyboard highlights and clear them when switching to the pointer', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true }); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('buttons-per-page', 2);
    const input = type => env.context.global.stage.emit('captured-event', {
        type: () => env.context.imports.gi.Clutter.EventType[type], get_source: () => v.root });
    input('KEY_PRESS'); v.tileNext.grab_key_focus();
    v.tileNext.hover = true; v.tileNext.emit('notify::hover');
    v.tileNext.hover = false; v.tileNext.emit('notify::hover');
    assert.equal(highlighted(v.tileNext), true, 'keyboard focus survives pointer departure');
    while (v.tileNext.can_focus) v.tileNext.emit('clicked', 0);
    assert.equal(env.context.global.stage.get_key_focus(), v.tilePrevious);
    assert.equal(highlighted(v.tilePrevious), true, 'keyboard focus transfers at the last page');
    input('BUTTON_PRESS');
    assert.equal(highlighted(v.tilePrevious), false, 'pointer use clears an existing keyboard highlight');
    input('KEY_PRESS');
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest, 'keyboard traversal starts from the top after pointer use');
    v.settingsButton.grab_key_focus();
    assert.equal(highlighted(v.tilePrevious), false);
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('a clicked arrow clears cached hover when disabled without receiving a pointer leave', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true }); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('buttons-per-page', 2);
    env.context.global.stage.emit('captured-event', { type: () => env.context.imports.gi.Clutter.EventType.BUTTON_PRESS, get_source: () => v.root });
    for (const arrow of [v.tileNext, v.tilePrevious]) {
        while (arrow.can_focus) {
            arrow.set_hover(true); arrow.grab_key_focus(); arrow.emit('clicked', 1);
        }
        assert.equal(arrow.reactive, false);
        assert.equal(arrow.hover, false, 'disabling clears hover even if native crossing events never arrive');
        assert.equal(highlighted(arrow), false);
        assert.equal(highlighted(env.context.global.stage.get_key_focus()), false);
    }
    v.refresh();
    assert.equal(v.tileNext.reactive, true);
    assert.equal(v.tileNext.hover, false, 'reenabling does not restore the old hover');
    assert.equal(highlighted(v.tileNext), false);
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('clearing hover on a disabled arrow preserves keyboard focus on the enabled arrow', () => {
    const env = environment({ bluetooth: true, wifi: true, powerProfiles: true }); nativeFocusEvents(env);
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('buttons-per-page', 2);
    env.context.global.stage.emit('captured-event', { type: () => env.context.imports.gi.Clutter.EventType.KEY_PRESS, get_source: () => v.root });
    v.tileNext.grab_key_focus(); v.tileNext.set_hover(true);
    while (v.tileNext.can_focus) v.tileNext.emit('clicked', 0);
    assert.equal(v.tileNext.hover, false);
    assert.equal(highlighted(v.tileNext), false);
    assert.equal(env.context.global.stage.get_key_focus(), v.tilePrevious);
    assert.equal(highlighted(v.tilePrevious), true, 'the actual keyboard focus remains visible');
    app.on_applet_removed_from_panel();
});

const keys = view => view.grid.children.map(actor => [...view.tiles].find(([, tile]) => tile.actor === actor)?.[0]).filter(Boolean);

test('a single paginated control keeps its column width and start alignment at every viewport size', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    const check = () => {
        const cell = Math.floor((v.inner - (v.columns - 1) * 8) / v.columns);
        const controls = v.grid.children.filter(actor => [...v.tiles.values()].some(tile => tile.actor === actor));
        for (const actor of controls) {
            assert.match(actor.style, new RegExp('^width: ' + cell + 'px;'));
            assert.equal(actor.layoutCell.col, controls.indexOf(actor) % v.columns);
        }
        if (controls.length === 1 && v.columns === 2) {
            const spacer = v.grid.children[1];
            assert.equal(spacer.layoutCell.col, 1);
            assert.equal(spacer.reactive, false); assert.equal(spacer.can_focus, false);
        } else assert.equal(v.grid.children.length, controls.length);
    };
    app.preferences.set('buttons-per-page', 1);
    v.tileNext.emit('clicked'); assert.equal(keys(v).length, 1); check();
    app.preferences.set('buttons-per-page', 3);
    assert.equal(v.grid.children.length, 3); check();
    const monitor = env.context.imports.ui.main.layoutManager.primaryMonitor;
    monitor.width = 300; v.fit(); v.refresh(); assert.equal(v.columns, 1); check();
    monitor.width = 1366;
    app.preferences.set('popup-width', 520); assert.equal(v.columns, 2); check();
    app.on_applet_removed_from_panel();
});

test('six controls per page is the default and pages preserve the complete saved order', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    const all = Array.from(v.tileKeys);
    assert.equal(app.option('buttons-per-page'), 6);
    assert.deepEqual(keys(v), all.slice(0, 6));
    assert.equal(v.tilePager.visible, true);
    assert.equal(v.tilePageDots.children.length, 2);
    assert.equal(v.tilePageDots.children[0].pseudo.has('checked'), true);
    v.tileNext.emit('clicked');
    assert.deepEqual(keys(v), all.slice(6));
    assert.equal(v.tilePageDots.children[1].pseudo.has('checked'), true);
    v.tilePageDots.children[0].emit('clicked');
    assert.deepEqual(keys(v), all.slice(0, 6));
    v.tileNext.emit('clicked');
    v.tilePrevious.emit('clicked');
    assert.deepEqual(keys(v), all.slice(0, 6));
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('page size is configurable, includes custom controls and clamps after hiding controls', () => {
    const env = environment({ wifi: true, bluetooth: true });
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('custom-shortcuts', [{ id: 'mine', name: 'Mine', icon: 'system-run-symbolic', command: 'app' }]);
    app.preferences.set('buttons-per-page', 4);
    const all = Array.from(v.tileKeys);
    const seen = [...keys(v)];
    while (v.tileNext.can_focus) { v.tileNext.emit('clicked'); seen.push(...keys(v)); }
    assert.deepEqual(seen, all);
    assert.equal(seen.at(-1), 'custom:mine');
    app.preferences.set('buttons-per-page', 12);
    assert.equal(v.tilePage, 0);
    assert.equal(v.tilePager.visible, false);
    assert.deepEqual(keys(v), all);
    assert.ok(!v.tilePager.contains(env.context.global.stage.get_key_focus()));
    app.menu.close(); app.menu.open(); env.flush();
    assert.equal(v.tilePage, 0);
    app.on_applet_removed_from_panel();
});

test('audio and external brightness panes share the same area and reset on opening', () => {
    const env = environment({ brightness:true, audioPorts: 3, ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:Test\n' });
    const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    const writes = env.settingsWrites.length;
    assert.equal(v.output.sliderRow.visible, true);
    v.output.selector.emit('clicked'); env.flush();
    assert.equal(v.output.sliderRow.visible, true);
    assert.equal(v.outputPicker.actor.visible, true);
    v.levelsBack.emit('clicked');env.flush();
    v.brightness.selector.emit('clicked'); env.flush();
    assert.equal(v.levelsPage,'brightness');assert.equal(v.levelsHeader.visible,true);
    assert.equal(v.audioCard.visible,false);
    assert.equal(v.output.sliderRow.visible, true);
    assert.equal(v.outputPicker.actor.visible, false);
    v.levelsBack.emit('clicked');env.flush();
    v.output.selector.emit('clicked'); env.flush();
    assert.equal(v.levelsPage,'output');
    assert.equal(v.output.sliderRow.visible, true);
    assert.equal(env.settingsWrites.length, writes);
    app.menu.close(); app.menu.open(); env.flush();
    assert.equal(v.levelsPage,'');
    assert.equal(v.output.sliderRow.visible, true);
    app.on_applet_removed_from_panel();
});

test('many custom controls keep at most seven dots and the selected page reachable', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush(); const v = app.view;
    app.preferences.set('custom-shortcuts', Array.from({ length: 20 }, (_, n) =>
        ({ id: 'mine' + n, name: 'Mine ' + n, icon: 'system-run-symbolic', command: 'app' })));
    app.preferences.set('buttons-per-page', 1);
    while (v.tileNext.can_focus) v.tileNext.emit('clicked');
    assert.equal(v.tilePageDots.children.length, 7);
    assert.equal(v.tilePageDots.children.at(-1).pseudo.has('checked'), true);
    assert.deepEqual(keys(v), ['custom:mine19']);
    const first = v.tilePageDots.children[0];
    const target = first.pageIndex; first.emit('clicked');
    assert.equal(v.tilePage, target);
    assert.equal(v.tilePageDots.children.filter(dot => dot.pseudo.has('checked')).length, 1);
    assert.ok(v.tilePageDots.children.some(dot => dot.pageIndex === target && dot.pseudo.has('checked')));
    app.on_applet_removed_from_panel();
});

test('pagination highlights are provided by theme CSS', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../package/stylesheet.css'), 'utf8');
    assert.match(css, /\.cc-page-dot:hover, \.cc-page-dot:focus\s*\{[^}]*background-color:/);
});
