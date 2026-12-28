'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('power mode offers only the profiles advertised as nested D-Bus variants', () => {
    const env = environment({ powerProfiles: true });
    const Variant = env.context.imports.gi.GLib.Variant;
    env.powerProfilesProxy.properties.Profiles = [
        { Profile: new Variant('s', 'power-saver') }, { Profile: new Variant('s', 'balanced') }
    ];
    const service = new env.CC.PowerModeService(); env.flush();
    service.toggle(); env.flush();
    assert.equal(service.active, 'power-saver');
    const count = env.calls.length;
    service.setProfile('performance'); env.flush();
    assert.equal(env.calls.length, count, 'unsupported profiles never reach the daemon');
    service.toggle(); env.flush();
    assert.equal(service.active, 'balanced');
    delete env.powerProfilesProxy.properties.Profiles;
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.available, false, 'missing capabilities never invent performance support');
    service.destroy();
});

test('power mode discovers a daemon started later and stays unavailable after it exits', () => {
    const env = environment({ powerProfiles: false });
    let owner = null;
    env.powerProfilesProxy.get_name_owner = () => owner;
    const service = new env.CC.PowerModeService(); env.flush();
    assert.equal(service.available, false);
    owner = ':power-profiles';
    env.powerProfilesProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.available, true);
    owner = null;
    env.powerProfilesProxy.emit('notify::g-name-owner');
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.available, false, 'stale properties cannot revive an absent daemon');
    service.destroy();
});

test('missing optional system bus does not abort applet service construction', () => {
    const env = environment();
    env.context.imports.gi.Gio.DBusProxy.new_for_bus = () => { throw new Error('No system bus'); };
    const service = new env.CC.PowerModeService();
    assert.equal(service.available, false);
    service.destroy();
});

test('audio refreshes stream-only hotplug without merging distinct devices with equal names', () => {
    const env = environment();
    const service = new env.CC.AudioService(); env.flush();
    const usb = new env.GObject();
    Object.assign(usb, { id: 88, description: env.sink.description, name: 'usb-audio', get_id: () => 88 });
    env.sinks.push(usb);
    service.control.emit('stream-added', 88); env.flush();
    assert.equal(service.devices().length, 2);
    assert.deepEqual(Array.from(service.devices(), d => d.active), [true, false]);
    env.sinks.pop();
    service.control.emit('stream-removed', 88); env.flush();
    assert.equal(service.devices().length, 1, 'unplugged fallback sinks disappear immediately');
    service.destroy();
});

test('audio drops obsolete UI device IDs when its server becomes unavailable', () => {
    const env = environment();
    const service = new env.CC.AudioService(); env.flush();
    service.control.emit('output-added', 99); env.flush();
    assert.equal(service.devices().length, 2);
    service.control.get_state = () => 0;
    service.control.emit('state-changed'); env.flush();
    assert.equal(service.hasOutput, false);
    assert.equal(service.devices().length, 0);
    service.control.get_state = () => 1;
    service.control.emit('state-changed'); env.flush();
    assert.equal(service.devices().length, 1, 'reconnecting never restores obsolete IDs');
    service.destroy();
});

test('audio reports explicit Cvc boolean failures instead of silent successful actions', () => {
    const env = environment({ audioPorts: 2 });
    const service = new env.CC.AudioService(); env.flush();
    service.control.set_default_sink = () => false;
    service.select(service.devices().find(device => !device.active).id);
    assert.equal(service.error, 'Could not select the audio device.');
    service.clearError();
    env.sink.push_volume = () => false;
    const previous = env.sink.volume;
    service.setVolume(0.7);
    assert.equal(service.error, 'Could not change the audio settings.');
    assert.equal(env.sink.volume, previous, 'a rejected volume must not replace the cached server value');
    service.clearError();
    env.sink.change_is_muted = () => false;
    service.toggleMute();
    assert.equal(service.error, 'Could not change the audio settings.');
    service.destroy();
    env.context.imports.gi.Cvc.MixerControl.prototype.open = () => false;
    const unavailable = new env.CC.AudioService();
    assert.equal(unavailable.ready, false);
    assert.equal(unavailable.error, '', 'libcvc can return false on successful asynchronous open');
    unavailable.control.emit('state-changed'); env.flush();
    assert.equal(unavailable.ready, true);
    assert.equal(unavailable.hasOutput, true);
    assert.equal(unavailable.error, '');
    unavailable.destroy();
});

