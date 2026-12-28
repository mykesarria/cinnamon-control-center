'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, options={}) {
    const env=environment(options), app=env.applet(); app.menu.open(); env.flush();
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);});
    return {env,app,view:app.view};
}

test('the three vertical levels share a row below the shortcut grid', t=>{
    const {env,view}=fixture(t,{brightness:true,audioPorts:3});
    for(const level of [view.output,view.homeInput,view.brightness]) {
        assert.equal(level.actor.get_parent(),level===view.brightness?view.brightnessControls:view.audioCard);
        assert.equal(level.sliderRow.vertical,true);
        assert.equal(level.slider.actor.height,128);
        assert.equal(level.valueLabel.visible,true);
        assert.match(level.slider.actor.accessible_name,/%/);
    }
    assert.equal(Boolean(view.levelsBox.vertical),false);
    assert.ok(view.home.get_children().indexOf(view.levelsPanel) > view.home.get_children().indexOf(view.grid));
    view.output.selector.emit('clicked');env.flush();
    assert.equal(view.outputScroll.get_parent(),view.levelsPanel);
    assert.equal(view.levelsBox.visible,false);
    assert.equal(view.levelsHeader.visible,true);
    assert.equal(view.outputPicker.actor.get_children().length,3);
});

test('desktop sound and microphone have no empty brightness placeholder and disappearance moves focus safely',t=>{
    const {env,app,view}=fixture(t);
    assert.equal(view.output.actor.visible,true);assert.equal(view.brightness.actor.visible,false);
    assert.equal(view.levelsBox.visible,true);
    assert.equal(view.levelsBox.style,'width: '+view.inner+'px;');
    assert.equal(Number(/width: ([\d.]+)/.exec(view.audioCard.style)[1]),view.inner);
    view.output.slider.actor.grab_key_focus();
    app.services.audio.control.get_state=()=>0;app.services.audio.control.emit('state-changed');env.flush();
    assert.equal(view.levelsBox.visible,false);
    assert.equal(env.context.global.stage.get_key_focus(),view.settingsButton);
});

test('brightness alone becomes a full-width compact control without horizontal scrolling',t=>{
    const {env,app,view}=fixture(t,{brightness:true});
    app.preferences.set('show-audio',false);app.preferences.set('show-microphone',false);env.flush();
    assert.equal(view.output.actor.visible,false);assert.equal(view.brightness.actor.visible,true);
    env.context.imports.ui.main.layoutManager.primaryMonitor.width=220;view.fit();view.refresh();
    assert.equal(Boolean(view.levelsBox.vertical),false);
    assert.equal(view.brightness.actor.width,view.inner);
    assert.equal(view.brightness.valueLabel.visible,true);
    assert.ok(view.brightness.actor.classes.has('cc-level-compact'));
    assert.equal(view.brightness.slider.actor.height,26);
});

test('vertical pointer endpoints and midpoint map to the full range independent of x',()=>{
    const env=environment(),slider=new env.CC.VerticalSlider();
    slider.actor.x=30;slider.actor.y=100;
    for(const [y,value] of [[110,1],[164,.5],[218,0],[90,1],[250,0]]) {
        slider._moveHandle(50,y);assert.equal(slider.value,value);
    }
    slider._moveHandle(-100,164);assert.equal(slider.value,.5);
    assert.equal(slider.actor.get_direction(),env.context.imports.gi.St.TextDirection.LTR);
    assert.ok(slider.actor.accessibleStates.has(env.context.imports.gi.Atk.StateType.VERTICAL));
    slider.actor.destroy();
});

test('vertical keyboard increases upwards and native wheel works; brightness uses advertised steps',()=>{
    const env=environment(),{Clutter}=env.context.imports.gi,slider=new env.CC.VerticalSlider(),steps=[];
    slider.setValue(.5);slider._onKeyPressEvent(null,{get_key_symbol:()=>Clutter.KEY_Up});assert.equal(slider.value,.55);
    slider._onKeyPressEvent(null,{get_key_symbol:()=>Clutter.KEY_Down});assert.equal(slider.value,.5);
    slider._onScrollEvent(null,{get_scroll_direction:()=>Clutter.ScrollDirection.UP});assert.equal(slider.value,.55);
    assert.equal(slider._onKeyPressEvent(null,{get_key_symbol:()=>Clutter.KEY_Tab}),Clutter.EVENT_PROPAGATE);
    const hardware=new env.CC.VerticalSlider(up=>steps.push(up));
    hardware._onKeyPressEvent(null,{get_key_symbol:()=>Clutter.KEY_Up});
    hardware._onScrollEvent(null,{get_scroll_direction:()=>Clutter.ScrollDirection.DOWN});
    assert.deepEqual(steps,[true,false]);assert.equal(hardware.value,0);
    slider.actor.destroy();hardware.actor.destroy();
});

