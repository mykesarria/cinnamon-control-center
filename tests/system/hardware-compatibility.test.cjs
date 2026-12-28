'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const visible = (app, key) => Array.from(app.view.tileKeys).includes(key);

test('installed Bluetooth software without an adapter creates no Bluetooth control, and Ethernet alone has no Airplane mode', () => {
    const env = environment(); env.bluemanProxy.g_name_owner = ':blueman';
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.services.bluetooth.bluemanAvailable, true);
    assert.equal(app.services.bluetooth.available, false);
    assert.equal(visible(app, 'bluetooth'), false);
    assert.equal(visible(app, 'airplane'), false, 'a cable is not a radio: there is nothing to turn off');
    assert.equal(app.panelIcons.has('bluetooth'), false);
    assert.equal(visible(app, 'network'), true, 'wired hardware still exists');
    app.on_applet_removed_from_panel();
});

test('Bluetooth hotplug follows real adapters, keeps off adapters and clears orphan devices', () => {
    const env = environment({ bluetooth: true });
    const objects = env.manager.get_objects(); const saved = [...objects]; objects.splice(0);
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(visible(app, 'bluetooth'), false);
    env.adapter.properties.Powered = false; env.bluemanProxy.state = false;
    objects.push(...saved); env.manager.emit('object-added'); env.flush();
    assert.equal(visible(app, 'bluetooth'), true, 'powered off is not absent hardware');
    assert.equal(app.services.bluetooth.powered, false); assert.equal(app.panelIcons.has('bluetooth'), false);
    const calls = env.calls.length;
    objects.splice(0, 1); env.manager.emit('interface-removed'); env.flush();
    assert.equal(visible(app, 'bluetooth'), false);
    assert.equal(app.services.bluetooth.devices.length, 0, 'cached paired devices cannot imply an adapter');
    assert.equal(app.services.bluetooth.busy, false); assert.equal(app.services.bluetooth.error, '');
    objects.unshift(saved[0]); env.manager.emit('interface-added'); env.flush();
    assert.equal(visible(app, 'bluetooth'), true);
    assert.equal(env.calls.length, calls, 'device discovery does not power radios');
    assert.equal(app.option('show-bluetooth'), true);
    app.on_applet_removed_from_panel();
});

test('Bluetooth service loss clears stale devices and recovers on the existing owner signal', () => {
    const env = environment({ bluetooth: true }); let owner = ':bluez';
    env.manager.get_name_owner = () => owner;
    const app = env.applet(); app.menu.open(); env.flush();
    env.btDevice.properties.Connected = true; env.manager.emit('interface-proxy-properties-changed'); env.flush();
    assert.equal(app.services.bluetooth.connectedCount, 1);
    owner = null; env.manager.emit('notify::name-owner'); env.flush();
    assert.equal(visible(app, 'bluetooth'), false);
    assert.equal(app.services.bluetooth.devices.length, 0);
    assert.equal(app.services.bluetooth.snapshotPower().adapters.length, 0);
    assert.equal(app.panelIcons.has('bluetooth'), false);
    owner = ':bluez-new'; env.manager.emit('notify::name-owner'); env.flush();
    assert.equal(visible(app, 'bluetooth'), true); assert.equal(app.services.bluetooth.connectedCount, 1);
    app.on_applet_removed_from_panel();
});

test('network controls follow each interface independently and stay present while disabled or disconnected', () => {
    for (const hardware of ['none', 'wired', 'wifi', 'both']) {
        const env = environment({ wifi: true });
        const interfaces = env.devices.filter(d => hardware === 'both' ||
            (hardware === 'wired' && d.get_device_type() === 1) || (hardware === 'wifi' && d.get_device_type() === 2));
        env.client.get_devices = () => interfaces;
        const app = env.applet(); app.menu.open(); env.flush();
        const calls = env.calls.length;
        for (const disabled of [false, true]) {
            env.client.networking_enabled = !disabled; env.client.wireless_enabled = !disabled;
            env.client.wireless_hardware_enabled = !disabled;
            for (const device of interfaces) { device.state = 30; device.carrier = false; }
            env.client.emit('notify'); env.flush();
            assert.equal(visible(app, 'network'), ['wired', 'both'].includes(hardware), hardware);
            assert.equal(visible(app, 'wifi'), ['wifi', 'both'].includes(hardware), hardware);
            assert.equal(visible(app, 'airplane'), ['wifi', 'both'].includes(hardware), hardware);
            assert.equal(app.panelIcons.has('network'), hardware !== 'none');
            if (hardware !== 'none') assert.equal(app.panelIcons.get('network').icon_name, 'network-offline-symbolic');
        }
        assert.equal(env.calls.length, calls, 'compatibility refresh never writes networking or radio state');
        app.on_applet_removed_from_panel();
    }
});

