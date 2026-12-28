'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
function fixture(t, options) {
    const env = environment(options), app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, view: app.view };
}

test('overflowing content scrolls vertically while header and footer stay outside the viewport', t => {
    const { env, view } = fixture(t), St = env.context.imports.gi.St;
    env.context.imports.ui.main.layoutManager.primaryMonitor.height = 604;
    view.fit();
    view.root.get_preferred_size = () => [0,0,430,920];
    view.body.get_preferred_size = () => [0,0,402,700];
    view.pages.get_preferred_size = () => [0,0,402,700];
    view.body.get_vscroll_bar().get_preferred_size = () => [0,0,28,40];
    view.scrollHint.get_preferred_size = () => [0,0,402,18];
    view.scrollHintTop.get_preferred_size = () => [0,0,402,18];
    view.refresh();
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.AUTOMATIC);
    assert.equal(view.body.hscrollbar_policy, St.PolicyType.NEVER);
    assert.equal(view.body.overlay_scrollbars, false, 'scrollbar reserves its own space instead of covering page arrows');
    assert.equal(view.body.contains(view.header), false);
    assert.equal(view.body.contains(view.footerGroup), false);
    // 380px of room, less both reserved arrow rows (18px plus the root's 10px spacing each).
    assert.match(view.body.style, /max-height: 324px;/);
    assert.equal(view.bodyOverflow, true);
    assert.equal(view.scrollHint.visible, true);
    assert.equal(view.inner, view.width, 'the bar sits in the margin instead of narrowing the cards');
    assert.match(view.levelsBox.style, new RegExp('width: ' + view.inner + 'px;'));
    assert.match(view.footerGroup.style, new RegExp('width: ' + view.width + 'px;'));
    env.context.imports.ui.main.layoutManager.primaryMonitor.height = 1004;
    view.fit(); view.refresh();
    assert.equal(view.body.vscrollbar_policy, St.PolicyType.NEVER);
    assert.equal(view.pages.get_parent(), view.body);
});

test('keyboard focus reveals a home control inside the bounded body', t => {
    const { env, view } = fixture(t);
    view.body.vscrollbar_policy = env.context.imports.gi.St.PolicyType.AUTOMATIC;
    view.body.get_transformed_position = () => [0,100];
    view.body.get_transformed_size = () => [400,300];
    view.mediaNext.get_transformed_position = () => [100,500];
    view.mediaNext.get_transformed_size = () => [30,30];
    env.context.global.stage.focus = view.mediaNext;
    view.revealListFocus();
    assert.equal(view.body.get_vscroll_bar().get_adjustment().get_value(), 130);
});

test('nested list focus reveals its viewport without double-scrolling the body by the row offset', t => {
    const { env, view } = fixture(t), St = env.context.imports.gi.St;
    const record = view.listScrolls.find(x => x.viewport === view.detailScroll);
    for (const item of view.listScrolls) item.viewport.visible = item === record;
    view.brightnessScroll.visible = false;
    view.body.vscrollbar_policy = St.PolicyType.AUTOMATIC;
    view.body.get_transformed_position = () => [0,100];
    view.body.get_transformed_size = () => [400,300];
    record.viewport.get_transformed_position = () => [0,300];
    record.viewport.get_transformed_size = () => [400,240];
    const row = new env.Actor({ y:1050, height:40 }); record.content.add_actor(row);
    env.context.global.stage.focus = row;
    view.revealListFocus();
    assert.equal(record.viewport.get_vscroll_bar().get_adjustment().get_value(), 550);
    assert.equal(view.body.get_vscroll_bar().get_adjustment().get_value(), 140);
});

test('reopening and changing pages reset scrolling while a refresh preserves the reading position', t => {
    const { app, view } = fixture(t);
    const adjustments = [view.body, ...view.listScrolls.map(x => x.viewport)]
        .map(x => x.get_vscroll_bar().get_adjustment());
    for (const adjustment of adjustments) adjustment.set_value(180);
    app.menu.close(); app.menu.open();
    assert.ok(adjustments.every(x => x.get_value() === 0));
    for (const adjustment of adjustments) adjustment.set_value(120);
    view.show('power');
    assert.ok(adjustments.every(x => x.get_value() === 0));
    view.body.get_vscroll_bar().get_adjustment().set_value(80); view.refresh();
    assert.equal(view.body.get_vscroll_bar().get_adjustment().get_value(), 80);
});

test('Escape restores the later media-constrained tile page, scroll and keyboard origin', t => {
    const { env, app, view } = fixture(t, { wifi: true, bluetooth: true, mpris: true, powerProfiles: true });
    env.context.imports.ui.main.layoutManager.primaryMonitor.height = 554;
    view.header.get_preferred_size = () => [0,0,430,50];
    view.footerGroup.get_preferred_size = () => [0,0,430,150];
    view.mediaRow.get_preferred_size = () => [0,0,430,175];
    view.fit(); view.refresh();
    assert.equal(view.mediaRow.visible, true);
    assert.equal(view.pageSize(), 2);
    const key = 'microphone';
    const page = Math.floor(view.tileKeys.indexOf(key) / view.pageSize());
    assert.ok(page >= 2);
    const trigger = view.tiles.get(key).arrow;
    view.selectTilePage(page);
    const adjustment = view.body.get_vscroll_bar().get_adjustment();
    adjustment.set_value(95);
    view.keyboardNavigation = true; trigger.grab_key_focus();
    trigger.emit('clicked');
    assert.equal(view.current, 'input');
    assert.equal(view.tilePage, page);
    assert.equal(adjustment.get_value(), 0);
    view.root.emit('key-press-event', { get_key_symbol: () => env.context.imports.gi.Clutter.KEY_Escape });
    assert.equal(view.current, 'home');
    assert.equal(view.tilePage, page);
    assert.equal(env.context.global.stage.get_key_focus(), trigger);
    // The native scroll adjustment may still have an old limit until the next paint.
    adjustment.set_value(0);
    app.menu.actor.emit('paint'); env.flush();
    assert.equal(adjustment.get_value(), 95);
});

