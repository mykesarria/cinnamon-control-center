'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {environment}=require('../harness.cjs');

function fixture(t) {
    const backend={},env=environment({mpris:true,mediaProperties:backend}),V=env.context.imports.gi.GLib.Variant;
    env.context.imports.gi.GLib.get_monotonic_time=()=>100000000+env.now()*1000;
    const props=env.mediaProxy.properties;
    Object.assign(props,{Position:170000000,Rate:1,CanSeek:true,Metadata:{
        'mpris:trackid':new V('o','/browser/constant'),'mpris:length':new V('x',180000000),
        'xesam:title':'First song','xesam:artist':['Artist'],'xesam:url':'https://example.com/first',
        'mpris:artUrl':'file:///first.png'}});
    Object.assign(backend,props);
    const app=env.applet(),service=app.services.media;env.advance(100);
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);assert.equal(env.mediaProxy.signals.size,0);});
    function emit(values,live=values) {
        Object.assign(props,values);Object.assign(backend,live);
        env.mediaProxy.emit('g-properties-changed',new V('a{sv}',values),[]);
    }
    return {env,V,app,service,props,backend,emit};
}
const propertyReads=env=>env.calls.filter(c=>c.method==='GetAll'&&c.params?.deep_unpack()[0]==='org.mpris.MediaPlayer2.Player');

test('automatic background advance with a reused track path recovers controls, timing and late artwork',t=>{
    const {env,app,service,props,backend,V,emit}=fixture(t),oldKey=service.trackKey;
    assert.equal(app.menu.isOpen,false);
    emit({PlaybackStatus:'Stopped',Metadata:{},CanGoNext:false,CanGoPrevious:false,CanPause:false,CanPlay:false});
    env.advance(100);
    const partial={'mpris:trackid':new V('o','/browser/constant'),'xesam:title':'Second song',
        'xesam:artist':['Artist'],'xesam:url':'https://example.com/second'};
    emit({PlaybackStatus:'Playing',Metadata:partial,Position:0},{PlaybackStatus:'Playing',Position:0,
        CanGoNext:true,CanGoPrevious:true,CanPause:true,CanPlay:true,
        Metadata:{...partial,'mpris:length':new V('x',73000000),'mpris:artUrl':'file:///second.png'}});
    env.advance(600);
    assert.notEqual(service.trackKey,oldKey);assert.equal(service.timeline.duration,73000000);
    assert.equal(service.title,'Second song');assert.equal(service.artUrl,'file:///second.png');
    app.menu.open();env.advance(500);
    assert.equal(app.view.mediaArt.visible,true);
    const image=env.artLoads.at(-1).texture;image.width=120;image.height=120;image.opacity=255;image.emit('notify::opacity');
    assert.equal(app.view.mediaArt.children[0],image);
    for(const method of ['Previous','PlayPause','Next'])assert.equal(service.canControl(method),true);
    for(const button of [app.view.mediaPrev,app.view.mediaToggle,app.view.mediaNext])assert.equal(button.reactive,true);
    assert.equal(app.view.mediaTimeline.actor.visible,true);
    const count=propertyReads(env).length;env.advance(10000);
    assert.equal(propertyReads(env).length,count,'no periodic property queries');
    assert.equal(props.Metadata,backend.Metadata);
});

test('a new resource never inherits the old cover or duration, even with the same track ID',t=>{
    const {env,service,props,emit}=fixture(t),key=service.trackKey;
    const metadata={...props.Metadata,'xesam:url':'https://example.com/second','xesam:title':'Second'};
    delete metadata['mpris:artUrl'];delete metadata['mpris:length'];
    emit({Metadata:metadata,Position:0});env.advance(650);
    assert.notEqual(service.trackKey,key);assert.equal(service.timeline,null);assert.equal(service.artUrl,'');
});

test('partial metadata for the same resource keeps confirmed artwork, but explicit removal clears it',t=>{
    const {env,service,app,props,emit}=fixture(t),key=service.trackKey;
    const partial={...props.Metadata};delete partial['mpris:artUrl'];delete partial['xesam:url'];delete partial['mpris:length'];
    emit({Metadata:partial});env.advance(500);
    assert.equal(service.trackKey,key);assert.equal(service.artUrl,'file:///first.png');
    app.menu.open();env.advance(500);
    assert.equal(service.timeline.duration,180000000);assert.equal(app.view.mediaArt.visible,true);
    emit({Metadata:{...partial,'mpris:artUrl':''}});env.advance(500);
    assert.equal(service.artUrl,'');assert.equal(app.view.mediaArt.visible,false);
});

test('play and pause use their individual permissions and the unique player owner',t=>{
    const {env,app,service,emit}=fixture(t);
    emit({PlaybackStatus:'Paused',CanPause:false,CanPlay:true});env.advance(500);
    assert.equal(service.canControl('PlayPause'),true);assert.equal(app.view.mediaToggle.reactive,true);
    service.control('PlayPause');env.advance(500);
    const play=env.calls.find(c=>c.method==='Play');assert.ok(play);assert.equal(play.destination,':test');
    emit({PlaybackStatus:'Playing',CanPause:true,CanPlay:false});env.advance(500);
    service.control('PlayPause');env.advance(500);assert.ok(env.calls.some(c=>c.method==='Pause'));
    emit({CanControl:false});env.advance(500);
    const count=env.calls.length;for(const m of ['Previous','PlayPause','Next'])service.control(m);
    assert.equal(env.calls.length,count);
});

