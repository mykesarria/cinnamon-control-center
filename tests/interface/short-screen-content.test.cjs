'use strict';
// On a 768px screen each song with another cover or title length froze Cinnamon for about 0.3 s on a slow PC:
// the home was rebuilt at full size, measured, tightened, measured and shortened again, even when it was
// already known not to fit. Now the view keeps what tightening saves and calculates the result.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const FULL = 529, SECONDARY = 84, OUTSIDE = 200, HINT = 18, ROOT_SPACING = 10;
function fixture(t, saving = 24) {
    const env = environment({ brightness: true, audioPorts: 2 }), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const state = { extra: 0, saving, toggles: 0 }, inside = () => view.secondaryBox.get_parent() === view.home;
    const need = () => FULL + state.extra - (view.home.classes.has('cc-dense') ? state.saving : 0) -
        (128 - view.output.slider.actor.height) + (inside() ? SECONDARY : 0);
    view.secondaryBox.visible = true;
    view.pages.get_preferred_size = () => [0, 0, view.inner, need()];
    view.body.get_preferred_size = () => [0, 0, view.inner, need()];
    view.root.get_preferred_size = () => [0, 0, view.width, OUTSIDE + need() + (inside() ? 0 : SECONDARY) +
        [view.scrollHint, view.scrollHintTop].filter(row => row.visible).length * (HINT + ROOT_SPACING)];
    for (const row of [view.scrollHint, view.scrollHintTop]) row.get_preferred_size = () => [0, 0, view.width, HINT];
    view.body.get_vscroll_bar().get_preferred_size = () => [0, 0, 4, 40];
    for (const name of ['add_style_class_name', 'remove_style_class_name']) {
        const original = view.home[name];
        view.home[name] = function (value) { if (value === 'cc-dense') state.toggles++; return original.call(this, value); };
    }
    const at = (height, extra = state.extra) => { view.availableHeight = height; state.extra = extra; view.fitBodyScroll(); };
    const result = () => [view.home.classes.has('cc-dense'), view.output.slider.actor.height, view.bodyOverflow, inside(), view.bodyMaxHeight];
    return { env, app, view, state, at, result };
}

test('content that changes on a scrolling screen does not try the larger sizes again', t => {
    const { state, at, result } = fixture(t);
    at(700); at(700, 10); state.toggles = 0;
    for (const extra of [40, 0, 64, 18]) { at(700, extra); assert.deepEqual(result().slice(0, 3), [true, 72, true]); }
    assert.equal(state.toggles, 0);
});

test('a known saving goes straight to the right track length and back to the full size', t => {
    const { state, at, result } = fixture(t);
    at(800); assert.deepEqual(result().slice(0, 3), [true, 128, false]); state.toggles = 0;
    at(800, 20); assert.deepEqual(result().slice(0, 3), [true, 119, false]);
    at(800, 0); assert.deepEqual(result().slice(0, 3), [true, 128, false]);
    assert.equal(state.toggles, 0, 'the density never changed');
    at(800, -40); assert.deepEqual(result().slice(0, 3), [false, 128, false], 'it grows as soon as it fits');
    assert.equal(state.toggles, 1);
});

test('the calculated size is the one a complete trial would choose, for any sequence of changes', t => {
    const fast = fixture(t), slow = fixture(t);
    let seed = 7; const random = max => (seed = (seed * 48271) % 2147483647) % max;
    for (let step = 0; step < 400; step++) {
        const height = 560 + random(400), extra = random(160) - 60;
        fast.at(height, extra);
        slow.view.denseSavings.clear(); slow.view.fittedHome = ''; slow.at(height, extra);
        assert.deepEqual(fast.result(), slow.result(), 'step ' + step + ': ' + height + ' ' + extra);
    }
    assert.ok(fast.state.toggles < slow.state.toggles / 3, fast.state.toggles + ' of ' + slow.state.toggles);
});

test('a saving that is no longer true is noticed and measured again', t => {
    const { state, at, result } = fixture(t);
    at(800); state.saving = 6;   // e.g. a tile title that now takes two lines
    at(800, -8); at(800, 0);
    assert.deepEqual(result().slice(0, 3), [true, 121, false]);
});

test('a single horizontal level has no track to shorten, so its slider is left alone', t => {
    const { view, at } = fixture(t);
    view.current = 'home'; let lengths = [];
    for (const level of view.homeLevels()) { level.compact = true; level.setTrack = value => lengths.push(value); }
    at(700); at(700, 30);
    assert.deepEqual(lengths.filter(value => value !== 128), []);
});
