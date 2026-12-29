'use strict';
// Virtual networks saved in NetworkManager are connected and disconnected from the applet. Those created
// by other programs (libvirt, Docker) are only listed: turning them off would break the network they serve.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture({ language } = {}) {
    const env = environment({ wifi: true, ...(language ? { language } : {}) }), { DeviceType } = env.context.imports.gi.NM;
    const Device = env.devices[0].constructor, requests = [], profiles = [];
    const profile = (id, type, iface = id, flags = 0) => {
        const saved = Object.assign(new env.GObject(), { get_uuid: () => 'uuid-' + id, get_id: () => id, get_path: () => '/test/profile/' + id,
            get_connection_type: () => type, get_interface_name: () => iface, get_flags: () => flags, get_setting_connection: () => ({}) });
        profiles.push(saved); return saved;
    };
    const up = (saved, type, stateFlags = 0) => {
        const name = saved.get_interface_name();
        const device = Object.assign(new Device(type), { state: 100, profile: saved, get_iface: () => name,
            get_path: () => '/test/device/' + name, is_software: () => true });
        device.connection.get_connection_type = saved.get_connection_type;
        device.connection.get_state_flags = () => stateFlags;
        device.connection.state = 2;
        device.get_active_connection = () => device.connection;
        env.devices.push(device); return device;
    };
    env.client.get_connections = () => profiles;
    env.client.deactivate_connection_async = (active, _cancel, callback) => {
        requests.push(['off', active.get_id()]);
        env.queue.push(() => {
            // NetworkManager removes the device of a virtual network that is turned off.
            env.devices.splice(env.devices.findIndex(device => device.connection === active), 1);
            env.client.emit('device-removed'); callback(env.client, {});
        });
    };
    env.client.deactivate_connection_finish = () => true;
    env.client.activate_connection_async = (saved, device, _path, _cancel, callback) => {
        requests.push(['on', saved.get_id(), device]);
        env.queue.push(() => { const started = up(saved, DeviceType.BRIDGE); env.client.emit('device-added'); callback(env.client, started.connection); });
    };
    env.client.activate_connection_finish = result => result;
    const open = () => {
        const app = env.applet(); app.menu.open(); env.flush();
        app.view.tiles.get('virtual-networks').main.emit('clicked'); env.flush(); return app;
    };
    const rows = app => app.services.network.virtualRows.map(row => [row.name, row.detail, row.active]);
    return { env, DeviceType, profile, up, requests, open, rows };
}
const plain = value => JSON.parse(JSON.stringify(value));

test('a saved virtual network is disconnected and connected again from its row', () => {
    const f = fixture(); f.up(f.profile('br0', 'bridge'), f.DeviceType.BRIDGE);
    const app = f.open(), view = app.view, tile = view.tiles.get('virtual-networks');
    const press = () => { view.list.items.get('uuid-br0').actor.emit('clicked'); f.env.flush(); };
    assert.deepEqual(plain(f.rows(app)), [['br0', 'Bridge · Connected', true]]);
    press();
    assert.deepEqual(f.requests, [['off', 'br0']]);
    assert.deepEqual(plain(f.rows(app)), [['br0', 'Bridge · Disconnected', false]], 'it stays listed to be turned on again');
    assert.ok(view.tileKeys.includes('virtual-networks'));
    assert.equal(tile.subtitle.text, 'Disconnected');
    press();
    assert.deepEqual(f.requests[1], ['on', 'br0', null], 'the device no longer exists: NetworkManager creates it');
    assert.deepEqual(plain(f.rows(app)), [['br0', 'Bridge · Connected', true]]);
    assert.equal(tile.subtitle.text, '1 active interface');
    app.on_applet_removed_from_panel();
});

test('a network created by another program is listed without any action', () => {
    const f = fixture(); f.up(f.profile('virbr0', 'bridge', 'virbr0', 15), f.DeviceType.BRIDGE, 128);
    const app = f.open(), row = app.services.network.virtualRows[0], item = [...app.view.list.items.values()][0];
    assert.deepEqual(plain(f.rows(app)), [['virbr0', 'Bridge · Created by another program', true]]);
    assert.ok(!row.enabled);
    app.services.network.activate(row, () => {}); f.env.flush();
    assert.deepEqual(f.requests, []);
    assert.ok(!item.actionButton?.visible);
    app.on_applet_removed_from_panel();
});

