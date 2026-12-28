'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };
const uuid = short => '0000' + short + '-0000-1000-8000-00805f9b34fb';

test('connectivity changes report portal, limited and no internet without disabling local connections', () => {
    const env = environment({wifi:true}); env.devices[0].state = 100;
    const app = env.applet(); app.menu.open(); env.flush(); app.view.show('network');
    const network = app.services.network;
    env.client.connectivity_check_uri = 'http://network.example/check';
    for (const [state, text] of [[1,'No internet access'],[2,'Sign in to network'],[3,'Limited connectivity'],[4,'']]) {
        env.client.connectivity = state; env.client.emit('notify'); env.flush();
        assert.equal(network.connectivityStatus,text); assert.equal(network.connected,true);
        assert.equal(app.view.networkLoginAction.visible,state===2);
        assert.equal(network.icon.includes('no-route'),state!==4);
    }
    env.client.connectivity = 2; env.client.emit('notify'); env.flush();
    app.view.networkLoginAction.emit('clicked');
    assert.deepEqual(env.launched.at(-1),['uri','http://network.example/check']);
    env.client.connectivity_check_uri = 'file:///etc/passwd';
    assert.equal(network.portalUri,'');
    app.services.desktop.networkLogin(network.portalUri);
    assert.deepEqual(env.launched.at(-1),['cinnamon-settings','network']);
    env.client.connectivity_check_enabled = false; assert.equal(network.connectivityStatus,''); assert.equal(network.portal,false);
    app.on_applet_removed_from_panel();
});

test('a modem connection appears in the panel and delegates interface management to native settings', () => {
    const env = environment(); env.devices[0].get_device_type=()=>8; env.devices[0].state=100;
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.services.network.connected,true); assert.equal(app.services.network.icon,'network-cellular-symbolic');
    assert.equal(app.panelIcons.has('network'),true); assert.equal(app.view.tileKeys.includes('network'),true);
    app.view.show('network'); assert.equal(app.view.wiredList.items.size,1);
    app.view.wiredList.items.values().next().value.actor.emit('clicked');
    assert.deepEqual(env.launched.at(-1),['cinnamon-settings','network']);
    assert.equal(env.calls.some(c=>c.method==='client.activate_connection_async'),false);
    app.on_applet_removed_from_panel();
});

test('idle Wi-Fi Direct interfaces stay out of the list and a disconnected modem has no cable warning', () => {
    const env=environment();env.context.imports.gi.NM.DeviceType.WIFI_P2P=30;
    const network=new env.CC.NetworkService();env.flush();
    env.devices[0].get_device_type=()=>30;env.devices[0].state=30;
    assert.equal(network.otherInterfaces.length,0);
    env.devices[0].get_device_type=()=>8;env.devices[0].carrier=false;
    assert.equal(network.otherInterfaces[0].detail,'Disconnected');network.destroy();
});

test('modern UPower enumerates and selects independent keyboard backlights with integer writes', () => {
    const a='/org/freedesktop/UPower/KbdBacklight/internal', b='/org/freedesktop/UPower/KbdBacklight/usb';
    const env=environment({keyboardBrightness:true,keyboardBacklights:[{path:a,maximum:2,value:0},{path:b,maximum:255,value:60}]});
    const app=env.applet();app.menu.open();env.flush(); const keyboard=app.services.power.keyboard;
    assert.equal(keyboard.devices.length,2);assert.equal(keyboard.maxLevel,2);
    app.view.show('keyboard'); app.view.list.items.get(b).actor.emit('clicked');env.flush();
    assert.equal(keyboard.maxLevel,255);assert.equal(keyboard.level,60);assert.equal(app.view.keyboardLevel.actor.visible,true);
    keyboard.setBrightness(.75);env.flush();assert.equal(env.keyboardStates.get(b).value,191);assert.equal(env.keyboardStates.get(a).value,0);
    assert.equal(env.calls.filter(c=>c.method==='SetBrightness').at(-1).objectPath,b);
    keyboard.selectDevice('/invented/path');assert.equal(keyboard.maxLevel,255);
    app.on_applet_removed_from_panel(); for(const proxy of env.keyboardProxies.values())assert.equal(proxy.signals.size,0);
});

test('UPower empty enumeration and invalid devices do not invent a legacy keyboard', () => {
    for(const keyboardBacklights of [[],[{path:'/not/upower',maximum:2,value:1}],
        [{path:'/org/freedesktop/UPower/KbdBacklight/unsupported',maximum:0,value:0}]]) {
        const env=environment({keyboardBrightness:true,keyboardBacklights});const app=env.applet();env.flush();
        assert.equal(app.services.power.keyboard.brightnessAvailable,false);
        assert.equal(env.calls.some(c=>c.method==='SetBrightness'),false);app.on_applet_removed_from_panel();
    }
});

