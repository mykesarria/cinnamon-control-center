'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, { applet = false, properties = {} } = {}) {
    const env = environment({ mpris: true }), V = env.context.imports.gi.GLib.Variant;
    env.context.imports.gi.GLib.get_monotonic_time = () => 100000000 + env.now() * 1000;
    const props = env.mediaProxy.properties;
    Object.assign(props, { Rate: 1, Position: 30000000, CanSeek: true,
        Metadata: { ...props.Metadata, 'mpris:trackid': new V('o', '/test/track1'), 'mpris:length': new V('x', 180000000) } }, properties);
    const app = applet ? env.applet() : null, service = app?.services.media || new env.CC.MediaService();
    env.flush();
    t.after(() => {
        if (app) app.on_applet_removed_from_panel(); else service.destroy();
        env.flush(); assert.equal(env.timers.size, 0); assert.equal(env.mediaProxy.signals.size, 0);
    });
    function change(values) {
        Object.assign(props, values);
        env.mediaProxy.emit('g-properties-changed', new V('a{sv}', values), []);
    }
    return { env, V, props, app, service, change };
}
const seeks = env => env.calls.filter(c => c.method === 'SetPosition');
const reads = env => env.calls.filter(c => c.method === 'Get' && c.params?.deep_unpack()[0] === 'org.mpris.MediaPlayer2.Player');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 100000, `${actual} ≈ ${expected}`);

test('reads native position and duration without transport writes or periodic queries', t => {
    const { env, service, props, change } = fixture(t);
    assert.equal(service.timeline.duration, 180000000);
    near(service.timeline.position, 30000000);
    assert.equal(service.timeline.canSeek, true);
    assert.equal(reads(env)[0].destination, ':test');
    assert.equal(seeks(env).length, 0);
    const count = reads(env).length;
    env.advance(10000);
    near(service.timeline.position, 40000000);
    assert.equal(reads(env).length, count);
    change({ PlaybackStatus: 'Stopped' }); env.flush();
    assert.equal(service.timeline, null);
    props.PlaybackStatus = 'Paused';
});

test('clock follows rate, pause, resume and external Seeked including zero', t => {
    const { env, service, change, V } = fixture(t);
    change({ Rate: 2 }); env.flush();
    const start = service.timeline.position;
    env.advance(5000); near(service.timeline.position, start + 10000000);
    change({ PlaybackStatus: 'Paused', Position: 55000000 }); env.flush();
    env.advance(5000); assert.equal(service.timeline.position, 55000000);
    change({ PlaybackStatus: 'Playing', Rate: .5, Position: 55000000 }); env.flush();
    const resumed = service.timeline.position;
    env.advance(4000); near(service.timeline.position, resumed + 2000000);
    env.mediaProxy.emit('g-signal', ':test', 'Seeked', new V('(x)', [0]));
    near(service.timeline.position, 0);
    env.mediaProxy.emit('g-signal', ':test', 'Seeked', new V('(x)', [999000000]));
    assert.equal(service.timeline.position, service.timeline.duration);
});

test('SetPosition uses the advertised track, microseconds and unique owner then reads actual state', t => {
    const { env, service } = fixture(t);
    service.seek(.5, service.timeline.key); assert.equal(service.busy, true); env.flush();
    const call = seeks(env).at(-1);
    assert.equal(call.destination, ':test');
    assert.equal(call.params.signature, '(ox)');
    assert.deepEqual(Array.from(call.params.deep_unpack()), ['/test/track1', 90000000]);
    near(service.timeline.position, 90000000);
    assert.equal(service.busy, false);
    assert.equal(service.error, '');
});

