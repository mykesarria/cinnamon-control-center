'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const panelOrder = app => app.panelBox.children.filter(actor => actor !== app.panelBatteryPercentage)
    .map(actor => [...app.panelIcons].find(([, image]) => image === actor)[0]);

test('panel follows saved shortcut order immediately with battery beside brightness and volume beside the microphone', () => {
    const env = environment({ battery: true, brightness: true, bluetooth: true, powerProfiles: true,
        mpris: true, cups: true, jobsOutput: 'Office-17 test-user 1024 Thu 16 Oct\n' });
    const app = env.applet(); app.menu.open(); env.flush();
    env.powerProfilesProxy.properties.ActiveProfile = 'performance';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.deepEqual(panelOrder(app), ['network', 'bluetooth', 'power-mode', 'audio', 'microphone', 'brightness', 'battery', 'printers', 'media']);
    const calls = env.calls.length, writes = env.settingsWrites.length;
    app.preferences.set('shortcut-order', ['power-mode', 'bluetooth', 'network'].map(id => ({ id })));
    assert.deepEqual(panelOrder(app), ['power-mode', 'bluetooth', 'network', 'audio', 'microphone', 'brightness', 'battery', 'printers', 'media']);
    assert.equal(env.calls.length, calls); assert.equal(env.settingsWrites.length, writes);
    env.mediaProxy.properties.PlaybackStatus = 'Paused';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('media'), false);
    env.mediaProxy.properties.PlaybackStatus = 'Playing';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(panelOrder(app).at(-1), 'media');
    app.preferences.set('show-media', false); app.preferences.set('show-printers', false);
    assert.deepEqual(panelOrder(app).slice(-3), ['microphone', 'brightness', 'battery']);
    app.preferences.set('show-printers', true); app.services.printers.jobs = []; app.services.printers.jobCount = 0; app.refreshPanel();
    assert.equal(app.panelIcons.has('printers'), false, 'an empty queue adds no indicator');
    app.preferences.set('panel-mode', 'compact'); assert.deepEqual(panelOrder(app), ['center']);
    app.on_applet_removed_from_panel();
});

test('shared network indicator follows the earliest visible network shortcut without duplication', () => {
    for (const hardware of ['wired', 'wifi', 'both']) {
        const env = environment({ wifi: hardware !== 'wired', bluetooth: true });
        if (hardware === 'wifi') env.devices.splice(0, 1);
        const app = env.applet();
        app.preferences.set('shortcut-order', ['wifi', 'bluetooth', 'network'].map(id => ({ id })));
        assert.deepEqual(panelOrder(app).slice(0, 2), hardware === 'wired' ? ['bluetooth', 'network'] : ['network', 'bluetooth']);
        if (hardware === 'both') {
            app.preferences.set('show-wifi', false);
            assert.deepEqual(panelOrder(app).slice(0, 2), ['bluetooth', 'network']);
            app.preferences.set('show-wifi', true); app.preferences.set('show-network', false);
            assert.deepEqual(panelOrder(app).slice(0, 2), ['network', 'bluetooth']);
        }
        assert.equal(panelOrder(app).filter(id => id === 'network').length, 1);
        app.on_applet_removed_from_panel();
    }
});

test('notification and night-light indicators use their saved shortcut positions', () => {
    const env = environment({ bluetooth: true }); const app = env.applet();
    env.booleans['display-notifications'] = false;
    env.colorProxy.properties.NightLightActive = true; env.booleans['night-light-enabled'] = true;
    app.preferences.set('shortcut-order', ['notifications', 'nightlight', 'bluetooth', 'network'].map(id => ({ id })));
    assert.deepEqual(panelOrder(app).slice(0, 4), ['notifications', 'nightlight', 'bluetooth', 'network']);
    app.on_applet_removed_from_panel();
});

