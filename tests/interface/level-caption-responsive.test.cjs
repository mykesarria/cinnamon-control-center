'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('device captions truncate at the end and expose the full name through a bounded native tooltip', () => {
    const env = environment(), app = env.applet(), level = app.view.brightness;
    const name = 'Monitor externo com identificação extensa 2';
    level.update(.5, 'display-brightness-symbolic', name);
    level.setCompact(false); level.fit(135);
    assert.equal(level.deviceLabel.clutter_text.ellipsize, env.context.imports.gi.Pango.EllipsizeMode.END);
    assert.equal(level.captionTooltip._tooltip.text, name);
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(level.captionTooltip.destroyed, true);
});

test('single native brightness uses the title space when there is no monitor caption', () => {
    const env = environment(), app = env.applet(), level = app.view.brightness;
    level.setCompact(true);
    level.update(.5, 'display-brightness-symbolic', '');
    level.selector.visible = false; level.fit(320);
    assert.match(level.headerTitle.style, /max-width: 280px/);
    level.update(.5, 'display-brightness-symbolic', 'External monitors'); level.fit(320);
    assert.equal(level.deviceLabel.visible, true);
    assert.match(level.headerTitle.style, /max-width: 97px/);
    app.on_applet_removed_from_panel(); env.flush();
});


test('level sliders override the theme minimum so enlarged text cannot force a horizontal overflow', () => {
    const env = environment(), app = env.applet(), level = app.view.brightness;
    level.setCompact(true); level.fit(320); level.applyAccent(null);
    assert.match(level.slider.actor.style, /min-width: 45px/);
    level.setCompact(false); level.fit(135);
    assert.match(level.slider.actor.style, /min-width: 42px/);
    app.on_applet_removed_from_panel(); env.flush();
});

test('different title widths keep all three vertical levels visible at 320 px', () => {
    const env = environment({ brightness:true }), app = env.applet(), view = app.view;
    app.preferences.set('popup-width',320); app.menu.open(); env.flush();
    for (const [level, width] of [[view.output,88],[view.homeInput,100],[view.brightness,88]])
        Object.defineProperty(level, 'minimumWidth', { configurable:true, value:width });
    view.refreshHomeLevels();
    for (const level of [view.output,view.homeInput,view.brightness]) {
        assert.equal(level.actor.visible,true);
        assert.equal(level.sliderRow.vertical,true);
        assert.equal(level.valueLabel.visible,true);
    }
    assert.equal(view.controlsPager.visible,false);
    app.on_applet_removed_from_panel(); env.flush();
});

test('a monitor caption releases its earlier narrow allocation when space returns', () => {
    const env = environment(), app = env.applet(), level = app.view.brightness;
    level.update(.5, 'display-brightness-symbolic', 'External monitors');
    level.setPickerAvailable(true);
    level.setCompact(false); level.fit(134);
    assert.match(level.deviceLabel.style, /width: 82px;/);
    level.fit(262);
    assert.match(level.deviceLabel.style, /width: 136px;/);
    app.on_applet_removed_from_panel(); env.flush();
});

test('device tooltips anchor to the full selector independently of where the pointer entered', () => {
    const env=environment({audioPorts:2}),app=env.applet();app.menu.open();env.flush();
    const level=app.view.output,tooltip=level.captionTooltip;
    Object.assign(level.selector,{mapped:true,x:100,y:100,width:120,height:32});
    Object.assign(tooltip._tooltip,{naturalWidth:200,naturalHeight:35});
    tooltip.set_text('Digital Microphone');
    assert.equal(tooltip.item,level.selector);
    for(const pointer of [[100,100],[210,125]]){
        tooltip.mousePosition=pointer;tooltip.show();
        assert.equal(tooltip._tooltip.x,60);assert.equal(tooltip._tooltip.y,138);
    }
    app.on_applet_removed_from_panel();env.flush();
});

test('anchored captions open above the selector near the lower edge and stay on their monitor', () => {
    const env=environment({audioPorts:2}),app=env.applet(),level=app.view.output,tooltip=level.captionTooltip;
    env.context.imports.ui.main.layoutManager.findMonitorForActor=()=>({x:-400,y:0,width:400,height:300});
    Object.assign(level.selector,{mapped:true,x:-390,y:260,width:120,height:32});
    level.deviceLabel.mapped=true;
    Object.assign(tooltip._tooltip,{naturalWidth:200,naturalHeight:35});
    tooltip.mousePosition=[-375,280];tooltip.show();
    assert.equal(tooltip._tooltip.x,-400);assert.equal(tooltip._tooltip.y,219);
    assert.equal(tooltip.visible,true);
    app.on_applet_removed_from_panel();env.flush();
});

test('centering a tooltip with odd or fractional dimensions never puts text between pixels', () => {
    const env=environment({audioPorts:2}),app=env.applet();app.menu.open();env.flush();
    const level=app.view.output,tooltip=level.captionTooltip;
    Object.assign(level.selector,{mapped:true,x:100.25,y:100.5,width:121,height:31.5});
    Object.assign(tooltip._tooltip,{naturalWidth:200.5,naturalHeight:35.25});
    tooltip.mousePosition=[110,115];tooltip.show();
    assert.ok(Number.isInteger(tooltip._tooltip.x));assert.ok(Number.isInteger(tooltip._tooltip.y));
    assert.ok(Number.isInteger(tooltip._tooltip.width));assert.ok(Number.isInteger(tooltip._tooltip.height));
    assert.equal(tooltip._tooltip.style,undefined);
    app.on_applet_removed_from_panel();env.flush();
});

test('caption text never steals hover from an active selector and becomes the tooltip owner when passive', () => {
    const env=environment({audioPorts:2}),app=env.applet();app.menu.open();env.flush();
    const level=app.view.output,original=level.captionTooltip;
    assert.equal(level.deviceLabel.reactive,false);assert.equal(original.item,level.selector);
    level.setPickerAvailable(false);
    assert.equal(original.destroyed,true);assert.equal(level.deviceLabel.reactive,true);
    assert.equal(level.captionTooltip.item,level.deviceLabel);
    const passive=level.captionTooltip;level.setPickerAvailable(true);
    assert.equal(passive.destroyed,true);assert.equal(level.deviceLabel.reactive,false);
    assert.equal(level.captionTooltip.item,level.selector);
    app.on_applet_removed_from_panel();env.flush();
});