test('missing permission or a valid track ID never produces a seek command', t => {
    const { env, service, props, V, change } = fixture(t);
    for (const key of ['CanSeek', 'CanControl']) {
        props[key] = false;
        assert.equal(service.timeline.canSeek, false);
        service.seek(.5, service.timeline.key); props[key] = true;
    }
    for (const id of ['', 'track', '/bad/track-name', '/org/mpris/MediaPlayer2/TrackList/NoTrack', 42]) {
        change({ Metadata: { ...props.Metadata, 'mpris:trackid': new V('o', id) } }); env.flush();
        assert.equal(service.timeline.canSeek, false);
        service.seek(.5, service.timeline.key);
    }
    assert.equal(seeks(env).length, 0);
});

test('unknown, malformed or unreadable timing stays hidden without disabling transport', t => {
    const { env, service, props, V, change } = fixture(t);
    for (const length of [undefined, 0, -1, Infinity, Number.MAX_SAFE_INTEGER + 1, '180000000']) {
        const invalid=fixture(t,{properties:{Metadata:{...props.Metadata,'mpris:length':new V('x',length)}}});
        assert.equal(invalid.service.timeline, null);
    }
    change({ Metadata: { ...props.Metadata, 'mpris:length': new V('x', 180000000) } }); env.flush();
    for (const position of [-1, NaN, Infinity, '30000000', null]) {
        const invalid = fixture(t, {properties:{Position:position}});
        assert.equal(invalid.service.timeline, null);
    }
    const unsupported = fixture(t, {properties:{Position:null}});
    unsupported.env.mediaProxy.positionError = new Error('Not supported');
    unsupported.service.refreshPosition(); unsupported.env.flush(); assert.equal(unsupported.service.timeline, null);
    service.control('PlayPause'); env.flush();
    assert.ok(env.calls.some(call => call.method === 'Pause'));
    assert.equal(service.error, '');
});

test('stale reads cannot overwrite a new track or a newer Seeked signal', t => {
    const { env, service, props, V, change } = fixture(t, {properties:{PlaybackStatus:'Paused'}});
    service.refreshPosition(); const stale = env.queue.splice(0);
    change({ Position: 80000000 }); env.flush();
    for (const callback of stale) callback(); env.flush(); near(service.timeline.position, 80000000);
    service.refreshPosition(); const oldTrack = env.queue.splice(0);
    const key = service.timeline.key;
    change({ Position: 10000000, Metadata: { ...props.Metadata, 'mpris:trackid': new V('o', '/test/track2') } }); env.flush();
    for (const callback of oldTrack) callback(); env.flush();
    assert.notEqual(service.timeline.key, key); near(service.timeline.position, 10000000);
    service.seek(.5, key); assert.equal(seeks(env).length, 0);
    service.refreshPosition(); const beforeSignal = env.queue.splice(0);
    env.mediaProxy.emit('g-signal', ':test', 'Seeked', new V('(x)', [70000000]));
    for (const callback of beforeSignal) callback(); env.flush(); near(service.timeline.position, 70000000);
});

test('visible clock ticks locally and stops on detail pages, pause, dismissal and closure', t => {
    const { env, app, change } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    assert.equal(widget.timer, 0);
    app.menu.open(); env.advance(200);
    assert.equal(widget.actor.visible, true);
    assert.equal(widget.elapsed.text, '0:30'); assert.equal(widget.total.text, '3:00');
    const count = reads(env).length;
    env.advance(5000); assert.equal(widget.elapsed.text, '0:35'); assert.equal(reads(env).length, count);
    app.view.show('bluetooth'); env.advance(200); assert.equal(widget.timer, 0);
    app.view.show('home'); env.advance(200); assert.ok(widget.timer);
    change({ PlaybackStatus: 'Paused', Position: 40000000 }); env.advance(200); assert.equal(widget.timer, 0);
    env.advance(5000); assert.equal(widget.elapsed.text, '0:40');
    change({ PlaybackStatus: 'Playing' }); env.advance(200); assert.ok(widget.timer);
    app.view.mediaClose.emit('clicked'); env.advance(200); assert.equal(widget.timer, 0);
    app.view.mediaDismissed = false; app.view.refresh(); env.advance(200); assert.ok(widget.timer);
    app.menu.close(); env.advance(200); assert.equal(widget.timer, 0);
});