test('native painter receives the swapped surface and its own context disposal',()=>{
    const env=environment(),slider=new env.CC.VerticalSlider(),calls=[];
    const context={translate:(...p)=>calls.push(['translate',...p]),rotate:v=>calls.push(['rotate',v]),$dispose:()=>calls.push(['dispose'])};
    slider._sliderRepaint({get_surface_size:()=>[42,128],get_context:()=>context,get_theme_node:()=>({})});
    assert.deepEqual(Array.from(slider.paintedSize),[128,42]);
    assert.deepEqual(calls,[['translate',0,128],['rotate',-Math.PI/2],['dispose']]);slider.actor.destroy();
});

test('long device names keep a full accessible name and the percentage always fits a narrow card',t=>{
    const {view}=fixture(t,{brightness:true,audioPorts:3});
    const name='Long HDMI output name '.repeat(6);
    view.output.update(.43,'audio-volume-high-symbolic',name);view.output.fit(110);
    assert.equal(view.output.selector.accessible_name,'Select output device: '+name);
    assert.equal(view.output.deviceLabel.text,name);
    assert.match(view.output.deviceLabel.style,/max-width: 58px/);
    assert.equal(view.output.valueLabel.visible,true);assert.equal(view.output.valueLabel.text,'43%');
});

test('the home microphone adjusts only the input and preserves mute until explicitly toggled',t=>{
    const {env,view}=fixture(t,{brightness:true});
    env.source.change_is_muted(true);env.flush();const output=env.sink.volume;
    view.homeInput.slider.setValue(.4);view.homeInput.slider.emit('value-changed',.4);env.flush();
    assert.equal(env.source.volume,Math.round(.4*65536));assert.equal(env.sink.volume,output);
    assert.equal(env.source.is_muted,true);assert.match(view.homeInput.slider.actor.accessible_name,/Muted/);
    view.homeInput.mute.emit('clicked');env.flush();assert.equal(env.source.is_muted,false);
    view.showLevelPage('input');env.flush();
    assert.equal(view.levelsPage,'input');assert.equal(view.levelsTitle.text,'Input devices');
    assert.equal(view.output.actor.visible,false);assert.equal(view.outputPicker.actor.get_children().length,1);
    view.levelsBack.emit('clicked');env.flush();assert.equal(view.levelsPage,'');
});

const ddcOutput=count=>Array.from({length:count},(_,i)=>`Display ${i+1}\n I2C bus: /dev/i2c-${i+7}\n Monitor: LEN:External-${i}:SN\n`).join('');
const visibleBuses=view=>[...view.homeMonitorLevels].filter(([,level])=>level.actor.visible).map(([bus])=>bus);

test('external brightness pages identify their monitors separately from native brightness',t=>{
    const {env,view}=fixture(t,{brightness:true,ddc:true,ddcDetectOutput:ddcOutput(4)});
    assert.equal(view.brightness.actor.visible,true);assert.deepEqual(visibleBuses(view),[]);
    view.brightness.selector.emit('clicked');env.flush();
    assert.equal(view.brightness.actor.visible,false);assert.deepEqual(visibleBuses(view),[7,8]);
    assert.equal(view.output.actor.visible,false);
    assert.equal(view.levelsHeader.visible,true);assert.equal(view.levelsTitle.text,'External monitors');
    assert.equal(view.audioCard.visible,false);
    assert.equal(view.controlsDots.get_children().length,2);
    view.controlsNext.emit('clicked');env.flush();
    assert.deepEqual(visibleBuses(view),[9,10]);
    assert.equal(view.homeMonitorLevels.get(9).caption,'External-2');
    view.levelsBack.emit('clicked');env.flush();
    assert.equal(view.brightness.actor.visible,true);assert.deepEqual(visibleBuses(view),[]);
    assert.equal(view.levelsHeader.visible,false);assert.equal(view.audioCard.visible,true);
});

