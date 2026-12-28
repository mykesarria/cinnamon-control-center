'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, options = {}) {
    const env = environment(options), app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, view: app.view };
}

test('hiding the focused printer summary leaves focus on a visible action', t => {
    const { env, app, view } = fixture(t, { cups: true });
    assert.equal(view.printersRow.visible, true);
    view.printersRow.grab_key_focus(); app.preferences.set('show-printers', false); env.flush();
    assert.equal(view.printersRow.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('losing input or output transfers focus before hiding the detail slider', t => {
    for (const input of [false, true]) {
        const { env, app, view } = fixture(t);
        view.show(input ? 'input' : 'output');
        const level = input ? view.input : view.detailOutput;
        level.slider.actor.grab_key_focus();
        app.services.audio.control[input ? 'get_default_source' : 'get_default_sink'] = () => null;
        app.services.audio.control.emit(input ? 'default-source-changed' : 'default-sink-changed'); env.flush();
        assert.equal(level.actor.visible, false);
        assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton, input ? 'input' : 'output');
    }
});

test('dismissing the focused error banner does not strand focus in a hidden close button', t => {
    const { env, app, view } = fixture(t);
    app.services.desktop.error = 'Failure used only by the fixture'; view.refresh();
    const dismiss = view.errorBox.get_children().at(-1); dismiss.grab_key_focus();
    dismiss.emit('clicked'); env.flush();
    assert.equal(view.errorBox.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('scrolling collections reserve the actual theme scrollbar width at each scale', t => {
    const { env, view } = fixture(t);
    const record = view.listScrolls.find(item => item.viewport === view.detailScroll);
    for (const scale of [1, 2]) {
        env.context.global.ui_scale = scale;
        for (const item of view.listScrolls) item.viewport.visible = item === record;
        view.detail.visible = true; // the page that holds this list
        view.availableHeight = 700;
        view.root.get_preferred_size = () => [0, 0, 420 * scale, 720 * scale];
        record.viewport.get_preferred_size = () => [0, 0, 392 * scale, 520 * scale];
        record.content.get_preferred_size = () => [0, 0, 392 * scale, 900 * scale];
        record.viewport.get_vscroll_bar().get_preferred_size = () => [0, 0, 28 * scale, 100 * scale];
        let width;
        record.resize = value => { width = value; };
        view.fitListScrolls();
        assert.equal(width, view.inner - 28, String(scale));
    }
});

test('the shortcuts pager exposes the selected page to assistive technology', t => {
    const { env, view } = fixture(t, { wifi: true, bluetooth: true, keyboardBrightness: true, powerProfiles: true });
    const checked = env.context.imports.gi.Atk.StateType.CHECKED;
    const buttons = view.tilePageDots.get_children(); assert.ok(buttons.length > 1);
    assert.equal(buttons[0].accessibleStates.has(checked), true);
    assert.equal(buttons[1].accessibleStates.has(checked), false);
    view.selectTilePage(1);
    assert.equal(buttons[0].accessibleStates.has(checked), false);
    assert.equal(buttons[1].accessibleStates.has(checked), true);
});