test('battery percentage stays beside its icon and follows brightness when available', () => {
    const env = environment({ battery: true, brightness: true, bluetooth: true, powerProfiles: true }); const app = env.applet();
    const text = app.panelBatteryPercentage;
    const group = () => {
        const i = app.panelBox.children.indexOf(app.panelIcons.get('battery'));
        return app.panelBox.children.slice(i, i + 2);
    };
    assert.equal(panelOrder(app).indexOf('battery'), panelOrder(app).indexOf('brightness') + 1);
    assert.equal(app.option('show-battery-percentage'), true);
    assert.equal(text.text, '42%');
    assert.equal(text.style, 'min-width: 24px;');
    assert.deepEqual(group(), [app.panelIcons.get('battery'), text]);
    const image = app.panelIcons.get('battery');
    env.batteryProxy.properties.Percentage = 43;
    env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.equal(text.text, '43%');
    assert.equal(app.panelIcons.get('battery'), image, 'percentage updates even when the icon does not change');
    env.batteryProxy.properties.Percentage = 100;
    env.batteryProxy.emit('g-properties-changed'); env.flush();
    env.powerProfilesProxy.properties.ActiveProfile = 'performance';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(text.text, '100%');
    assert.equal(text.style, 'min-width: 32px;');
    assert.deepEqual(group(), [app.panelIcons.get('battery'), text], 'other indicators do not displace battery');
    app.preferences.set('show-battery-percentage', false);
    assert.equal(text.get_parent(), null);
    assert.ok(app.panelBox.children.includes(app.panelIcons.get('battery')));
    app.preferences.set('show-battery-percentage', true);
    assert.deepEqual(group(), [app.panelIcons.get('battery'), text]);
    app.preferences.set('panel-mode', 'compact');
    assert.equal(app.panelBox.children.length, 1); assert.equal(text.get_parent(), null);
    app.preferences.set('panel-mode', 'grouped');
    assert.deepEqual(group(), [app.panelIcons.get('battery'), text]);
    app.preferences.set('show-brightness', false);
    assert.equal(app.panelIcons.has('battery'), true, 'battery does not depend on brightness visibility');
    env.batteryProxy.properties.IsPresent = false;
    env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('battery'), false); assert.equal(text.get_parent(), null);
    app.on_applet_removed_from_panel(); assert.equal(text.destroyed, true);
});

test('network panel status remains visible offline with wired, wireless or both interfaces', () => {
    for (const kind of ['wired', 'wifi', 'both']) {
        const env = environment({ wifi: kind !== 'wired' });
        if (kind === 'wifi') env.devices.splice(0, 1);
        for (const device of env.devices) device.state = 30;
        const app = env.applet();
        assert.equal(app.panelIcons.get('network').icon_name, 'network-offline-symbolic', kind);
        assert.equal(app.services.network.summary, 'Disconnected', 'stale primary connection is not a connected status');
        env.client.networking_enabled = false; env.client.wireless_enabled = false;
        env.client.emit('notify'); env.flush();
        assert.equal(app.services.network.connected, false);
        assert.equal(app.panelIcons.get('network').icon_name, 'network-offline-symbolic', kind + ' switched off');
        env.client.networking_enabled = true; env.client.wireless_enabled = true;
        env.devices[0].state = 100; env.client.emit('notify'); env.flush();
        assert.notEqual(app.panelIcons.get('network').icon_name, 'network-offline-symbolic', kind + ' reconnected');
        app.preferences.set('show-network', false); app.preferences.set('show-wifi', false);
        assert.equal(app.panelIcons.has('network'), false);
        app.on_applet_removed_from_panel();
    }
});

test('offline Wi-Fi ignores an old primary access point and absent network hardware has no indicator', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    const wifi = env.devices[1];
    wifi.get_active_access_point = () => ({ strength: 80 });
    env.client.get_primary_connection = () => ({ get_devices: () => [wifi], get_id: () => 'Previous Wi-Fi' });
    for (const device of env.devices) device.state = 30;
    env.client.emit('notify'); env.flush();
    assert.equal(app.services.network.icon, 'network-offline-symbolic');
    assert.equal(app.services.network.summary, 'Disconnected');
    env.devices.splice(0); env.client.emit('device-removed'); env.flush();
    assert.equal(app.panelIcons.has('network'), false);
    app.on_applet_removed_from_panel();
});