test('DDC-only levels identify each monitor below its control',t=>{
    const {env,app,view}=fixture(t,{ddc:true,ddcDetectOutput:ddcOutput(3)});
    app.preferences.set('show-audio',false);app.preferences.set('show-microphone',false);env.flush();
    assert.deepEqual(visibleBuses(view),[7,8]);assert.equal(view.levelsHeader.visible,false);
    for(const bus of visibleBuses(view)) {
        const level=view.homeMonitorLevels.get(bus);
        assert.equal(level.selector.can_focus,false);
        assert.equal(level.deviceLabel.get_parent().visible,true);
        assert.equal(level.deviceLabel.text,level.caption);
        assert.equal(level.sliderRow.vertical,true);
    }
    view.controlsNext.emit('clicked');env.flush();
    assert.deepEqual(visibleBuses(view),[9]);
});

test('monitor removal moves focus without hardware writes',t=>{
    const {env,app,view}=fixture(t,{ddc:true,ddcDetectOutput:ddcOutput(4)});
    view.homeMonitorLevels.get(10).slider.actor.grab_key_focus();
    app.services.ddc.displays=app.services.ddc.displays.slice(0,1);view.refresh();
    assert.deepEqual(visibleBuses(view),[7]);
    assert.equal(env.context.global.stage.get_key_focus(),view.settingsButton);
    assert.equal(env.subprocessCalls.some(a=>a.includes('setvcp')),false);
    app.services.ddc.displays=[];view.refresh();assert.equal(view.brightnessCard.visible,false);
});

test('external subpage returns to available controls when a monitor group disappears',t=>{
    const {env,app,view}=fixture(t,{brightness:true,ddc:true,ddcDetectOutput:ddcOutput(4)});
    view.brightness.selector.emit('clicked');env.flush();
    view.homeMonitorLevels.get(9).slider.actor.grab_key_focus();
    app.services.ddc.displays=[];view.refresh();
    assert.equal(view.levelsPage,'');assert.equal(view.levelsHeader.visible,false);
    assert.equal(view.output.actor.visible,true);assert.equal(view.brightness.actor.visible,true);
    assert.equal(env.context.global.stage.get_key_focus(),view.settingsButton);
    assert.equal(view.brightness.selector.reactive,false);
    assert.equal(env.subprocessCalls.some(a=>a.includes('setvcp')),false);
    assert.equal(env.calls.some(c=>c.method==='SetPercentage'),false);
    view.keyboardNavigation=true;view.showLevelPage('brightness');
    assert.equal(view.levelsPage,'');assert.notEqual(env.context.global.stage.get_key_focus(),view.levelsBack);
});

test('all capability combinations use only available controls and compact single controls',t=>{
    for(let bits=0;bits<16;bits++) {
        const {env,app,view}=fixture(t,{brightness:!!(bits&4),ddc:!!(bits&8),ddcDetectOutput:ddcOutput(1)});
        const mixer=app.services.audio.control;
        if(!(bits&1))mixer.get_default_sink=()=>null;
        if(!(bits&2))mixer.get_default_source=()=>null;
        mixer.emit('state-changed');env.flush();
        const count=Number(!!(bits&1))+Number(!!(bits&2))+Number(!!(bits&12));
        assert.equal(view.output.actor.visible,!!(bits&1));assert.equal(view.homeInput.actor.visible,!!(bits&2));
        assert.equal(view.audioCard.visible,!!(bits&3));assert.equal(view.brightnessCard.visible,!!(bits&12));
        assert.equal(view.levelsPanel.visible,count>0);assert.equal(view.levelsDivider.visible,count>0);
        const visible=[view.output,view.homeInput,view.brightness,...view.homeMonitorLevels.values()].filter(level=>level.actor.visible);
        assert.equal(visible.length,count);
        for(const level of visible) assert.equal(level.slider.actor.height,count===1?26:128);
        assert.equal(env.subprocessCalls.some(a=>a.includes('setvcp')),false);
        assert.equal(env.calls.some(c=>c.method==='SetPercentage'),false);
    }
});