test('drag previews locally and commits once on release while preserving the popup', t => {
    const { env, app } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    widget.slider.emit('drag-begin');
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5);
    env.advance(1500);
    assert.equal(widget.elapsed.text, '1:30'); assert.equal(seeks(env).length, 0);
    assert.equal(app.menu.passEvents, true);
    widget.slider.emit('drag-end'); env.advance(200);
    assert.equal(seeks(env).length, 1); assert.equal(app.menu.passEvents, false); assert.equal(app.menu.isOpen, true);
    assert.equal(widget.slider.actor.accessible_role, env.context.imports.gi.Atk.Role.SLIDER);
    assert.match(widget.slider.actor.accessible_name, /Playback position: 1:30 \/ 3:00/);
});

test('keyboard and wheel changes are coalesced, unsupported seek remains read-only', t => {
    const { env, app, change } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    for (const value of [.3, .4, .5]) { widget.slider.setValue(value); widget.slider.emit('value-changed', value); widget.slider.emit('drag-end'); }
    env.advance(100); assert.equal(seeks(env).length, 0);
    env.advance(100); assert.equal(seeks(env).length, 1);
    change({ CanSeek: false }); env.advance(200);
    assert.equal(widget.actor.visible, true);
    assert.equal(widget.slider.actor.reactive, false); assert.equal(widget.slider.actor.can_focus, false);
    widget.slider.emit('value-changed', .8); env.advance(200); assert.equal(seeks(env).length, 1);
});

test('track change and lost capability cancel a drag and closure cancels a pending seek', t => {
    const { env, app, props, V, change } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    let ungrabs = 0;
    for (const values of [
        { Metadata: { ...props.Metadata, 'mpris:trackid': new V('o', '/test/track2') }, Position: 0 },
        { CanSeek: false },
    ]) {
        change({ CanSeek: true }); env.advance(200);
        widget.slider.emit('drag-begin'); widget.device = { ungrab() { ungrabs++; } };
        widget.slider.setValue(.8); widget.slider.emit('value-changed', .8);
        change(values); env.advance(200); widget.slider.emit('drag-end'); env.advance(200);
        assert.equal(app.menu.passEvents, false);
    }
    assert.equal(ungrabs, 2); assert.equal(seeks(env).length, 0);
    change({ CanSeek: true }); env.advance(200);
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5);
    app.menu.close(); env.advance(500); assert.equal(seeks(env).length, 0);
});

test('slow player keeps keyboard focus and applies the final pending value after its reply', t => {
    const { env, app } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    widget.slider.actor.grab_key_focus();
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call.bind(bus), replies = [];
    bus.call = (...args) => {
        if (args[3] === 'SetPosition') { const callback = args[9]; args[9] = (...values) => replies.push(() => callback(...values)); }
        original(...args);
    };
    widget.slider.setValue(.4); widget.slider.emit('value-changed', .4); env.advance(200);
    assert.equal(app.services.media.busy, true); assert.equal(widget.slider.actor.can_focus, true);
    assert.equal(env.context.global.stage.get_key_focus(), widget.slider.actor);
    widget.slider.setValue(.7); widget.slider.emit('value-changed', .7); env.advance(300);
    assert.equal(seeks(env).length, 1);
    replies.shift()(); env.advance(200);
    assert.equal(seeks(env).length, 2);
    assert.equal(seeks(env).at(-1).params.deep_unpack()[1], 126000000);
    replies.shift()(); env.advance(200);
    assert.equal(app.services.media.busy, false);
    assert.equal(env.context.global.stage.get_key_focus(), widget.slider.actor);
});

