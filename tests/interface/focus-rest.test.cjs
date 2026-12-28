'use strict';
// St marks the focused actor with :focus and restyles everything inside it. While no control has
// keyboard focus, it must rest on an empty actor instead of the container of the whole popup.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function setup(t) {
    const env = environment({ wifi: true, bluetooth: true }), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    return { env, app, view, stage: env.context.global.stage, Clutter: env.context.imports.gi.Clutter };
}

test('pointer navigation never focuses the container of the whole popup', t => {
    const { app, view, stage } = setup(t);
    let focused = 0; const grab = view.root.grab_key_focus;
    view.root.grab_key_focus = function () { focused++; return grab.call(this); };
    for (const page of ['wifi', 'bluetooth', 'nightlight']) {
        view.show(page); assert.equal(stage.get_key_focus(), view.focusRest);
        view.goBack(); assert.equal(stage.get_key_focus(), view.focusRest);
    }
    assert.equal(focused, 0);
    assert.equal(app.menu.isOpen, true);
});

test('the resting actor is empty, stays inside the menu and is skipped by Tab', t => {
    const { app, view } = setup(t);
    assert.equal(view.focusRest.get_children().length, 0);
    assert.equal(app.menu.actor.contains(view.focusRest), true, 'focus outside the menu would close it');
    assert.equal(view.root.contains(view.focusRest), false, 'it takes no space among the controls');
    assert.ok(!view.focusRest.can_focus);
});

test('Escape still goes back while focus rests', t => {
    const { view, Clutter } = setup(t);
    view.show('wifi');
    view.focusRest.emit('key-press-event', { get_key_symbol: () => Clutter.KEY_Escape });
    assert.equal(view.current, 'home');
});