test('successful keyboard retry clears its old shared error and preserves an unrelated error', () => {
    const env=environment({keyboardBrightness:true});const power=new env.CC.PowerService();env.flush();
    const bus=env.context.imports.gi.Gio.DBus.system,original=bus.call;
    bus.call=(...args)=>args[3]==='SetBrightness'?args[9](bus,{error:new Error('WriteFailed')}):original(...args);
    power.keyboard.setLevel(2);env.flush();assert.ok(power.error);
    bus.call=original;power.keyboard.setLevel(2);env.flush();assert.equal(power.error,'');
    power.error='Independent charge error';power.keyboard.setLevel(0);env.flush();assert.equal(power.error,'Independent charge error');
    bus.call=(...args)=>args[3]==='SetBrightness'?args[9](bus,{error:new Error('WriteFailed')}):original(...args);
    power.keyboard.setLevel(2);env.flush();power.fail('brightness change',new Error('ScreenWriteFailed'));
    bus.call=original;power.keyboard.setLevel(2);env.flush();assert.equal(power.error,'Could not change brightness.');
    power.destroy();
});

test('high-resolution keyboard reports a nonzero minimum and coalesces adjustment requests', () => {
    const env=environment({keyboardBrightness:true,keyboardMaximum:65535});const app=env.applet();app.menu.open();env.flush();
    const keyboard=app.services.power.keyboard;keyboard.setLevel(1);env.flush();app.view.show('keyboard');
    assert.equal(keyboard.brightnessLabel,'<1%');assert.equal(app.view.tiles.get('keyboard').subtitle.text,'<1%');
    assert.match(app.view.keyboardLevel.slider.actor.accessible_name,/<1%/);
    const before=env.calls.filter(c=>c.method==='SetBrightness').length;
    for(const value of [.2,.7,1])keyboard.setBrightness(value);env.flush();
    assert.equal(keyboard.level,65535);assert.equal(env.calls.filter(c=>c.method==='SetBrightness').length,before+1);
    app.on_applet_removed_from_panel();assert.equal(env.timers.size,0);
});

test('keyboard adjustment retains the latest level while an earlier write is in flight', () => {
    const env=environment({keyboardBrightness:true,keyboardMaximum:255});const power=new env.CC.PowerService();env.flush();
    const bus=env.context.imports.gi.Gio.DBus.system,original=bus.call;let request;
    bus.call=(...args)=>{if(args[3]==='SetBrightness'&&!request){request=args;return;}original(...args);};
    power.keyboard.setBrightness(.2);env.flush();assert.equal(power.keyboard.busy,true);
    power.keyboard.setBrightness(.9);env.flush();original(...request);env.flush();
    assert.equal(power.keyboard.level,230);assert.equal(power.keyboard.busy,false);power.destroy();
});

test('keyboard tolerates delayed hardware readback but reports a write that never takes effect', () => {
    for(const applied of [true,false]) {
        const env=environment({keyboardBrightness:true});const power=new env.CC.PowerService();env.flush();
        const bus=env.context.imports.gi.Gio.DBus.system,original=bus.call;
        bus.call=(...args)=>{
            if(args[3]==='SetBrightness') {
                if(applied)power.scope.later(200,()=>{env.keyboardState.value=2;});
                env.queue.push(()=>args[9](bus,new env.context.imports.gi.GLib.Variant('()',[])));
            } else original(...args);
        };
        power.keyboard.setLevel(2);env.flush();assert.equal(power.keyboard.busy,false);
        assert.equal(Boolean(power.keyboard.error),!applied);assert.equal(power.keyboard.level,applied?2:1);
        power.destroy();assert.equal(env.timers.size,0);
    }
});

test('Bluetooth devices use their own adapter, including a power-off during a pending connection', () => {
    const env=environment({bluetooth:true});const off=new env.Proxy({Powered:false,Alias:'USB'},'/org/bluez/hci1');
    env.manager.get_objects().push({get_object_path:()=>off.path,get_interface:n=>n==='org.bluez.Adapter1'?off:null});
    env.btDevice.properties.Adapter=off.path;
    const app=env.applet();app.menu.open();env.flush();app.view.show('bluetooth');const service=app.services.bluetooth;
    const before=env.calls.length;assert.equal(service.powered,true);assert.equal(service.devices[0].available,false);
    assert.equal(app.view.list.items.get(env.btDevice.path).actor.reactive,false);
    service.toggleDevice(service.devices[0]);assert.equal(env.calls.length,before);
    off.properties.Powered=true;env.manager.emit('interface-proxy-properties-changed');env.flush();
    assert.equal(service.devices[0].available,true);assert.match(app.view.list.items.get(env.btDevice.path).detail.text,/USB/);
    app.on_applet_removed_from_panel();
});