test('temporary position failures after seeking keep the available timeline visible and usable', t => {
    const { env, app, service, V, props } = fixture(t, { applet: true, properties:{PlaybackStatus:'Paused'} }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    widget.slider.actor.grab_key_focus();
    env.mediaProxy.positionError = new Error('Position temporarily unavailable');
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5); env.advance(200);
    assert.equal(widget.actor.visible, true);
    assert.equal(widget.slider.actor.reactive, true);
    assert.ok(service.timeline);
    assert.equal(env.context.global.stage.get_key_focus(), widget.slider.actor);
    for (const value of [-1, NaN, null]) {
        env.mediaProxy.emit('g-signal', ':test', 'Seeked', new V('(x)', [value])); env.advance(100);
        assert.equal(widget.actor.visible, true);
    }
    delete env.mediaProxy.positionError;
    props.Position = 100000000; service.refreshPosition(); env.advance(200);
    near(service.timeline.position, 100000000);
    widget.slider.setValue(.25); widget.slider.emit('value-changed', .25); env.advance(200);
    assert.equal(seeks(env).length, 2);
    assert.equal(widget.actor.visible, true);
});

test('lost seek support moves focus to a visible control without closing the menu', t => {
    const { env, app, change } = fixture(t, { applet: true });
    app.menu.open(); env.advance(200); app.view.mediaTimeline.slider.actor.grab_key_focus();
    change({ CanSeek: false }); env.advance(200);
    assert.equal(env.context.global.stage.get_key_focus(), app.view.settingsButton);
    assert.equal(app.menu.isOpen, true);
});

test('one bounded retry recovers a missing seek update without continuous bus polling', t => {
    const { env, app, service } = fixture(t, { applet: true, properties:{PlaybackStatus:'Paused'} }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    const emit = env.mediaProxy.emit.bind(env.mediaProxy);
    env.mediaProxy.emit = (signal, ...args) => { if (signal !== 'g-signal' || args[1] !== 'Seeked') emit(signal, ...args); };
    env.mediaProxy.positionError = new Error('Not ready');
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5); env.advance(200);
    assert.equal(widget.actor.visible, true);
    delete env.mediaProxy.positionError;
    env.advance(400); near(service.timeline.position, 90000000);
    env.mediaProxy.positionError = new Error('Still not ready');
    const count = reads(env).length;
    service.refreshPosition(); env.advance(10000);
    assert.equal(reads(env).length - count, 2);
    assert.equal(widget.actor.visible, true);
});

test('owner loss cancels position reads and cannot leave transport busy after a late seek reply', t => {
    const { env, service } = fixture(t);
    service.seek(.5, service.timeline.key); const pending = env.queue.splice(0);
    env.mediaProxy.g_name_owner = null; env.mediaProxy.emit('notify::g-name-owner');
    for (const callback of pending) callback(); env.flush();
    assert.equal(service.timeline, null); assert.equal(service.busy, false);
    assert.equal(service.error, ''); assert.equal(env.mediaProxy.signals.size, 0);
});

test('switching active players cancels a pending UI seek instead of redirecting it', t => {
    const { env, app, props, V, change } = fixture(t, { applet: true }), widget = app.view.mediaTimeline;
    app.menu.open(); env.advance(200);
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5);
    const second = new env.Proxy({ ...props, Metadata: { ...props.Metadata,
        'mpris:trackid': new V('o', '/other/track'), 'xesam:title': new V('s', 'Other song') } });
    second.g_name_owner = ':other';
    env.context.imports.gi.Gio.DBusProxy.new_for_bus = (...args) => env.queue.push(() => args[7](null, second));
    app.services.media.add('org.mpris.MediaPlayer2.other');
    change({ PlaybackStatus: 'Paused' }); env.advance(200);
    assert.equal(app.services.media.player.proxy, second);
    assert.equal(seeks(env).length, 0);
    widget.slider.setValue(.5); widget.slider.emit('value-changed', .5); env.advance(200);
    assert.equal(seeks(env).length, 1);
    assert.equal(seeks(env)[0].destination, ':other');
    assert.equal(seeks(env)[0].params.deep_unpack()[0], '/other/track');
});