test('panel keeps volume before available brightness and hides default power profiles', () => {
    const env = environment({ brightness: true, powerProfiles: true }); const app = env.applet();
    const children = () => app.panelBox.children;
    assert.ok(children().indexOf(app.panelIcons.get('audio')) < children().indexOf(app.panelIcons.get('brightness')));
    assert.equal(app.panelIcons.has('power-mode'), false);
    for (const [profile, visible] of [['performance', true], ['power-saver', true], ['balanced', false], ['unknown', false]]) {
        env.powerProfilesProxy.properties.ActiveProfile = profile;
        env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
        assert.equal(app.panelIcons.has('power-mode'), visible, profile);
        if (visible) {
            assert.equal(app.panelIcons.get('power-mode').icon_name, 'power-profile-' + profile + '-symbolic');
            assert.ok(children().indexOf(app.panelIcons.get('network')) < children().indexOf(app.panelIcons.get('power-mode')));
        }
    }
    env.powerProfilesProxy.properties.ActiveProfile = 'performance';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    app.preferences.set('show-power-mode', false); app.preferences.set('show-brightness', false);
    assert.equal(app.panelIcons.has('power-mode'), false);
    assert.equal(app.panelIcons.has('brightness'), false);
    assert.equal(app.services.powerMode.active, 'performance', 'hiding does not change the profile');
    assert.equal(app.services.power.brightnessAvailable, true);
    app.on_applet_removed_from_panel();
});

test('detected external brightness uses one panel icon and night light follows active state', () => {
    const env = environment({ defer: true, ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: Test monitor\n' });
    const app = env.applet();
    assert.equal(app.panelIcons.has('brightness'), false, 'no icon for unconfirmed hardware');
    app.menu.open(); env.flush();
    assert.equal(app.panelBox.children.filter(actor => actor === app.panelIcons.get('brightness')).length, 1);
    assert.ok(app.panelBox.children.indexOf(app.panelIcons.get('audio')) < app.panelBox.children.indexOf(app.panelIcons.get('brightness')));
    assert.equal(app.panelIcons.has('nightlight'), false);
    env.booleans['night-light-enabled'] = true;
    env.colorProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('nightlight'), false, 'scheduled night light does not add an icon');
    env.colorProxy.properties.NightLightActive = true;
    env.colorProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('nightlight'), true);
    env.colorProxy.properties.DisabledUntilTomorrow = true;
    env.colorProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('nightlight'), false);
    app.preferences.set('show-displays', false);
    assert.equal(app.panelIcons.has('brightness'), false);
    assert.equal(app.services.ddc.displays.length, 1, 'hiding does not change the monitor');
    app.preferences.set('panel-mode', 'compact');
    assert.equal(app.panelBox.children.length, 1);
    app.on_applet_removed_from_panel();
});

test('media title wraps at words or characters, clamps to two font lines and stays still', () => {
    const env = environment({ mpris: true }); const app = env.applet();
    const text = 'Long media title '.repeat(8).trim();
    env.mediaProxy.properties.Metadata['xesam:title'] = text;
    env.mediaProxy.emit('g-properties-changed'); app.menu.open(); env.flush();
    const view = app.view, title = view.mediaTitle;
    const pango = env.context.imports.gi.Pango;
    assert.equal(title.text, text);
    assert.equal(title.clutter_text.line_wrap, true);
    assert.equal(title.clutter_text.single_line_mode, false);
    assert.equal(title.clutter_text.line_wrap_mode, pango.WrapMode.WORD_CHAR);
    assert.equal(title.clutter_text.ellipsize, pango.EllipsizeMode.END);
    assert.match(title.style, /height: 36px;/);
    assert.equal(view.home.children.indexOf(view.mediaRow) + 1, view.home.children.indexOf(view.levelsPanel));
    for (const action of [() => env.advance(10000), () => view.show('output'), () => view.show('home'),
        () => { app.menu.close(); app.menu.open(); env.flush(); }]) {
        action(); assert.equal(title.text, text); assert.equal(title.translation_x || 0, 0);
    }
    env.mediaProxy.properties.Metadata['xesam:title'] = 'Short';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.match(title.style, /height: 18px;/);
    app.on_applet_removed_from_panel();
});