test('out-of-order brightness reads cannot overwrite a newer read or slider write', () => {
    const env = environment({ brightness: true });
    const service = new env.CC.PowerService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.session;
    const Variant = env.context.imports.gi.GLib.Variant;
    const original = bus.call;
    const reads = [];
    bus.call = (...args) => args[3] === 'GetPercentage' ? reads.push(args[9]) : original(...args);
    service.readBrightness(); service.readBrightness();
    reads[1](bus, new Variant('(u)', [40]));
    reads[0](bus, new Variant('(u)', [10])); env.flush();
    assert.equal(service.brightness, 0.4);
    service.readBrightness(); service.setBrightness(0.9); env.flush();
    reads[2](bus, new Variant('(u)', [20])); env.flush();
    assert.equal(service.brightness, 0.9, 'the read started before the write is obsolete');
    reads[3](bus, new Variant('(u)', [90])); env.flush();
    service.readBrightness();
    service.screen.g_name_owner = null;
    service.screen.emit('notify::g-name-owner');
    reads[4](bus, new Variant('(u)', [60])); env.flush();
    assert.equal(service.brightnessAvailable, false, 'late results cannot revive a stopped daemon');
    service.destroy();
});

test('brightness rejects invalid daemon percentages', () => {
    const env = environment({ brightness: true });
    const service = new env.CC.PowerService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.session;
    bus.call = (...args) => args[9](bus, new env.context.imports.gi.GLib.Variant('(u)', [4294967295]));
    service.readBrightness(); env.flush();
    assert.equal(service.brightnessAvailable, false);
    service.destroy();
});

test('session actions use the actual Cinnamon session-manager D-Bus namespace', () => {
    const env = environment();
    const service = new env.CC.DesktopService(); env.flush();
    service.logout(); env.flush(); service.powerDialog(); env.flush();
    const actions = env.calls.filter(c => c.method === 'Logout' || c.method === 'Shutdown');
    assert.equal(actions.length, 2);
    for (const call of actions) {
        assert.equal(call.destination, env.sessionProxy.g_name_owner);
        assert.equal(call.objectPath, '/org/gnome/SessionManager');
        assert.equal(call.iface, 'org.gnome.SessionManager');
    }
    assert.equal(actions.find(c => c.method === 'Logout').params.deep_unpack()[0], 0);
    service.destroy();
});

test('a denied or timed-out shutdown dialog is not retried through another command', () => {
    for (const name of ['org.freedesktop.DBus.Error.AccessDenied', 'org.freedesktop.DBus.Error.NoReply']) {
        const env = environment();
        const error = new Error('Private daemon details'); error.name = name;
        env.context.imports.gi.Gio.DBus.session.call = () => { throw error; };
        const service = new env.CC.DesktopService(); env.flush();
        service.powerDialog(); env.flush();
        assert.equal(service.busy, false);
        assert.notEqual(service.error, '');
        assert.deepEqual(env.launched, []);
        service.destroy();
    }
});

test('a missing session API reports failure without the command that forwards the same action', () => {
    const env = environment();
    const error = new Error('No such service'); error.name = 'org.freedesktop.DBus.Error.ServiceUnknown';
    env.context.imports.gi.Gio.DBus.session.call = () => { throw error; };
    const service = new env.CC.DesktopService(); env.flush();
    service.powerDialog(); env.flush();
    assert.deepEqual(env.launched, []);
    assert.notEqual(service.error, '');
    assert.equal(service.busy, false);
    service.destroy();
});

test('mounted MTP volumes without a physical GDrive stay visible with unique raw keys', () => {
    const env = environment();
    const prefix = 'mtp://device/' + 'x'.repeat(180);
    env.monitor.volumes = [1, 2].map(id => {
        const mount = { get_root: () => ({ get_uri: () => prefix + id }), can_unmount: () => true };
        return { get_mount: () => mount, get_drive: () => null, get_name: () => 'Phone' };
    });
    const service = new env.CC.DrivesService('/test/applet');
    assert.equal(service.rows.length, 2);
    assert.notEqual(service.rows[0].key, service.rows[1].key);
    assert.equal(service.rows.every(row => row.mounted && row.enabled), true);
    service.destroy();
});