test('seeking errors are reported, retry clears them and invalid targets never go to D-Bus', t => {
    const { env, service } = fixture(t), bus = env.context.imports.gi.Gio.DBus.session;
    const original = bus.call.bind(bus);
    bus.call = (...args) => {
        if (args[3] === 'SetPosition') env.queue.push(() => args[9](bus, {error:new Error('Seek failed')}));
        else original(...args);
    };
    service.seek(.5, service.timeline.key); env.flush();
    assert.equal(service.busy, false); assert.match(service.error, /playback position/);
    bus.call = original;
    const key = service.timeline.key;
    for (const value of [-.1, 1.1, NaN, Infinity]) service.seek(value, key);
    assert.equal(seeks(env).length, 0);
    service.seek(.25, key); env.flush(); assert.equal(service.error, ''); near(service.timeline.position, 45000000);
});

test('time labels handle long tracks without wrapping minutes at an hour', t => {
    const { env } = fixture(t);
    for (const [seconds, expected] of [[0,'0:00'], [59,'0:59'], [60,'1:00'], [3599,'59:59'], [3600,'1:00:00'], [3723,'1:02:03']])
        assert.equal(env.CC.mediaTime(seconds * 1000000), expected);
});

test('media timeline keeps elapsed, slider and total in one row with or without artwork', t => {
    const { env, app, props, change } = fixture(t, { applet:true, properties:{PlaybackStatus:'Paused'} });
    const view=app.view,widget=view.mediaTimeline;
    app.menu.open();env.advance(200);
    assert.equal(widget.actor.vertical,false);
    assert.deepEqual(widget.actor.get_children(),[widget.elapsed,widget.slider.actor,widget.total]);
    assert.deepEqual([widget.elapsed.text,widget.total.text],['0:30','3:00']);
    assert.equal(widget.elapsed.x_expand,false);assert.equal(widget.total.x_expand,false);
    const elapsed=widget.elapsed,total=widget.total;
    change({Metadata:{...props.Metadata,'mpris:artUrl':'file:///test/cover.png'}});env.advance(200);
    const texture=env.artLoads.at(-1).texture;
    texture.width=200;texture.height=100;texture.opacity=255;texture.emit('notify::opacity');
    assert.equal(widget.elapsed,elapsed);assert.equal(widget.total,total);assert.equal(widget.slider.actor.x_expand,true);
    const monitor=env.context.imports.ui.main.layoutManager.primaryMonitor,original=monitor.width;
    monitor.width=300;view.fit();
    assert.equal(view.mediaBody.vertical,true);assert.equal(widget.actor.vertical,false);
    assert.equal(widget.elapsed,elapsed);assert.equal(widget.total,total);
    monitor.width=original;view.fit();
    change({Metadata:{...props.Metadata,'mpris:artUrl':''}});env.advance(200);
    assert.equal(widget.actor.visible,true);assert.equal(widget.elapsed,elapsed);assert.equal(widget.total,total);
    assert.equal(seeks(env).length,0);
});

test('media text uses the full available width regardless of duration or timing visibility', t => {
    const { env, app } = fixture(t, { applet:true, properties:{PlaybackStatus:'Paused'} });
    app.menu.open(); env.advance(200);
    const view=app.view,widget=view.mediaTimeline;
    view.fit();
    assert.ok(view.mediaTitle.style.includes('max-width: '+(view.inner-36)+'px;'));
    const style=view.mediaTitle.style;
    widget.total.naturalWidth=60;widget.total.text='123:45:56';widget.total.emit('notify::text');
    view.fit();assert.equal(view.mediaTitle.style,style);
    widget.actor.visible=false;widget.actor.emit('notify::visible');
    view.fit();assert.equal(view.mediaTitle.style,style);
    widget.actor.visible=true;widget.actor.emit('notify::visible');
    view.fit();assert.equal(view.mediaTitle.style,style);
    assert.equal(seeks(env).length,0);
});