test('optional printer separators disappear while session actions and remaining tools stay available', () => {
    const env = environment({ cups: true }); const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    assert.equal(v.printersRow.visible, true);
    assert.equal(v.drivesDivider.visible, true); assert.equal(v.footerDivider.visible, true);
    app.preferences.set('show-printers', false);
    assert.equal(v.secondaryBox.visible, false);
    assert.equal(v.drivesDivider.visible, false); assert.equal(v.footerDivider.visible, false);
    assert.equal(v.footer.visible, true);
    v.show('output'); assert.equal(v.footerGroup.visible, false);
    v.show('home'); assert.equal(v.footerGroup.visible, true); assert.equal(v.footerDivider.visible, false);
    env.monitor.volumes = [{ get_drive: () => ({ is_removable: () => true }), get_mount: () => null,
        get_identifier: () => '/dev/test', get_name: () => 'USB', can_mount: () => true }];
    env.monitor.emit('volume-added'); env.flush();
    assert.equal(v.drivesRow.visible, true);
    assert.equal(v.secondaryBox.visible, true);
    assert.equal(v.drivesDivider.visible, true); assert.equal(v.footerDivider.visible, true);
    app.preferences.set('show-drives', false);
    assert.equal(v.secondaryBox.visible, false);
    assert.equal(v.drivesDivider.visible, false); assert.equal(v.footerDivider.visible, false);
    app.preferences.set('show-printers', true);
    assert.equal(v.printersRow.visible, true); assert.equal(v.footerDivider.visible, true);
    app.on_applet_removed_from_panel();
});

test('level controls restore the actual value after a rejected user change', () => {
    const { CC } = environment();
    const writes = [];
    const level = new CC.LevelControl('Volume', value => writes.push(value), null, null, { passEvents: false });
    level.update(0.5, 'audio-volume-high-symbolic', 'Speakers');
    assert.equal(level.mute.accessible_name, 'Volume', 'a passive icon does not announce a mute action');
    level.slider.setValue(0.8);
    level.slider.emit('value-changed', 0.8);
    level.update(0.5, 'audio-volume-high-symbolic', 'Speakers');
    assert.deepEqual(writes, [0.8]);
    assert.equal(level.slider.value, 0.5);
    assert.equal(level.valueLabel.text, '50%');
    level.slider._dragging = true;
    level.slider.setValue(0.7);
    level.update(0.4, 'audio-volume-high-symbolic', 'Speakers');
    assert.equal(level.slider.value, 0.7, 'daemon updates do not move the handle during a drag');
    level.slider._dragging = false;
    level.update(0.4, 'audio-volume-high-symbolic', 'Speakers');
    assert.equal(level.slider.value, 0.4);
    level.actor.destroy();
});

test('theme mode reads the native slider color after a custom override', () => {
    const env = environment();
    const app = env.applet(); app.preferences.set('tile-icon-style', 'circle'); app.menu.open(); env.flush();
    const actor = app.view.output.slider.actor;
    const native = { red: 53, green: 168, blue: 84, alpha: 255 };
    actor.get_theme_node = () => ({ lookup_color() {
        const inline = /-slider-active-background-color: rgba\((\d+),(\d+),(\d+),1\)/.exec(actor.style || '');
        return [true, inline ? { red: Number(inline[1]), green: Number(inline[2]), blue: Number(inline[3]), alpha: 255 } : native];
    } });
    app.preferences.set('accent-color', 'rgb(200,30,30)');
    app.preferences.set('accent-source', 'custom');
    assert.match(actor.style, /rgba\(200,30,30,1\)/);
    app.preferences.set('accent-source', 'theme');
    assert.doesNotMatch(actor.style, /-slider-active-(?:background|border)-color:/, 'the actual theme owns the slider color again');
    assert.match(app.view.tiles.get('network').badge.style, /rgba\(53,168,84,1\)/);
    app.on_applet_removed_from_panel();
});

test('bright saturated accents use dark glyphs while dark accents use white', () => {
    const { CC } = environment();
    assert.equal(CC.accentFrom(0, 170, 255).foreground, 'rgba(0,0,0,0.87)');
    assert.equal(CC.accentFrom(20, 30, 80).foreground, 'rgba(255,255,255,1)');
});