test('safe removal ejects the entire removable drive even when the mount cannot eject', () => {
    const env = environment();
    let ejected = false, finished = false;
    const drive = {
        is_removable: () => true, can_eject: () => true,
        eject_with_operation(flags, operation, cancellable, callback) {
            assert.equal(flags, env.context.imports.gi.Gio.MountUnmountFlags.NONE);
            ejected = true; callback(this, {});
        },
        eject_with_operation_finish() { finished = true; return true; }
    };
    const mount = { get_drive: () => drive, can_eject: () => false, can_unmount: () => true,
        unmount_with_operation() { assert.fail('only unmounting this partition leaves the drive active'); } };
    env.monitor.volumes = [{ get_drive: () => drive, get_mount: () => mount,
        get_identifier: () => '/dev/sdb1', get_name: () => 'USB disk' }];
    const service = new env.CC.DrivesService('/test/applet');
    assert.equal(service.rows[0].eject, true);
    service.operate(service.rows[0]); env.flush();
    assert.equal(ejected, false); assert.equal(finished, false, 'native eject runs only in the helper process');
    const request = env.subprocessCalls.find(argv => argv[1]?.endsWith('/removable-devices.py'));
    assert.equal(JSON.parse(request[2]).action, 'eject');
    assert.equal(service.busy, false);
    service.destroy();
});

test('duplicate standalone removable mounts appear once', () => {
    const env = environment();
    const mount = { get_root: () => ({ get_uri: () => 'mtp://phone/' }),
        get_name: () => 'Phone', can_unmount: () => true };
    env.monitor.mounts = [mount, mount];
    const service = new env.CC.DrivesService('/test/applet');
    assert.equal(service.rows.length, 1);
    service.destroy();
});

test('MPRIS play/pause honors required playback capabilities before opening an operation', () => {
    const env = environment({ mpris: true });
    const service = new env.CC.MediaService(); env.flush();
    const props = env.mediaProxy.properties;
    props.CanPause = false; props.CanPlay = true;
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    const count = env.calls.length;
    service.control('PlayPause'); env.flush();
    assert.equal(env.calls.length, count);
    props.CanPause = true; props.CanPlay = false; props.PlaybackStatus = 'Paused';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    service.control('PlayPause'); env.flush();
    assert.equal(env.calls.length, count);
    props.CanPlay = true;
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    service.control('PlayPause'); env.flush();
    assert.ok(env.calls.some(call => call.method === 'Play'));
    assert.equal(service.busy, false);
    service.destroy();
});

test('MPRIS rejects late proxy construction from a replaced player owner', () => {
    const env = environment();
    const service = new env.CC.MediaService(); env.flush();
    const pending = [];
    env.context.imports.gi.Gio.DBusProxy.new_for_bus = (...args) => {
        if(args[5]==='org.mpris.MediaPlayer2')env.queue.push(()=>args[7](null,env.mediaRootProxy));
        else pending.push(args[7]);
    };
    const notify = [...env.subscriptions.values()][0];
    const name = 'org.mpris.MediaPlayer2.test';
    const ownerChanged = (oldOwner, newOwner) => notify(null, null, null, null, null,
        new env.context.imports.gi.GLib.Variant('(sss)', [name, oldOwner, newOwner]));
    ownerChanged('', ':first');
    ownerChanged(':first', '');
    ownerChanged('', ':second');
    assert.equal(pending.length, 2, 'a new owner gets a fresh proxy request');
    pending[1](null, env.mediaProxy);
    pending[0](null, env.mediaProxy); env.flush();
    assert.equal(service.players.size, 1);
    assert.equal(service.playerScopes.size, 1);
    assert.equal(env.mediaProxy.signals.size, 3, 'late proxies never duplicate signal subscriptions');
    ownerChanged(':second', ':third');
    assert.equal(pending.length, 3, 'direct owner replacement refreshes capabilities and metadata');
    service.destroy();
    pending[2](null, env.mediaProxy);
    assert.equal(env.mediaProxy.signals.size, 0);
});