test('Firefox-like metadata without length after seek retains known timing but never leaks to a new track',t=>{
    const {env,app,service,props,V,change}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    app.menu.open();env.advance(200);
    service.seek(.5,service.timeline.key);env.advance(200);
    const metadata={...props.Metadata};delete metadata['mpris:length'];
    props.Position=0;const count=reads(env).length;
    change({Metadata:metadata});env.advance(300);
    assert.equal(service.timeline.duration,180000000);assert.equal(service.timeline.position,90000000);
    assert.equal(reads(env).length,count,'missing timing must not replace a confirmed Seeked position with a default zero');
    assert.equal(app.view.mediaTimeline.actor.visible,true);
    service.seek(.25,service.timeline.key);env.advance(200);
    assert.equal(service.timeline.position,45000000);assert.equal(app.view.mediaTimeline.actor.visible,true);
    change({Metadata:{...metadata,'mpris:trackid':new V('o','/test/newTrack')}});env.advance(500);
    assert.equal(service.timeline,null);assert.equal(app.view.mediaTimeline.actor.visible,true);
    assert.equal(app.view.mediaTimeline.total.text,'–:––');
    env.advance(700);assert.equal(app.view.mediaTimeline.actor.visible,false);
});

test('source icon uses the advertised desktop entry and name, never a URL or a guessed site',t=>{
    const {env,service,app}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    const icon={name:'test-icon'};env.desktopApps.set('org.test.Player.desktop',{get_icon:()=>icon,get_display_name:()=> 'Player'});
    env.mediaRootProxy.properties={Identity:'Example Player',DesktopEntry:'org.test.Player'};
    env.mediaRootProxy.emit('g-properties-changed');app.menu.open();env.advance(200);
    assert.equal(service.source.name,'Player','the menu name of the app, not the self-reported Identity');assert.equal(service.source.icon,icon);
    assert.equal(app.view.mediaSourceName.text,'Player');
    assert.equal(app.view.mediaSourceIcon.accessible_role,env.context.imports.gi.Atk.Role.REDUNDANT_OBJECT);
    assert.equal(app.view.mediaSourceIcon.gicon,icon);
    const count=env.desktopLookups.length;env.advance(3000);assert.equal(env.desktopLookups.length,count);
    env.mediaRootProxy.properties.DesktopEntry='../../untrusted';env.mediaRootProxy.emit('g-properties-changed');env.advance(200);
    assert.equal(service.source.icon,null);assert.equal(env.desktopLookups.includes('../../untrusted.desktop'),false);
    assert.equal(service.source.name,'Example Player','no desktop entry: the Identity');
    env.mediaRootProxy.properties.Identity='';env.mediaRootProxy.emit('g-properties-changed');env.advance(200);
    assert.equal(service.source,null);assert.equal(app.view.mediaSourceName.text,'Media player');
    assert.equal(app.view.mediaSourceIcon.icon_name,'multimedia-player-symbolic');
});

test('title and artist corrections never invalidate timing for the same advertised track',t=>{
    const {env,app,service,props,change}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    app.menu.open();env.advance(200);
    const key=service.timeline.key;
    env.mediaProxy.positionError=new Error('Not ready');
    change({Metadata:{...props.Metadata,'xesam:title':'Updated title','xesam:artist':['Updated artist']}});
    env.advance(200);
    assert.equal(service.timeline.key,key);assert.equal(service.timeline.position,30000000);
    assert.equal(app.view.mediaTimeline.actor.visible,true);
    assert.equal(service.title,'Updated title');assert.equal(service.artist,'Updated artist');
});