test('an unsaved profile left by another program is not offered once its interface is gone', () => {
    const f = fixture(); f.profile('docker0', 'bridge', 'docker0', 15); f.profile('office', 'vlan', 'vlan10');
    const app = f.open();
    assert.deepEqual(plain(f.rows(app)), [['office', 'VLAN · vlan10 · Disconnected', false]]);
    app.on_applet_removed_from_panel();
});

test('every virtual type is recognized and wired, Wi-Fi and VPN profiles stay on their own pages', () => {
    const f = fixture();
    for (const type of ['bridge', 'ovs-bridge', 'vlan', 'tun', 'ip-tunnel', 'vxlan', '802-3-ethernet', '802-11-wireless', 'vpn', 'wireguard', 'loopback'])
        f.profile(type, type);
    const app = f.open();
    assert.deepEqual(plain(f.rows(app).map(row => row[0])), ['bridge', 'ip-tunnel', 'ovs-bridge', 'tun', 'vlan', 'vxlan']);
    app.on_applet_removed_from_panel();
});

test('with networking off the saved networks are shown but cannot be used', () => {
    const f = fixture(); f.profile('br0', 'bridge'); f.env.client.networking_enabled = false;
    const app = f.open(), row = app.services.network.virtualRows[0];
    assert.equal(row.enabled, false);
    app.services.network.activate(row, () => {}); f.env.flush();
    assert.deepEqual(f.requests, []);
    app.on_applet_removed_from_panel();
});

test('the page opens the connection editor, or the network settings without it', () => {
    for (const [installed, expected] of [[true, 'nm-connection-editor'], [false, 'cinnamon-settings network']]) {
        const f = fixture(); f.profile('br0', 'bridge');
        const { GLib } = f.env.context.imports.gi, find = GLib.find_program_in_path;
        GLib.find_program_in_path = name => name === 'nm-connection-editor' && !installed ? null : find(name);
        const app = f.open(), button = app.view.detailActions.children.at(-1);
        button.emit('clicked');
        assert.equal(f.env.launched.at(-1).join(' '), expected);
        assert.equal(app.menu.isOpen, false);
        app.on_applet_removed_from_panel();
    }
});

test('turning a bridge on also connects its idle automatic ports, which NetworkManager leaves off', () => {
    const f = fixture(), bridge = f.profile('br0', 'bridge'), Device = f.env.devices[0].constructor;
    const port = (id, state, { controller = 'br0', autoconnect = true } = {}) => {
        const saved = f.profile(id, '802-3-ethernet');
        saved.get_setting_connection = () => ({ get_controller: () => controller, get_autoconnect: () => autoconnect });
        const device = Object.assign(new Device(1), { state, get_iface: () => 'dev-' + id, get_path: () => '/test/device/' + id,
            get_available_connections: () => [saved] });
        f.env.devices.push(device); return device;
    };
    const cable = port('cable', 30), byUuid = port('by-uuid', 30, { controller: bridge.get_uuid() });
    port('disconnected-by-user', 30).autoconnect = false;
    port('in-use', 100); port('manual', 30, { autoconnect: false }); port('other', 30, { controller: 'br1' });
    const app = f.open();
    app.services.network.activate(app.services.network.virtualRows[0], () => {}); f.env.flush();
    assert.deepEqual(f.requests.map(([action, id, device]) => [action, id, device?.get_iface() ?? null]),
        [['on', 'br0', null], ['on', 'cable', cable.get_iface()], ['on', 'by-uuid', byUuid.get_iface()]]);
    app.on_applet_removed_from_panel();
});

test('turning a bridge off does not touch its ports', () => {
    const f = fixture(); f.up(f.profile('br0', 'bridge'), f.DeviceType.BRIDGE);
    const app = f.open();
    app.services.network.activate(app.services.network.virtualRows[0], () => {}); f.env.flush();
    assert.deepEqual(f.requests, [['off', 'br0']]);
    app.on_applet_removed_from_panel();
});