test('hiding Volume also closes its output picker and transfers keyboard focus', () => {
    const env = environment({ audioPorts: 3 });
    const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    view.output.selector.emit('clicked');
    view.outputPicker.actor.children[1].grab_key_focus();
    app.preferences.set('show-audio', false);
    assert.equal(view.output.actor.visible, false);
    assert.equal(view.outputPicker.actor.visible, false);
    assert.equal(view.outputPicker.actor.children.length, 0);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
    app.preferences.set('show-audio', true);
    assert.equal(view.outputPicker.actor.visible, false, 'enabling Volume does not reopen the old selection');
    view.output.selector.emit('clicked');
    const choice = view.outputPicker.actor.children[1]; choice.grab_key_focus(); choice.emit('clicked');
    assert.equal(env.context.global.stage.get_key_focus(), view.focusRest);
    assert.equal(app.menu.isOpen, true);
    app.on_applet_removed_from_panel();
});

test('grid updates preserve focus on a surviving tile before actor reparenting', () => {
    const env = environment({ bluetooth: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const focused = app.view.tiles.get('network').main;
    focused.grab_key_focus();
    const remove = env.Actor.prototype.remove_actor;
    env.Actor.prototype.remove_actor = function(child) {
        if (child.contains(env.context.global.stage.get_key_focus())) app.menu.close();
        remove.call(this, child);
    };
    app.preferences.set('show-bluetooth', false);
    assert.equal(app.menu.isOpen, true, 'the native menu focus guard never sees a detached focused actor');
    assert.equal(env.context.global.stage.get_key_focus(), focused);
    env.Actor.prototype.remove_actor = remove;
    app.on_applet_removed_from_panel();
});

test('list updates keep focus inside a live actor when a focused row changes roles or disappears', () => {
    const env = environment();
    const list = new env.CC.KeyedList();
    const entry = { key: 'device', name: 'Device', detail: '', icon: 'bluetooth-symbolic', rowAction: true, actionLabel: 'Connect' };
    list.update([entry]);
    list.actor.children[0].grab_key_focus();
    list.update([{ ...entry, rowAction: false, actionLabel: 'Disconnect' }]);
    assert.equal(env.context.global.stage.get_key_focus(), list.items.get('device').actionButton, 'the same device, now via its action button');
    // Explicit action buttons are children of the passive information row.
    list.actor.children[0].children[2].grab_key_focus();
    list.update([]);
    assert.equal(env.context.global.stage.get_key_focus(), list.actor, 'an empty list keeps focus parked');
    list.actor.destroy();
});

test('media buttons reflect MPRIS capabilities and missing capabilities are disabled', () => {
    const env = environment({ mpris: true });
    const app = env.applet(); app.menu.open(); env.flush();
    env.mediaProxy.properties.CanGoPrevious = false;
    delete env.mediaProxy.properties.CanGoNext;
    env.mediaProxy.properties.CanPause = false;
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaPrev.reactive, false);
    assert.equal(app.view.mediaNext.can_focus, false);
    assert.equal(app.view.mediaToggle.reactive, false);
    env.mediaProxy.properties.CanPause = true;
    env.mediaProxy.properties.CanPlay = false;
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaToggle.reactive, true, 'a playing player can be paused');
    env.mediaProxy.properties.PlaybackStatus = 'Paused';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaToggle.reactive, false, 'a paused player requires CanPlay');
    app.on_applet_removed_from_panel();
});

test('media artwork uses only supported metadata URLs and does not truncate them', () => {
    const env = environment({ mpris: true }); const app = env.applet();
    const metadata = env.mediaProxy.properties.Metadata;
    for (const invalid of [null, {}, 42, 'javascript:alert(1)', 'file://remote/cover.png', 'https://example.com/\nimage', 'https://example.com/' + 'a'.repeat(8192)]) {
        metadata['mpris:artUrl'] = invalid;
        env.mediaProxy.emit('g-properties-changed'); env.flush();
        assert.equal(app.services.media.artUrl, '');
    }
    const uri = 'https://example.com/' + 'cover'.repeat(100) + '.jpg';
    metadata['mpris:artUrl'] = { deep_unpack: () => uri };
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.services.media.artUrl, uri);
    app.on_applet_removed_from_panel();
});

