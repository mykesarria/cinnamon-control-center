'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function wiredControls(env) {
    const device = env.devices[0], profile = {};
    device.get_available_connections = () => [profile];
    device.disconnect_async = (_cancel, callback) => {
        env.calls.push({ method: 'wired.disconnect' });
        env.queue.push(() => { device.state = 30; device.emit('notify'); callback(device, {}); });
    };
    env.client.activate_connection_async = (selected, selectedDevice, _path, _cancel, callback) => {
        assert.equal(selected, profile); assert.equal(selectedDevice, device);
        env.calls.push({ method: 'wired.connect' });
        const active = new env.GObject(); active.get_state = () => 2;
        env.queue.push(() => { device.state = 100; device.emit('notify'); callback(env.client, active); });
    };
    env.client.activate_connection_finish = result => result;
}

test('Ethernet toggles wired connection on main click and opens interface list via chevron', () => {
    const env = environment({ wifi: true }); wiredControls(env);
    env.devices[1].state = 100;
    const first = env.devices[0];
    const second = new env.devices[0].constructor();
    second.get_path = () => '/org/test/device/second-wired'; second.get_iface = () => 'eth2';
    env.devices.push(second);
    second.disconnect_async = () => assert.fail('changing the first interface must leave the second connected');
    const app = env.applet(); app.menu.open(); env.flush();
    const tile = app.view.tiles.get('network');
    assert.ok(tile.arrow);
    assert.equal(tile.main.accessible_name, 'Disconnect Ethernet');
    const before = env.calls.length;
    tile.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'network');
    assert.equal(env.calls.length, before, 'opening the interface list never writes network state');
    app.view.wiredList.items.get(first.get_path()).actionButton.emit('clicked');
    assert.equal(app.services.network.busy, true);
    env.flush();
    assert.equal(env.calls.filter(call => call.method === 'wired.disconnect').length, 1);
    assert.equal(second.state, 100);
    app.view.wiredList.items.get(first.get_path()).actor.emit('clicked'); env.flush();
    assert.equal(env.calls.filter(call => call.method === 'wired.connect').length, 1);
    assert.equal(app.view.current, 'network');
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.devices[1].state, 100, 'an active Wi-Fi link stays connected');
    assert.ok(!env.calls.some(call => call.method === 'Enable' || call.method === 'Set'));
    app.on_applet_removed_from_panel();
});

test('Wi-Fi card toggles its radio and the chevron only opens details', () => {
    const env = environment({ wifi: true }); wiredControls(env);
    const app = env.applet(); app.menu.open(); env.flush();
    const wired = app.view.tiles.get('network'), wifi = app.view.tiles.get('wifi');
    for (const expected of [false, true]) {
        wifi.main.emit('clicked'); env.flush();
        assert.equal(env.client.wireless_enabled, expected);
        assert.equal(env.devices[0].state, 100);
        assert.equal(wired.actor.pseudo.has('active'), true);
        assert.equal(env.client.networking_enabled, true);
    }
    const before = env.calls.filter(call => call.method === 'Set').length;
    wifi.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'wifi');
    assert.equal(env.calls.filter(call => call.method === 'Set').length, before);
    assert.ok(!env.calls.some(call => call.method === 'Enable' || call.method.startsWith('wired.')));
    app.on_applet_removed_from_panel();
});

test('missing cable or global networking disables Ethernet toggle while chevron opens details', () => {
    for (const disabled of ['cable', 'global']) {
        const env = environment({ wifi: true });
        env.devices[0].state = 30;
        if (disabled === 'cable') env.devices[0].carrier = false;
        else env.client.networking_enabled = false;
        const app = env.applet(); app.menu.open(); env.flush();
        const tile = app.view.tiles.get('network');
        assert.equal(tile.main.reactive, false);
        assert.equal(tile.arrow.reactive, true);
        const before = env.calls.length;
        tile.arrow.emit('clicked'); env.flush();
        assert.equal(env.calls.length, before);
        assert.equal(app.view.current, 'network');
        assert.equal(tile.main.accessible_role, env.context.imports.gi.Atk.Role.TOGGLE_BUTTON);
        assert.equal(tile.arrow.accessible_role, env.context.imports.gi.Atk.Role.PUSH_BUTTON);
        assert.equal(tile.main.accessible_name, 'Connect Ethernet');
        app.on_applet_removed_from_panel();
    }
});

test('wired toggle disconnects all active Ethernet links and waits for every callback', () => {
    const env = environment({ wifi: true });
    const first = env.devices[0], second = new env.devices[0].constructor();
    second.get_path = () => '/org/test/device/second-wired';
    second.get_iface = () => 'eth2';
    env.client.get_devices = () => [first, second, env.devices[1]];
    const callbacks = [];
    for (const device of [first, second])
        device.disconnect_async = (_cancel, callback) => callbacks.push(() => {
            device.state = 30; device.emit('notify'); callback(device, {});
        });
    const service = new env.CC.NetworkService(); env.flush();
    service.toggleWired();
    assert.equal(callbacks.length, 2);
    callbacks[0](); assert.equal(service.busy, true);
    callbacks[1](); env.flush();
    assert.equal(service.busy, false);
    assert.equal(service.wiredRows.some(row => row.active), false);
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.client.networking_enabled, true);
    service.destroy();
});