test('returning from a pointer selector clears stale hover/focus paint but preserves keyboard focus',t=>{
    const {env,view}=fixture(t,{brightness:true,audioPorts:2,ddc:true,ddcDetectOutput:ddcOutput(1)});
    const pointer=()=>env.context.global.stage.emit('captured-event',{type:()=>env.context.imports.gi.Clutter.EventType.BUTTON_PRESS,get_source:()=>view.root});
    for(const level of [view.output]) {
        pointer();level.selector.set_hover(true);level.selector.emit('clicked');env.flush();
        view.levelsBack.emit('clicked');env.flush();
        assert.equal(level.selector.hover,false);assert.equal(level.selector.pseudo.has('focus'),false);
        assert.equal(env.context.global.stage.get_key_focus(),view.focusRest);
        env.context.global.stage.emit('captured-event',{type:()=>env.context.imports.gi.Clutter.EventType.KEY_PRESS,get_source:()=>level.selector});
        level.selector.emit('clicked');env.flush();view.levelsBack.emit('clicked');env.flush();
        assert.equal(env.context.global.stage.get_key_focus(),level.selector);
        assert.equal(level.selector.pseudo.has('focus'),true);
    }
    pointer();view.brightness.selector.set_hover(true);view.brightness.selector.emit('clicked');env.flush();
    view.levelsBack.emit('clicked');env.flush();
    assert.equal(view.brightness.selector.hover,false);assert.equal(view.brightness.selector.pseudo.has('focus'),false);
    env.context.global.stage.emit('captured-event',{type:()=>env.context.imports.gi.Clutter.EventType.KEY_PRESS,get_source:()=>view.brightness.selector});
    view.brightness.selector.emit('clicked');env.flush();
    view.root.emit('key-press-event',{get_key_symbol:()=>env.context.imports.gi.Clutter.KEY_Escape});env.flush();
    assert.equal(view.levelsPage,'');assert.equal(env.context.global.stage.get_key_focus(),view.brightness.selector);
    assert.equal(view.brightness.selector.pseudo.has('focus'),true);
});

test('navigation modality ignores events outside the central and while it is closed',t=>{
    const {env,app,view}=fixture(t),stage=env.context.global.stage,{EventType}=env.context.imports.gi.Clutter;
    const input=(type,source)=>stage.emit('captured-event',{type:()=>type,get_source:()=>source});
    input(EventType.KEY_PRESS,view.output.selector);assert.equal(view.keyboardNavigation,true);
    input(EventType.BUTTON_PRESS,null);assert.equal(view.keyboardNavigation,true);
    input(EventType.BUTTON_PRESS,app.actor);assert.equal(view.keyboardNavigation,true);
    app.menu.close();input(EventType.BUTTON_PRESS,view.output.selector);assert.equal(view.keyboardNavigation,true);
    app.menu.open();input(EventType.BUTTON_PRESS,view.output.selector);assert.equal(view.keyboardNavigation,false);
});

test('compact slider delegates horizontal drawing, coordinates and keyboard to Cinnamon',()=>{
    const env=environment(),slider=new env.CC.VerticalSlider(),calls=[];
    slider.setVertical(false);assert.equal(slider.actor.accessibleStates.has(env.context.imports.gi.Atk.StateType.VERTICAL),false);
    slider._sliderRepaint({get_surface_size:()=>[250,26],get_context:()=>({$dispose:()=>calls.push('dispose')})});
    assert.deepEqual(Array.from(slider.paintedSize),[250,26]);assert.deepEqual(calls,['dispose']);
    slider._moveHandle(80,30);assert.deepEqual(slider.nativeMove,[80,30]);
    slider._onKeyPressEvent(null,{get_key_symbol:()=>env.context.imports.gi.Clutter.KEY_Right});
    assert.equal(slider.nativeKey,env.context.imports.gi.Clutter.KEY_Right);
    slider.setVertical(true);assert.equal(slider.actor.height,128);slider.actor.destroy();
});

test('a single control uses a horizontal slider, and adding brightness restores the vertical row',t=>{
    const {env,app,view}=fixture(t,{brightness:true,ddc:true,ddcDetectOutput:ddcOutput(1)});
    app.preferences.set('show-microphone',false);app.preferences.set('show-brightness',false);app.preferences.set('show-displays',false);env.flush();
    const output=view.output;
    assert.equal(output.selector.get_parent(),output.header);
    assert.equal(output.picker.visible,false);assert.equal(output.sliderRow.get_children().at(-1),output.valueLabel);
    app.preferences.set('show-brightness',true);env.flush();
    assert.equal(output.selector.get_parent(),output.picker);
    assert.equal(output.sliderRow.vertical,true);assert.equal(output.valueLabel.get_parent(),output.sliderRow);
    app.preferences.set('show-displays',true);view.brightness.selector.emit('clicked');env.flush();
    const external=view.homeMonitorLevels.get(7);
    assert.equal(external.deviceLabel.get_parent(),external.header);assert.equal(external.picker.visible,false);
    assert.equal(external.sliderRow.get_children().at(-1),external.valueLabel);
});

