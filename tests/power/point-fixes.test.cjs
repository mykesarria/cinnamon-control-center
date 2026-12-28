'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('wired and wireless pages have separate controls and only wireless starts scans', () => {
    const env = environment({ wifi: true });
    let scans = 0;
    env.devices[1].request_scan_async = (_cancel, callback) => {
        scans++; env.queue.push(() => callback(env.devices[1], {}));
    };
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('network').arrow.emit('clicked'); env.flush();
    assert.equal(app.view.title.text, 'Ethernet');
    assert.equal(app.view.wiredList.actor.visible, true);
    assert.equal(app.view.wifiToggle.visible, false);
    assert.equal(app.view.wifiNetworksHeader.visible, false);
    assert.equal(scans, 0);
    app.view.tiles.get('wifi').arrow.emit('clicked'); env.flush();
    assert.equal(app.view.title.text, 'Wi-Fi');
    assert.equal(app.view.wiredList.actor.visible, false);
    assert.equal(app.view.wifiToggle.visible, true);
    assert.equal(scans, 1);
    app.view.show('network'); env.flush();
    assert.equal(app.services.network.scanOpen, false);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, true);
    app.on_applet_removed_from_panel();
});

test('Wi-Fi toggle does not disconnect Ethernet and scans when enabled on its page', () => {
    const env = environment({ wifi: true });
    env.client.wireless_enabled = false;
    let scans = 0;
    env.devices[1].request_scan_async = (_cancel, callback) => {
        scans++; env.queue.push(() => callback(env.devices[1], {}));
    };
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('wifi'); env.flush();
    assert.equal(scans, 0);
    app.view.wifiSwitch.button.emit('clicked'); env.flush();
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(scans, 1);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.devices[0].state, 100);
    assert.ok(!env.calls.some(call => call.method === 'Enable' || call.method === 'device.disconnect_async'));
    app.on_applet_removed_from_panel();
});

test('radio state arriving after Set completion still scans while the Wi-Fi page is open', () => {
    const env = environment({ wifi: true });
    env.client.wireless_enabled = false;
    let scans = 0;
    env.devices[1].request_scan_async = (_cancel, callback) => {
        scans++; env.queue.push(() => callback(env.devices[1], {}));
    };
    const service = new env.CC.NetworkService(); env.flush();
    service.setListOpen(true); env.flush();
    env.client.wireless_enabled = true;
    env.client.emit('notify::wireless-enabled'); env.flush();
    assert.equal(scans, 1);
    service.setListOpen(false); env.flush();
    env.client.emit('notify::wireless-enabled'); env.flush();
    assert.equal(scans, 1, 'the closed page never scans');
    service.destroy();
});

test('global networking recovery stays explicit and wired devices remain visible while disabled', () => {
    const env = environment({ wifi: true });
    env.client.networking_enabled = false;
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('network'); env.flush();
    assert.equal(app.view.wiredList.actor.children.length, 1);
    assert.equal(app.services.network.wiredRows[0].enabled, false);
    assert.equal(app.view.networkPowerSwitch.actor.visible, true);
    app.view.networkPowerSwitch.button.grab_key_focus();
    app.view.networkPowerSwitch.button.emit('clicked'); env.flush();
    assert.equal(env.client.networking_enabled, true);
    assert.equal(app.view.networkPowerSwitch.actor.visible, false);
    assert.equal(env.context.global.stage.focus, app.view.back, 'focus stays in the popup before hiding recovery');
    app.on_applet_removed_from_panel();
});

test('each network page reports its own missing hardware', () => {
    const env = environment(); env.client.get_devices = () => [];
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('network'); env.flush();
    assert.equal(app.view.wifiAdapterLabel.text, 'No wired interfaces detected.');
    app.view.show('wifi'); env.flush();
    assert.equal(app.view.wifiAdapterLabel.text, 'No Wi-Fi adapters detected.');
    assert.equal(app.view.wifiAdapterLabel.visible, true);
    app.on_applet_removed_from_panel();
});

test('Wi-Fi icon follows its radio signal even when Ethernet is the primary connection', () => {
    const env = environment({ wifi: true });
    env.devices[1].get_active_access_point = () => ({ strength: 25,
        get_ssid: () => ({ get_size: () => 4, get_data: () => [84, 101, 115, 116] }) });
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.tiles.get('network').title.text, 'Ethernet');
    assert.equal(app.view.tiles.get('network').image.icon_name, 'network-wired-symbolic');
    assert.equal(app.view.tiles.get('wifi').image.icon_name, 'network-wireless-signal-weak-symbolic');
    app.on_applet_removed_from_panel();
});

test('power profiles use the modern API first and fall back to the legacy API', () => {
    for (const api of ['modern', 'legacy', 'both']) {
        const env = environment({ powerProfiles: true, powerProfilesApi: api });
        const service = new env.CC.PowerModeService(); env.flush();
        assert.equal(service.available, true);
        assert.deepEqual(Array.from(service.modes, mode => mode.id), ['performance', 'balanced', 'power-saver']);
        service.setProfile('power-saver'); env.flush();
        const call = env.calls.find(call => call.method === 'Set');
        const expected = api === 'legacy' ? 'net.hadess.PowerProfiles' : 'org.freedesktop.UPower.PowerProfiles';
        assert.equal(call.destination, env.powerProfilesProxy.get_name_owner());
        assert.equal(call.objectPath, api === 'legacy' ? '/net/hadess/PowerProfiles' : '/org/freedesktop/UPower/PowerProfiles');
        assert.equal(call.params.deep_unpack()[0], expected);
        assert.equal(service.active, 'power-saver');
        assert.equal(service.busy, false);
        service.destroy();
    }
});

