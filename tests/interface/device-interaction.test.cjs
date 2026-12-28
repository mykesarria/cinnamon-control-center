'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, options = {}) {
    const env = environment({ brightness: true, ...options }), app = env.applet();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    app.menu.open(); env.flush();
    const input = (type, source = app.view.root) => env.context.global.stage.emit('captured-event', {
        type: () => env.context.imports.gi.Clutter.EventType[type], get_source: () => source });
    return { env, app, v: app.view, input };
}

test('all device captions truncate at the end while their tooltip keeps the full name', t => {
    const { env, v } = fixture(t);
    for (const control of [v.output, v.input, v.brightness]) {
        const name = 'Digital Microphone with a long hardware description';
        control.update(.5, 'audio-input-microphone-symbolic', name); control.fit(110);
        assert.equal(control.deviceLabel.clutter_text.ellipsize, env.context.imports.gi.Pango.EllipsizeMode.END);
        assert.equal(control.captionTooltip._tooltip.text, name);
    }
});

test('single devices have passive captions, including native brightness, without losing compact layout alignment', t => {
    const { env, v } = fixture(t);
    for (const control of [v.output, v.homeInput, v.brightness]) {
        assert.equal(control.selector.reactive, false);
        assert.equal(control.selector.can_focus, false);
        assert.equal(control.selectorChevron.visible, false);
        assert.equal(control.selector.visible, true);
        assert.ok(control.caption); assert.equal(control.picker.visible, true);
        assert.equal(control.selector.accessible_role, env.context.imports.gi.Atk.Role.REDUNDANT_OBJECT);
        assert.equal(control.header.contains(control.selector), false);
        control.setCompact(false);
        assert.equal(control.picker.contains(control.selector), true);
        assert.equal(control.selector.contains(control.deviceLabel), true);
        control.setCompact(true);
        assert.equal(control.header.contains(control.selector), true);
    }
    assert.equal(v.brightness.caption, 'Screen');
    assert.equal(v.homeInput.actor.visible, true);
    assert.equal(v.homeInput.selector.reactive, false);
});

test('device pickers appear only for multiple choices and release keyboard focus to the slider when a choice disappears', t => {
    const { env, app, v } = fixture(t, { audioPorts: 2 });
    const audio = app.services.audio, original = audio.devices.bind(audio);
    let count = 2;
    audio.devices = input => input ? original(true).concat({ id: 99, name: 'USB microphone' }).slice(0, count) : original().slice(0, count);
    v.refresh();
    assert.equal(v.output.selector.reactive, true); assert.equal(v.output.selectorChevron.visible, true);
    v.keyboardNavigation = true; v.output.selector.grab_key_focus();
    count = 1; v.refresh();
    assert.equal(env.context.global.stage.get_key_focus(), v.output.slider.actor);
    assert.equal(v.output.selector.reactive, false);
    count = 2; v.refresh();
    assert.equal(v.output.selector.reactive, true);
    assert.equal(env.context.global.stage.get_key_focus(), v.output.slider.actor);

    assert.equal(v.homeInput.selector.reactive, true);
    v.homeInput.selector.emit('clicked'); env.flush();
    assert.equal(v.outputPicker.items.size, 2);
    const selected = [];
    audio.select = (id, input) => selected.push([id, input]);
    v.outputPicker.items.get('99').actor.emit('clicked');
    assert.deepEqual(selected, [[99, true]]);
    count = 1; v.refresh();
    assert.equal(v.homeInput.selector.reactive, false);
});

test('pointer release clears native button focus and the next keyboard event starts at the top of the popup', t => {
    const { env, v, input } = fixture(t);
    v.keyboardNavigation = true; v.tileNext.grab_key_focus();
    input('BUTTON_PRESS'); v.settingsButton.grab_key_focus();
    input('BUTTON_RELEASE'); env.flush();
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
    input('KEY_PRESS');
    assert.equal(v.keyboardNavigation, true);
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
});

test('a pending pointer reset cannot steal focus once keyboard navigation has resumed', t => {
    const { env, v, input } = fixture(t);
    input('BUTTON_RELEASE'); input('KEY_PRESS'); v.settingsButton.grab_key_focus(); env.flush();
    assert.equal(env.context.global.stage.get_key_focus(), v.settingsButton);
    assert.equal(v.keyboardNavigation, true);
    v.menu.close(); v.menu.open(); env.flush();
    assert.equal(v.keyboardNavigation, false);
    assert.equal(env.context.global.stage.get_key_focus(), v.focusRest);
});

test('keyboard input from Cinnamon\'s outer menu container starts traversal at the top', t => {
    const { env, app, v, input } = fixture(t);
    app.menu.actor.grab_key_focus(); input('BUTTON_RELEASE'); env.flush();
    assert.equal(env.context.global.stage.get_key_focus(), app.menu.actor,'the neutral native container needs no extra focus transfer');
    app.menu.actor.grab_key_focus(); input('KEY_PRESS', app.menu.actor);
    assert.equal(v.keyboardNavigation, true);
});

test('Ethernet split toggle updates main reactivity when carrier changes while keeping details accessible', t => {
    const { env, app, v } = fixture(t);
    const wired = env.devices[0], tile = v.tiles.get('network');
    wired.state = 30; wired.carrier = false; wired.emit('notify'); env.flush();
    assert.equal(tile.main.reactive, false);
    assert.equal(tile.arrow.reactive, true);
    assert.equal(tile.main.accessible_role, env.context.imports.gi.Atk.Role.TOGGLE_BUTTON);
    assert.equal(tile.arrow.accessible_role, env.context.imports.gi.Atk.Role.PUSH_BUTTON);
    tile.arrow.emit('clicked'); env.flush();
    assert.equal(v.current, 'network');
    v.show('home'); wired.carrier = true; wired.emit('notify'); env.flush();
    assert.equal(tile.main.reactive, true);
    tile.arrow.emit('clicked'); assert.equal(v.current, 'network');
});
