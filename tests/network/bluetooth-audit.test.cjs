'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };
const remoteError = name => { const error = new Error(); error.name = name; return error; };

test('Blueman discovers the specific PowerManager API without bypassing its power handler', () => {
    const env = environment({ bluetooth: true });
    const Variant = env.context.imports.gi.GLib.Variant, methods = [];
    env.bluemanProxy.call = function (method, parameters, _flags, _timeout, _cancel, callback) {
        methods.push(method);
        env.queue.push(() => {
            if (method === 'GetBluetoothStatus') { callback(this, { error: remoteError('UnknownMethod') }); return; }
            if (method === 'org.blueman.Applet.PowerManager.GetBluetoothStatus') {
                callback(this, new Variant('(b)', [this.state])); return;
            }
            if (method === 'org.blueman.Applet.PowerManager.SetBluetoothStatus') {
                this.state = parameters.deep_unpack()[0]; env.adapter.properties.Powered = this.state;
                const notify = [...env.subscriptions.values()].find(fn => fn.iface === 'org.blueman.Applet.PowerManager');
                assert.ok(notify, 'the selected API is observed');
                notify(null, this.g_name_owner, '/org/blueman/Applet', 'org.blueman.Applet.PowerManager',
                    'BluetoothStatusChanged', new Variant('(b)', [this.state]));
                env.manager.emit('interface-proxy-properties-changed');
                callback(this, new Variant('()', [])); return;
            }
            callback(this, { error: remoteError('UnknownMethod') });
        });
    };
    env.bluemanProxy.call_finish = result => { if (result.error) throw result.error; return result; };
    const service = new env.CC.BluetoothService(); env.flush();
    assert.equal(service.canTogglePowerDirect, false);
    assert.equal(service.canTogglePower, true);
    service.setPower(false); env.flush();
    assert.equal(service.powered, false); assert.equal(service.busy, false); assert.equal(service.error, '');
    assert.deepEqual(methods, ['GetBluetoothStatus', 'org.blueman.Applet.PowerManager.GetBluetoothStatus',
        'org.blueman.Applet.PowerManager.SetBluetoothStatus']);
    assert.equal(env.calls.some(call => call.iface === 'org.freedesktop.DBus.Properties' && call.method === 'Set'), false);
    service.destroy(); assert.equal(env.subscriptions.size, 0);
});

test('a malformed Blueman status never becomes a ready or direct power capability', () => {
    for (const response of [['false'], [], [0], [true, false]]) {
        const env = environment({ bluetooth: true });
        env.bluemanProxy.call_finish = () => new env.context.imports.gi.GLib.Variant('(s)', response);
        const service = new env.CC.BluetoothService(); env.flush();
        assert.equal(service.canTogglePower, false, JSON.stringify(response));
        const count = env.calls.length; service.togglePower(); env.flush();
        assert.equal(env.calls.length, count); service.destroy();
    }
});

test('only missing Blueman interfaces permit probing or falling back to direct power', () => {
    for (const failure of ['AccessDenied', 'TimedOut', 'NoReply', 'NotUnknownMethod', 'UnknownMethod', 'UnknownInterface']) {
        const env = environment({ bluetooth: true }), methods = [];
        env.bluemanProxy.call = function (method, _parameters, _flags, _timeout, _cancel, callback) {
            methods.push(method);
            env.queue.push(() => callback(this, { error: remoteError(methods.length === 1 ? 'UnknownMethod' : failure) }));
        };
        env.bluemanProxy.call_finish = result => { throw result.error; };
        const service = new env.CC.BluetoothService(); env.flush();
        assert.deepEqual(methods, ['GetBluetoothStatus', 'org.blueman.Applet.PowerManager.GetBluetoothStatus']);
        const unsupported = failure === 'UnknownMethod' || failure === 'UnknownInterface';
        assert.equal(service.canTogglePowerDirect, unsupported, failure);
        assert.equal(service.canTogglePower, unsupported, failure);
        if (!unsupported) {
            const before = env.calls.length; service.togglePower(); env.flush();
            assert.equal(env.calls.length, before); assert.equal(env.launched.length, 0);
        }
        service.destroy();
        assert.equal(env.subscriptions.size, 0); assert.equal(env.timers.size, 0);
    }
});