test('a transient stopped or empty update keeps the player, but a real stop and owner loss remove it',t=>{
    const {env,app,service,props,V,change}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    app.menu.open();env.advance(200);
    const metadata=props.Metadata,key=service.timeline.key;
    service.refreshPosition();const oldReplies=env.queue.splice(0);
    change({PlaybackStatus:'Stopped',Metadata:{}});env.advance(150);
    for(const reply of oldReplies)reply();
    env.mediaProxy.emit('g-signal',':test','Seeked',new V('(x)',[5000000]));
    assert.equal(app.view.mediaRow.visible,true);assert.equal(app.view.mediaTimeline.actor.visible,true);
    assert.equal(service.timeline.key,key);assert.equal(service.timeline.canSeek,false);
    assert.equal(service.timeline.position,30000000);
    service.seek(.5,key);assert.equal(seeks(env).length,0);
    change({PlaybackStatus:'Paused',Metadata:metadata});env.advance(150);
    assert.equal(app.view.mediaRow.visible,true);assert.equal(service.timeline.key,key);
    assert.equal(service.timeline.canSeek,true);
    change({PlaybackStatus:'Stopped'});env.advance(700);
    assert.equal(app.view.mediaRow.visible,false);assert.equal(service.player,null);
    change({PlaybackStatus:'Paused'});env.advance(100);assert.equal(app.view.mediaRow.visible,true);
    env.mediaProxy.g_name_owner=null;env.mediaProxy.emit('notify::g-name-owner');env.advance(100);
    assert.equal(app.view.mediaRow.visible,false);
});

test('phased track metadata keeps the timeline slot without reusing old duration or allowing a stale seek',t=>{
    const {env,app,service,V,change}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    app.menu.open();env.advance(200);
    const oldKey=service.timeline.key,widget=app.view.mediaTimeline;
    change({Metadata:{'mpris:trackid':new V('o','/test/next'),'xesam:title':'Next'}});env.advance(100);
    assert.equal(service.timeline.key,oldKey);assert.equal(service.timeline.canSeek,false);
    assert.equal(widget.actor.visible,true);assert.notEqual(service.title,'Next');
    env.advance(400);
    assert.equal(service.timeline,null);assert.equal(widget.actor.visible,true);
    assert.equal(widget.elapsed.text,'–:––');assert.equal(widget.total.text,'–:––');
    assert.equal(widget.slider.actor.reactive,false);assert.equal(app.view.mediaRow.visible,true);
    service.seek(.5,oldKey);assert.equal(seeks(env).length,0);
    change({Metadata:{'mpris:trackid':new V('o','/test/next'),'mpris:length':new V('x',45000000),'xesam:title':'Next'},Position:0});
    env.advance(100);
    assert.equal(widget.actor.visible,true);assert.equal(widget.elapsed.text,'0:00');assert.equal(widget.total.text,'0:45');
    assert.notEqual(service.timeline.key,oldKey);assert.equal(widget.slider.actor.reactive,true);
});

test('a slow position read keeps the timeline present until the new track reports its position',t=>{
    const {env,app,service,props,V,change}=fixture(t,{applet:true,properties:{PlaybackStatus:'Paused'}});
    app.menu.open();env.advance(200);
    const bus=env.context.imports.gi.Gio.DBus.session,call=bus.call.bind(bus),replies=[];
    bus.call=(...args)=>{
        if(args[3]==='Get'&&args[4]?.deep_unpack()[0]==='org.mpris.MediaPlayer2.Player') {
            const callback=args[9];args[9]=(...values)=>replies.push(()=>callback(...values));
        }
        call(...args);
    };
    props.Position=5000000;
    change({Metadata:{...props.Metadata,'mpris:trackid':new V('o','/test/slow'),'mpris:length':new V('x',60000000)}});
    env.advance(1800);
    assert.equal(service.timeline,null);assert.equal(service.timingPending,true);
    assert.equal(app.view.mediaTimeline.actor.visible,true);assert.equal(app.view.mediaTimeline.total.text,'1:00');
    assert.equal(app.view.mediaTimeline.slider.actor.reactive,false);
    replies.shift()();env.advance(100);
    assert.equal(service.timingPending,false);assert.equal(service.timeline.position,5000000);
    assert.equal(app.view.mediaTimeline.actor.visible,true);assert.equal(app.view.mediaTimeline.elapsed.text,'0:05');
});