test('artwork reserves stable space with a themed placeholder and rejects old loads', () => {
    const env = environment({ mpris: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    const metadata = env.mediaProxy.properties.Metadata;
    const change = uri => { metadata['mpris:artUrl'] = uri; env.mediaProxy.emit('g-properties-changed'); env.flush(); };
    change('file:///tmp/cover-a.png');
    const first = env.artLoads[0].texture;
    assert.equal(view.mediaArt.visible, true, 'pending artwork keeps the player layout stable');
    assert.equal(view.mediaArt.children[0].icon_name, 'audio-x-generic-symbolic');
    change('https://example.com/cover-b.jpg');
    assert.equal(first.destroyed, true);
    first.opacity = 255; first.emit('notify::opacity');
    assert.equal(view.mediaArt.visible, true);
    assert.equal(view.mediaArt.children[0].icon_name, 'audio-x-generic-symbolic');
    const loaded = env.artLoads[1];
    assert.equal(loaded.width, 88); assert.equal(loaded.height, -1);
    loaded.texture.width = 64; loaded.texture.height = 128;
    loaded.texture.opacity = 255; loaded.texture.emit('notify::opacity');
    assert.equal(view.mediaArt.visible, true);
    assert.equal(loaded.texture.width, 32); assert.equal(loaded.texture.height, 64, 'portrait art keeps its ratio');
    assert.equal(view.mediaBody.children[0], view.mediaArt);
    // A portrait cover leaves the box square (64px + 12px spacing), not 88px wide.
    assert.equal(view.mediaArt.width, 64);
    assert.match(view.mediaTitle.style, new RegExp('max-width: ' + (view.inner - 112) + 'px;'));
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(env.artLoads.length, 2, 'unrelated refreshes do not reload the cover');
    change('');
    assert.equal(view.mediaArt.visible, false);
    assert.equal(loaded.texture.destroyed, true);
    assert.match(view.mediaTitle.style, new RegExp('max-width: ' + (view.inner - 36) + 'px;'));
    app.on_applet_removed_from_panel();
});

test('closing the player hides it without transport calls until playback resumes', () => {
    const env = environment({ mpris: true }); const app = env.applet(); app.menu.open(); env.flush();
    const calls = env.calls.length, writes = env.settingsWrites.length;
    app.view.mediaClose.grab_key_focus(); app.view.mediaClose.emit('clicked'); env.flush();
    assert.equal(app.view.mediaRow.visible, false);
    assert.equal(app.services.media.playing, true);
    assert.equal(env.calls.length, calls); assert.equal(env.settingsWrites.length, writes);
    assert.equal(app.view.mediaRow.contains(env.context.global.stage.get_key_focus()), false);
    app.menu.close(); app.menu.open(); env.flush();
    assert.equal(app.view.mediaRow.visible, false, 'reopening alone does not undo dismissal');
    env.mediaProxy.properties.PlaybackStatus = 'Paused';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, false);
    env.mediaProxy.properties.PlaybackStatus = 'Playing';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, true);
    app.on_applet_removed_from_panel();
});