test('network service loss and USB-interface hotplug preserve separate visibility preferences', () => {
    const env = environment({ wifi: true }); let running = true;
    env.client.get_nm_running = () => running;
    const app = env.applet(); app.menu.open(); env.flush();
    const wifi = env.devices.pop(); env.client.emit('device-removed'); env.flush();
    assert.equal(visible(app, 'wifi'), false); assert.equal(visible(app, 'network'), true);
    app.preferences.set('show-wifi', false);
    env.devices.push(wifi); env.client.emit('device-added'); env.flush();
    assert.equal(visible(app, 'wifi'), false, 'hidden by the user stays hidden after reconnection');
    app.preferences.set('show-wifi', true); assert.equal(visible(app, 'wifi'), true);
    const calls = env.calls.length;
    running = false; env.client.emit('notify'); env.flush();
    for (const key of ['network', 'wifi', 'airplane']) assert.equal(visible(app, key), false);
    assert.equal(app.panelIcons.has('network'), false);
    running = true; env.client.emit('notify'); env.flush();
    for (const key of ['network', 'wifi', 'airplane']) assert.equal(visible(app, key), true);
    assert.equal(env.calls.length, calls);
    assert.equal(env.client.networking_enabled, true); assert.equal(env.client.wireless_enabled, true);
    app.on_applet_removed_from_panel();
});

test('airplane mode works with Bluetooth alone, with or without NetworkManager', () => {
    for (const running of [false, true]) {
        const env = environment({ bluetooth: true }); env.client.get_nm_running = () => running;
        const app = env.applet(); app.menu.open(); env.flush();
        assert.equal(visible(app, 'airplane'), true);
        const start = env.calls.length;
        app.services.airplane.toggle(); env.flush();
        assert.equal(app.services.airplane.engaged, true); assert.equal(app.services.bluetooth.powered, false);
        app.services.airplane.toggle(); env.flush();
        assert.equal(app.services.bluetooth.powered, true); assert.equal(env.client.networking_enabled, true);
        assert.equal(env.calls.slice(start).some(call => call.method === 'Enable' || call.method === 'Set'), false,
            'without Wi-Fi, NetworkManager is never written');
        app.on_applet_removed_from_panel();
    }
});

test('an active airplane control survives radio unplugging until the previous state is restored', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.services.airplane.toggle(); env.flush();
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, false);
    env.devices.pop(); env.client.emit('device-removed'); env.flush();
    assert.equal(visible(app, 'wifi'), false); assert.equal(visible(app, 'network'), true);
    assert.equal(visible(app, 'airplane'), true, 'leaving the mode remains reachable after unplugging the last radio');
    app.services.airplane.toggle(); env.flush();
    assert.equal(app.services.airplane.active, false);
    assert.equal(visible(app, 'airplane'), false, 'with no radio left there is nothing to turn off');
    app.on_applet_removed_from_panel();
});