test('failed wired disconnection keeps the active state and reports the failure', () => {
    const env = environment();
    env.devices[0].disconnect_async = () => { throw new Error('disconnect failed'); };
    const service = new env.CC.NetworkService(); env.flush();
    service.toggleWired(); env.flush();
    assert.equal(service.busy, false);
    assert.equal(service.wiredRows[0].active, true);
    assert.match(service.error, /Could not connect or disconnect/);
    service.destroy();
    assert.doesNotThrow(() => service.toggleWired(), 'late calls after removal do nothing');
});

test('power-mode descriptions stay centered beside their icons and wrap within the row', () => {
    const env = environment({ powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush(); app.view.show('power-mode');
    const center = env.context.imports.gi.Clutter.ActorAlign.CENTER;
    for (const row of app.view.list.items.values()) {
        assert.equal(row.textColumn.y_align, center);
        assert.equal(row.image.y_align, center);
        assert.equal(row.detail.visible, true);
        assert.ok(row.detail.text);
        assert.equal(row.detail.clutter_text.line_wrap, true);
    }
    app.on_applet_removed_from_panel();
});

test('VPN split toggle activates most recent profile and disconnects active VPN', () => {
    const env = environment({ wifi: true });
    const makeVpn = (id, timestamp) => {
        const p = new env.GObject();
        p.get_uuid = () => id; p.get_id = () => id; p.get_connection_type = () => 'vpn';
        p.get_setting_connection = () => ({ timestamp });
        return p;
    };
    const oldVpn = makeVpn('Old VPN', 10), recentVpn = makeVpn('Work VPN', 200);
    env.client.get_connections = () => [oldVpn, recentVpn];
    const active = new env.GObject();
    Object.assign(active, { state: 2, get_uuid: () => recentVpn.get_uuid(), get_id: () => 'Work VPN', get_vpn: () => true,
        get_state: () => active.state, get_connection_type: () => 'vpn', get_devices: () => [] });
    let activeList = [];
    env.client.get_active_connections = () => activeList;
    env.client.activate_connection_async = (selected, _dev, _path, _cancel, callback) => {
        assert.equal(selected, recentVpn);
        env.calls.push({ method: 'vpn.connect' });
        activeList = [active];
        env.queue.push(() => { env.client.emit('notify'); callback(env.client, active); });
    };
    env.client.activate_connection_finish = r => r;
    env.client.deactivate_connection_async = (conn, _cancel, callback) => {
        assert.equal(conn, active);
        env.calls.push({ method: 'vpn.disconnect' });
        activeList = [];
        env.queue.push(() => { env.client.emit('notify'); callback(env.client, true); });
    };
    env.client.deactivate_connection_finish = r => r;
    const app = env.applet(); app.menu.open(); env.flush();
    const vpnTile = app.view.tiles.get('vpn');
    assert.ok(vpnTile.arrow);
    assert.equal(vpnTile.main.accessible_name, 'Connect VPN');
    vpnTile.main.emit('clicked'); env.flush();
    assert.equal(env.calls.filter(c => c.method === 'vpn.connect').length, 1);
    assert.equal(vpnTile.subtitle.text, 'Work VPN');
    assert.equal(vpnTile.main.accessible_name, 'Disconnect VPN');
    vpnTile.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'vpn');
    vpnTile.main.emit('clicked'); env.flush();
    assert.equal(env.calls.filter(c => c.method === 'vpn.disconnect').length, 1);
    assert.equal(vpnTile.subtitle.text, 'Disconnected');
    app.on_applet_removed_from_panel();
});

test('horizontalInset reads staged theme padding and border without overflowing container width', () => {
    const env = environment({ wifi: true });
    const row = new env.CC.ToggleRow(() => {});
    row.actor.get_theme_node = () => ({
        get_horizontal_padding: () => 20,
        get_border_width: () => 2
    });
    row.fit(400);
    assert.equal(row.actor.style, 'width: 376px;');
    row.actor.destroy();
});

test('selectable rows restore their subtitle when real details become available', () => {
    const env = environment(); const row = new env.CC.SelectableRow();
    const entry = { key: 'device', name: 'Device', detail: '', icon: 'audio-speakers-symbolic' };
    row.update(entry); assert.equal(row.detail.visible, false);
    row.update({ ...entry, detail: 'USB' });
    assert.equal(row.detail.visible, true);
    assert.equal(row.detail.text, 'USB');
    row.actor.destroy();
});
