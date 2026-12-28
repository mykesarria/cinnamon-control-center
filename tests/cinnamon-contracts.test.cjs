'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');
const journal = '/test/runtime/control-center@cinnamon-dev-network-recovery.json';
const drain = env => { while (env.queue.length) env.queue.shift()(); };

test('a guard journal left by an earlier version is recovered at startup without enabling or activating any connection', () => {
    const env = environment({ wifi: true });
    const { nmDevicePath } = env.CC;
    env.files.set(journal, JSON.stringify({ owner: ':1.42', devices: env.devices.map(d => ({ path: nmDevicePath(d), autoconnect: true })) }));
    env.client.networking_enabled = false;
    for (const d of env.devices) { d.state = 20; d.autoconnect = false; }
    const before = env.calls.length, app = env.applet(2); env.flush();
    assert.deepEqual(env.devices.map(d => d.autoconnect), [true, true]);
    assert.equal(env.client.networking_enabled, false);
    assert.equal(env.files.get(journal), '');
    assert.equal(env.calls.slice(before).some(c => c.method === 'Enable' || c.method === 'client.activate_connection_async'), false);
    app.services.network.setNetworkingEnabled(true); env.flush();
    assert.equal(env.devices[0].state, 100);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('recovery waits for networking to be off and never replays VPN or Wi-Fi actions', () => {
    const env = environment({ wifi: true });
    env.devices[0].autoconnect = false;
    env.files.set(journal, JSON.stringify({owner:':1.42',devices:[{path:env.devices[0].get_path(),autoconnect:true}]}));
    const app = env.applet(); app.menu.open(); app.view.show('network'); env.flush();
    assert.equal(app.services.network.recoveryPending, true);
    assert.equal(env.calls.some(c => c.method === 'Set'), false);
    assert.equal(app.view.networkPowerSwitch.actor.visible, true);
    assert.match(app.services.network.error, /interrupted/);
    app.services.network.setNetworkingEnabled(false); env.flush();
    assert.equal(env.devices[0].autoconnect, true); assert.equal(env.client.networking_enabled, false);
    assert.equal(app.services.network.recoveryPending, false);
    assert.equal(env.calls.some(c => c.method === 'client.activate_connection_async'), false);
    app.on_applet_removed_from_panel(); env.flush();
});

test('recovery from a previous NM daemon is discarded without writing to reused device paths', () => {
    const env = environment(); env.devices[0].autoconnect = false;
    env.files.set(journal, JSON.stringify({owner:':1.9',devices:[{path:env.devices[0].get_path(),autoconnect:true}]}));
    const network = new env.CC.NetworkService(); env.flush();
    assert.equal(network.recoveryPending, false); assert.equal(env.devices[0].autoconnect, false);
    assert.equal(env.calls.some(c => c.method === 'Set'), false); network.destroy(); env.flush();
});

test('malformed recovery data cannot cause writes', () => {
    const env = environment(); env.files.set(journal, '{bad json');
    const network = new env.CC.NetworkService(); env.flush();
    assert.ok(network.error);
    network.setNetworkingEnabled(true); env.flush();
    assert.equal(env.calls.some(c => c.method === 'Set' || c.method === 'Enable'), false);
    network.destroy(); env.flush();
});

test('denied recovery keeps its record and stops after one attempt until an explicit retry', () => {
    const env = environment(); env.client.networking_enabled = false; env.devices[0].autoconnect = false;
    env.files.set(journal, JSON.stringify({owner:':1.42',devices:[{path:env.devices[0].get_path(),autoconnect:true}]}));
    const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call; let attempts = 0;
    bus.call = function (...args) {
        if (args[3] === 'Set') { attempts++; const e = new Error(); e.name = 'AccessDenied'; throw e; }
        return call.apply(this,args);
    };
    const network = new env.CC.NetworkService(); env.flush();
    assert.equal(attempts, 1); assert.equal(network.recoveryPending, true); assert.ok(network.error);
    assert.equal(network.recovering, false); assert.ok(env.files.get(journal));
    bus.call = call; network.setNetworkingEnabled(true); env.flush();
    assert.equal(network.recoveryPending, false); assert.equal(env.client.networking_enabled, true);
    network.destroy(); env.flush();
});

function privateVpn(env, type='vpn') {
    const active = new env.GObject();
    Object.assign(active, {state:2, get_uuid:()=> 'opaque-vpn', get_id:()=> 'Private VPN', get_vpn:()=>type==='vpn',
        get_connection_type:()=>type, get_connection:()=>null, get_state:()=>active.state, get_devices:()=>[]});
    const get = env.client.get_active_connections.bind(env.client);
    env.client.get_connections = () => [];
    env.client.get_active_connections = () => [...get(), ...(active.state===4 ? [] : [active])];
    env.client.deactivate_connection_async = (target, _cancel, callback) => {
        assert.equal(target,active); active.state=4; env.queue.push(()=>callback(env.client,{}));
    };
    env.client.deactivate_connection_finish = () => true;
    return active;
}

test('active private VPN and WireGuard connections remain visible and can be disconnected without reading profiles', () => {
    for (const type of ['vpn','wireguard']) {
        const env = environment(); privateVpn(env,type);
        const app = env.applet(); app.menu.open(); env.flush();
        assert.equal(app.services.network.vpnActive,true); assert.equal(app.panelIcons.has('vpn'),true);
        assert.ok(app.view.tileKeys.includes('vpn'));
        const row=app.services.network.vpnRows[0]; assert.equal(row.profile,undefined);
        app.services.network.activate(row,()=>assert.fail('no configuration is needed')); env.flush();
        assert.equal(app.services.network.vpnActive,false);
        assert.equal(env.calls.some(c=>c.method==='client.activate_connection_async'),false);
        const before=env.calls.length; app.services.network.activate(row,()=>{}); env.flush();
        assert.equal(env.calls.length,before,'a stale private row cannot reactivate a profile');
        app.on_applet_removed_from_panel(); env.flush();
    }
});

test('system policy disables the tile and detail switch and writable changes recover without writes', () => {
    const env=environment(),app=env.applet(); app.menu.open(); env.flush();
    const desktop=app.services.desktop;
    for (const [view,key,settings] of [['nightlight','night-light-enabled',desktop.color],
        ['notifications','display-notifications',desktop.notifications]]) {
        env.writable[key]=false; settings.emit('writable-changed',key); env.flush(); app.view.show(view); env.flush();
        assert.equal(app.view.tiles.get(view).arrow.reactive,true);
        assert.equal(app.view.tiles.get(view).main.reactive,false);
        assert.equal(app.view.detailSwitch.button.reactive,false);
        assert.match(app.view.detailHelp.text,/system policy/);
        const before=env.settingsWrites.length;
        if(view==='nightlight')desktop.toggleNightLight();else desktop.toggleDnd();
        assert.equal(env.settingsWrites.filter(([name])=>name===key).length,0);
        env.writable[key]=true; settings.emit('writable-changed',key); env.flush();
        assert.equal(app.view.tiles.get(view).main.reactive,true); assert.equal(app.view.detailSwitch.button.reactive,true);
        assert.ok(env.settingsWrites.length>=before);
    }
    app.on_applet_removed_from_panel(); env.flush();
});

test('a shortcut conflict is reported and unrelated preferences do not re-register shortcuts', () => {
    const env=environment(),app=env.applet(); const manager=env.context.imports.ui.main.keybindingManager;
    let registrations=0; manager.addHotKey=()=>{registrations++;return false;};
    app.on_applet_added_to_panel(); app.preferences.set('key-open','<Super>q');
    assert.equal(registrations,1); assert.match(env.notifications.at(-1)[1],/keyboard shortcut/);
    app.preferences.set('popup-width',500); app.preferences.set('show-wifi',false);
    assert.equal(registrations,1); app.on_applet_removed_from_panel(); env.flush();
});

test('native xlet shortcuts share one combination across instances and remove only their own registration', () => {
    const env=environment(),manager=env.context.imports.ui.main.keybindingManager, registrations=new Map();
    manager.addHotKey=(name,key,callback)=>{env.hotkeys.set(name,{key,callback});return true;};
    manager.addXletHotKey=(applet,name,key,callback)=>{registrations.set(applet.instance_id,{key,callback});};
    manager.removeXletHotKey=applet=>registrations.delete(applet.instance_id);
    const a=env.applet(1),b=env.applet(2); a.on_applet_added_to_panel();b.on_applet_added_to_panel();
    a.preferences.set('key-open','<Super>q');b.preferences.set('key-open','<Super>q');
    assert.equal(registrations.size,2); assert.equal(env.hotkeys.size,0,'preflight grabs are released');
    registrations.get(2).callback(); assert.equal(b.menu.isOpen,true); assert.equal(a.menu.isOpen,false);
    a.on_applet_removed_from_panel();assert.equal(registrations.size,1);
    b.on_applet_removed_from_panel();env.flush();assert.equal(registrations.size,0);
});

test('power profiles choose a valid legacy endpoint when the modern interface advertises no profiles', () => {
    const env=environment({powerProfiles:true,powerProfilesApi:'both'});env.modernPowerProfilesProxy.properties.Profiles=[];
    const service=new env.CC.PowerModeService();env.flush();assert.equal(service.available,true);assert.equal(service.modes.length,3);
    service.setProfile('power-saver');env.flush();
    assert.equal(env.calls.filter(c=>c.method==='Set').at(-1).objectPath,'/net/hadess/PowerProfiles');
    service.destroy();env.flush();
});

test('a denied modern profile read cannot select an alternate write endpoint', () => {
    const env=environment({powerProfiles:true,powerProfilesApi:'both'}),bus=env.context.imports.gi.Gio.DBus.system,call=bus.call;
    bus.call=function(...args){if(args[3]==='GetAll'&&args[1]==='/org/freedesktop/UPower/PowerProfiles'){
        const e=new Error();e.name='AccessDenied';throw e;}return call.apply(this,args);};
    const service=new env.CC.PowerModeService();env.flush();assert.equal(service.available,false);
    service.setProfile('performance');env.flush();assert.equal(env.calls.some(c=>c.method==='Set'),false);
    service.destroy();env.flush();
});

test('CUPS software capability discovery works without lpstat and never queries the server at startup', () => {
    const env=environment({cups:false,pythonCups:true}),service=new env.CC.PrintersService('/test/applet');env.flush();
    assert.equal(service.available,true);assert.equal(service.ready,false);
    assert.deepEqual(env.subprocessCalls,[['python3','/test/applet/printer-status.py','--capabilities']]);
    service.refresh(true);env.flush();assert.equal(service.ready,true);assert.equal(service.listRefresh.phase,'done');
    service.destroy();env.flush();assert.equal(env.subscriptions.size,0);
});

test('missing optional Cinnamon internals do not prevent startup or ordinary network operation', () => {
    const env=environment({wifi:true});env.context.imports.ui.main.networkAgent._native.connect=()=>{throw new Error('Unknown signal');};
    const app=env.applet();app.menu.open();env.flush();assert.equal(app.services.network.ready,true);
    assert.ok(env.logs.some(line=>line.includes('optional network agent')));
    const prototype=Object.getPrototypeOf(env.CC.ControlCenterPopupMenu.prototype),native=prototype._calculatePosition;
    prototype._calculatePosition=undefined;
    assert.equal(app.menu._calculatePosition().every(Number.isFinite),true);
    prototype._calculatePosition=()=>{throw new Error('API changed');};
    assert.doesNotThrow(()=>app.menu._calculatePosition());prototype._calculatePosition=native;
    app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);
});

test('CUPS refresh requested before software discovery is replayed once after the client is found', () => {
    const env=environment({cups:false,pythonCups:true}),service=new env.CC.PrintersService('/test/applet');
    service.refresh(true);service.refresh(true);env.flush();
    assert.equal(service.ready,true);
    assert.equal(env.subprocessCalls.filter(argv=>!argv.includes('--capabilities')).length,1);
    service.destroy();env.flush();
});

test('recovery checks the authoritative networking state before writing any device property', () => {
    const env=environment();env.client.networking_enabled=false;env.devices[0].autoconnect=false;
    env.files.set(journal,JSON.stringify({owner:':1.42',devices:[{path:env.devices[0].get_path(),autoconnect:true}]}));
    const bus=env.context.imports.gi.Gio.DBus.system,call=bus.call,V=env.context.imports.gi.GLib.Variant;
    bus.call=function(...args){
        if(args[3]==='Get'&&args[4].deep_unpack()[1]==='NetworkingEnabled'){
            env.queue.push(()=>args[9](bus,new V('(v)',[new V('b',true)])));return;
        }
        return call.apply(this,args);
    };
    const network=new env.CC.NetworkService();env.flush();
    assert.equal(env.calls.some(c=>c.method==='Set'),false);assert.equal(network.recoveryPending,true);
    assert.match(network.error,/interrupted/);network.destroy();env.flush();
});

test('an incomplete modern power contract cannot hide a valid legacy ActiveProfile', () => {
    const env=environment({powerProfiles:true,powerProfilesApi:'both'});delete env.modernPowerProfilesProxy.properties.ActiveProfile;
    const service=new env.CC.PowerModeService();env.flush();
    assert.equal(service.available,true);assert.equal(service.active,'balanced');assert.equal(service.endpoint.path,'/net/hadess/PowerProfiles');
    service.destroy();env.flush();
});

test('a late power capability result from a previous owner cannot replace the new contract', () => {
    const env=environment({powerProfiles:true}),bus=env.context.imports.gi.Gio.DBus.system,call=bus.call,V=env.context.imports.gi.GLib.Variant;
    let owner=':first',oldReply;
    env.powerProfilesProxy.get_name_owner=()=>owner;
    bus.call=function(...args){if(args[3]==='GetAll'&&args[0]===':first'){oldReply=args[9];return;}return call.apply(this,args);};
    const service=new env.CC.PowerModeService();drain(env);owner=':second';env.powerProfilesProxy.emit('notify::g-name-owner');env.flush();
    assert.equal(service.available,true);
    oldReply(bus,new V('(a{sv})',[{Profiles:new V('',[])}]));env.flush();
    assert.equal(service.available,true);assert.equal(service.modes.length,3);service.destroy();env.flush();
});