test('Back from Power mode returns to Energy and focuses its rebuilt action', t => {
    const { env, app, view } = fixture(t, { powerProfiles: true });
    const stage = env.context.global.stage;
    view.keyboardNavigation = true;
    view.show('power');
    const energyAction = () => view.detailActions.get_children().find(button => button.accessible_name === 'Power mode');
    const origin = energyAction();
    const scroll = view.body.get_vscroll_bar().get_adjustment();
    scroll.set_value(72);
    origin.grab_key_focus(); origin.emit('clicked');
    assert.equal(view.current, 'power-mode');
    view.back.emit('clicked');
    assert.equal(view.current, 'power');
    assert.ok(energyAction());
    assert.notEqual(energyAction(), origin);
    assert.equal(stage.get_key_focus(), energyAction());
    assert.equal(scroll.get_value(), 72);
    view.back.emit('clicked');
    assert.equal(view.current, 'home');
    assert.equal(app.menu.isOpen, true);
});

test('the inline output selector restores its origin even after opening another detail', t => {
    const { env, view } = fixture(t, { audioPorts: 2 });
    const stage = env.context.global.stage;
    view.keyboardNavigation = true;
    const origin = view.output.selector;
    const scroll = view.body.get_vscroll_bar().get_adjustment();
    assert.equal(origin.can_focus, true);
    scroll.set_value(110);
    origin.grab_key_focus(); origin.emit('clicked');
    assert.equal(view.levelsPage, 'output');
    assert.equal(stage.get_key_focus(), view.levelsBack);
    view.show('power');
    view.back.emit('clicked');
    assert.equal(view.levelsPage, 'output');
    view.levelsBack.emit('clicked');
    assert.equal(view.levelsPage, '');
    assert.equal(stage.get_key_focus(), origin);
    assert.equal(scroll.get_value(), 110);
});

test('returning after the inline picker becomes unavailable restores the main context', t => {
    const { env, app, view } = fixture(t, { audioPorts: 2 });
    view.keyboardNavigation = true;
    const adjustment = view.body.get_vscroll_bar().get_adjustment();
    adjustment.set_value(135);
    view.output.selector.emit('clicked');
    assert.equal(view.levelsPage, 'output');
    adjustment.set_value(45);
    view.show('power');
    app.preferences.set('show-audio', false);
    view.back.emit('clicked');
    assert.equal(view.current, 'home');
    assert.equal(view.levelsPage, '');
    assert.equal(view.history.length, 0);
    assert.equal(adjustment.get_value(), 135);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
});

test('the brightness card keeps full width and natural height when the body already scrolls', t => {
    const { env, view } = fixture(t), St = env.context.imports.gi.St;
    view.bodyOverflow = true; view.availableHeight = 600;
    view.brightnessCard.visible = true; view.brightnessWidth = 180;
    view.root.get_preferred_size = () => [0,0,430,940];
    view.brightnessScroll.get_preferred_size = () => [0,0,180,262];
    view.brightnessControls.get_preferred_size = () => [0,0,180,262];
    view.fitBrightnessScroll();
    assert.equal(view.brightnessScroll.vscrollbar_policy, St.PolicyType.NEVER);
    assert.doesNotMatch(view.brightnessScroll.style, /max-height/);
    assert.match(view.brightnessControls.style, /width: 180px;/);
});

test('standalone fit preserves body max-height and refreshHomeLevels ignores non-home views', t => {
    const { env, view } = fixture(t, { audioPorts: 2 });
    env.context.imports.ui.main.layoutManager.primaryMonitor.height = 604;
    view.fit();
    view.root.get_preferred_size = () => [0, 0, 420, 900];
    view.body.get_preferred_size = () => [0, 0, 392, 680];
    view.pages.get_preferred_size = () => [0, 0, 392, 680];
    view.scrollHint.get_preferred_size = () => [0, 0, 392, 18];
    view.scrollHintTop.get_preferred_size = () => [0, 0, 392, 18];
    view.refresh();
    assert.match(view.body.style, /max-height: 324px;/);
    view.fit();
    assert.match(view.body.style, /max-height: 324px;/);
    view.show('power');
    const scroll = view.body.get_vscroll_bar().get_adjustment();
    scroll.set_value(42);
    const historyLength = view.history.length;
    view.levelsPage = 'output';
    view.refreshHomeLevels();
    assert.equal(view.history.length, historyLength);
    assert.equal(scroll.get_value(), 42);
    view.levelsPage = '';
});