test('narrow audio and DDC groups retain both audio controls while paging the monitors',t=>{
    const {env,app,view}=fixture(t,{ddc:true,ddcDetectOutput:ddcOutput(4)});
    app.preferences.set('popup-width',320);env.flush();
    assert.equal(view.output.actor.visible,true);assert.equal(view.homeInput.actor.visible,true);
    assert.deepEqual(visibleBuses(view),[7]);
    assert.equal(view.output.sliderRow.vertical,true);
    assert.equal(view.homeMonitorLevels.get(7).sliderRow.vertical,true);
    view.controlsNext.emit('clicked');env.flush();
    assert.equal(view.output.actor.visible,true);assert.equal(view.homeInput.actor.visible,true);
    assert.deepEqual(visibleBuses(view),[8]);
    assert.equal(env.subprocessCalls.some(a=>a.includes('setvcp')),false);
});

test('height-constrained monitor groups keep the full card; only the popup body scrolls',t=>{
    // A second scroll area inside the brightness card made it shorter than the volume card and cut its track.
    const {env,view}=fixture(t,{ddc:true,ddcDetectOutput:ddcOutput(4)});
    view.availableHeight=700;view.root.get_preferred_size=()=>[0,0,400,1000];
    view.brightnessScroll.get_preferred_size=()=>[0,0,200,300];
    view.brightnessControls.get_preferred_size=()=>[0,0,200,300];view.fitBrightnessScroll();
    assert.equal(view.brightnessScroll.hscrollbar_policy,env.context.imports.gi.St.PolicyType.NEVER);
    assert.equal(view.brightnessScroll.vscrollbar_policy,env.context.imports.gi.St.PolicyType.NEVER);
    assert.doesNotMatch(view.brightnessScroll.style,/max-height/,'a cap measured before the track changes would clip it');
});

test('DDC rediscovery retains a confirmed selector while reads are pending and removes failed capability',t=>{
    const {env,app,view}=fixture(t,{brightness:true,ddc:true,ddcDetectOutput:ddcOutput(1)});
    const service=app.services.ddc,Process=env.context.imports.gi.Gio.Subprocess,create=Process.new,replies=[];
    Process.new=(...args)=>{
        const process=create(...args);
        if(args[0].includes('getvcp'))process.communicate_utf8_async=(_input,_cancel,callback)=>replies.push({process,finish:()=>callback(process,{})});
        return process;
    };
    service.detect(true);env.advance(100);
    assert.equal(service.scanning,true);assert.equal(service.displays[0].ready,true);
    assert.equal(view.brightness.selector.visible,true);assert.equal(view.brightness.caption,'Monitors');
    replies.shift().finish();env.advance(100);
    assert.equal(service.scanning,false);assert.equal(view.brightness.selector.visible,true);
    service.detect(true);env.advance(100);
    const failed=replies.shift();failed.process.success=false;failed.finish();env.advance(100);
    assert.equal(service.displays[0].ready,false);assert.equal(view.brightness.selector.reactive,false);
    assert.equal(service.listRefresh.phase,'error');
    assert.equal(env.subprocessCalls.some(argv=>argv.includes('setvcp')),false);
});

test('vertical levels fill their full allocated card and inner widths without a trailing gap',t=>{
    const {env,app,view}=fixture(t,{brightness:true,audioPorts:3});
    const styleWidth=actor=>Number(/width: ([\d.]+)px;/.exec(actor.style)[1]);
    for (const scale of [1,2]) {
        env.context.global.ui_scale=scale;
        for (const popupWidth of [320,361,420,421,448]) {
            app.preferences.set('popup-width',popupWidth);
            const audioCardWidth=styleWidth(view.audioCard);
            const brightCardWidth=styleWidth(view.brightnessCard);
            assert.equal(view.bodyOverflow,false);
            assert.equal(styleWidth(view.levelsBox),styleWidth(view.root));
            assert.equal(styleWidth(view.levelsBox),styleWidth(view.grid));
            assert.equal(styleWidth(view.levelsBox),styleWidth(view.secondaryBox));
            assert.equal(view.output.actor.width+view.homeInput.actor.width,audioCardWidth*scale);
            assert.equal(view.brightness.actor.width,brightCardWidth*scale);
            assert.equal(audioCardWidth+12+brightCardWidth,view.inner);
            for (const level of [view.output,view.homeInput,view.brightness]) {
                assert.equal(level.actor.visible,true);
                assert.equal(styleWidth(level.header),level.actor.width/scale-16);
                assert.equal(styleWidth(level.sliderRow),level.actor.width/scale-16);
            }
        }
    }
});
