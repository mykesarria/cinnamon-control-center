'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('./harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function fixture(options = {}) {
    const env = environment({ wifi: true, ...options });
    const NM = env.context.imports.gi.NM, wifi = env.devices[1];
    const makeAP = (id, security = 256) => {
        const ap = new env.GObject(), bytes = Buffer.from('Test ' + id);
        Object.assign(ap, { flags: security ? 1 : 0, wpa_flags: 0, rsn_flags: security, strength: 70,
            get_path: () => '/test/ap/' + id, connection_valid: () => true,
            get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
        return ap;
    };
    wifi.aps = [makeAP('one'), makeAP('two')];
    const requests = [];
    const start = (connection, device, path, cancellable, callback) => {
        const active = new env.GObject(); active.state = 1; active.get_state = () => active.state;
        const request = { connection, device, path, cancellable, active, complete: () => callback(env.client, active) };
        requests.push(request);
    };
    env.client.add_and_activate_connection_async = start;
    env.client.activate_connection_async = start;
    env.client.add_and_activate_connection_finish = result => result;
    env.client.activate_connection_finish = result => result;
    const app = env.applet(); app.menu.open(); env.flush();
    const service = app.services.network;
    const row = (index = 0) => service.rows.find(r => r.accessPoint === wifi.aps[index]);
    const cleanup = () => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); };
    return { env, app, service, row, requests, wifi, NM, makeAP, cleanup };
}

test('pending Wi-Fi authentication leaves Ethernet, Wi-Fi toggle, navigation and scanning available', () => {
    const f = fixture(); const { env, app, service, row, requests, wifi } = f;
    service.activate(row(), () => {}); requests[0].complete();
    wifi.state = 60; wifi.get_active_access_point = () => wifi.aps[0]; wifi.emit('state-changed', 60, 50, 0);
    env.flush(); // NEED_AUTH must not expire while the user is typing.
    assert.equal(service.busy, true); assert.equal(service.activeWifi, '');
    assert.equal(row().active, false); assert.equal(row().connecting, true);
    assert.equal(row().detail, 'Authentication required'); assert.equal(row().enabled, true);
    assert.equal(app.view.tiles.get('network').main.reactive, true);
    assert.equal(app.view.tiles.get('wifi').main.reactive, true);
    assert.equal(app.view.tiles.get('airplane').main.reactive, true);
    app.view.show('wifi'); env.flush();
    assert.equal(app.view.wifiSwitch.button.reactive, true);
    assert.equal(app.view.refreshNetworksAction.reactive, true);
    assert.match(app.view.wifiList.items.get(row().key).actor.accessible_name, /Cancel$/);
    service.toggleWired(); drain(env);
    assert.ok(env.calls.some(c => c.method === 'device.disconnect_async'));
    assert.equal(service.busy, true, 'Wi-Fi still waits for authentication independently');
    service.setWifiEnabled(false); env.flush();
    assert.equal(service.busy, false); assert.equal(env.client.networking_enabled, true);
    assert.equal(requests[0].active.signals.size, 0);
    f.cleanup();
});

test('cancel and replacement on one adapter ignore late activation callbacks', () => {
    const f = fixture(); const { env, service, row, requests } = f;
    service.activate(row(), () => {});
    service.activate(row(1), () => {});
    requests[0].complete();
    assert.equal(service.busy, true); assert.equal(requests[0].active.signals.size, 0);
    requests[1].complete();
    service.activate(row(1), () => {}); drain(env);
    assert.equal(service.busy, false); assert.equal(requests[1].active.signals.size, 0);
    assert.equal(service.error, '');
    assert.equal(env.calls.filter(c => c.method === 'device.disconnect_async').length, 1);
    f.cleanup();
});

test('each Wi-Fi adapter tracks its own attempt and unplugging one preserves the other', () => {
    const f = fixture(); const { env, service, wifi, row, requests, makeAP } = f;
    const other = new wifi.constructor(); other.get_path = () => '/test/device/second'; other.aps = [makeAP('other')];
    env.devices.push(other); env.client.emit('device-added'); env.flush();
    service.activate(row(), () => {}); requests[0].complete();
    service.activate(service.rows.find(r => r.device === other), () => {}); requests[1].complete();
    env.devices.splice(env.devices.indexOf(wifi), 1); env.client.emit('device-removed');
    assert.equal(requests[0].active.signals.size, 0); assert.equal(service.busy, true);
    requests[1].active.state = 2; requests[1].active.emit('state-changed', 2, 1);
    assert.equal(service.busy, false); f.cleanup();
});

