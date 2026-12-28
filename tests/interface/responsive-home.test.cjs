'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('tile pagination leaves room for the complete player on short screens', t => {
    const env = environment(), app = env.applet(), v = app.view;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const natural = (actor, height) => { actor.visible = true; actor.get_preferred_size = () => [0,0,420,height]; };
    v.current = 'home'; v.columns = 2;
    natural(v.header, 50); natural(v.footerGroup, 150); natural(v.mediaRow, 175);
    v.errorBox.visible = false;
    for (const tile of v.tiles.values()) natural(tile.actor, 60);
    v.availableHeight = 580;
    assert.equal(v.pageSize(), 2, 'reserve space for the player');
    v.availableHeight = 670;
    assert.equal(v.pageSize(), 4);
    v.availableHeight = 960;
    assert.equal(v.pageSize(), 6);
    app.preferences.set('buttons-per-page', 1); v.mediaRow.visible = true;
    assert.equal(v.pageSize(), 1, 'a smaller configured page remains authoritative');
    app.preferences.set('buttons-per-page', 6); v.mediaRow.visible = true;
    v.availableHeight = 550;
    assert.equal(v.pageSize(), 2);
    v.mediaRow.visible = false;
    assert.equal(v.pageSize(), 6, 'without a player the normal grid can use the available space');
});


test('a viewport resize remeasures the full width instead of retaining a scrollbar from the smaller screen', t => {
    const env = environment(), app = env.applet(), v = app.view;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    app.preferences.set('popup-width', 430);
    const natural = () => v.inner < 400 ? 320 : 280;
    v.pages.get_preferred_size = () => [0,0,v.inner,natural()];
    v.body.get_preferred_size = () => [0,0,402,natural()];
    v.root.get_preferred_size = () => [0,0,430,natural()+200];
    v.body.get_vscroll_bar().get_preferred_size = () => [0,0,28,40];
    const monitor = env.context.imports.ui.main.layoutManager.primaryMonitor;
    for (const [height,overflow] of [[514,false],[474,true],[514,false]]) {
        monitor.height = height; v.fit(); v.fitBodyScroll();
        assert.equal(v.bodyOverflow, overflow);
        assert.equal(v.inner, v.width, 'the bar never narrows the content');
    }
});


test('pagination never requests theme-dependent sizes from detached tiles', t => {
    const env = environment(), app = env.applet(), v = app.view;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const tile = v.tiles.values().next().value;
    tile.actor.get_stage = () => null;
    tile.actor.get_preferred_size = () => { throw new Error('off-stage theme measurement'); };
    v.mediaRow.visible = true;
    assert.doesNotThrow(() => v.pageSize());
});

test('new pages and themes discard the old scrollbar width before fitting', t => {
    const env = environment(), app = env.applet(), v = app.view;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    v.bodyOverflow = true; v.resetScrollPositions(); assert.equal(v.bodyOverflow, false);
    v.bodyOverflow = true; v.applyTheme(); assert.equal(v.bodyOverflow, false);
});


test('homogeneous grid rows share the tallest card minimum and release it on widening', t => {
    const env = environment({wifi:true}), app = env.applet(), v = app.view;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    app.menu.open(); env.flush();
    v.inner = 292; v.columns = 2; v.resizeTiles();
    const cards = [...v.tiles.values()].filter(tile => tile.actor.get_parent() === v.grid);
    assert.ok(cards.length > 1);
    assert.equal(new Set(cards.map(tile=>tile.minimumHeight)).size,1);
    assert.ok(cards[0].minimumHeight > 60, 'a wrapped title sets the minimum for every homogeneous row');
    cards[0].update({title:'Rede',subtitle:'On',icon:'network-wired-symbolic',active:true,enabled:true});
    v.reflow(v.tileKeys);
    assert.equal(new Set(cards.map(tile=>tile.minimumHeight)).size,1, 'state refreshes must retain uniform height when page membership is unchanged');
    v.inner = 600; v.resizeTiles();
    assert.ok(cards.every(tile=>tile.minimumHeight===60), 'wide rows do not retain the earlier wrapped height');
});