test('brief stop during playback resyncs position on resume and Rate 0 never causes repeated reads', t => {
    const { env, service, props, change } = fixture(t);
    const before = reads(env).length;
    change({ PlaybackStatus: 'Stopped' }); env.advance(150);
    props.Position = 30000000;
    change({ PlaybackStatus: 'Playing' }); env.advance(100);
    assert.ok(reads(env).length > before);
    const afterResume = reads(env).length;
    change({ Rate: 0 }); env.advance(100);
    const afterZeroRate = reads(env).length;
    change({ CanSeek: true }); env.advance(100);
    assert.equal(reads(env).length, afterZeroRate);
});

test('arrow keys on the timeline seek by seconds, not by a tenth of the track', t => {
    const { env, app } = fixture(t, { applet: true });
    app.menu.open(); env.advance(200);
    const timeline = app.view.mediaTimeline, Clutter = env.context.imports.gi.Clutter;
    assert.equal(timeline.slider.actor.reactive, true);
    const press = symbol => timeline.slider.actor.emit('captured-event', { type: () => Clutter.EventType.KEY_PRESS, get_key_symbol: () => symbol });
    const last = () => seeks(env).at(-1)?.params.deep_unpack()[1];
    const start = timeline.slider.value * 180000000;
    press(Clutter.KEY_Right); env.advance(300);
    near(last(), start + 5000000);
    press(Clutter.KEY_Page_Down); press(Clutter.KEY_Left); env.advance(300);
    near(last(), start + 5000000 - 35000000);
    assert.equal(seeks(env).length, 2, 'quick presses become one seek');
    press(Clutter.KEY_Home); env.advance(300); assert.equal(last(), 0);
    const count = seeks(env).length; press(Clutter.KEY_Up); env.advance(300);
    assert.equal(seeks(env).length, count, 'other keys pass through');
});

test('the card follows the player used last, not the first one found', t => {
    const { env, service } = fixture(t);
    const real = service.player;
    const fake = (name, status, activeAt) => ({ ...real, name, status, activeAt, proxy: { g_name_owner: ':' + name } });
    service.players.clear();
    service.players.set('a', fake('a', 'Paused', 10)); service.players.set('b', fake('b', 'Paused', 50));
    assert.equal(service.player.name, 'b', 'paused players: the one used last');
    service.players.set('c', fake('c', 'Playing', 5));
    assert.equal(service.player.name, 'c', 'anything playing wins');
    service.players.set('d', fake('d', 'Playing', 60));
    assert.equal(service.player.name, 'd', 'the one started last');
    service.players.clear();
});

test('with several players the card shows a switcher; a pick holds until another player starts', t => {
    const { env, app } = fixture(t, { applet: true });
    app.menu.open(); env.advance(200);
    const media = app.services.media, view = app.view, real = media.player;
    assert.equal(view.mediaSwitcher.visible, false, 'one player: no switcher');
    real.activeAt = 50;
    const other = { ...real, name: 'org.mpris.MediaPlayer2.other', status: 'Paused', activeAt: 10 };
    media.players.set(other.name, other); app.view.refresh(); env.advance(100);
    assert.equal(media.player, real, 'the playing one first');
    assert.equal(view.mediaSwitcher.visible, true); assert.equal(view.mediaPlayerCount.text, '1/2');
    assert.equal(view.mediaSwitcher.accessible_name, 'Player 1 of 2');
    view.mediaNextPlayer.emit('clicked'); env.advance(100);
    assert.equal(media.player, other, 'picked, even though it is paused'); assert.equal(view.mediaPlayerCount.text, '2/2');
    view.mediaNextPlayer.emit('clicked'); env.advance(100);
    assert.equal(media.player, real, 'wraps around');
    view.mediaPreviousPlayer.emit('clicked'); env.advance(100);
    assert.equal(media.player, other);
    // Another player starting to play takes the card back.
    real.status = 'Paused'; env.mediaProxy.properties.PlaybackStatus = 'Playing';
    env.mediaProxy.emit('g-properties-changed'); env.advance(600);
    assert.equal(media.player, real);
    media.players.delete(other.name); app.view.refresh(); env.advance(100);
    assert.equal(view.mediaSwitcher.visible, false);
});