test('authentication retries keep their observer through DEACTIVATING and report the terminal reason', () => {
    const f = fixture(); const { service, row, requests, wifi, env } = f;
    service.activate(row(), () => {}); requests[0].complete();
    wifi.state = 60; wifi.emit('state-changed', 60, 50, 0); env.flush();
    const active = requests[0].active;
    active.state = 3; active.emit('state-changed', 3, 0);
    assert.equal(service.busy, true); assert.equal(service.error, '');
    active.state = 4; active.emit('state-changed', 4, 9);
    assert.equal(service.busy, false); assert.match(service.error, /Authentication failed/);
    f.cleanup();
});

test('authentication timeout resumes after NEED_AUTH and cancellation remains silent', () => {
    const f = fixture(); const { service, row, requests, wifi, env } = f;
    service.activate(row(), () => {}); requests[0].complete();
    wifi.state = 60; wifi.emit('state-changed', 60, 50, 0); env.flush();
    assert.equal(service.busy, true);
    wifi.state = 70; wifi.emit('state-changed', 70, 60, 0); env.flush();
    assert.equal(service.busy, false); assert.match(service.error, /timed out/);
    wifi.state = 30; service.activate(row(1), () => {}); requests[1].complete();
    requests[1].active.state = 4; requests[1].active.emit('state-changed', 4, 2);
    assert.equal(service.error, ''); f.cleanup();
});

test('new protected profiles let NM complete key management and leave credentials with the native agent', () => {
    for (const [flags, secretFlags] of [[256, 'psk_flags'], [1024, 'psk_flags'], [1280, 'psk_flags'],
        [2048, null], [4096, null], [0, 'wep_key_flags']]) {
        const f = fixture(); const { wifi, row, service, requests, NM } = f;
        wifi.aps[0].flags = 1; wifi.aps[0].rsn_flags = flags;
        service.activate(row(), () => {});
        const security = requests[0].connection.settings.find(s => s instanceof NM.SettingWirelessSecurity);
        assert.equal(security.key_mgmt, undefined, 'the daemon completes this from the AP and device capabilities');
        if (secretFlags) assert.equal(security[secretFlags], NM.SettingSecretFlags.AGENT_OWNED);
        assert.equal(security.psk, undefined); assert.equal(security.wep_key0, undefined);
        f.cleanup(); requests[0].complete(); assert.equal(requests[0].active.signals.size, 0);
    }
});

test('repeated native password requests release the popup and retry only a dialog with a failed grab', () => {
    const f = fixture(); const { env, app } = f;
    const agent = env.context.imports.ui.main.networkAgent;
    for (const state of [1, 0, 2, 3, 1]) {
        app.menu.open(); let opens = 0;
        agent._dialogs.request = { state, open: () => opens++ };
        agent._native.emit('new-request', 'request'); env.flush();
        assert.equal(app.menu.isOpen, false); assert.equal(opens, state === 1 ? 1 : 0);
    }
    const before = agent._native.signals.size; f.cleanup();
    assert.equal(agent._native.signals.size, before - 1);
});

test('turning Wi-Fi on during Airplane mode restores only Wi-Fi and keeps Bluetooth off until the mode is turned off', () => {
    const f = fixture({ bluetooth: true }); const { app, env } = f;
    app.services.airplane.toggle(); env.flush();
    assert.equal(app.services.airplane.engaged, true);
    assert.equal(env.client.networking_enabled, true); assert.equal(env.client.wireless_enabled, false);
    assert.equal(env.bluemanProxy.state, false);
    const tile = app.view.tiles.get('wifi'); assert.equal(tile.main.reactive, true);
    tile.main.emit('clicked'); env.flush();
    assert.equal(app.services.airplane.active, true, 'the mode still holds Bluetooth off');
    assert.equal(app.services.airplane.status, 'Bluetooth off');
    assert.equal(app.services.airplane.holdsWifi, false, 'Wi-Fi controls are ordinary again');
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.bluemanProxy.state, false);
    assert.equal(f.requests.length, 0, 'no connection is started by the applet; NM reconnects Wi-Fi by itself');
    app.view.tiles.get('airplane').main.emit('clicked'); env.flush();
    assert.equal(app.services.airplane.active, false);
    assert.equal(env.bluemanProxy.state, true, 'leaving the mode restores Bluetooth');
    assert.equal(env.client.wireless_enabled, true);
    f.cleanup();
});

