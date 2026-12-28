'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('scrolling on the panel changes the volume only when the option is on, five points a notch, within the limits', t => {
    const env = environment(), app = env.applet(); env.flush(); t.after(() => app.on_applet_removed_from_panel());
    const { Clutter } = env.context.imports.gi, audio = app.services.audio, sent = [];
    audio.setVolume = value => sent.push(Math.round(value * 100));
    const scroll = direction => app.actor.emit('scroll-event', { get_scroll_direction: () => direction });
    const start = Math.round(audio.volume * 100), { UP, DOWN, SMOOTH } = Clutter.ScrollDirection;
    scroll(UP); assert.deepEqual(sent, [], 'off by default');
    app.preferences.set('scroll-volume', true);
    scroll(UP); scroll(DOWN); scroll(SMOOTH);
    assert.deepEqual(sent, [start + 5, start - 5]);
    env.context.global.settings.get_boolean = key => key === 'panel-edit-mode';
    scroll(UP); assert.equal(sent.length, 2, 'not while the panel is being edited');
});