test('Blueman owner replacement rejects stale probes, signals and power completions', () => {
    const env = environment({ bluetooth: true }), pending = [], methods = [];
    const Variant = env.context.imports.gi.GLib.Variant;
    env.bluemanProxy.call = function (method, _parameters, _flags, _timeout, _cancel, callback) {
        methods.push(method); pending.push(result => callback(this, result));
    };
    env.bluemanProxy.call_finish = result => { if (result.error) throw result.error; return result; };
    const service = new env.CC.BluetoothService(); drain(env);
    const originalOwner = env.bluemanProxy.g_name_owner;
    env.bluemanProxy.g_name_owner = ':blueman.new'; env.bluemanProxy.emit('notify::g-name-owner'); drain(env);
    env.bluemanProxy.emit('g-signal', originalOwner, 'BluetoothStatusChanged', new Variant('(b)', [true]));
    assert.equal(service.canTogglePower, false, 'the old sender cannot establish the new capability');
    pending[0]({ error: remoteError('UnknownMethod') }); drain(env);
    assert.equal(methods.length, 2, 'an obsolete probe cannot probe another interface');
    pending[1](new Variant('(b)', [true])); drain(env); assert.equal(service.canTogglePower, true);
    service.setPower(false); drain(env); assert.equal(service.powerBusy, true);
    env.bluemanProxy.g_name_owner = ':blueman.latest'; env.bluemanProxy.emit('notify::g-name-owner'); drain(env);
    assert.equal(service.powerBusy, false);
    pending[3](new Variant('(b)', [true])); drain(env); service.clearError();
    pending[2]({ error: remoteError('AccessDenied') }); drain(env);
    assert.equal(service.error, '', 'the former owner cannot fail a completed operation');
    service.destroy();
    pending[3]({ error: remoteError('UnknownMethod') }); env.flush();
    assert.equal(env.subscriptions.size, 0); assert.equal(env.bluemanProxy.signals.size, 0);
    assert.equal(env.manager.signals.size, 0); assert.equal(env.timers.size, 0);
});

test('Bluetooth power restoration requires the same daemon and the same adapter object', () => {
    for (const replacement of ['none', 'owner', 'adapter', 'removed']) {
        const env = environment({ bluetooth: true }); let owner = ':bluez.original';
        env.manager.get_name_owner = () => owner;
        const service = new env.CC.BluetoothService(); env.flush();
        const snapshot = service.snapshotPower();
        env.adapter.properties.Powered = false; env.bluemanProxy.state = false;
        env.bluemanProxy.emit('g-signal', env.bluemanProxy.g_name_owner, 'BluetoothStatusChanged',
            new env.context.imports.gi.GLib.Variant('(b)', [false]));
        if (replacement === 'owner') owner = ':bluez.replacement';
        if (replacement === 'adapter') {
            const adapter = new env.Proxy({ Powered: false }, env.adapter.path);
            env.manager.get_objects()[0] = { get_object_path: () => adapter.path,
                get_interface: name => name === 'org.bluez.Adapter1' ? adapter : null };
        }
        if (replacement === 'removed') env.manager.get_objects().splice(0, 1);
        env.manager.emit('notify::name-owner'); env.flush();
        const before = env.calls.length;
        service.restorePower(snapshot); env.flush();
        if (replacement === 'none') {
            assert.equal(service.powered, true); assert.equal(service.error, '');
            assert.ok(env.calls.length > before);
        } else assert.equal(env.calls.length, before, replacement + ' must not receive the saved power state');
        service.destroy(); assert.equal(env.timers.size, 0);
    }
});

test('removing one adapter does not leave its connected devices under another adapter', () => {
    const env = environment({ bluetooth: true });
    const other = new env.Proxy({ Powered: true }, '/org/bluez/hci1');
    const objects = env.manager.get_objects();
    objects.push({ get_object_path: () => other.path, get_interface: name => name === 'org.bluez.Adapter1' ? other : null });
    env.btDevice.properties.Connected = true;
    const service = new env.CC.BluetoothService(); env.flush(); assert.equal(service.connectedCount, 1);
    objects.splice(0, 1); env.manager.emit('object-removed'); env.flush();
    assert.equal(service.available, true); assert.equal(service.devices.length, 0);
    assert.equal(service.connectedCount, 0); assert.equal(service.summary, 'On');
    service.destroy();
});

test('blocking a device cancels its local operation and ignores the old failure', () => {
    const env = environment({ bluetooth: true });
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let release;
    bus.call = function (...args) {
        if (args[2] === 'org.bluez.Device1') { release = () => args[9](bus, { error: remoteError('Failed') }); return; }
        return original.apply(this, args);
    };
    const service = new env.CC.BluetoothService(); env.flush();
    service.toggleDevice(service.devices[0]); drain(env); assert.equal(service.busy, true);
    env.btDevice.properties.Blocked = true; env.manager.emit('interface-proxy-properties-changed'); drain(env);
    assert.equal(service.busy, false); release(); env.flush(); assert.equal(service.error, '');
    service.destroy(); assert.equal(env.timers.size, 0);
});