test('missing optional NM and Cvc bindings leave the applet usable without phantom hardware controls', () => {
    const env = environment(); delete env.context.imports.gi.NM; delete env.context.imports.gi.Cvc;
    const app = env.applet(); app.menu.open(); env.flush();
    for (const key of ['network', 'wifi', 'bluetooth', 'microphone', 'airplane', 'power-mode'])
        assert.equal(visible(app, key), false, key);
    assert.equal(app.view.output.actor.visible, false); assert.equal(app.view.brightness.actor.visible, false);
    assert.equal(app.view.batteryBox.visible, false); assert.equal(app.view.mediaRow.visible, false);
    assert.equal(app.view.footer.visible, true); assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('audio hardware disappears and returns with mixer state without affecting network controls', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const control = app.services.audio.control; const state = control.get_state;
    control.get_state = () => 0; control.emit('state-changed'); env.flush();
    assert.equal(visible(app, 'microphone'), false); assert.equal(app.view.output.actor.visible, false);
    assert.equal(visible(app, 'network'), true);
    control.get_state = state; control.emit('state-changed'); env.flush();
    assert.equal(visible(app, 'microphone'), true); assert.equal(app.view.output.actor.visible, true);
    app.on_applet_removed_from_panel();
});

test('unsupported night-light settings and absent power profiles create no tiles or indicators', () => {
    const env = environment({ powerProfiles: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.services.desktop.color.settings_schema = { has_key: () => false };
    env.booleans['night-light-enabled'] = true; env.colorProxy.properties.NightLightActive = true;
    env.colorProxy.emit('g-properties-changed');
    env.powerProfilesProxy.properties.Profiles = []; env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    for (const key of ['nightlight', 'power-mode']) {
        assert.equal(visible(app, key), false); assert.equal(app.panelIcons.has(key), false);
    }
    const writes = env.settingsWrites.length;
    app.services.desktop.toggleNightLight(); assert.equal(env.settingsWrites.length, writes);
    app.services.desktop.color.settings_schema = { has_key: key => key === 'night-light-enabled' };
    env.powerProfilesProxy.properties.Profiles = [{ Profile: 'balanced' }, { Profile: 'power-saver' }];
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(visible(app, 'nightlight'), true); assert.equal(visible(app, 'power-mode'), true);
    app.on_applet_removed_from_panel();
});

test('no output hides volume and its picker while keeping the independent microphone available', () => {
    const env = environment({ audioPorts: 3 }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.output.selector.emit('clicked'); assert.equal(app.view.outputPicker.actor.visible, true);
    const control = app.services.audio.control, original = control.get_default_sink;
    control.get_default_sink = () => null; control.emit('default-sink-changed'); env.flush();
    assert.equal(app.services.audio.hasOutput, false); assert.equal(app.view.output.actor.visible, false);
    assert.equal(app.view.outputPicker.actor.visible, false); assert.equal(app.panelIcons.has('audio'), false);
    assert.equal(visible(app, 'microphone'), true);
    control.get_default_sink = original; control.emit('default-sink-changed'); env.flush();
    assert.equal(app.view.output.actor.visible, true); assert.equal(app.panelIcons.has('audio'), true);
    assert.equal(app.view.outputPicker.actor.visible, false, 'reconnection does not reopen a closed picker');
    app.on_applet_removed_from_panel();
});

test('auto_null dummy output and its monitor are excluded without filtering legitimate USB HDMI or virtual outputs', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const audio = app.services.audio;
    env.sink.name = 'auto_null'; env.source.name = 'auto_null.monitor';
    audio.control.emit('default-sink-changed'); audio.control.emit('default-source-changed'); env.flush();
    assert.equal(audio.hasOutput, false); assert.equal(audio.hasInput, false);
    assert.equal(audio.devices().length, 0); assert.equal(audio.devices(true).length, 0);
    assert.equal(app.view.output.actor.visible, false); assert.equal(app.panelIcons.has('audio'), false);
    assert.equal(visible(app, 'microphone'), false);
    let actions = 0;
    audio.control.change_output = () => actions++;
    env.sink.push_volume = () => actions++; env.sink.change_is_muted = () => actions++;
    audio.select(1); audio.setVolume(0.5); audio.toggleMute();
    assert.equal(actions, 0, 'old widgets cannot operate a dummy output');
    for (const name of ['alsa_output.usb-headset', 'alsa_output.hdmi-stereo', 'bluez_output.headset', 'effects_sink']) {
        env.sink.name = name; audio.control.emit('default-sink-changed'); env.flush();
        assert.equal(audio.hasOutput, true, name); assert.equal(app.view.output.actor.visible, true, name);
        assert.equal(app.panelIcons.has('audio'), true, name);
    }
    app.on_applet_removed_from_panel();
});