test('refresh requests do not overlap a scan already pending on the same adapter', () => {
    const f = fixture(); const { service, wifi } = f; let count = 0, complete;
    wifi.request_scan_async = (_cancel, cb) => { count++; complete = () => cb(wifi, {}); };
    service.setListOpen(true); service.scan(true); service.scan(true);
    assert.equal(count, 1); complete(); service.scan(true); assert.equal(count, 2);
    complete(); f.cleanup();
});


test('airplane mode can interrupt authentication and a subsequent Wi-Fi click restores only Wi-Fi', () => {
    const f = fixture({ bluetooth: true }); const { env, app, wifi, service, row, requests } = f;
    service.activate(row(), () => {}); requests[0].complete();
    wifi.state = 60; wifi.emit('state-changed', 60, 50, 0); env.flush();
    app.view.tiles.get('airplane').main.emit('clicked'); env.flush();
    assert.equal(app.services.airplane.engaged, true); assert.equal(service.busy, false);
    assert.equal(requests[0].active.signals.size, 0); assert.equal(env.client.networking_enabled, true);
    app.view.show('wifi'); app.view.wifiSwitch.button.emit('clicked'); env.flush();
    assert.equal(app.services.airplane.status, 'Bluetooth off'); assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.bluemanProxy.state, false); f.cleanup();
});

test('Ethernet works normally during Airplane mode and never ends the mode', () => {
    const f = fixture({ bluetooth: true }); const { env, app, service, requests } = f;
    const other = new env.devices[0].constructor(); other.get_path = () => '/test/device/other-wired';
    env.devices[0].state = other.state = 30; env.devices.push(other); env.client.emit('device-added'); env.flush();
    app.services.airplane.toggle(); env.flush(); app.view.show('network');
    assert.equal(app.services.airplane.engaged, true);
    assert.equal(app.view.networkPowerSwitch.actor.visible, false, 'networking is on: no recovery switch');
    const selected = service.wiredRows.find(row => row.device === other);
    app.view.wiredList.items.get(selected.key).actor.emit('clicked'); env.flush();
    assert.equal(requests.length, 1); assert.equal(requests[0].device, other);
    requests[0].complete(); other.state = 100; requests[0].active.state = 2; requests[0].active.emit('state-changed', 2, 1); env.flush();
    assert.equal(app.services.airplane.status, 'On', 'a cable is not a radio');
    assert.equal(env.client.wireless_enabled, false); assert.equal(env.bluemanProxy.state, false);
    assert.equal(service.recoveryPending, false); f.cleanup();
});

test('turn off Wi-Fi mid-connection and start Ethernet before the radio command replies', () => {
    const f = fixture(); const { env, app, service, row, requests } = f;
    env.devices[0].state = 30;
    service.activate(row(), () => {}); requests[0].complete();
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let reply;
    bus.call = function (...args) {
        const callback = args[9]; args[9] = (...result) => { reply = () => callback(...result); };
        original.apply(this, args);
    };
    app.view.tiles.get('wifi').main.emit('clicked'); drain(env); app.view.refresh();
    assert.equal(service.powerBusy, true); assert.equal(service.wifiTarget, false);
    assert.equal(app.view.tiles.get('wifi').main.reactive, true);
    assert.equal(app.view.tiles.get('network').main.reactive, true);
    app.view.tiles.get('network').main.emit('clicked');
    assert.equal(requests.length, 2, 'Ethernet starts without waiting for the Wi-Fi callback');
    assert.equal(requests[1].device, env.devices[0]);
    reply(); requests[1].complete(); requests[1].active.state = 2; requests[1].active.emit('state-changed', 2, 1);
    assert.equal(service.busy, false); assert.equal(env.client.wireless_enabled, false);
    assert.equal(env.client.networking_enabled, true); assert.equal(service.error, ''); f.cleanup();
});

