'use strict';
// The stage delivers every pointer move and key of the whole desktop. Listening to it from
// JavaScript is only useful while the popup is open.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('the applet listens to stage input and focus only while its popup is open', t => {
    const env = environment(), stage = env.context.global.stage;
    const count = () => [...stage.signals.values()].filter(entry => ['captured-event', 'notify::key-focus'].includes(entry.name)).length;
    const before = count(), app = env.applet();
    let removed = false;
    t.after(() => { if (!removed) app.on_applet_removed_from_panel(); env.flush(); });
    assert.equal(count(), before, 'nothing is connected before the first opening');
    for (let i = 0; i < 2; i++) {
        app.menu.open(); env.flush(); assert.equal(count(), before + 2);
        app.menu.close(); env.flush(); assert.equal(count(), before);
    }
    app.menu.open(); env.flush();
    app.on_applet_removed_from_panel(); removed = true; env.flush();
    assert.equal(count(), before, 'removing the applet while open leaves nothing behind');
});

test('a player picked with the switcher is not picked again after it quits', t => {
    const env = environment(), app = env.applet(), media = app.services.media;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const player = (name, activeAt) => ({ name, status: 'Paused', activeAt, proxy: { g_name_owner: ':' + name } });
    media.players.set('one', player('one', 1)); media.players.set('two', player('two', 2));
    assert.equal(media.player.name, 'two');
    media.selectPlayer(1); assert.equal(media.player.name, 'one');
    media.drop('one'); media.players.set('one', player('one', 1));
    assert.equal(media.player.name, 'two');
});
