'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function connectWifi(env) {
    const wifi = env.devices[1], bytes = Buffer.from('Wireless test');
    const ap = Object.assign(new env.GObject(), { flags: 0, wpa_flags: 0, rsn_flags: 0, strength: 70,
        get_path: () => '/test/ap/active', connection_valid: () => true,
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    wifi.aps = [ap]; wifi.get_active_access_point = () => ap; wifi.state = 100;
    return wifi;
}

test('Wi-Fi only hosts omit Network despite virtual interfaces and show Ethernet when a port appears', () => {
    const env = environment({ wifi: true });
    const wired = env.devices[0], wifi = connectWifi(env);
    const bridge = new wired.constructor(13), virtualEthernet = new wired.constructor(1);
    const direct = new wired.constructor(30);
    bridge.is_software = virtualEthernet.is_software = () => true;
    virtualEthernet.get_path = () => '/test/virtual-ethernet';
    env.devices.splice(0, 1, bridge, virtualEthernet, direct);
    env.client.get_primary_connection = () => ({ get_id: () => 'Wireless test', get_devices: () => [wifi] });
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.tileKeys.includes('network'), false);
    assert.equal(app.view.tileKeys.includes('wifi'), true);
    assert.equal(app.view.tileKeys.includes('virtual-networks'), true, 'an active bridge has its own shortcut');
    assert.equal(app.panelIcons.has('network'), true, 'Wi-Fi still supplies the shared panel indicator');
    app.preferences.set('show-wifi', false);
    assert.equal(app.panelIcons.has('network'), false, 'virtual links do not supply the panel indicator');
    app.preferences.set('show-wifi', true);

    wired.state = 30; wired.carrier = false;
    env.devices.push(wired); env.client.emit('device-added', wired); env.flush();
    assert.equal(app.view.tileKeys.includes('network'), true);
    const tile = app.view.tiles.get('network');
    assert.equal(tile.title.text, 'Ethernet');
    assert.equal(tile.subtitle.text, 'Cable unplugged');
    env.devices.pop(); env.client.emit('device-removed', wired); env.flush();
    assert.equal(app.view.tileKeys.includes('network'), false);

    env.client.networking_enabled = false; env.client.emit('notify'); env.flush();
    app.view.tiles.get('wifi').arrow.emit('clicked'); env.flush();
    assert.equal(app.view.networkPowerSwitch.actor.visible, true);
    app.view.networkPowerSwitch.button.emit('clicked'); env.flush();
    assert.equal(env.client.networking_enabled, true);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('active bridges, VLANs and tunnels get their own read-only page beside wired, Wi-Fi and VPN', () => {
    const env = environment({ wifi: true });
    const { DeviceType, DeviceState } = env.context.imports.gi.NM;
    const ethernet = env.devices[0], wifi = connectWifi(env);
    ethernet.carrier = false; ethernet.state = DeviceState.UNAVAILABLE;
    env.client.get_primary_connection = () => ({ get_id: () => 'Wireless test', get_devices: () => [wifi] });
    const makeDevice = (type, name, state = DeviceState.ACTIVATED) => Object.assign(new ethernet.constructor(type), {
        state, get_path: () => '/test/devices/' + name, get_iface: () => name, is_software: () => true
    });
    const bridge = makeDevice(DeviceType.BRIDGE, 'bridge0');
    const vlan = makeDevice(DeviceType.VLAN, 'vlan10');
    const tunnel = makeDevice(DeviceType.TUN, 'tunnel0');
    const vpnTunnel = Object.assign(makeDevice(DeviceType.TUN, 'vpntun'), {
        get_active_connection: () => ({ get_vpn: () => true })
    });
    const inactive = makeDevice(DeviceType.VXLAN, 'inactiveTunnel', DeviceState.DISCONNECTED);
    env.devices.push(bridge, vlan, tunnel, vpnTunnel, inactive, makeDevice(DeviceType.VETH, 'veth0'),
        makeDevice(DeviceType.WIREGUARD, 'wg0'));
    env.client.get_connections = () => [{
        get_connection_type: () => 'wireguard', get_uuid: () => 'test-wg', get_id: () => 'WireGuard test'
    }];
    const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, tile = view.tiles.get('virtual-networks');
    for (const key of ['network', 'wifi', 'vpn', 'virtual-networks']) assert.ok(view.tileKeys.includes(key), key);
    assert.equal(view.tiles.get('network').title.text, 'Ethernet');
    assert.equal(view.tiles.get('network').subtitle.text, 'Cable unplugged');
    assert.equal(tile.subtitle.text, '3 active interfaces');
    assert.ok(tile.actor.get_parent());
    view.tiles.get('network').main.emit('clicked');
    for (const device of [bridge, vlan, tunnel, vpnTunnel, inactive])
        assert.equal(view.wiredList.items.has(device.get_path()), false);
    view.show('home'); tile.main.emit('clicked');
    assert.equal(view.title.text, 'Virtual networks');
    const rows = [...view.list.items.values()];
    assert.deepEqual(rows.map(item => [item.name.text, item.detail.text]), [
        ['bridge0', 'Bridge'], ['tunnel0', 'Tunnel'], ['vlan10', 'VLAN']
    ]);
    assert.ok(rows.every(item => !item.actionButton.visible));

    for (const device of [bridge, vlan, tunnel]) {
        device.state = DeviceState.DISCONNECTED; device.emit('notify');
    }
    env.flush();
    assert.equal(view.tileKeys.includes('virtual-networks'), false);
    assert.equal(view.detailEmpty.visible, true);
    assert.equal(view.detailEmptyTitle.text, 'No active virtual networks');
    bridge.state = DeviceState.ACTIVATED; bridge.emit('notify'); env.flush();
    assert.equal(view.tileKeys.includes('virtual-networks'), true);
    app.preferences.set('show-virtual-networks', false);
    assert.equal(view.tileKeys.includes('virtual-networks'), false);
    assert.ok(view.tileKeys.includes('network') && view.tileKeys.includes('wifi') && view.tileKeys.includes('vpn'));
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('Ethernet never inherits an unrelated Wi-Fi portal or its wireless icon', () => {
    const env = environment({ wifi: true });
    const wired = env.devices[0], wifi = connectWifi(env);
    wired.state = 30; wired.carrier = false;
    env.client.get_primary_connection = () => ({ get_id: () => 'Wireless test', get_devices: () => [wifi] });
    env.client.connectivity = 2;
    const app = env.applet(); app.menu.open(); env.flush();
    const tile = app.view.tiles.get('network');
    assert.equal(tile.subtitle.text, 'Cable unplugged');
    assert.equal(tile.image.icon_name, 'network-offline-symbolic');
    assert.equal(tile.main.reactive, false);
    assert.equal(tile.arrow.reactive, true);
    assert.equal(app.services.network.portal, true, 'the global portal remains available');
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('only the primary link receives the global connectivity warning', () => {
    const env = environment({ wifi: true });
    const wired = env.devices[0], wifi = connectWifi(env);
    env.client.get_primary_connection = () => ({ get_id: () => 'Wired test', get_devices: () => [wired] });
    env.client.connectivity = 3;
    const app = env.applet(); app.menu.open(); env.flush();
    const ethernet = app.view.tiles.get('network'), wireless = app.view.tiles.get('wifi');
    assert.equal(ethernet.subtitle.text, 'Limited connectivity');
    assert.equal(ethernet.image.icon_name, 'network-wired-no-route-symbolic');
    assert.equal(wireless.subtitle.text, app.services.network.activeWifi);
    env.client.get_primary_connection = () => ({ get_id: () => 'Wireless test', get_devices: () => [wifi] });
    env.client.emit('notify'); env.flush();
    assert.equal(ethernet.subtitle.text, 'Connected');
    assert.equal(ethernet.image.icon_name, 'network-wired-symbolic');
    assert.match(wireless.subtitle.text, /Limited connectivity/);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('flight mode cannot offer an impossible shutdown but remains available for restoration', () => {
    const env = environment({ wifi: true, bluetooth: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const services = app.services, tile = app.view.tiles.get('airplane');
    Object.defineProperty(services.bluetooth, 'canTogglePower', { configurable: true, value: false });
    app.view.refresh();
    assert.equal(tile.main.reactive, false);
    const before = env.calls.length;
    services.airplane.toggle(); env.flush();
    assert.equal(env.calls.length, before);
    assert.equal(services.airplane.error, '');
    assert.equal(services.airplane.active, false);
    delete services.bluetooth.canTogglePower;
    services.airplane.toggle(); env.flush(); assert.equal(services.airplane.engaged, true);
    Object.defineProperty(services.bluetooth, 'canTogglePower', { configurable: true, value: false });
    app.view.refresh(); assert.equal(tile.main.reactive, true, 'Wi-Fi restoration is still possible');
    services.airplane.toggle(); env.flush();
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(services.airplane.active, true, 'the Bluetooth restoration remains retryable');
    assert.equal(services.airplane.holdsWifi, false);
    assert.equal(tile.main.accessible_name, 'Turn off Airplane mode');
    app.view.tiles.get('wifi').main.emit('clicked'); env.flush();
    assert.equal(env.client.wireless_enabled, false, 'Wi-Fi works independently of the pending Bluetooth restore');
    const enables = env.calls.filter(call => call.method === 'Enable').length;
    delete services.bluetooth.canTogglePower;
    services.airplane.toggle(); env.flush();
    assert.equal(services.airplane.active, false);
    assert.equal(services.bluetooth.powered, true);
    assert.equal(env.client.wireless_enabled, false);
    assert.equal(env.calls.filter(call => call.method === 'Enable').length, enables);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('enterprise network setup receives the NM object path rather than the hardware ID_PATH', () => {
    const env = environment({ wifi: true }), device = env.devices[1];
    device.dbusPath = '/org/freedesktop/NetworkManager/Devices/7';
    device.get_path = () => 'pci-0000:00:14.3';
    const app = env.applet(), ap = { get_path: () => '/org/freedesktop/NetworkManager/AccessPoint/3' };
    app.services.desktop.advancedNetwork(device, ap);
    assert.deepEqual(Array.from(env.launched.at(-1)), ['cinnamon-control-center', 'network', 'connect-8021x-wifi', device.dbusPath, ap.get_path()]);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('an externally managed bridge (libvirt virbr0) does not make a disconnected host read as connected', () => {
    const env = environment({ wifi: true });
    const { DeviceType, DeviceState } = env.context.imports.gi.NM;
    const ethernet = env.devices[0], wifi = env.devices[1];
    ethernet.carrier = false; ethernet.state = DeviceState.UNAVAILABLE;
    wifi.state = DeviceState.DISCONNECTED; wifi.aps = []; wifi.get_active_access_point = () => null;
    const virbr0 = Object.assign(new ethernet.constructor(DeviceType.BRIDGE), {
        state: DeviceState.ACTIVATED, get_path: () => '/test/devices/virbr0', get_iface: () => 'virbr0', is_software: () => true });
    env.devices.push(virbr0);
    env.client.get_primary_connection = () => null;
    const app = env.applet(); app.menu.open(); env.flush();
    const network = app.services.network;
    assert.equal(network.connected, false, 'only the VM bridge is up');
    assert.equal(network.summary, 'Disconnected');
    assert.equal(network.icon, 'network-offline-symbolic');
    assert.deepEqual([...network.virtualRows.map(row => row.name)], ['virbr0'], 'still listed under virtual networks');
    // A bridge that carries the primary connection (Ethernet enslaved to br0) is a real link.
    env.client.get_primary_connection = () => ({ get_id: () => 'Bridge LAN', get_devices: () => [virbr0] });
    env.client.emit('notify'); env.flush();
    assert.equal(network.connected, true);
    assert.equal(network.summary, 'Bridge LAN');
    app.on_applet_removed_from_panel(); env.flush();
});

test('network rows use the applet separator "·" and Portuguese names a bridge "Ponte"', () => {
    const env = environment({ wifi: true });
    const wifi = connectWifi(env);
    const app = env.applet(); app.menu.open(); env.flush();
    const rows = app.services.network.rows;
    assert.match(rows.find(row => row.kind === 'wired').name, /^Ethernet · /);
    wifi.state = 30; wifi.get_active_access_point = () => null; wifi.emit('notify'); env.flush();
    const wifiRow = app.services.network.rows.find(row => row.kind === 'wifi');
    assert.equal(wifiRow.detail, 'Open network');
    assert.equal(wifiRow.accessibleDetail, 'Signal 70% · Open network');
    app.on_applet_removed_from_panel(); env.flush();
    const po = require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', 'po', 'pt_BR.po'), 'utf8');
    assert.match(po, /msgid "Bridge"\nmsgstr "Ponte"/);
});

test('row icons in pages follow the tile icon style: bare and accented, without color, or in a circle', () => {
    const env = environment({ wifi: true });
    connectWifi(env);
    const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    view.tiles.get('wifi').arrow.emit('clicked'); env.flush();
    const connected = () => [...view.wifiList.items.values()].find(item => item.name.text === 'Wireless test');
    const glyph = () => connected().image, toggle = () => view.wifiSwitch.image;
    // Default "Icon only": no surface, the glyph takes the accent color.
    assert.equal(app.option('tile-icon-style'), 'icon');
    assert.match(glyph().style || '', /^color: rgba\(53,132,228,1\);$/);
    assert.doesNotMatch(glyph().style || '', /background-color/);
    assert.match(toggle().style || '', /^color: rgba\(53,132,228,1\);$/, 'the Wi-Fi switch row too');
    // "Without color": theme text color.
    app.preferences.set('tile-icon-style', 'mono'); env.flush();
    assert.equal(glyph().style, null); assert.equal(toggle().style, null);
    // "Icon in a circle": the filled accent surface as before.
    app.preferences.set('tile-icon-style', 'circle'); env.flush();
    assert.match(glyph().style, /background-color: rgba\(53,132,228,1\)/);
    assert.ok(view.root.pseudo.has('circle-icons'));
    app.on_applet_removed_from_panel(); env.flush();
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8');
    assert.match(css, /\.cc-list-icon \{\s*padding: 7px 7px 7px 0;[^}]*background-color: transparent;/, 'bare glyph on the 10px line');
    assert.match(css, /\.cc-root:circle-icons \.cc-list-icon \{ padding: 7px; background-color: rgba\(127,127,127,0\.14\); \}/);
});

test('container veth pairs are plumbing: not Ethernet rows and never "connected"', () => {
    const env = environment({ wifi: true });
    const { DeviceType, DeviceState } = env.context.imports.gi.NM;
    const ethernet = env.devices[0], wifi = env.devices[1];
    ethernet.carrier = false; ethernet.state = DeviceState.UNAVAILABLE;
    wifi.state = DeviceState.DISCONNECTED; wifi.get_active_access_point = () => null;
    const make = (type, name, state) => Object.assign(new ethernet.constructor(type), {
        state, get_path: () => '/test/devices/' + name, get_iface: () => name, is_software: () => true });
    env.devices.push(make(DeviceType.VETH, 'veth1a2b', DeviceState.ACTIVATED), make(DeviceType.VETH, 'veth3c4d', 10));
    env.client.get_primary_connection = () => null;
    const app = env.applet(); app.menu.open(); env.flush();
    const network = app.services.network;
    assert.equal(network.otherInterfaces.length, 0);
    assert.equal(network.connected, false);
    assert.equal(network.summary, 'Disconnected');
    app.view.show('network'); env.flush();
    assert.deepEqual([...app.view.wiredList.items.values()].map(item => item.name.text), ['Ethernet']);
    app.on_applet_removed_from_panel(); env.flush();
});