test('opening the popup reconciles missed capabilities without enabling unsupported actions',t=>{
    const {env,app,props,backend}=fixture(t);
    Object.assign(props,{CanGoNext:false,CanGoPrevious:false,CanPause:false});
    Object.assign(backend,{CanGoNext:true,CanGoPrevious:false,CanPause:true});
    app.menu.open();env.advance(500);
    assert.equal(app.view.mediaNext.reactive,true);assert.equal(app.view.mediaPrev.reactive,false);
    assert.equal(app.view.mediaToggle.reactive,true);
});

test('opening also recovers a registered player whose cached status was stopped',t=>{
    const {env,app,service,backend,emit}=fixture(t);
    emit({PlaybackStatus:'Stopped'});env.advance(700);assert.equal(service.player,null);
    backend.PlaybackStatus='Playing';app.menu.open();env.advance(700);
    assert.equal(service.playing,true);assert.equal(app.view.mediaRow.visible,true);
});

test('an older property reply cannot restore a previous track or its controls',t=>{
    const {env,app,service,props,emit}=fixture(t),bus=env.context.imports.gi.Gio.DBus.session;
    const original=bus.call.bind(bus),held=[];
    bus.call=(...args)=>{
        if(args[3]==='GetAll'&&args[4]?.deep_unpack()[0]==='org.mpris.MediaPlayer2.Player') {
            const callback=args[9];args[9]=(...values)=>held.push(()=>callback(...values));
        }
        original(...args);
    };
    service.refresh();env.advance(200);assert.equal(held.length,1);
    emit({Metadata:{...props.Metadata,'xesam:url':'https://example.com/new','xesam:title':'New'},CanGoNext:false});
    held.shift()();env.advance(200);
    assert.equal(service.title,'New');assert.equal(service.canControl('Next'),false);
    held.shift()();env.advance(200);assert.equal(service.title,'New');
    app.menu.open();env.advance(200);
    assert.equal(app.view.mediaNext.reactive,false);
});

test('property reconciliation retries once and never polls a failing player',t=>{
    const {env,app,service}=fixture(t),bus=env.context.imports.gi.Gio.DBus.session;
    const original=bus.call.bind(bus);let reads=0;
    bus.call=(...args)=>{
        if(args[3]==='GetAll'&&args[4]?.deep_unpack()[0]==='org.mpris.MediaPlayer2.Player') {
            reads++;env.queue.push(()=>args[9](bus,{error:new Error('Not ready')}));
        } else original(...args);
    };
    app.menu.open();env.advance(10000);
    assert.equal(reads,2);assert.equal(service.canControl('Next'),true);assert.equal(service.artUrl,'file:///first.png');
});

test('unrelated MPRIS properties do not query all playback properties',t=>{
    const {env,emit}=fixture(t);const count=propertyReads(env).length;
    emit({Volume:.5,LoopStatus:'None'});env.advance(1000);
    assert.equal(propertyReads(env).length,count);
});

test('owner loss releases a pending control and rejects its late reply',t=>{
    const {env,service}=fixture(t),bus=env.context.imports.gi.Gio.DBus.session;
    const original=bus.call.bind(bus),held=[];
    bus.call=(...args)=>{
        if(args[3]==='Next') {const callback=args[9];args[9]=(...values)=>held.push(()=>callback(...values));}
        original(...args);
    };
    service.control('Next');env.advance(100);assert.equal(service.busy,true);
    env.mediaProxy.g_name_owner=null;env.mediaProxy.emit('notify::g-name-owner');env.advance(100);
    assert.equal(service.busy,false);assert.equal(service.player,null);
    held.shift()();env.advance(100);assert.equal(service.error,'');
});

test('an untitled local file is named after the file, web pages and odd values are not',t=>{
    const {env,service,V,emit}=fixture(t);
    const title=url=>{
        const metadata={'mpris:trackid':new V('o','/local/'+Math.random().toString(36).slice(2)),'mpris:length':new V('x',60000000)};
        if(url!==undefined)metadata['xesam:url']=url;
        emit({Metadata:metadata});env.advance(1000);return service.title;
    };
    assert.equal(title('file:///home/user/V%C3%ADdeos/Minhas%20f%C3%A9rias.mp4'),'Minhas férias');
    assert.equal(title('smb://nas/music/Track%2001.flac'),'Track 01');
    assert.equal(title('file:///home/user/Music/no-extension'),'no-extension');
    assert.equal(title('https://www.youtube.com/watch?v=abc'),'Media player','a page address is not a title');
    assert.equal(title('file:///bad/%E0%A4%A.mp3'),'Media player','invalid escapes fall back');
    assert.equal(title('file:///tmp/%E2%80%AEevil.mp3').includes('‮'),false,'control characters never reach the card');
    assert.equal(title(undefined),'Media player');
    emit({Metadata:{'mpris:trackid':new V('o','/local/titled'),'mpris:length':new V('x',60000000),
        'xesam:title':'Real title','xesam:url':'file:///x/file.mp3'}});env.advance(1000);
    assert.equal(service.title,'Real title','a real title always wins');
});