test('rapid Wi-Fi clicks remain available and the last requested state wins', () => {
    const f = fixture(); const { env, app, service } = f;
    const tile = app.view.tiles.get('wifi');
    tile.main.emit('clicked'); app.view.refresh();
    assert.equal(tile.main.reactive, true); assert.equal(service.wifiTarget, false);
    tile.main.emit('clicked'); app.view.refresh();
    assert.equal(tile.main.reactive, true); assert.equal(service.wifiTarget, true);
    env.flush();
    const writes = env.calls.filter(c => c.iface === 'org.freedesktop.DBus.Properties' && c.method === 'Set');
    assert.deepEqual(writes.map(c => c.params.deep_unpack()[2].deep_unpack()), [false, true]);
    assert.equal(env.client.wireless_enabled, true); assert.equal(service.busy, false);
    assert.equal(env.client.networking_enabled, true); f.cleanup();
});

test('a Wi-Fi selection while the radio turns on is deferred instead of disabled or discarded', () => {
    const f = fixture(); const { service, row, requests, env, app } = f;
    service.setWifiEnabled(false); env.flush(); service.setWifiEnabled(true);
    app.view.show('wifi');
    assert.equal(row().enabled, true); service.activate(row(), () => {});
    assert.equal(requests.length, 0, 'activation waits for the pending radio command');
    drain(env); assert.equal(requests.length, 1, 'the requested activation is submitted after the command');
    requests[0].complete(); requests[0].active.state = 2; requests[0].active.emit('state-changed', 2, 1);
    assert.equal(service.error, ''); f.cleanup();
});

test('reconnect is accepted while the same Ethernet interface is still disconnecting', () => {
    const f = fixture(); const { env, service, requests } = f; const device = env.devices[0]; let reply;
    device.disconnect_async = (_cancel, cb) => { reply = () => cb(device, {}); };
    service.toggleWired(); assert.equal(service.wiredRows[0].active, false);
    assert.equal(service.wiredRows[0].enabled, true); service.toggleWired();
    assert.equal(requests.length, 1); assert.equal(requests[0].device, device);
    reply(); assert.equal(service.busy, true, 'late disconnect callback cannot erase the new request');
    requests[0].complete(); requests[0].active.state = 2; requests[0].active.emit('state-changed', 2, 1);
    assert.equal(service.busy, false); assert.equal(service.error, ''); f.cleanup();
});

test('specific NM terminal reasons produce useful messages without exposing daemon strings', () => {
    for (const [reason, message] of [[53, /no longer available/], [17, /network address/], [40, /link was lost/]]) {
        const f = fixture(); const { NM, wifi, service, row, requests } = f;
        Object.assign(NM.DeviceStateReason, { SSID_NOT_FOUND: 53, DHCP_FAILED: 17, CARRIER: 40 });
        service.activate(row(), () => {}); requests[0].complete(); wifi.state_reason = reason;
        requests[0].active.state = 4; requests[0].active.emit('state-changed', 4, 0);
        assert.match(service.error, message); assert.equal(service.busy, false); f.cleanup();
    }
});

test('turning Bluetooth on by other means ends an airplane mode that only held Bluetooth off', () => {
    const f = fixture({ bluetooth: true }); const { app, env } = f;
    app.services.airplane.toggle(); env.flush();
    app.view.tiles.get('wifi').main.emit('clicked'); env.advance(200); env.flush();
    assert.equal(app.services.airplane.status, 'Bluetooth off');
    app.services.bluetooth.togglePower(); env.flush();
    assert.equal(env.bluemanProxy.state, true);
    assert.equal(app.services.airplane.active, false); assert.equal(app.services.airplane.status, 'Off');
    assert.equal(env.client.wireless_enabled, true, 'the network chosen earlier is untouched');
    f.cleanup();
});
test('a selective exit with Bluetooth already off before the mode leaves airplane mode at once', () => {
    const f = fixture({ bluetooth: true }); const { app, env } = f;
    app.services.bluetooth.togglePower(); env.flush(); assert.equal(env.bluemanProxy.state, false);
    app.services.airplane.toggle(); env.flush();
    app.view.tiles.get('wifi').main.emit('clicked'); env.advance(200); env.flush();
    assert.equal(app.services.airplane.active, false); assert.equal(env.bluemanProxy.state, false);
    f.cleanup();
});
