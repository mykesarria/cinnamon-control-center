'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

// A stand-in for St measurement: the home content shrinks exactly by what the view applies.
const FULL = 529, DENSE_SAVING = 24, SECONDARY = 84, OUTSIDE = 200, HINT = 18, ROOT_SPACING = 10;
function fixture(t) {
    const env = environment({ brightness: true, audioPorts: 2 }), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const St = env.context.imports.gi.St;
    const inside = () => view.secondaryBox.get_parent() === view.home;
    const need = () => FULL - (view.home.classes.has('cc-dense') ? DENSE_SAVING : 0) -
        (128 - view.output.slider.actor.height) + (inside() ? SECONDARY : 0);
    view.secondaryBox.visible = true;
    view.pages.get_preferred_size = () => [0, 0, view.inner, need()];
    view.body.get_preferred_size = () => [0, 0, view.inner, need()];
    view.root.get_preferred_size = () => [0, 0, view.width, OUTSIDE + need() + (inside() ? 0 : SECONDARY) +
        [view.scrollHint, view.scrollHintTop].filter(row => row.visible).length * (HINT + ROOT_SPACING)];
    view.scrollHint.get_preferred_size = () => [0, 0, view.width, HINT];
    view.scrollHintTop.get_preferred_size = () => [0, 0, view.width, HINT];
    view.body.get_vscroll_bar().get_preferred_size = () => [0, 0, 4, 40];
    const at = height => { view.availableHeight = height; view.fitBodyScroll(); };
    return { env, app, view, St, at, inside };
}

test('a tall screen keeps the full-size home without scrolling', t => {
    const { view, St, at, inside } = fixture(t);
    at(900);
    assert.equal(view.home.classes.has('cc-dense'), false);
    assert.equal(view.output.slider.actor.height, 128);
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.NEVER);
    assert.equal(view.scrollHint.visible, false);
    assert.equal(view.scrollHintTop.visible, false);
    assert.equal(inside(), false);
});

test('a short screen first tightens spacing and tiles, then shortens the level track, before scrolling', t => {
    const { view, St, at } = fixture(t);
    at(800); // room 516: the denser spacing and tiles alone are enough
    assert.equal(view.home.classes.has('cc-dense'), true);
    assert.equal(view.output.slider.actor.height, 128);
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.NEVER);
    at(760); // room 476: the track gives up the remaining 29px
    assert.equal(view.output.slider.actor.height, 99);
    assert.equal(view.homeInput.slider.actor.height, 99);
    assert.equal(view.brightness.slider.actor.height, 99);
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.NEVER);
    assert.equal(view.scrollHint.visible, false);
    for (const tile of view.tiles.values()) if (tile.actor.get_parent() === view.grid)
        assert.equal(tile.actor.classes.has('cc-tile-dense'), true);
    at(900);
    assert.equal(view.home.classes.has('cc-dense'), false, 'a larger screen restores the full size');
    assert.equal(view.output.slider.actor.height, 128);
});

test('when shrinking is not enough the body scrolls with a thin bar in the margin and reserved arrow rows', t => {
    const { view, St, at, inside } = fixture(t);
    at(700);
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.AUTOMATIC);
    assert.equal(view.output.slider.actor.height, 72, 'a scrolling page keeps a usable level track');
    assert.equal(view.scrollHint.visible, true);
    assert.equal(view.scrollHintTop.visible, true);
    const rows = view.root.get_children();
    assert.equal(rows.indexOf(view.scrollHintTop), rows.indexOf(view.body) - 1, 'the up arrow sits right above the body');
    assert.equal(rows.indexOf(view.scrollHint), rows.indexOf(view.body) + 1, 'the down arrow sits right below it');
    assert.equal(inside(), true, 'removable devices and printers scroll with the content');
    assert.equal(view.footer.get_parent(), view.footerGroup, 'session actions stay fixed');
    assert.equal(view.inner, view.width, 'the cards keep their full width');
    assert.match(view.root.style, new RegExp('width: ' + (view.width + 9) + 'px;'));
    assert.match(view.root.style, /padding-right: 5px;/);
    assert.match(view.body.style, new RegExp('width: ' + (view.width + 9) + 'px;'));
    // Room with the devices inside and both arrow rows: 700 - 200 - 2 × 28.
    assert.match(view.body.style, /max-height: 444px;/);
    at(900);
    assert.equal(view.scrollHint.visible, false);
    assert.equal(view.scrollHintTop.visible, false);
    assert.equal(inside(), false);
    assert.equal(view.footerGroup.get_children().indexOf(view.secondaryBox), 1, 'back below the drives divider');
    assert.doesNotMatch(view.root.style, /padding-right/);
    assert.match(view.root.style, new RegExp('width: ' + view.width + 'px;'));
});

