'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function networkFixture(t) {
    const env = environment({ wifi: true });
    const network = new env.CC.NetworkService(), scope = new env.CC.Scope(); env.flush();
    t.after(() => { scope.destroy(); network.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, network, scope };
}

test('Ethernet without carrier detection remains operable without inventing a cable warning', t => {
    const { env, network } = networkFixture(t), device = env.devices[0];
    device.state = 30; device.carrier = false; device.capabilities = 0;
    assert.equal(network.wiredRows[0].enabled, true);
    assert.equal(network.wiredRows[0].detail, 'Disconnected');
    device.capabilities = env.context.imports.gi.NM.DeviceCapabilities.CARRIER_DETECT;
    assert.equal(network.wiredRows[0].enabled, false);
    assert.equal(network.wiredRows[0].detail, 'Cable unplugged');
});

test('an active enterprise Wi-Fi without a readable profile can still be disconnected', t => {
    const { env, network } = networkFixture(t), device = env.devices[1];
    const bytes = Buffer.from('Enterprise'), ap = new env.GObject();
    Object.assign(ap, { flags: 1, wpa_flags: 0, rsn_flags: 512, strength: 90,
        get_path: () => '/test/ap/enterprise',
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    device.aps = [ap]; device.state = 100; device.get_active_access_point = () => ap;
    network.activate(network.rows.find(row => row.kind === 'wifi'), () => assert.fail('disconnect needs no configuration dialog'));
    env.flush();
    assert.equal(device.state, 30);
    assert.equal(env.calls.filter(call => call.method === 'device.disconnect_async').length, 1);
    assert.equal(network.error, '');
});

test('Blueman authorization errors and timeouts do not enable an alternate write path', () => {
    for (const name of ['AccessDenied', 'TimedOut', 'NoReply']) {
        const env = environment({ bluetooth: true });
        env.bluemanProxy.call_finish = () => { const error = new Error(); error.name = name; throw error; };
        const service = new env.CC.BluetoothService(); env.flush();
        assert.equal(service.canTogglePower, false, name);
        const before = env.calls.length; service.togglePower(); env.flush();
        assert.equal(env.calls.length, before); assert.equal(env.launched.length, 0);
        env.bluemanProxy.call_finish = result => result;
        env.bluemanProxy.emit('g-signal', ':blueman', 'PluginsChanged', new env.context.imports.gi.GLib.Variant('()', [])); env.flush();
        assert.equal(service.canTogglePower, true, 'the existing service can recover');
        service.destroy(); env.flush();
    }
});

test('older BlueZ without PowerState can power on without requiring or running rfkill', () => {
    const env = environment({ bluetooth: true }); env.bluemanProxy.g_name_owner = null;
    env.adapter.properties.Powered = false; delete env.adapter.properties.PowerState;
    env.context.imports.gi.GLib.find_program_in_path = () => null;
    const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call;
    bus.call = function (...args) {
        if (args[0] === env.manager.get_name_owner() && args[3] === 'Set') {
            env.adapter.properties.Powered = args[4].deep_unpack()[2].deep_unpack();
            env.manager.emit('interface-proxy-properties-changed');
        }
        return call.apply(this, args);
    };
    const service = new env.CC.BluetoothService(); env.flush(); service.setPower(true); env.flush();
    assert.equal(service.powered, true); assert.equal(service.error, '');
    assert.equal(env.launched.length, 0);
    service.destroy(); env.flush();
});

test('targeted direct Bluetooth restoration does not globally unblock other radios', () => {
    const env = environment({ bluetooth: true }); env.bluemanProxy.g_name_owner = null;
    env.adapter.properties.Powered = false; env.adapter.properties.PowerState = 'off-blocked';
    const service = new env.CC.BluetoothService(); env.flush();
    service.setPower(true, [env.adapter.path]); env.flush();
    assert.equal(env.launched.length, 0);
    assert.ok(service.error, 'a failed targeted restore remains visible for the native manager');
    service.destroy(); env.flush();
});

test('removable operations are isolated from GTK in Cinnamon and reject stale objects', () => {
    const env = environment(); let mounted = false;
    env.context.imports.gi.Gtk.MountOperation = class { constructor(){throw new Error('GTK inside compositor');} };
    const drive = { is_removable: () => true, can_eject: () => true };
    const mount = { get_drive: () => drive, can_unmount: () => true };
    const volume = { get_identifier: () => '/dev/test', get_name: () => 'External disk', get_drive: () => drive,
        get_mount: () => mounted ? mount : null, can_mount: () => true,
        mount(){throw new Error('Native operation inside compositor');} };
    env.monitor.volumes = [volume]; const service = new env.CC.DrivesService('/test/applet');
    const old = service.rows[0]; service.operate(old); env.flush(); mounted=true;
    const requests=()=>env.subprocessCalls.filter(argv=>argv[1]?.endsWith('/removable-devices.py')).map(argv=>JSON.parse(argv[2]));
    assert.equal(requests()[0].action,'mount');
    service.operate(old); env.flush(); assert.equal(requests().length,1,'an obsolete mount action must not become eject');
    const current = service.rows[0]; env.monitor.volumes = [{ ...volume }];
    service.operate(current); assert.equal(requests().length,1,'replacement object never receives a stale action');
    service.operate(service.rows[0]); env.flush(); assert.equal(requests()[1].action,'eject');
    service.destroy(); env.flush();
});

test('drive action releases the popup before starting an isolated native dialog', () => {
    const env = environment();
    env.monitor.volumes = [{ get_identifier: () => '/dev/test', get_name: () => 'Encrypted USB',
        get_drive: () => ({ is_removable: () => true }), get_mount: () => null, can_mount: () => true }];
    const app = env.applet(); app.menu.open(); app.view.show('drives'); env.flush();
    const original=env.context.imports.gi.Gio.Subprocess.new;
    env.context.imports.gi.Gio.Subprocess.new=argv=>{
        assert.equal(app.menu.isOpen,false);assert.equal(app.menu.animating,false);return original(argv);
    };
    app.view.list.items.get('/dev/test').actionButton.emit('clicked');
    assert.equal(env.subprocessCalls.some(argv=>argv[1]?.endsWith('/removable-devices.py')),false,'dialog starts next main-loop turn');
    env.flush();
    assert.equal(env.subprocessCalls.some(argv=>argv[1]?.endsWith('/removable-devices.py')),true);
    assert.equal(app.services.drives.busy, false); assert.equal(app.services.drives.error, '');
    app.on_applet_removed_from_panel(); env.flush();
});

test('Bluetooth connection yields the popup to its authentication agent while disconnection remains in the list', () => {
    const env=environment({bluetooth:true}),app=env.applet();app.menu.open();env.flush();
    const service=app.services.bluetooth;
    const device={path:'/test/bt-auth',name:'Headset',available:true,blocked:false,generic:true,connected:false,
        battery:null,icon:'audio-headphones-symbolic',services:false};
    service.devices=[device];service.deviceAction=()=>'';
    service.toggleDevice=()=>assert.equal(app.menu.isOpen,device.connected);
    app.view.show('bluetooth');app.view.list.items.get(device.path).actor.emit('clicked');
    assert.equal(app.menu.animating,false);
    device.connected=true;app.menu.open();app.view.show('bluetooth');app.view.list.items.get(device.path).actor.emit('clicked');
    assert.equal(app.menu.isOpen,true);
    app.on_applet_removed_from_panel();env.flush();
});

test('invalid audio and DDC values do not change hardware; DDC ignores writes during discovery', () => {
    const env = environment({ ddc: true }), audio = new env.CC.AudioService(), ddc = new env.CC.DdcService(); env.flush();
    ddc.displays = [{ key: 'bus-4', bus: 4, name: 'Monitor', maximum: 100, value: 60, ready: true }];
    const volume = env.sink.volume;
    for (const value of [NaN, Infinity, -Infinity]) { audio.setVolume(value); ddc.setBrightness(4, value); }
    assert.equal(env.sink.volume, volume); assert.equal(env.timers.size, 0);
    ddc.detect(true); const before = env.subprocessCalls.length; ddc.setBrightness(4, .4); env.flush();
    assert.equal(env.subprocessCalls.slice(before).some(argv => argv.includes('setvcp')), false);
    audio.destroy(); ddc.destroy(); env.flush();
});
