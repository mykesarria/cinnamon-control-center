'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, options = {}) {
    const env = environment(options), app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, view: app.view };
}

function drag(level) {
    let releases = 0, moves = 0;
    level.device = { ungrab: () => releases++ };
    level.slider._dragging = true;
    level.slider._releaseId = level.slider.actor.connect('button-release-event', () => {});
    level.slider._motionId = level.slider.actor.connect('motion-event', () => moves++);
    level.slider.emit('drag-begin');
    return { releases: () => releases, moves: () => moves };
}

test('closing during an audio drag releases input and restores synchronization on reopening', t => {
    const { env, app, view } = fixture(t);
    for (const level of [view.output, view.homeInput]) {
        assert.equal(level.actor.visible, true);
        const input = drag(level);
        app.menu.close(false);
        assert.equal(level.slider._dragging, false); assert.equal(input.releases(), 1);
        level.slider.actor.emit('motion-event'); assert.equal(input.moves(), 0);
        assert.equal(app.menu.passEvents, false);
        env.sink.volume = 12000; env.sink.emit('notify::volume');
        env.source.volume = 8000; env.source.emit('notify::volume');
        app.menu.open(); env.flush();
        assert.equal(level.slider.value, level === view.output ? 12000 / 65536 : 8000 / 65536);
    }
});

test('navigation and disappearing audio controls cancel a drag instead of retaining hidden input', t => {
    const { env, app, view } = fixture(t);
    for (const scenario of ['picker', 'page', 'hardware']) {
        view.show('home'); app.menu.open(); env.flush(); const input = drag(view.output);
        if (scenario === 'picker') view.output.selector.emit('clicked');
        else if (scenario === 'page') view.show('input');
        else { app.services.audio.control.get_default_sink = () => null; app.services.audio.control.emit('default-sink-changed'); env.flush(); }
        assert.equal(view.output.slider._dragging, false, scenario);
        assert.equal(input.releases(), 1, scenario);
        assert.equal(app.menu.passEvents, false);
    }
});

test('a slider or mute click captured for the old device cannot change a replacement default', t => {
    const { env, app, view } = fixture(t), audio = app.services.audio;
    const other = new env.sink.constructor('Replacement', 99); other.volume = 10000; other.is_muted = true;
    const input = drag(view.output);
    audio.control.selectedSink = other; audio.control.get_sinks = () => [env.sink, other];
    audio.control.emit('default-sink-changed');
    view.output.slider.setValue(.8); view.output.slider.emit('value-changed', .8);
    view.output.mute.emit('clicked');
    assert.equal(other.volume, 10000, 'even before the coalesced redraw, the previous control has an old target');
    assert.equal(other.is_muted, true);
    env.flush(); assert.equal(view.output.slider._dragging, false); assert.equal(input.releases(), 1);
    assert.equal(view.output.slider.value, 10000 / 65536);
    view.output.slider.setValue(.4); view.output.slider.emit('value-changed', .4); env.flush();
    assert.equal(other.volume, Math.round(.4 * 65536));
});

test('losing or dismissing the player moves focus out of hidden transport buttons', t => {
    const { env, app, view } = fixture(t, { mpris: true });
    view.mediaPrev.grab_key_focus(); view.mediaClose.emit('clicked');
    assert.equal(view.mediaRow.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
    view.mediaDismissed = false; view.refresh();
    view.mediaToggle.grab_key_focus();
    env.mediaProxy.g_name_owner = null; env.mediaProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(view.mediaRow.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('changing an audio port on the same stream cancels the old gesture without writing to the new port', t => {
    const { env, app, view } = fixture(t), audio = app.services.audio;
    env.sink.port = 'speaker'; audio.control.emit('stream-changed'); env.flush();
    const input = drag(view.output), before = env.sink.volume;
    env.sink.port = 'headphones';
    view.output.slider.setValue(.95); view.output.slider.emit('value-changed', .95);
    assert.equal(env.sink.volume, before, 'the event still belongs to the speaker port');
    audio.control.emit('stream-changed'); env.flush();
    assert.equal(input.releases(), 1); assert.equal(view.output.slider._dragging, false);
    assert.equal(view.output.slider.value, before / 65536);
});

test('mute actions keep the output and microphone context in their accessible names', t => {
    const { env, view } = fixture(t);
    assert.match(view.output.mute.accessible_name, /Volume/);
    assert.match(view.homeInput.mute.accessible_name, /Microphone/);
    assert.notEqual(view.output.mute.accessible_name, view.homeInput.mute.accessible_name);
});

test('pending audio selection shows feedback without marking the requested output as active', t => {
    const { env, app, view } = fixture(t, { audioPorts: 2 });
    const audio = app.services.audio;
    audio.control.set_default_sink = () => true;
    view.output.selector.emit('clicked');
    view.outputPicker.actor.children[1].emit('clicked');
    assert.equal(view.outputPicker.actor.visible, false);
    assert.equal(view.output.caption, 'Changing...');
    assert.equal(view.homeInput.caption, audio.inputName);
    assert.equal(audio.pendingSelection(true), undefined);

    view.show('output');
    const current = audio.devices().find(device => device.active);
    const target = audio.devices().find(device => device.id === audio.pendingSelection());
    const currentRow = view.list.items.get(String(current.id));
    const targetRow = view.list.items.get(String(target.id));
    assert.match(currentRow.actor.accessible_name, /Selected/);
    assert.match(targetRow.actor.accessible_name, /Changing/);
    assert.equal(targetRow.actor.reactive, false);
    env.flush();
    assert.match(view.errorLabel.text, /timed out/i);
    assert.equal(targetRow.actor.reactive, true);
    assert.match(currentRow.actor.accessible_name, /Selected/);
});

test('media title converts device-pixel Pango measurements to scaled CSS dimensions', t => {
    const { env, view } = fixture(t, { mpris: true }); env.context.global.ui_scale = 2;
    let measuredWidth = -1;
    view.mediaTitle.clutter_text.get_layout = () => ({ copy: () => ({
        set_width(value) { measuredWidth = value; }, set_ellipsize() {}, set_text() {},
        get_pixel_size: () => [100, 36]
    }) });
    view.fit();
    const [, width, height] = /max-width: ([\d.]+)px; height: ([\d.]+)px/.exec(view.mediaTitle.style);
    assert.equal(measuredWidth, Number(width) * 2 * 1024);
    assert.equal(Number(height), 18);
});