test('each arrow sits on the side with more content and shows only while there is content there', t => {
    const { env, view, at } = fixture(t);
    at(700);
    const adjustment = view.body.get_vscroll_bar().get_adjustment();
    adjustment.upper = 900; adjustment.page_size = 400;
    const shown = button => button.opacity === 255 && button.reactive;
    const hidden = button => button.opacity === 0 && !button.reactive;
    adjustment.set_value(0); env.flush();
    assert.equal(view.scrollHintIcon.icon_name, 'pan-down-symbolic');
    assert.equal(view.scrollHintTopIcon.icon_name, 'pan-up-symbolic');
    assert.ok(shown(view.scrollHintButton) && hidden(view.scrollHintTopButton), 'top: only more below');
    view.scrollHintButton.emit('clicked'); env.flush();
    assert.equal(adjustment.get_value(), 320);
    assert.ok(shown(view.scrollHintButton) && shown(view.scrollHintTopButton), 'middle: more on both sides');
    adjustment.set_value(500); env.flush();
    assert.ok(hidden(view.scrollHintButton) && shown(view.scrollHintTopButton), 'end: only more above');
    assert.equal(view.scrollHint.visible, true, 'rows keep their space while scrolling');
    assert.equal(view.scrollHintTop.visible, true);
    view.scrollHintTopButton.emit('clicked'); env.flush();
    assert.equal(adjustment.get_value(), 180);
    view.scrollHintTopButton.emit('clicked'); env.flush();
    assert.equal(adjustment.get_value(), 0);
    assert.ok(hidden(view.scrollHintTopButton));
});

test('a measurement that re-enters the body fit cannot recurse', t => {
    const { view, at } = fixture(t);
    const measure = view.pages.get_preferred_size;
    let calls = 0;
    view.pages.get_preferred_size = () => { calls++; view.fitBodyScroll(); return measure(); };
    assert.doesNotThrow(() => at(700));
    assert.ok(calls < 20, 'measured ' + calls + ' times');
});

test('focus inside removable devices survives the move into the scrolling area', t => {
    const { env, view, at } = fixture(t);
    env.context.global.stage.focus = view.drivesRow;
    let regrabbed = false;
    view.drivesRow.grab_key_focus = () => { regrabbed = true; };
    at(700);
    assert.equal(regrabbed, true);
});

test('dense tiles drop to a 52px floor with tighter vertical padding', t => {
    const env = environment();
    const widget = new env.CC.Tile(() => {}, () => {}, true);
    t.after(() => widget.actor.destroy());
    widget.update({ title: 'Wi-Fi', subtitle: 'Ligado', icon: 'network-wireless-symbolic', active: true, enabled: true });
    widget.fit(200, false, true);
    assert.equal(widget.naturalHeight, 52);
    assert.equal(widget.actor.classes.has('cc-tile-dense'), true);
    widget.fit(200, false, false);
    assert.equal(widget.naturalHeight, 60);
    assert.equal(widget.actor.classes.has('cc-tile-dense'), false);
    widget.fit(200, true, true);
    assert.equal(widget.naturalHeight, 88, 'the tall preference is not compacted');
});

test('a new track length invalidates the slider row, not only the fixed-size slider', t => {
    // Clutter answers a fixed-size actor's measurement without clearing its relayout flags, so a second
    // set_size in the same pass stops at the slider and the cards above keep the previous height.
    const { view } = fixture(t);
    const row = view.output.slider.actor.get_parent();
    let queued = 0;
    row.queue_relayout = () => { queued++; };
    view.output.setTrack(90);
    assert.equal(queued, 1);
    view.output.setTrack(90);
    assert.equal(queued, 1, 'an unchanged length queues nothing');
});

test('the arrow button is centered through the actor alignment, not St.Bin child alignment', t => {
    // St.Button's x_align is St.Align for its child: Clutter's CENTER (2) means END there.
    const { env, view } = fixture(t);
    for (const button of [view.scrollHintButton, view.scrollHintTopButton]) {
        assert.equal(button.x_align, undefined);
        assert.equal(button.get_x_align(), env.context.imports.gi.Clutter.ActorAlign.CENTER);
    }
});