test('BlueZ device commands stay addressed to the owner that supplied the device', () => {
    const env = environment({ bluetooth: true }); let owner = ':bluez.owner';
    env.manager.get_name_owner = () => owner;
    const service = new env.CC.BluetoothService(); env.flush();
    service.toggleDevice(service.devices[0]); env.flush();
    assert.equal(env.calls.find(call => call.iface === 'org.bluez.Device1').destination, ':bluez.owner');
    owner = ':bluez.replacement';
    const before = env.calls.length;
    service.toggleDevice(service.devices[0]); service.setPower(false); env.flush();
    assert.equal(env.calls.length, before, 'old objects cannot be sent to a new owner before its snapshot arrives');
    service.destroy();
});

test('BlueZ loss or replacement cancels device work and ignores the former owner completion', () => {
    for (const replacement of [null, ':bluez.new']) {
        const env = environment({ bluetooth: true }); let owner = ':bluez.old';
        env.manager.get_name_owner = () => owner;
        const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let release;
        bus.call = function (...args) {
            if (args[2] === 'org.bluez.Device1') { release = () => args[9](bus, { error: remoteError('Failed') }); return; }
            return original.apply(this, args);
        };
        const service = new env.CC.BluetoothService(); env.flush();
        service.toggleDevice(service.devices[0]); drain(env); assert.equal(service.busy, true);
        owner = replacement; env.manager.emit('notify::name-owner'); drain(env); assert.equal(service.busy, false);
        owner = ':bluez.new'; env.manager.emit('notify::name-owner'); drain(env);
        release(); env.flush(); assert.equal(service.available, true); assert.equal(service.error, '');
        service.destroy(); assert.equal(env.manager.signals.size, 0); assert.equal(env.bluemanProxy.signals.size, 0);
    }
});

test('a readPowerStatus failure during Blueman power transition surfaces the error instead of clearing silently', () => {
    const env = environment({ bluetooth: true });
    const service = new env.CC.BluetoothService(); env.flush();
    const original = env.bluemanProxy.call, originalFinish = env.bluemanProxy.call_finish;
    env.bluemanProxy.call = function (method, params, flags, timeout, cancel, callback) {
        if (method === 'SetBluetoothStatus') return;
        return original.call(this, method, params, flags, timeout, cancel, callback);
    };
    service.setPower(false);
    env.bluemanProxy.call_finish = () => { const error = new Error(); error.name = 'AccessDenied'; throw error; };
    env.bluemanProxy.emit('g-signal', env.bluemanProxy.g_name_owner, 'PluginsChanged', null);
    env.flush();
    assert.equal(service.powerBusy, false);
    assert.match(service.error, /Permission denied/);
    service.destroy(); env.flush();
});

test('BluetoothService skips unrelated BlueZ interface and RSSI-only property updates', () => {
    const env = environment({ bluetooth: true });
    const service = new env.CC.BluetoothService(); env.flush();
    const version = service.changeVersion;
    let notifications = 0;
    const unsubscribe = service.subscribe(() => { notifications++; });
    env.manager.emit('interface-proxy-properties-changed', null,
        { get_interface_name: () => 'org.bluez.MediaPlayer1' },
        { deep_unpack: () => ({ Status: 'playing' }) }, []);
    env.manager.emit('interface-proxy-properties-changed', null,
        { get_interface_name: () => 'org.bluez.Device1' },
        { deep_unpack: () => ({ RSSI: -55 }) }, []);
    env.flush();
    assert.equal(service.changeVersion, version);
    assert.equal(notifications, 0);
    env.manager.emit('interface-proxy-properties-changed', null,
        { get_interface_name: () => 'org.bluez.Device1' },
        { deep_unpack: () => ({ Connected: false }) }, []);
    env.flush();
    assert.equal(service.changeVersion, version + 1);
    assert.equal(notifications, 1);
    unsubscribe(); service.destroy(); env.flush();
});

test('Bluetooth power-off completes cleanly if rfkill removes the adapter from BlueZ', () => {
    const env = environment({ bluetooth: true });
    const service = new env.CC.BluetoothService(); env.flush();
    env.bluemanProxy.call = function (method, _params, _flags, _timeout, _cancel, callback) {
        if (method !== 'SetBluetoothStatus') return;
        env.queue.push(() => {
            env.manager.get_objects().splice(0);
            env.manager.emit('object-removed');
            callback(this, new env.context.imports.gi.GLib.Variant('()', []));
        });
    };
    service.setPower(false); env.flush();
    assert.equal(service.powerBusy, false);
    assert.equal(service.powered, false);
    assert.equal(service.error, '');
    service.destroy(); env.flush();
});
