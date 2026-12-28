'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function fixture(t) {
    const env = environment({ wifi: true });
    const service = new env.CC.NetworkService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, service };
}

test('connectivity badges belong to the active primary interface, not every network tile', t => {
    const { env, service } = fixture(t), [wired, wifi] = env.devices;
    env.client.connectivity = 2; wifi.state = 100;
    env.client.get_primary_connection = () => ({ get_devices: () => [wifi] });
    assert.equal(service.connectivityStatusFor('wifi'), 'Sign in to network');
    assert.equal(service.connectivityStatusFor('wired'), '');
    env.client.get_primary_connection = () => ({ get_devices: () => [wired] });
    assert.equal(service.connectivityStatusFor('wired'), 'Sign in to network');
    assert.equal(service.connectivityStatusFor('wifi'), '');
    wired.state = 30;
    assert.equal(service.connectivityStatusFor('wired'), '', 'stale primary cannot identify an inactive link');
    env.client.get_primary_connection = () => null;
    assert.equal(service.connectivityStatusFor('wifi'), '', 'does not infer the route from another active link');
    assert.equal(service.connectivityStatus, 'Sign in to network');
});

test('service loss cancels power operations and never replays queued choices on a new NM owner', t => {
    const { env, service } = fixture(t), bus = env.context.imports.gi.Gio.DBus.system;
    const original = bus.call, pending = [];
    bus.call = function (...args) {
        if (args[2] === 'org.freedesktop.NetworkManager' && args[3] === 'Enable') { pending.push(args); return; }
        return original.apply(this, args);
    };
    service.setNetworkingEnabled(false); service.setNetworkingEnabled(true);
    assert.equal(service.powerBusy, true);
    env.client.get_nm_running = () => false; env.client.emit('notify');
    assert.equal(service.powerBusy, false); assert.equal(service.busy, false);
    env.client.get_nm_running = () => true; env.client.dbus_name_owner = ':1.99'; env.client.emit('notify');
    const failure = new Error(); failure.name = 'PermissionDenied';
    pending[0][9](bus, { error: failure }); drain(env);
    assert.equal(pending.length, 1, 'the new daemon does not inherit the pending old enable request');
    assert.equal(service.error, '', 'a late reply from the old daemon is ignored');
    assert.equal(pending[0][0], ':1.42', 'writes target the discovered daemon instance');
    service.setNetworkingEnabled(false);
    assert.equal(pending[1][0], ':1.99', 'new choices can target the replacement daemon');
});

test('a direct NM owner handover also releases an outstanding radio operation', t => {
    const { env, service } = fixture(t), bus = env.context.imports.gi.Gio.DBus.system;
    const original = bus.call; let request;
    bus.call = function (...args) {
        if (args[3] === 'Set' && args[4].deep_unpack()[1] === 'WirelessEnabled') { request = args; return; }
        return original.apply(this, args);
    };
    service.setWifiEnabled(false); service.setWifiEnabled(true);
    env.client.dbus_name_owner = ':1.99'; env.client.emit('notify');
    assert.equal(service.powerBusy, false); assert.equal(service.wifiTarget, true);
    request[9](bus, new env.context.imports.gi.GLib.Variant('()', [])); drain(env);
    assert.equal(service.powerBusy, false); assert.equal(service.error, '');
});

test('rapid network choices do not repeat an already acknowledged final power state', t => {
    const { env, service } = fixture(t), bus = env.context.imports.gi.Gio.DBus.system;
    const original = bus.call; let requests = 0;
    bus.call = function (...args) {
        if (args[3] === 'Enable') {
            requests++;
            if (env.client.networking_enabled === args[4].deep_unpack()[0]) {
                const error = new Error(); error.name = 'AlreadyEnabledOrDisabled'; throw error;
            }
        }
        return original.apply(this, args);
    };
    service.setNetworkingEnabled(false); service.setNetworkingEnabled(true); service.setNetworkingEnabled(false);
    env.flush();
    assert.equal(requests, 1); assert.equal(env.client.networking_enabled, false);
    assert.equal(service.error, ''); assert.equal(service.busy, false);
});

test('daemon replacement releases a password-prompt activation and ignores its late completion', t => {
    const { env, service } = fixture(t), device = env.devices[0], active = new env.GObject();
    device.state = 30; active.get_state = () => 1;
    let complete, cancelled;
    env.client.add_and_activate_connection_async = (_profile, _device, _path, cancel, callback) => {
        cancelled = cancel; complete = callback;
    };
    service.toggleWired(); device.state = 60; device.emit('state-changed', 60, 30, 0);
    complete(env.client, active); drain(env);
    assert.equal(service.busy, true); assert.ok(active.signals.size > 0);
    env.client.dbus_name_owner = ':1.99'; env.client.emit('notify');
    assert.equal(service.busy, false); assert.equal(cancelled.cancelled, true);
    assert.equal(active.signals.size, 0);
    active.emit('state-changed', 4, 10); complete(env.client, active); env.flush();
    assert.equal(service.error, '', 'the discarded daemon cannot report a fresh activation error');
});

test('device identity and scan tracking use NM.Object paths instead of udev ID_PATH', t => {
    const { env, service } = fixture(t), NM = env.context.imports.gi.NM, [wired, wifi] = env.devices;
    const paths = new Map(env.devices.map(device => [device, device.get_path()]));
    NM.Object.prototype.get_path = function () { return paths.get(this); };
    wired.get_path = () => 'pci-0000:01:00.0'; wifi.get_path = () => null;
    const ap = new env.GObject(), bytes = Buffer.from('Test access point');
    Object.assign(ap, { get_path: () => '/test/ap/one', flags: 0, wpa_flags: 0, rsn_flags: 0, strength: 70,
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    wifi.aps = [ap];
    assert.equal(service.wiredRows[0].key, paths.get(wired));
    assert.ok(service.rows.find(row => row.kind === 'wifi').key.startsWith(paths.get(wifi) + ':'));

    let scanComplete, scans = 0;
    wifi.request_scan_async = (_cancel, callback) => { scans++; scanComplete = () => callback(wifi, {}); };
    service.setListOpen(true); wifi.get_path = () => 'pci-0000:02:00.0'; wifi.emit('notify'); service.scan(true);
    assert.equal(scans, 1, 'udev path changes do not orphan or duplicate the same adapter scan');
    assert.equal(service.wifiRefresh.phase, 'running'); scanComplete(); env.flush(); service.setListOpen(false);
    assert.equal(service.wifiRefresh.phase, 'done');

    wired.state = 30; env.client.emit('notify'); env.flush();
    let activationComplete;
    env.client.add_and_activate_connection_async = (_profile, _device, _path, _cancel, callback) => { activationComplete = callback; };
    service.activate(service.wiredRows[0], () => {});
    assert.equal(service.wiredRows[0].connecting, true, 'the public row finds its pending attempt using the D-Bus identity');
    service.setNetworkingEnabled(false);
    activationComplete(env.client, null); env.flush();
    assert.equal(service.busy, false); assert.equal(service.error, '');
});