test('the profile picker marks exactly one choice and does not offer unsupported profiles', () => {
    const env = environment({ powerProfiles: true });
    const Variant = env.context.imports.gi.GLib.Variant;
    env.powerProfilesProxy.properties.Profiles = [
        { Profile: new Variant('s', 'power-saver') }, { Profile: new Variant('s', 'balanced') }
    ];
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('power-mode').arrow.emit('clicked'); env.flush();
    assert.equal(env.calls.filter(call => call.method === 'Set').length, 0, 'opening the picker is read-only');
    assert.equal(app.view.list.actor.children.length, 2);
    app.view.list.actor.children[1].emit('clicked'); env.flush();
    assert.equal(app.services.powerMode.active, 'power-saver');
    assert.deepEqual(Array.from(app.services.powerMode.modes, mode => mode.active), [false, true]);
    assert.equal(app.view.tiles.get('power-mode').main.pseudo.has('checked'), true);
    app.view.tiles.get('power-mode').main.emit('clicked'); env.flush();
    assert.equal(app.services.powerMode.active, 'balanced');
    assert.equal(app.view.tiles.get('power-mode').main.pseudo.has('checked'), false);
    app.on_applet_removed_from_panel();
});

test('power mode waits for the real property confirmation and blocks repeated toggles', () => {
    const env = environment({ powerProfiles: true });
    const service = new env.CC.PowerModeService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system;
    let writes = 0;
    bus.call = (...args) => {
        writes++; env.queue.push(() => args[9](bus, new env.context.imports.gi.GLib.Variant('()', [])));
    };
    service.setProfile('performance');
    while (env.queue.length) env.queue.shift()();
    assert.equal(service.busy, true, 'D-Bus acceptance alone does not change the displayed profile');
    assert.equal(service.active, 'balanced');
    service.toggle(); assert.equal(writes, 1);
    env.powerProfilesProxy.properties.ActiveProfile = 'performance';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.active, 'performance');
    assert.equal(service.busy, false);
    assert.equal(service.error, '');
    service.destroy();
});

test('a denied profile change keeps the previous mode and releases the busy state', () => {
    const env = environment({ powerProfiles: true });
    const service = new env.CC.PowerModeService(); env.flush();
    env.context.imports.gi.Gio.DBus.system.call = () => {
        const error = new Error(); error.name = 'AccessDenied'; throw error;
    };
    service.setProfile('performance'); env.flush();
    assert.equal(service.active, 'balanced');
    assert.equal(service.busy, false);
    assert.match(service.error, /Permission denied/);
    service.destroy();
});

test('an unconfirmed profile change times out and is cleaned up on removal', () => {
    for (const remove of [false, true]) {
        const env = environment({ powerProfiles: true });
        const service = new env.CC.PowerModeService(); env.flush();
        env.context.imports.gi.Gio.DBus.system.call = () => {};
        service.setProfile('performance');
        if (remove) service.destroy();
        env.flush();
        assert.equal(service.busy, false);
        if (!remove) assert.match(service.error, /timed out/);
        service.destroy(); assert.equal(env.timers.size, 0);
    }
});

test('an external profile change updates both the selected row and toggle highlight', () => {
    const env = environment({ powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush(); app.view.show('power-mode');
    env.powerProfilesProxy.properties.ActiveProfile = 'performance';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.tiles.get('power-mode').subtitle.text, 'Performance');
    assert.equal(app.view.tiles.get('power-mode').main.pseudo.has('checked'), true);
    app.view.tiles.get('power-mode').main.emit('clicked'); env.flush();
    assert.equal(app.services.powerMode.active, 'balanced');
    app.view.tiles.get('power-mode').main.emit('clicked'); env.flush();
    assert.equal(app.services.powerMode.active, 'performance');
    app.on_applet_removed_from_panel();
});

test('a daemon restart releases the old operation and ignores its late reply', () => {
    const env = environment({ powerProfiles: true });
    let owner = ':first';
    env.powerProfilesProxy.get_name_owner = () => owner;
    const service = new env.CC.PowerModeService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, replies = [], original = bus.call;
    bus.call = function (...args) {
        if (args[3] === 'Set') replies.push(args[9]); else return original.apply(this,args);
    };
    service.setProfile('performance');
    owner = null; env.powerProfilesProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.available, false);
    assert.equal(service.busy, false);
    owner = ':second'; env.powerProfilesProxy.emit('notify::g-name-owner'); env.flush();
    service.setProfile('power-saver');
    replies[0](bus, new env.context.imports.gi.GLib.Variant('()', []));
    assert.equal(service.busy, true, 'the first daemon cannot complete the new request');
    env.powerProfilesProxy.properties.ActiveProfile = 'power-saver';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.busy, false);
    assert.equal(service.error, '');
    service.destroy();
});