test('artwork preserves its proportions in the default layout and the optional square frame', () => {
    const env = environment({ mpris: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, style = view.root.style;
    for (const square of [false, true]) {
        app.preferences.set('square-media-artwork', square);
        for (const [width, height] of [[20000, 10000], [10000, 20000], [10000, 10000], [24, 16], [16, 24], [16, 16]]) {
            env.mediaProxy.properties.Metadata['mpris:artUrl'] = 'file:///tmp/cover-' + width + '-' + height + '.png';
            env.mediaProxy.emit('g-properties-changed'); env.flush();
            const texture = env.artLoads.at(-1).texture;
            texture.width = width; texture.height = height; texture.opacity = 255;
            texture.emit('notify::opacity');
            assert.ok(texture.width <= (square ? 56 : 88) && texture.height <= (square ? 56 : 64));
            assert.ok(Math.abs(texture.width / texture.height - width / height) < 1e-6);
            assert.ok(texture.width <= width && texture.height <= height, 'the native preferred dimensions are not enlarged');
            // The box follows the cover's shape: square covers sit on the inner line.
            assert.equal(view.mediaArt.width, square ? 64 : Math.max(64, Math.min(88, Math.round(texture.width))));
            assert.equal(view.mediaArt.height, 64);
            assert.equal(view.mediaArt.style_class, square ? 'cc-media-art-square' : '');
            assert.equal(view.root.style, style, 'large artwork cannot resize the popup');
        }
    }
    app.on_applet_removed_from_panel();
});

test('square artwork is opt-in and changing it reapplies the same cover without transport commands', () => {
    const env = environment({ mpris: true }); const app = env.applet();
    const view = app.view;
    assert.equal(app.option('square-media-artwork'), false);
    env.mediaProxy.properties.Metadata['mpris:artUrl'] = 'file:///tmp/same-cover.png';
    env.mediaProxy.emit('g-properties-changed'); app.menu.open(); env.flush();
    const load = () => {
        const texture = env.artLoads.at(-1).texture;
        texture.width = 200; texture.height = 100; texture.opacity = 255;
        texture.emit('notify::opacity'); return texture;
    };
    const original = load();
    assert.equal(original.width, 88); assert.equal(original.height, 44);
    assert.equal(view.mediaArt.style_class, '');
    const key = app.services.media.trackKey;
    app.preferences.set('square-media-artwork', true); env.flush();
    const framed = load();
    assert.equal(original.destroyed, true);
    assert.ok(Math.abs(framed.width - 56) < 1e-6); assert.ok(Math.abs(framed.height - 28) < 1e-6);
    assert.equal(view.mediaArt.width, 64); assert.equal(view.mediaArt.style_class, 'cc-media-art-square');
    app.preferences.set('square-media-artwork', false); env.flush();
    framed.emit('notify::opacity');
    assert.equal(view.mediaArt.children[0].icon_name, 'audio-x-generic-symbolic', 'old load cannot replace the pending cover');
    const restored = load();
    assert.equal(framed.destroyed, true);
    assert.equal(restored.width, 88); assert.equal(restored.height, 44);
    assert.equal(view.mediaArt.width, 88); assert.equal(view.mediaArt.style_class, '');
    app.preferences.set('square-media-artwork', false); env.flush();
    assert.equal(env.artLoads.length, 3, 'unchanged option and URL do not reload the artwork');
    assert.deepEqual(env.artLoads.map(load => [load.width, load.height]), [[88, -1], [88, -1], [88, -1]],
        'mode changes use compatible dimensions when Cinnamon shares pending image loads');
    assert.equal(app.services.media.trackKey, key);
    assert.equal(env.calls.some(c => ['SetPosition','Next','Previous','PlayPause','Play','Pause'].includes(c.method)), false);
    app.on_applet_removed_from_panel();
});

test('close uses glyph-only feedback without displacing the artwork and preserves narrow-layout access', () => {
    const env = environment({ mpris: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    assert.ok(view.mediaRow.contains(view.mediaClose));
    assert.equal(view.mediaBody.contains(view.mediaClose), false, 'close reserves no content column');
    const glyph = view.mediaClose.children[0];
    assert.equal(glyph.opacity, env.CC.DIM_OPACITY);
    view.mediaClose.hover = true; view.mediaClose.emit('notify::hover');
    assert.equal(glyph.opacity, 255);
    view.mediaClose.hover = false; view.mediaClose.emit('notify::hover');
    assert.equal(glyph.opacity, env.CC.DIM_OPACITY);
    assert.equal(view.mediaClose.style, 'background-color: transparent;');
    const layout = env.context.imports.ui.main.layoutManager;
    layout.primaryMonitor.width = 300;
    view.fit(); view.refresh();
    assert.equal(view.mediaBody.vertical, true);
    assert.equal(view.mediaBody.children[0], view.mediaArt);
    assert.equal(view.mediaBody.contains(view.mediaToggle), false);
    assert.ok(view.mediaRow.contains(view.mediaToggle));
    assert.equal(view.mediaClose.track_hover, true);
    app.on_applet_removed_from_panel();
});

test('a new track restores the dismissed player only when playing, even with the same title', () => {
    const env = environment({ mpris: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.mediaProxy.properties.Metadata['mpris:trackid'] = '/track/one';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    app.view.mediaClose.emit('clicked'); env.flush();
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, false, 'unrelated property updates leave it dismissed');
    env.mediaProxy.properties.PlaybackStatus = 'Paused';
    env.mediaProxy.properties.Metadata['mpris:trackid'] = '/track/two';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, false);
    env.mediaProxy.properties.PlaybackStatus = 'Playing';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, true);
    app.view.mediaClose.emit('clicked'); env.flush();
    env.mediaProxy.properties.Metadata['mpris:trackid'] = '/track/three';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.mediaRow.visible, true, 'playing a new track in a playlist restores the card');
    app.on_applet_removed_from_panel();
});

test('VPN and power mode expose split toggles with detail pickers', () => {
    const env = environment({ powerProfiles: true });
    const app = env.applet();
    assert.ok(app.view.tiles.get('vpn').arrow);
    assert.ok(app.view.tiles.get('power-mode').arrow);
    app.on_applet_removed_from_panel();
});

test('monitor sliders created after applying a custom accent keep that accent', () => {
    const env = environment({ ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: Test Display\n' });
    const app = env.applet(); app.menu.open(); env.flush();
    app.preferences.set('accent-color', 'rgb(200,30,30)'); app.preferences.set('accent-source', 'custom');
    app.view.show('displays');
    const level = app.view.monitorLevels.get(7);
    assert.ok(level);
    assert.match(level.slider.actor.style, /rgba\(200,30,30,1\)/);
    app.services.ddc.displays[0].name = 'Updated monitor'; app.view.refresh();
    assert.equal(level.headerTitle.text, 'Updated monitor');
    app.on_applet_removed_from_panel();
});

test('startup failure releases services that were already constructed', () => {
    const env = environment({ defer: true });
    const Audio = env.CC.AudioService;
    let audio;
    env.CC.AudioService = class extends Audio { constructor() { super(); audio = this; } };
    env.CC.PowerService = class { constructor() { throw new Error('Startup failure'); } };
    assert.throws(() => env.applet(), /Startup failure/);
    assert.ok(audio);
    assert.equal(audio.scope.alive, false);
    assert.equal(audio.control, null);
    env.flush();
    assert.equal(env.timers.size, 0);
});

test('HiDPI scale adjusts VerticalSlider and mediaArt dimensions and bindKey preserves previous shortcut on failure', () => {
    const env = environment({ mpris: true });
    env.context.global.ui_scale = 2;
    const app = env.applet(); app.menu.open(); env.flush();
    env.mediaProxy.properties.Metadata['mpris:artUrl'] = 'file:///tmp/cover-hidpi.png';
    env.mediaProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.output.slider.actor.width, 84);
    assert.equal(app.view.output.slider.actor.height, 256);
    assert.equal(app.view.mediaArt.width, 128, 'square until the cover loads');
    assert.equal(app.view.mediaArt.height, 128);
    assert.equal(env.artLoads.at(-1).width, 176);
    const texture = env.artLoads.at(-1).texture;
    texture.width = 400; texture.height = 225; texture.opacity = 255; texture.emit('notify::opacity');
    assert.equal(app.view.mediaArt.width, 176, 'wide cover: the full 88px box, scaled');
    const manager = env.context.imports.ui.main.keybindingManager, add = manager.addHotKey;
    app.on_applet_added_to_panel();
    app.preferences.set('key-open', '<Super>k');
    assert.ok(env.hotkeys.has('control-center@cinnamon-dev-toggle-' + app.instance));
    manager.addHotKey = (id, key, fn) => key === '<Super>bad' ? false : add(id, key, fn);
    app.preferences.set('key-open', '<Super>bad');
    assert.equal(env.hotkeys.get('control-center@cinnamon-dev-toggle-' + app.instance).value, '<Super>k');
    assert.ok(env.notifications.some(n => /shortcut/i.test(n[1])));
    app.on_applet_removed_from_panel();
});