test('the body restyles only when it starts or stops scrolling, not whenever its room changes', t => {
    // Every style change on the body makes St restyle all the controls inside it (about 0.2 s on slow PCs).
    const { view, at } = fixture(t);
    at(900); const roomy = view.body.style;
    assert.doesNotMatch(roomy, /max-height/, 'content that fits needs no limit');
    at(950); assert.equal(view.body.style, roomy);
    at(700); assert.match(view.body.style, /max-height: 444px;/, 'scrolling content is still limited');
    at(900); assert.equal(view.body.style, roomy);
});

test('an unchanged refresh on a short screen toggles no class and rewrites no style', t => {
    // Loosening and tightening the home again on every refresh restyled every tile and level twice.
    const { view, at } = fixture(t);
    for (const height of [800, 760, 700]) {
        at(height);
        const changes = [], undo = [];
        for (const actor of [view.home, ...[...view.tiles.values()].flatMap(tile => [tile.actor, tile.main, tile.title, tile.subtitle])]) {
            const { add_style_class_name: add, remove_style_class_name: remove, set_style: set } = actor;
            const own = Object.prototype.hasOwnProperty.call(actor, 'set_style');
            let style = actor.style;
            actor.add_style_class_name = function (name) { if (!this.classes.has(name)) changes.push('+' + name); add.call(this, name); };
            actor.remove_style_class_name = function (name) { if (this.classes.has(name)) changes.push('-' + name); remove.call(this, name); };
            actor.set_style = function (next) { if (next !== style) changes.push(next); style = next; set.call(this, next); };
            undo.push(() => { delete actor.add_style_class_name; delete actor.remove_style_class_name; if (own) actor.set_style = set; else delete actor.set_style; });
        }
        view.fitBodyScroll();
        undo.forEach(restore => restore());
        assert.deepEqual(changes, [], 'at ' + height);
    }
});

test('a short screen returns to the full-size home when its content shrinks enough', t => {
    const { view, at } = fixture(t);
    at(800); assert.equal(view.home.classes.has('cc-dense'), true);
    const measure = view.pages.get_preferred_size, body = view.body.get_preferred_size, root = view.root.get_preferred_size;
    const less = size => { const value = size(); return [value[0], value[1], value[2], value[3] - 60]; };
    view.pages.get_preferred_size = () => less(measure); view.body.get_preferred_size = () => less(body);
    view.root.get_preferred_size = () => less(root);
    view.fitBodyScroll();
    assert.equal(view.home.classes.has('cc-dense'), false);
});

test('a tile keeps its tighter size when only its text changes', t => {
    const env = environment(), tile = new env.CC.Tile(() => {}, () => {}, true);
    t.after(() => tile.actor.destroy());
    const state = { title: 'Wi-Fi', subtitle: 'On', icon: 'network-wireless-symbolic', active: true, enabled: true };
    tile.update(state); tile.fit(200, false, true);
    tile.update({ ...state, subtitle: 'Connecting...' });
    assert.equal(tile.actor.classes.has('cc-tile-dense'), true);
    assert.equal(tile.naturalHeight, 52);
});

// Seen live on Cinnamon 6.8: clearing a long list shrinks the content, the scroll bar reports it from inside the
// allocation, and changing the arrows there restyled them ("Can't update stage views actor … needs an allocation").
test('the arrows follow the scroll bar after the allocation that moved it, never during it', t => {
    const { env, view, at } = fixture(t);
    at(700);
    const adjustment = view.body.get_vscroll_bar().get_adjustment(), button = view.scrollHintButton;
    adjustment.upper = 900; adjustment.page_size = 400; adjustment.emit('changed'); env.flush();
    assert.equal(button.reactive, true, 'there is more content below');
    const touched = [], own = Object.getOwnPropertyDescriptor(button, 'reactive');
    let value = button.reactive;
    Object.defineProperty(button, 'reactive', { configurable: true, get: () => value, set: next => { touched.push(next); value = next; } });
    t.after(() => Object.defineProperty(button, 'reactive', { ...own, value }));
    adjustment.upper = 400; adjustment.emit('changed'); adjustment.emit('notify::value');
    assert.deepEqual(touched, [], 'nothing is restyled inside the signal');
    env.flush();
    assert.deepEqual(touched, [false], 'both signals together update the arrow once');
    assert.equal(button.opacity, 0);
});