test('Bluetooth displays native icons and battery, and serial services open Blueman instead of a generic connect', () => {
    const env=environment({bluetooth:true});const object=env.manager.get_objects()[1],get=object.get_interface;
    const battery=new env.Proxy({Percentage:0});object.get_interface=n=>n==='org.bluez.Battery1'?battery:get(n);
    Object.assign(env.btDevice.properties,{Icon:'input-keyboard',UUIDs:[uuid('1101')]});
    const app=env.applet();app.menu.open();env.flush();app.view.show('bluetooth');
    const device=app.services.bluetooth.devices[0],row=app.view.list.items.get(device.path);
    assert.equal(device.icon,'input-keyboard-symbolic');assert.equal(device.battery,0);assert.equal(device.generic,false);
    assert.match(row.detail.text,/0%/);row.actor.emit('clicked');assert.deepEqual(env.launched.at(-1),['blueman-manager']);
    assert.equal(env.calls.some(c=>c.iface==='org.bluez.Device1'&&c.method==='Connect'),false);
    battery.properties.Percentage=101;env.manager.emit('interface-proxy-properties-changed');env.flush();
    assert.equal(app.services.bluetooth.devices[0].battery,null);app.on_applet_removed_from_panel();
});

const printerSnapshot=()=>({backend:'cups',total:75,printersTotal:2,printers:[
    {id:'Office',name:'Office printer',default:true,state:3,accepting:true,reasons:['none']},
    {id:'Color',name:'Color printer',default:false,state:5,accepting:false,reasons:['media-empty-error']}
],jobs:Array.from({length:50},(_,i)=>({id:i+1,printer:'Office',name:'Document '+i,owner:'test',state:[3,4,5,6][i%4]}))});

test('CUPS keeps the full count, printer defaults, warning reasons and real job states', () => {
    const env=environment({cups:true,printerStatus:printerSnapshot()});const app=env.applet();app.menu.open();env.flush();app.view.show('printers');
    const service=app.services.printers;assert.equal(service.jobCount,75);assert.equal(service.jobs.length,50);
    assert.match(app.view.printersLabel.text,/75/);assert.equal(app.view.list.items.has('more'),true);
    assert.match(service.printers[0].detail,/Default printer.*Idle/);assert.match(service.printers[1].detail,/Out of paper/);
    assert.deepEqual(Array.from(service.jobs.slice(0,4),j=>env.CC.printJobState(j.state)),['Queued','Held','Printing','Stopped']);
    app.view.list.items.get('printer:Office').actor.emit('clicked');
    assert.deepEqual(env.launched.at(-1),['system-config-printer','--show-jobs=Office']);
    const count=env.launched.length;service.openManager('Office\n--help');assert.equal(env.launched.length,count);
    app.on_applet_removed_from_panel();assert.equal(env.subscriptions.size,0);
});

test('CUPS events coalesce reads and update completed jobs while the popup is closed', () => {
    const status=printerSnapshot();const env=environment({cups:true,printerStatus:status});const app=env.applet();app.menu.open();env.flush();app.menu.close();
    const notify=[...env.subscriptions.values()].find(f=>f.iface==='org.cups.cupsd.Notifier');assert.ok(notify);
    const count=env.subprocessCalls.length;status.jobs=[];status.total=0;
    status.printers.forEach(p=>Object.assign(p,{state:3,accepting:true,reasons:['none']}));
    for(let i=0;i<20;i++)notify();env.flush();
    assert.equal(env.subprocessCalls.length,count+1);assert.equal(app.services.printers.jobCount,0);assert.equal(app.panelIcons.has('printers'),false);
    assert.equal(env.timers.size,0);app.on_applet_removed_from_panel();assert.equal(env.subscriptions.size,0);
});

test('CUPS events received during a read request one follow-up query', () => {
    const env=environment({cups:true,printerStatus:printerSnapshot()});
    const proto=env.context.imports.gi.Gio.Subprocess.prototype,original=proto.communicate_utf8_async;let release;
    proto.communicate_utf8_async=function(...args){
        if(this.argv[1]?.endsWith('/printer-status.py')&&!release){release=()=>original.apply(this,args);return;}
        original.apply(this,args);
    };
    const service=new env.CC.PrintersService('/test/applet');service.refresh();drain(env);
    [...env.subscriptions.values()].find(f=>f.iface==='org.cups.cupsd.Notifier')();
    const id=service.eventTimer,callback=env.timers.get(id);env.timers.delete(id);callback();
    assert.equal(service.queued,true);release();env.flush();
    assert.equal(env.subprocessCalls.length,2);assert.equal(service.ready,true);service.destroy();assert.equal(env.subscriptions.size,0);
});

test('CUPS malformed or denied results never become an empty successful queue', () => {
    for(const printerStatus of [{error:'denied'},{jobs:[],printers:[],total:-1,printersTotal:0},
        {...printerSnapshot(),jobs:[{id:1,printer:'bad/name',state:3}]}]) {
        const env=environment({cups:true,printerStatus});const app=env.applet();app.menu.open();env.flush();
        assert.equal(app.services.printers.ready,false);assert.equal(app.services.printers.listRefresh.phase,'error');
        assert.equal(app.services.printers.jobs.length,0);app.on_applet_removed_from_panel();
    }
});
