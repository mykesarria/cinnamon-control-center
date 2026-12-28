'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('disabling a pressed button releases its grab and hover without changing selection or activating it', () => {
    const env = environment(), button = new env.Actor({ reactive:true, can_focus:true, checked:true });
    let releases=0, clicks=0;
    button.connect('clicked',()=>clicks++);
    button.set_hover(true);button.pressed=true;
    button.fake_release=()=>{releases++;button.pressed=false;};
    env.CC.enable(button,false);
    assert.equal(releases,1);assert.equal(button.hover,false);assert.equal(button.pressed,false);
    assert.equal(button.reactive,false);assert.equal(button.can_focus,false);
    assert.equal(button.checked,true);assert.equal(clicks,0);
    env.CC.enable(button,true);
    assert.equal(button.hover,false,'reenabling cannot restore an old hover');
    assert.equal(button.reactive,true);assert.equal(button.can_focus,true);
});

test('non-button controls can be disabled through the same helper without a fake-release API', () => {
    const env=environment(), actor=new env.Actor();actor.set_hover(true);
    assert.doesNotThrow(()=>env.CC.enable(actor,false));
    assert.equal(actor.hover,false);assert.equal(actor.reactive,false);
});

test('icon actions and compact row buttons have bounded tooltips that follow their current names and lifecycle', t => {
    const env=environment(),app=env.applet(),v=app.view;
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();});
    app.menu.open();env.flush();v.show('drives');
    const item=new env.CC.ListItem();v.list.actor.add_actor(item.actor);
    item.update({key:'disk',name:'USB',detail:'Ready',icon:'drive-removable-media-symbolic',actionLabel:'Eject'});item.fit(200);
    for(const button of [v.back,v.settingsButton,v.notificationCenter.button,v.output.mute,item.actionButton]){
        const tooltip=env.tooltips.find(value=>value.item===button);
        assert.ok(tooltip,'missing tooltip for '+button.accessible_name);
        button.accessible_name='Updated action';button.emit('notify::accessible-name');
        assert.equal(tooltip._tooltip.text,'Updated action');
        assert.ok(tooltip instanceof env.CC.BatteryTooltip);
        button.destroy();assert.equal(tooltip.destroyed,true);
    }
    item.actor.destroy();
});

test('pointer navigation clears the selector highlight while keyboard navigation returns focus to it', t => {
    const env=environment({audioPorts:2}),app=env.applet(),v=app.view;
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();});
    app.menu.open();env.flush();
    for(const keyboard of [false,true]){
        v.keyboardNavigation=keyboard;
        v.output.selector.set_hover(true);
        v.output.selector.emit('clicked',keyboard?0:1);
        assert.equal(v.levelsPage,'output');assert.equal(v.outputScroll.visible,true);
        if(keyboard)assert.equal(env.context.global.stage.focus,v.levelsBack);
        v.levelsBack.emit('clicked',keyboard?0:1);
        assert.equal(v.levelsPage,'');assert.equal(v.outputScroll.visible,false);
        assert.equal(v.output.selector.hover,false);
        assert.equal(env.context.global.stage.focus,keyboard?v.output.selector:v.focusRest);
        assert.equal(v.output.selector.pseudo.has('focus'),keyboard);
    }
});


test('returning from a compact control restores the full selector hit area while its content stays centered', t => {
    const env=environment(),app=env.applet(),v=app.view;
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();});
    v.output.setCompact(true);v.output.setCompact(false);
    assert.equal(v.output.selector.get_x_align(),env.context.imports.gi.Clutter.ActorAlign.FILL);
    assert.equal(v.output.selector.x_expand,true);
    assert.equal(v.output.picker.x_fill,true);
});

test('RefreshButton uses BatteryTooltip, disabled ListItem clears text color, and smooth touchpad scroll steps VerticalSlider', t => {
    const env = environment(), app = env.applet();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const status = new env.CC.RefreshStatus(() => {});
    const refreshButton = new env.CC.RefreshButton('Reload', status, () => {});
    assert.ok(refreshButton.tooltip instanceof env.CC.BatteryTooltip);
    refreshButton.actor.destroy();
    const theme = new env.CC.UIStyle(); theme.setTextColor('rgba(240,240,240,1)');
    const item = new env.CC.ListItem(theme);
    item.update({ key: 'row', name: 'Item', detail: 'Info', icon: 'view-refresh-symbolic', actionLabel: 'Run', enabled: false });
    assert.doesNotMatch(item.actionButton.style, /color:/);
    item.update({ key: 'row', name: 'Item', detail: 'Info', icon: 'view-refresh-symbolic', actionLabel: 'Run', enabled: true });
    assert.match(item.actionButton.style, /color: rgba\(240,240,240,1\);/);
    item.actor.destroy();
    env.context.imports.gi.Clutter.ScrollDirection.SMOOTH = 4;
    const steps = [];
    const slider = new env.CC.VerticalSlider(up => steps.push(up));
    slider._onScrollEvent(null, { get_scroll_direction: () => 4, get_scroll_delta: () => [0, -0.5] });
    slider._onScrollEvent(null, { get_scroll_direction: () => 4, get_scroll_delta: () => [0, 0.5] });
    assert.deepEqual(steps, [true, false]);
    slider.actor.destroy();
});
