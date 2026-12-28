'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment, root } = require('../harness.cjs');

test('compiled module exposes Cinnamon main with no Node dependencies', () => {
    const env = environment();
    assert.equal(typeof env.context.main, 'function');
    const js = fs.readFileSync(path.join(root, 'build/applet.js'), 'utf8');
    assert.doesNotMatch(js, /\brequire\s*\(|\bmodule\.exports|process\.env/);
});
test('numeric safety and volume icon boundaries', () => {
    const { CC } = environment();
    assert.equal(CC.clamp(NaN), 0); assert.equal(CC.clamp(-1), 0); assert.equal(CC.clamp(3), 1);
    assert.equal(CC.volumeIcon(0.9, true), 'audio-volume-muted-symbolic');
    assert.equal(CC.volumeIcon(0.2, false), 'audio-volume-low-symbolic');
    assert.equal(CC.percent(0.667), '67%');
});
test('panel modes preserve stable relevant indicators and provide fallback', () => {
    const { CC } = environment();
    assert.equal(CC.selectIndicators('grouped', [])[0].id, 'center');
    assert.equal(CC.selectIndicators('compact', [{ id: 'audio' }])[0].id, 'center');
    assert.equal(CC.selectIndicators('grouped', [{ id: 'audio' }, { id: 'audio' }]).length, 1);
});
test('deduplication does not hide an active access point behind a stronger one', () => {
    const { CC } = environment();
    const rows = [{ key: 'ssid-security', name: 'Test', active: false }, { key: 'ssid-security', name: 'Test', active: true },
        { key: 'same-ssid-other-security', name: 'Test', active: false }];
    const result = CC.deduplicateNetworks(rows);
    assert.equal(result.length, 2); assert.equal(result[0].active, true);
});
test('device names remain plain text and control characters are removed', () => {
    const { CC } = environment();
    assert.equal(CC.cleanLabel('abc\n<test>\u0000'), 'abc <test> ');
    assert.equal(CC.cleanLabel('x'.repeat(500)).length, 160);
});
test('signal cleanup never calls NM.Device.disconnect network method', () => {
    const env = environment(); const scope = new env.CC.Scope(); const device = env.devices[0];
    scope.connect(device, 'notify', () => {}); assert.equal(device.signals.size, 1);
    scope.destroy(); assert.equal(device.signals.size, 0); assert.equal(env.calls.length, 0);
    scope.destroy();
});
test('desktop initialisation causes no global settings or network writes', () => {
    const env = environment(); const app = env.applet();
    assert.deepEqual(env.settingsWrites, []);
    assert.ok(env.calls.every(call => ['GetPercentage', 'GetMaxBrightness', 'GetBrightness', 'EnumerateDevices', 'EnumerateKbdBacklights', 'ListNames', 'ListActivatableNames'].includes(call.method)));
    assert.ok(!env.calls.some(call => ['Enable', 'SetBluetoothStatus', 'SetPercentage'].includes(call.method))); 
    assert.equal(env.timers.size, 0, 'no continuous polling loop');
    assert.deepEqual([...app.panelIcons.keys()], ['network', 'audio', 'microphone']);
    assert.equal(env.hotkeys.size, 0, 'no shortcut conflict by default');
    app.on_applet_removed_from_panel(); env.flush();
});
test('hybrid home hides absent backlight, battery and Bluetooth hardware', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.brightness.actor.visible, false);
    assert.equal(app.view.battery.visible, false);
    assert.equal(app.view.batteryBox.visible, false, 'no empty battery badge on desktops');
    assert.ok(!app.view.layoutKey.includes('bluetooth'));
    assert.equal(app.view.title.text, '');
    app.on_applet_removed_from_panel(); env.flush();
});
test('runtime preferences switch grouped indicators to one icon', () => {
    const env = environment(); const app = env.applet(); app.on_applet_added_to_panel();
    app.preferences.set('panel-mode', 'compact');
    assert.deepEqual([...app.panelIcons.keys()], ['center']);
    app.preferences.set('key-open', '<Super>q'); assert.equal(env.hotkeys.size, 1);
    app.on_applet_removed_from_panel(); assert.equal(env.hotkeys.size, 0);
});
test('Bluetooth indicator follows radio power and distinguishes a connected device', () => {
    const env = environment({ bluetooth: true }); const app = env.applet();
    assert.equal(app.panelIcons.get('bluetooth').icon_name, 'bluetooth-symbolic');
    env.btDevice.properties.Connected = true;
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    assert.equal(app.panelIcons.get('bluetooth').icon_name, 'bluetooth-active-symbolic');
    env.adapter.properties.Powered = false;
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    assert.equal(app.panelIcons.has('bluetooth'), false, 'off radios stay hidden even with stale device state');
    app.on_applet_removed_from_panel(); env.flush();
});
test('microphone level never implicitly unmutes it', () => {
    const env = environment(); const app = env.applet();
    app.services.audio.toggleMute(true); env.flush();
    assert.equal(env.source.is_muted, true);
    app.services.audio.setVolume(0.8, true); env.flush();
    assert.equal(env.source.is_muted, true);
    assert.equal(env.source.volume, Math.round(0.8 * 65536));
    app.on_applet_removed_from_panel();
});
test('native output device selection delegates to Cvc.change_output', () => {
    const env = environment(); const app = env.applet();
    app.services.audio.select(1);
    assert.equal(app.services.audio.control.selectedOutput.description, 'Test speakers');
    app.on_applet_removed_from_panel();
});
test('native session calls retain normal confirmation and correct lock signature', () => {
    const env = environment(); const service = new env.CC.DesktopService(); env.flush();
    service.lock(); env.flush(); service.logout(); env.flush(); service.powerDialog(); env.flush();
    const lock = env.calls.find(call => call.method === 'Lock');
    assert.equal(lock.params.signature, '(s)'); assert.equal(lock.params.value[0], '');
    const logout = env.calls.find(call => call.method === 'Logout');
    assert.equal(logout.params.signature, '(u)'); assert.equal(logout.params.value[0], 0);
    assert.ok(env.calls.some(call => call.method === 'Shutdown'));
    assert.ok(env.calls.every(call => !['Reboot', 'PowerOff', 'Suspend'].includes(call.method)));
    service.destroy();
});
test('notebook capabilities appear when the services report them', () => {
    const env = environment({ battery: true, brightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.brightness.actor.visible, true); assert.equal(app.view.battery.visible, true);
    const control = app.view.brightness;
    assert.equal(control.headerIcon.icon_name, 'display-brightness-symbolic');
    assert.equal(control.headerIcon.icon_size, 16);
    assert.ok(control.actor.classes.has('cc-level-vertical'));
    assert.match(control.headerTitle.style, /font-size: 1em;/);
    assert.equal(control.selector.reactive, false, 'native brightness has a passive screen caption');
    assert.equal(control.mute.can_focus, false, 'brightness icon does not pretend to toggle the backlight');
    assert.equal(control.sliderRow.visible, true, 'native brightness is always available inline');
    assert.equal(app.view.brightness.selector.reactive, false, 'no DDC controls required for native backlight');
    assert.equal(app.view.battery.style.includes('padding: 0;'), true);
    control.slider.emit('value-changed', 0.72); env.flush();
    assert.equal(env.calls.find(call => call.method === 'SetPercentage').params.value[0], 72);
    assert.equal(env.subprocessCalls.some(call => call.argv?.includes('ddcutil')), false);
    assert.ok(app.panelIcons.has('battery'));
    app.services.power.setBrightness(0); env.flush();
    assert.equal(env.calls.filter(call => call.method === 'SetPercentage').at(-1).params.value[0], 1);
    app.on_applet_removed_from_panel(); env.flush();
});
test('removal cancels timers, late async initialisation and native subscriptions', () => {
    const env = environment({ defer: true }); const app = env.applet();
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(env.timers.size, 0);
    assert.equal(env.sink.signals.size, 0); assert.equal(env.source.signals.size, 0);
    assert.equal(env.client.signals.size, 0); assert.equal(env.manager.signals.size, 0);
    assert.ok(app.view.root.destroyed);
    app.on_applet_removed_from_panel();
});
test('removing a fully initialised applet also closes Cvc', () => {
    const env = environment({ bluetooth: true }); const app = env.applet();
    const control = app.services.audio.control;
    app.menu.open(); env.flush(); app.on_applet_removed_from_panel(); env.flush();
    assert.equal(control.closed, true); assert.equal(env.client.signals.size, 0);
    assert.equal(env.manager.signals.size, 0); assert.equal(env.sink.signals.size, 0);
    assert.equal(env.calls.filter(call => call.method === 'device.disconnect_async').length, 0);
});
test('theme keeps control of accent and icons while neutral cards remain visible', () => {
    const css = fs.readFileSync(path.join(root, 'package/stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.match(css, /\.cc-tile-shell\s*\{[^}]*background-color:\s*rgba\(127,\s*127,\s*127,\s*0\.10\)/s);
    assert.match(css, /\.cc-tile-shell[^}]*border-radius:/s);
    // One documented exception: Shut Down's soft danger red on hover/focus/active only.
    const danger = /\.cc-session-button\.cc-session-power:[a-z]+ \.cc-session-icon[^{]*\{[^}]*\}/g;
    const dangerRules = css.match(danger) || [];
    assert.equal(dangerRules.length, 2, 'hover+focus and active rules');
    for (const rule of dangerRules) assert.match(rule, /^[^{]*:(?:hover|focus|active)/, 'never at rest');
    assert.doesNotMatch(css.replace(danger, ''), /#[0-9a-f]{3,8}\b|font-family|gradient|\b(?:rgb|rgba)\(\s*(?!127,\s*127,\s*127)/i);
    assert.match(css, /cc-session-power:hover \.cc-session-icon,\s*\.cc-session-button\.cc-session-power:focus/);
    const { CC } = environment();
    const tile = new CC.Tile(() => {}, () => {});
    tile.update({ title: 'Bluetooth', subtitle: 'On', icon: 'bluetooth-active-symbolic', active: true, enabled: true });
    assert.ok(tile.actor.style_class.includes('cc-tile-shell'));
    assert.ok(!tile.actor.style_class.includes('popup-menu-item')); 
    assert.ok(tile.actor.pseudo.has('active'));
    tile.update({ title: 'Bluetooth', subtitle: 'Off', icon: 'bluetooth-active-symbolic', active: false, enabled: true });
    assert.ok(!tile.actor.pseudo.has('active'));
});
test('Cvc.open returning void is normal, not an error banner', () => {
    const env = environment(); const app = env.applet();
    assert.equal(app.services.audio.ready, true);
    assert.equal(app.services.audio.error, '');
    assert.equal(app.view.errorBox.visible, false);
    assert.ok(app.services.audio.hasOutput);
    app.on_applet_removed_from_panel();
});
test('network device names and details retain explicit readable width', () => {
    const env = environment({wifi: true}); const app = env.applet();
    app.menu.open(); app.view.show('network'); env.flush();
    assert.ok(app.view.wiredList.actor.get_children().length >= 1);
    const row = app.view.wiredList.actor.get_children()[0];
    const textCol = row.children[1];
    assert.ok(/width: \d+px/.test(row.style), 'network row has explicit width');
    assert.ok(/width: \d+px/.test(textCol.style), 'ellipsized text column has explicit width');
    assert.ok(textCol.children[0].text.includes('Ethernet'));
    assert.equal(row.pseudo.has('active'), true, 'connected Ethernet uses themed active state');
    app.on_applet_removed_from_panel();
});

test('preferences launcher uses the Cinnamon instance flag and no shell', () => {
    const env = environment(); const app = env.applet(); app.configureApplet();
    assert.deepEqual(env.launched.at(-1), ['xlet-settings', 'applet', 'control-center@cinnamon-dev', '-i', '1']);
    app.on_applet_removed_from_panel(); env.flush();
});

test('Ethernet chevron opens only wired details without changing networking or Wi-Fi', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    app.menu.open(); env.flush();
    const tile = app.view.tiles.get('network');
    assert.ok(tile.arrow);
    const before = env.calls.length;
    tile.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'network');
    assert.equal(app.view.title.text, 'Ethernet');
    assert.equal(env.calls.length, before, 'opening Ethernet does not scan or change networking');
    assert.ok(app.view.wiredList.actor.get_children().length);
    assert.equal(app.view.wifiToggle.visible, false);
    assert.equal(app.view.wifiList.actor.visible, false);
    assert.equal(app.view.networkPowerSwitch.actor.visible, false);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, true);
    app.on_applet_removed_from_panel();
});

test('Bluetooth quick toggle uses Blueman session D-Bus, details remain accessible', () => {
    const env = environment({ bluetooth: true }); const app = env.applet();
    app.menu.open(); env.flush();
    const bt = app.view.tiles.get('bluetooth');
    assert.ok(bt.arrow);
    bt.arrow.emit('clicked');
    assert.equal(app.view.current, 'bluetooth');
    assert.equal(app.view.bluetoothSwitch.switchControl.state, true);
    const before = env.calls.filter(c => c.method === 'blueman.SetBluetoothStatus').length;
    bt.main.emit('clicked'); env.flush();
    assert.equal(env.calls.filter(c => c.method === 'blueman.SetBluetoothStatus').length, before + 1);
    assert.equal(env.bluemanProxy.state, false);
    assert.equal(app.view.bluetoothSwitch.switchControl.state, false);
    assert.ok(!env.calls.some(c => c.method === 'Set' && c.params.value[0] === 'org.bluez.Adapter1'));
    assert.equal(app.view.current, 'bluetooth', 'quick action does not navigate');
    app.view.detailActions.children.at(-1).emit('clicked');
    assert.ok(env.launched.some(argv => argv[0] === 'blueman-manager'));
    app.on_applet_removed_from_panel();
});

test('a single shared width budget bounds tiles/header/footer and narrow viewport uses one column', () => {
    const env = environment({ bluetooth: true, brightness:true }); const app = env.applet();
    app.menu.open(); env.flush();
    const ui = app.view;
    assert.ok(ui.grid.children.length >= 4);
    assert.equal(ui.grid.style, 'width: ' + ui.inner + 'px;');
    // The header's padding (glyphs on the cards' inner line) is part of the same budget.
    const headerWidth = Number(/width: (\d+)px/.exec(ui.header.style)?.[1]);
    assert.ok(headerWidth < ui.inner && ui.inner - headerWidth <= 16, ui.header.style);
    assert.equal(ui.footer.style, 'width: ' + ui.inner + 'px;');
    const getWidth = actor => Number(/width: (\d+)px/.exec(actor.style)?.[1]);
    assert.ok(ui.grid.children.every(item => getWidth(item) <= ui.inner / 2), 'two-column card fits allocated cell');
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 280;
    ui.fit(); ui.refresh();
    assert.equal(ui.columns, 1);
    assert.ok(ui.grid.children.every(item => item.layoutCell.col === 0));
    assert.ok(ui.grid.children.every(item => getWidth(item) <= ui.inner));
    assert.ok(ui.output.actor.width <= ui.inner, "volume card including padding fits the page");
    assert.ok(ui.brightness.actor.width <= ui.inner, "brightness card including padding fits the page");
    assert.ok(getWidth(ui.wiredList.actor) <= ui.inner, "network list never exceeds narrow viewport width");
    app.on_applet_removed_from_panel();
});


test('Back from every internal page keeps popup open and returns to home', () => {
    const env = environment({ wifi: true, bluetooth: true }); const app = env.applet();
    app.menu.open(); env.flush();
    for (const page of ['network', 'bluetooth', 'vpn', 'nightlight', 'notifications', 'output', 'input', 'drives']) {
        app.view.show(page);
        assert.equal(app.view.current, page);
        assert.equal(app.view.footer.visible, false, 'detail footer should not repeat global shortcuts');
        app.view.back.grab_key_focus();
        app.view.back.emit('clicked');
        assert.equal(app.view.current, 'home', page + ' returns home');
        assert.equal(app.menu.isOpen, true, 'Back must not close popup');
        assert.equal(env.context.global.stage.focus, app.view.focusRest,
            'pointer navigation keeps focus within the popup without highlighting a button');
        assert.equal(app.view.footer.visible, true);
        assert.equal(app.view.back.visible, false);
    }
    app.on_applet_removed_from_panel();
});

test('Night Light distinguishes scheduled/active/paused and opens native settings', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const tile = app.view.tiles.get('nightlight');
    const before = env.settingsWrites.length;
    tile.arrow.emit('clicked');
    assert.equal(app.view.current, 'nightlight');
    assert.equal(env.settingsWrites.length, before);
    assert.equal(app.view.detailSwitch.detail.text, 'Off');
    app.view.detailSwitch.button.emit('clicked'); env.flush();
    assert.deepEqual(env.settingsWrites.at(-1), ['night-light-enabled', true]);
    assert.equal(app.view.detailSwitch.detail.text, 'Scheduled');
    env.colorProxy.properties.NightLightActive = true;
    env.colorProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.detailSwitch.detail.text, 'Active now');
    assert.equal(tile.actor.pseudo.has('active'), true);
    env.colorProxy.properties.NightLightActive = false;
    env.colorProxy.properties.DisabledUntilTomorrow = true;
    env.colorProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.detailSwitch.detail.text, 'Paused until tomorrow');
    assert.equal(tile.actor.pseudo.has('active'), false);
    app.view.detailActions.children.at(-1).emit('clicked');
    assert.ok(env.launched.some(argv => argv.join(' ') === 'cinnamon-settings nightlight'));
    app.on_applet_removed_from_panel();
});

test('Do not disturb exposes the shared notification center and a stable quick toggle', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const tile = app.view.tiles.get('notifications');
    assert.equal(tile.arrow.visible, true);
    tile.arrow.emit('clicked');
    const center = app.view.notificationCenter;
    assert.equal(app.view.current, 'notifications'); assert.equal(center.isOpen, true);
    assert.equal(app.view.detailSwitch.detail.text, 'Off');
    app.view.detailSwitch.button.emit('clicked'); env.flush();
    assert.deepEqual(env.settingsWrites.at(-1), ['display-notifications', false]);
    assert.equal(app.view.detailSwitch.detail.text, 'On');
    app.view.detailActions.children.at(-1).emit('clicked');
    assert.ok(env.launched.some(argv => argv.join(' ') === 'cinnamon-settings notifications'));
    app.on_applet_removed_from_panel();
});

test('Bluetooth detail lists paired devices and links native pairing/removal manager', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('bluetooth').arrow.emit('clicked');
    assert.equal(app.view.current, 'bluetooth');
    assert.equal(app.view.detailSectionTitle.text, 'Paired devices');
    assert.ok(app.view.list.actor.get_children().length >= 1);
    assert.equal(app.view.bluetoothSwitch.button.can_focus, true);
    const action = app.view.detailActions.children.at(-1);
    action.emit('clicked');
    assert.ok(env.launched.some(argv => argv[0] === 'blueman-manager'));
    assert.ok(!env.calls.some(call => call.method === 'Set' && call.params.value[0] === 'org.bluez.Adapter1'));
    app.on_applet_removed_from_panel();
});

test('header personalization button stays separate from module-specific settings', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('network').arrow.emit('clicked');
    assert.equal(app.view.settingsButton.accessible_name, 'Configure Control Center');
    assert.match(app.view.settingsButton.children[0].gicon.file.path, /glyphs\/cinnamon-control-center-configure-symbolic\.svg$/);
    assert.ok(app.view.settingsButton.classes.has('cc-config-button'));
    app.view.detailActions.children.at(-1).emit('clicked');
    assert.ok(env.launched.some(argv => argv.join(' ') === 'cinnamon-settings network'));
    app.menu.open(); env.flush();
    assert.equal(app.view.current, 'home');
    app.view.settingsButton.emit('clicked');
    assert.ok(env.launched.some(argv => argv[0] === 'xlet-settings'));
    app.on_applet_removed_from_panel();
});

test('network scan is disabled when Wi-Fi radio is unavailable', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.client.wireless_enabled = false;
    app.view.show('wifi'); env.flush();
    app.view.refresh();
    assert.ok(app.view.refreshNetworksAction);
    assert.equal(app.view.refreshNetworksAction.reactive, false);
    assert.equal(app.view.wifiSwitch.button.reactive, true);
    app.on_applet_removed_from_panel();
});

test('network detail prioritizes interfaces and only shows Wi-Fi networks when enabled', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    app.menu.open(); env.flush();
    const page = app.view;
    env.client.wireless_enabled = false;
    page.show('network'); env.flush();
    assert.equal(page.detailStatus.visible, false, 'network has no duplicate connected hero');
    assert.equal(page.wiredHeading.text, 'Interfaces');
    assert.equal(page.wiredList.actor.children.length, 1);
    const wired = page.wiredList.actor.children[0];
    const action = wired.children[2];
    assert.equal(action.label, 'Disconnect', 'real action button with visible label');
    assert.equal(action.accessible_name.includes('Disconnect'), true);
    page.show('wifi'); env.flush();
    assert.equal(page.wiredList.actor.visible, false);
    assert.equal(page.wifiSwitch.switchControl.state, false);
    assert.equal(page.wifiSwitch.button.accessible_name, 'Wi-Fi: Turn on');
    assert.equal(page.wifiNetworksHeader.visible, false, 'no irrelevant SSID list while radio is off');
    const before = env.calls.length;
    page.refresh();
    assert.equal(env.calls.length, before, 'refreshing the view never mutates connectivity');
    page.wifiSwitch.button.emit('clicked'); env.flush();
    assert.ok(env.calls.some(c => c.method === 'Set'), 'radio only changes on explicit action');
    app.on_applet_removed_from_panel();
});

test('network actions stay within the content width across wide and narrow monitors', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view; view.show('network'); env.flush();
    const row = view.wiredList.actor.children[0];
    const action = row.children[2];
    const textColumn = row.children[1];
    assert.equal(action.label, 'Disconnect', 'readable action text on normal panel width');
    assert.equal(action.children.length, 0, 'wide rows show text, not the compact icon');
    assert.ok(Number(/width: (\d+)px/.exec(textColumn.style)?.[1]) <= view.inner - 70);
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 270;
    view.fit(); view.refresh();
    assert.equal(view.columns, 1);
    assert.equal(action.children.length, 1, 'compact action affordance on narrow viewport');
    assert.equal(action.children[0].icon_name.endsWith('-symbolic'), true, 'compact action icon remains visible');
    assert.equal(action.accessible_name.includes('Disconnect'), true, 'full operation remains accessible');
    assert.ok(Number(/width: (\d+)px/.exec(row.style)?.[1]) <= view.inner);
    app.on_applet_removed_from_panel();
});

test('VPN empty state does not duplicate connection status and keeps settings accessible', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('vpn'); env.flush();
    assert.equal(app.view.detailStatus.visible, false, 'avoid redundant connection hero');
    assert.equal(app.view.detailSectionTitle.text, 'Saved connections');
    assert.equal(app.view.detailEmpty.visible, true);
    assert.equal(app.view.detailEmptyTitle.text, 'No saved VPN connections');
    assert.equal(app.view.detailActions.children.length, 2, 'one advanced link and one divider');
    app.on_applet_removed_from_panel();
});

test('Bluetooth-off detail shows real power toggle and no redundant empty list', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.adapter.properties.Powered = false;
    env.bluemanProxy.state = false;
    const Variant = env.context.imports.gi.GLib.Variant;
    env.bluemanProxy.emit('g-signal', env.bluemanProxy.g_name_owner, 'BluetoothStatusChanged', new Variant('(b)', [false]));
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    app.view.show('bluetooth'); env.flush();
    assert.equal(app.view.bluetoothSwitch.switchControl.state, false);
    assert.equal(app.view.detailStatus.visible, false);
    assert.equal(app.view.bluetoothSwitch.button.can_focus, true);
    assert.ok(!env.calls.some(c => c.method === 'Set' && c.params.value[0] === 'org.bluez.Adapter1'));
    app.view.bluetoothSwitch.button.emit('clicked'); env.flush();
    assert.equal(env.bluemanProxy.state, true);
    app.on_applet_removed_from_panel();
});

test('audio pages prioritize sliders and actual device selection, not a duplicate hero', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('output'); env.flush();
    assert.equal(app.view.detailStatus.visible, false);
    assert.equal(app.view.detailOutput.actor.visible, true);
    assert.equal(app.view.detailSectionTitle.text, 'Playback devices');
    assert.equal(app.view.list.actor.children.length, 1);
    const outputRow = app.view.list.actor.children[0];
    assert.equal(outputRow.accessible_name, 'Test speakers: Selected');
    assert.equal(outputRow.reactive, false, 'selected output is passive and has no redundant button');
    app.view.show('input'); env.flush();
    assert.equal(app.view.detailOutput.actor.visible, false);
    assert.equal(app.view.input.actor.visible, true);
    assert.equal(app.view.detailSectionTitle.text, 'Recording devices');
    app.on_applet_removed_from_panel();
});

test('night light and notifications show the action rather than two status heroes', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    for (const page of ['nightlight', 'notifications']) {
        app.view.show(page); env.flush();
        assert.equal(app.view.detailStatus.visible, false);
        assert.equal(app.view.detailEmpty.visible, false);
        assert.equal(app.view.quickToggle.visible, true);
        assert.equal(app.view.detailHelp.visible, page === 'nightlight');
        assert.equal(app.view.footer.visible, false);
        assert.equal(app.view.detailActions.children.length, 2);
    }
    app.on_applet_removed_from_panel();
});

test('detail reading order is controls, then section, content, empty state, advanced link', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view; view.show('vpn'); env.flush();
    const actors = view.detail.children;
    const heading = actors.indexOf(view.detailSectionHeader);
    const list = actors.indexOf(view.detailScroll);
    const empty = actors.indexOf(view.detailEmpty);
    const advanced = actors.indexOf(view.detailActions);
    assert.ok(heading !== -1 && heading < list && list < empty && empty < advanced);
    view.show('output'); env.flush();
    assert.ok(actors.indexOf(view.detailOutput.actor) < heading, 'audio control precedes device selection');
    view.show('nightlight'); env.flush();
    assert.ok(actors.indexOf(view.quickToggle) < actors.indexOf(view.detailHelp));
    app.on_applet_removed_from_panel();
});

test('hardware blocked wireless shows an unavailable action instead of a fake toggle', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.client.wireless_hardware_enabled = false;
    app.view.show('wifi'); env.flush();
    assert.equal(app.view.wifiSwitch.button.reactive, false);
    assert.equal(app.view.wifiSwitch.detail.text, 'Blocked by hardware');
    assert.equal(app.view.wifiNetworksHeader.visible, false);
    const calls = env.calls.length;
    app.view.wifiSwitch.button.emit('clicked'); env.flush();
    assert.equal(env.calls.length, calls, 'NetworkService will not write to blocked Wi-Fi');
    app.on_applet_removed_from_panel();
});

test('noninteractive information rows never trigger a network disconnect', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    app.menu.open(); env.flush(); app.view.show('network'); env.flush();
    const row = app.view.wiredList.actor.children[0];
    const textColumn = row.children[1];
    const action = row.children[2];
    assert.equal(row.reactive, false, 'entire information row is not a button');
    assert.equal(textColumn.can_focus, false);
    assert.ok(action.can_focus, 'the real Disconnect button is keyboard focusable');
    const old = env.calls.length;
    row.emit('clicked'); textColumn.emit('clicked'); env.flush();
    assert.equal(env.calls.length, old, 'clicking text must not disconnect Ethernet');
    action.emit('clicked'); env.flush();
    assert.equal(env.calls.some(c => c.method === 'device.disconnect_async'), true,
        'the explicit action invokes the real operation');
    app.on_applet_removed_from_panel();
});

test('native Cinnamon switches follow real state, are localized and focusable', () => {
    const env = environment({ wifi: true }); const app = env.applet();
    app.menu.open(); env.flush();
    app.view.show('wifi'); env.flush();
    const control = app.view.wifiSwitch;
    assert.equal(control.actor.reactive, false, 'Wi-Fi row text is not a click target');
    assert.equal(control.button.can_focus, true);
    assert.equal(control.switchControl.actor.classes.has('toggle-switch-intl'), true,
        'use the themed language-independent native switch');
    assert.equal(control.switchControl.actor.classes.has('toggle-switch-us'), false);
    assert.equal(control.switchControl.state, true);
    assert.equal(control.button.accessible_name, 'Wi-Fi: Turn off');
    env.client.wireless_enabled = false;
    app.view.refresh();
    assert.equal(control.switchControl.state, false);
    assert.equal(control.button.accessible_name, 'Wi-Fi: Turn on');
    const calls = env.calls.length;
    control.actor.emit('clicked'); control.detail.emit('clicked'); env.flush();
    assert.equal(env.calls.length, calls, 'changing view or clicking text never toggles Wi-Fi');
    app.on_applet_removed_from_panel();
});

test('active audio output shows a status, never a fake clickable button', () => {
    const env = environment(); const app = env.applet();
    app.menu.open(); env.flush(); app.view.show('output'); env.flush();
    const row = app.view.list.actor.children[0];
    assert.equal(row.reactive, false);
    assert.equal(row.accessible_name, 'Test speakers: Selected');
    assert.equal(row.can_focus, false, 'selected row is not a false button');
    app.on_applet_removed_from_panel();
});

test('volume shows current output in header and expands inline device picker without navigating', () => {
    const env = environment({ audioPorts: 2 }); const app = env.applet(); app.menu.open(); env.flush();
    const control = app.view.output;
    assert.equal(control.actor.children.length, 3, 'title, slider row and device picker below the icon');
    assert.equal(control.headerTitle.text, 'Volume');
    assert.ok(control.header.contains(control.headerIcon));
    assert.equal(control.picker.visible, true);
    assert.ok(control.picker.contains(control.selector));
    assert.notEqual(control.header, control.selector);
    assert.equal(control.selector.contains(control.headerTitle), false);
    control.update(0, 'audio-volume-muted-symbolic', 'Test speakers', true);
    assert.equal(control.image.icon_name, 'audio-volume-muted-symbolic', 'slider icon follows mute/volume');
    assert.equal(control.actor.children[1].children[2], control.mute);
    assert.equal(control.actor.children[1].children[1], control.slider.actor);
    assert.equal(control.selector.can_focus, true);
    assert.ok(control.selector.accessible_name.includes('Test speakers'));
    assert.equal(app.view.outputPicker.actor.visible, false);
    control.selector.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'home', 'device selection stays in quick controls');
    assert.equal(app.view.outputPicker.actor.visible, true);
    assert.equal(app.view.levelsHeader.visible, true, 'compact picker has a back header');
    assert.equal(app.view.outputPicker.actor.children.length, 2);
    assert.equal(app.view.outputPicker.actor.children[0].accessible_name, 'Test speakers: Selected');
    const mixer = app.services.audio.control;
    mixer.emit('output-added', 99); env.flush();
    assert.equal(app.view.outputPicker.actor.children.length, 3);
    const newDevice = app.view.outputPicker.actor.children[2];
    assert.equal(app.view.outputPicker.actor.children[0].accessible_name, 'Test speakers: Selected', 'a device plugged in while open goes last');
    newDevice.emit('clicked'); env.flush();
    assert.equal(mixer.selectedOutput.description, 'Test speakers');
    assert.equal(app.view.outputPicker.actor.visible, false);
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 260;
    app.view.fit(); app.view.refresh();
    assert.equal(control.valueLabel.visible, true, 'the percentage stays visible at narrow widths');
    assert.ok(Number(/width: (\d+)px/.exec(control.sliderRow.style)?.[1]) + 20 <= app.view.width);
    app.on_applet_removed_from_panel();
});

test('home header keeps its system icon, battery and applet options on one line', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    assert.equal(view.title.visible, true, 'the empty label balances the header, also on desktops without battery');
    assert.equal(view.title.text, '');
    assert.equal(view.battery.visible, true);
    assert.equal(view.batteryIcon.visible, true);
    assert.equal(view.batteryBox.visible, true);
    assert.equal(view.batteryBox.contains(view.batteryIcon), true);
    assert.equal(view.batteryBox.contains(view.battery), true);
    assert.equal(view.batteryBox.accessible_name, app.services.power.batterySummary + '. Energy');
    assert.equal(view.battery.text, '42%');
    assert.equal(view.battery.style_class.includes('cc-dim'), false, 'status text remains legible');
    assert.ok(/^battery-.*-symbolic$/.test(view.batteryIcon.icon_name), 'battery has an icon next to the percentage');
    view.show('network'); env.flush();
    assert.equal(view.title.text, 'Ethernet');
    assert.equal(view.battery.visible, false, 'battery belongs to the home screen');
    assert.equal(view.batteryIcon.visible, false);
    assert.equal(view.batteryBox.visible, false);
    app.on_applet_removed_from_panel();
});

test('tiles use an icon badge, dim the subtitle by color and mark ON with a stronger surface', () => {
    const { CC } = environment();
    const tile = new CC.Tile(() => {}, () => {});
    tile.update({ title: 'Wi-Fi', subtitle: 'On', icon: 'network-wireless-symbolic', active: true, enabled: true });
    assert.ok(tile.badge.style_class.includes('cc-tile-badge'));
    assert.ok(tile.badge.pseudo.has('active'));
    assert.ok(tile.subtitle.classes.has('cc-dim'), 'secondary text has a neutral fallback class');
    assert.equal(tile.subtitle.opacity, 255, 'text is never dimmed with actor opacity (colored fringes)');
    tile.update({ title: 'Wi-Fi', subtitle: 'Off', icon: 'network-wireless-symbolic', active: false, enabled: true });
    assert.ok(!tile.badge.pseudo.has('active'));
    assert.equal(tile.badge.style, null, 'inactive tile clears inline style (null avoids cr_parser crash)');
    assert.ok(tile.arrow.style_class.includes('cc-tile-arrow'));
    assert.equal(tile.arrow.y_expand, true, 'the chevron button fills the tile height');
    assert.equal(tile.main.y_expand, true);
});

test('wider default popup keeps horizontal tile labels ellipsized safely', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    assert.equal(view.width, 420, 'use the wider default independently of monitor resolution');
    const cell = Math.floor((view.inner - 8) / 2);
    const tile = view.tiles.get('notifications');
    const budget = Number(/max-width: (\d+)px/.exec(tile.title.style)?.[1]);
    assert.equal(budget, cell - 86, 'reserve room for the badge, chevron and padding');
    assert.equal(tile.left.vertical, false, 'badge and text remain side by side in automatic mode');
    assert.equal(tile.title.clutter_text.ellipsize, 1, 'long translated titles are safely elided');
    assert.ok(cell * 2 + 8 <= view.inner, 'columns must not overflow');
    app.on_applet_removed_from_panel();
});

function themeNode(env, colors) {
    const proto = env.Actor.prototype, original = proto.get_theme_node;
    proto.get_theme_node = () => ({
        get_foreground_color: () => colors.foreground,
        lookup_color: name => name === '-slider-active-background-color' ? [true, colors.slider] : [false, null]
    });
    return () => { proto.get_theme_node = original; };
}

test('accent: chromatic theme accent wins, a neutral one falls back to the custom color (circle icons)', () => {
    const fg = { red: 240, green: 240, blue: 240, alpha: 255 };
    const env = environment({ bluetooth: true });
    let app = env.applet(); app.preferences.set('tile-icon-style', 'circle'); app.menu.open(); env.flush();
    const tileOf = () => app.view.tiles.get('bluetooth');
    assert.match(tileOf().badge.style, /background-color: rgba\(53,132,228,1\)/,
        'when the theme cannot be read the custom accent (blue by default) is used');
    assert.ok(tileOf().badge.pseudo.has('active'));
    app.on_applet_removed_from_panel();

    // Green slider (chromatic): used as is, with a soft wash on the tile; the theme paints its own slider.
    let restore = themeNode(env, { foreground: fg, slider: { red: 53, green: 168, blue: 84, alpha: 255 } });
    try {
        app = env.applet(); app.preferences.set('tile-icon-style', 'circle'); app.menu.open(); env.flush();
        assert.match(tileOf().badge.style, /background-color: rgba\(53,168,84,1\)/);
        assert.match(tileOf().actor.style, /background-color: rgba\(53,168,84,0\.16\)/, 'ON tiles get a soft accent wash');
        assert.match(tileOf().image.style, /color: rgba\(255,255,255,1\)/);
        assert.match(tileOf().subtitle.style, /color: rgba\(240,240,240,0\.68\)/, 'dim text uses the theme foreground');
        assert.doesNotMatch(app.view.output.slider.actor.style || '', /-slider-active-background-color:/, 'the theme keeps painting its own accent; width stays fixed');
        app.on_applet_removed_from_panel();
    } finally { restore(); }

    // White slider (neutral theme): falls back to the custom color (blue by default) and tints the slider.
    restore = themeNode(env, { foreground: fg, slider: { red: 250, green: 250, blue: 250, alpha: 255 } });
    try {
        app = env.applet(); app.preferences.set('tile-icon-style', 'circle'); app.menu.open(); env.flush();
        assert.match(tileOf().badge.style, /background-color: rgba\(53,132,228,1\)/);
        assert.match(tileOf().image.style, /color: rgba\(255,255,255,1\)/);
        assert.match(app.view.output.slider.actor.style, /-slider-active-background-color: rgba\(53,132,228,1\)/,
            'a replaced accent also colors the slider fill');
        // Choices: custom wins over any theme; "none" keeps only the neutral surface.
        app.preferences.set('accent-color', 'rgb(200,30,30)'); app.preferences.set('accent-source', 'custom');
        assert.match(tileOf().badge.style, /background-color: rgba\(200,30,30,1\)/);
        app.preferences.set('accent-source', 'none');
        assert.equal(tileOf().badge.style, null, 'no accent clears inline style cleanly');
        assert.equal(tileOf().actor.style.includes('0.16'), false, 'no wash without an accent');
        assert.doesNotMatch(app.view.output.slider.actor.style || '', /-slider-active-background-color:/);
        app.on_applet_removed_from_panel();
    } finally { restore(); }
    // Light accent on a light slider: the glyph turns dark so the icon stays readable.
    restore = themeNode(env, { foreground: fg, slider: { red: 240, green: 220, blue: 120, alpha: 255 } });
    try {
        app = env.applet(); app.preferences.set('tile-icon-style', 'circle'); app.menu.open(); env.flush();
        assert.match(tileOf().image.style, /color: rgba\(0,0,0,0\.87\)/);
        app.on_applet_removed_from_panel();
    } finally { restore(); }
});

test('popup width follows its preference and card density does not resize the viewport', () => {
    const env = environment(); const app = env.applet();
    const monitor = env.context.imports.ui.main.layoutManager.primaryMonitor;
    const open = (w, h) => { monitor.width = w; monitor.height = h; app.menu.close(); app.menu.open(); env.flush(); };
    open(1920, 1080);
    assert.ok(!app.view.tiles.get('network').actor.classes.has('cc-tile-tall'),
        'automatic mode uses the alpha.9 compact card height by default');
    assert.equal(app.view.width, 420);
    open(2560, 1440);
    assert.equal(app.view.width, 420, 'large monitors keep the chosen width');
    open(1366, 768);
    assert.equal(app.view.width, 420);
    app.preferences.set('tile-layout', 'tall');
    assert.ok(app.view.tiles.get('network').actor.classes.has('cc-tile-tall'));
    app.preferences.set('tile-layout', 'compact');
    assert.ok(!app.view.tiles.get('network').actor.classes.has('cc-tile-tall'));
    open(270, 700);
    assert.equal(app.view.width, 238, 'narrow monitors reserve actual theme insets and root padding');
    app.on_applet_removed_from_panel();
});

test('customization glyph always uses the packaged symbolic sliders instead of a fixed-color theme icon', () => {
    const env = environment();
    env.context.imports.gi.Gtk.IconTheme = { get_default: () => ({ has_icon: () => true }) };
    const app = env.applet();
    const glyph = app.view.settingsButton.children[0];
    assert.match(glyph.gicon.file.path, /glyphs\/cinnamon-control-center-configure-symbolic\.svg$/);
    assert.equal(glyph.icon_type, env.context.imports.gi.St.IconType.SYMBOLIC);
    assert.equal(glyph.icon_size, 16, 'header button and battery keep their existing height');
    assert.equal(app.view.settingsButton.accessible_name, 'Configure Control Center');
    app.on_applet_removed_from_panel();
});

test('responsive tile densities leave enough room for the badge and navigation indicator', () => {
    const { CC } = environment();
    const split = new CC.Tile(() => {}, () => {}); const link = new CC.Tile(() => {}, null);
    const labelBudget = tile => Number(/max-width: (\d+)px/.exec(tile.title.style)?.[1]);
    for (const tall of [true, false, true]) {
        split.fit(164, tall); link.fit(164, tall);
        assert.equal(split.left.vertical, false, 'tile content retains its horizontal alignment');
        assert.equal(link.left.vertical, false, 'navigation icon remains beside text');
        assert.equal(split.content.y_align, 0, 'titles and subtitles stay vertically centered');
        assert.equal(split.left.children[0], split.badge, 'badge precedes text');
        assert.equal(split.left.children[1], split.content, 'titles and subtitles follow icon');
        assert.equal(split.badge.visible, true, 'narrow split tiles retain their icon badge');
        assert.equal(labelBudget(split), 100, 'narrow chevron and badge stay reserved');
        assert.equal(labelBudget(link), 105, 'narrow navigation tile reserves its chevron and badge');
        assert.equal(split.main.classes.has('cc-tile-main-tall'), tall, 'alpha.10 spacing/density retained');
    }
    split.fit(182, false);
    assert.equal(labelBudget(split), 96);
});

test('row actions use the St.Button label path, never a nested custom label', () => {
    const { CC } = environment();
    const entry = { name: 'Home', detail: '27% - Secured', icon: 'network-wireless-symbolic', actionLabel: 'Connect',
        status: 'Selected', action: () => {} };
    const theme = new CC.UIStyle(); theme.setTextColor('rgba(240,240,240,1)');
    const item = new CC.ListItem(theme);
    item.update(entry); item.fit(334);
    assert.equal(item.actionButton.label, 'Connect', 'text lives in the button itself');
    assert.equal(item.actionButton.children.length, 0, 'no extra St.Label inside the button');
    assert.equal(item.actionButton.accessible_name, 'Home - Connect', 'St.Button.label must not overwrite the name');
    assert.match(item.actionButton.style, /width: \d+px; color: rgba\(240,240,240,1\);/,
        'the text color is explicit, not left to inheritance');
    assert.match(item.statusText.style || '', /max-width: \d+px/);
    // Narrow rows fall back to the icon, and come back to text when there is room.
    item.fit(200);
    assert.equal(item.actionButton.children[0], item.actionIcon);
    assert.equal(item.actionButton.accessible_name, 'Home - Connect');
    item.fit(334);
    assert.equal(item.actionButton.label, 'Connect');
    theme.setTextColor(null);
});

test('connected and unconnected rows are laid out identically', () => {
    const { CC } = environment();
    const list = new CC.KeyedList(); list.resize(334);
    const base = { detail: '37% - Secured', icon: 'network-wireless-symbolic', enabled: true, action() {} };
    list.update([
        { ...base, key: 'a', name: 'Home 5G', active: true, actionLabel: 'Disconnect', actionIcon: 'window-close-symbolic' },
        { ...base, key: 'b', name: 'Cafe', active: false, actionLabel: 'Connect', actionIcon: 'list-add-symbolic' }
    ]);
    const [first, second] = [...list.items.values()];
    assert.equal(first.actionButton.label, 'Disconnect');
    assert.equal(second.actionButton.label, 'Connect');
    assert.equal(first.actionButton.style, second.actionButton.style);
    assert.equal(first.actionButton.visible && second.actionButton.visible, true);
    assert.equal(first.actionButton.reactive && second.actionButton.reactive, true);
});

test('dim labels created after the theme probe get the theme color immediately', () => {
    const { CC } = environment();
    const theme = new CC.UIStyle(); theme.setDimColor('rgba(240,240,240,0.68)');
    const late = theme.label('x', 'cc-meta-text', true);
    assert.match(late.style, /color: rgba\(240,240,240,0\.68\)/);
    late.set_style('max-width: 90px;');
    assert.match(late.style, /^max-width: 90px; color: rgba/, 'inline widths and the dim color coexist');
    theme.setDimColor(null);
    assert.doesNotMatch(late.style, /color:/);
});

test('toggle tiles use square inner corners so each hover half fills exactly', () => {
    const { CC } = environment();
    const split = new CC.Tile(() => {}, () => {});
    const link = new CC.Tile(() => {}, null);
    assert.ok(split.main.classes.has('cc-tile-split'));
    assert.ok(!link.main.classes.has('cc-tile-split'));
    const css = require('fs').readFileSync(require('path').join(__dirname, '../../package/stylesheet.css'), 'utf8');
    assert.match(css, /\.cc-tile-split \{ border-radius: 14px 0 0 14px; \}/);
    assert.match(css, /\.cc-tile-arrow \{[^}]*border-radius: 0 14px 14px 0/);
});

test('battery icon uses the actual percentage and state instead of the coarse UPower IconName', () => {
    const env = environment({ battery: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const power = app.services.power;
    env.batteryProxy.properties.IconName = 'battery-level-40-charging-symbolic';
    assert.equal(power.icon, 'battery-level-40-symbolic');
    env.batteryProxy.properties.IconName = 'not an icon name';
    assert.equal(power.icon, 'battery-level-40-symbolic', '42% rounds to the 40 step');
    assert.equal(env.CC.batteryIcon(4, 2), 'battery-level-0-symbolic');
    assert.equal(env.CC.batteryIcon(96, 2), 'battery-level-100-symbolic');
    assert.equal(env.CC.batteryIcon(55, 1), 'battery-level-60-charging-symbolic');
    assert.equal(env.CC.batteryIcon(100, 4), 'battery-level-100-charged-symbolic');
    assert.ok(app.view.battery.style_class.includes('cc-battery-text'));
    app.on_applet_removed_from_panel();
});

test('stylesheet keeps one bold level, few radii and borders only for the tile divider', () => {
    const css = fs.readFileSync(path.join(root, 'package/stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const bold = css.match(/[^{}]+\{[^}]*font-weight:\s*bold/g) || [];
    for (const selector of ['.cc-level-title', '.cc-section-heading', '.cc-tile-subtitle', '.cc-status-pill'])
        assert.ok(!bold.some(rule => rule.includes(selector)), selector + ' must not compete with titles');
    const radii = new Set([...css.matchAll(/border-radius:\s*([^;]+);/g)]
        .flatMap(m => m[1].match(/\d+/g)).filter(v => v !== '0'));
    assert.ok(radii.size <= 6, 'radius scale stays small: ' + [...radii].join(' | '));
    const borders = css.match(/[^{}]+\{[^}]*\bborder(?:-left)?:\s*1px/g) || [];
    assert.equal(borders.length, 1, 'only the toggle-tile divider draws a border');
    assert.ok(borders[0].includes('.cc-tile-arrow'));
});


test('Bluetooth manager absence enables BlueZ direct fallback while device details remain accessible', () => {
    // alpha.16: without Blueman, canTogglePowerDirect allows power control via BlueZ Set(Powered).
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.bluemanProxy.g_name_owner = null;
    env.bluemanProxy.emit('notify::g-name-owner'); env.flush();
    // With BlueZ fallback: canTogglePower is now true (canTogglePowerDirect covers it).
    assert.equal(app.services.bluetooth.canTogglePower, true);
    assert.equal(app.services.bluetooth.canTogglePowerDirect, true);
    assert.equal(app.view.tiles.get('bluetooth').arrow.can_focus, true);
    assert.equal(app.view.tiles.get('bluetooth').main.can_focus, true);
    app.view.tiles.get('bluetooth').arrow.emit('clicked');
    assert.equal(app.view.current, 'bluetooth');
    // With BlueZ fallback, no warning card is shown (bluetooth is controllable).
    assert.equal(app.view.detailStatus.visible, false);
    assert.equal(app.view.bluetoothSwitch.button.can_focus, true);
    app.on_applet_removed_from_panel();
});

test('Ethernet and Wi-Fi navigate independently without changing either connection', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.tiles.get('network').arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'network');
    assert.equal(app.view.wiredList.actor.visible, true);
    assert.equal(app.view.wifiToggle.visible, false);
    app.view.tiles.get('wifi').arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'wifi');
    assert.equal(app.view.wiredList.actor.visible, false);
    assert.equal(app.view.wifiToggle.visible, true);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.client.wireless_enabled, true);
    app.on_applet_removed_from_panel();
});

test('fast Bluetooth power interactions cannot overlap while request is outstanding', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const bt = app.view.tiles.get('bluetooth');
    bt.main.emit('clicked');
    assert.equal(app.services.bluetooth.busy, true);
    bt.main.emit('clicked');
    assert.equal(env.calls.filter(c => c.method === 'blueman.SetBluetoothStatus').length, 1);
    env.flush();
    assert.equal(app.services.bluetooth.busy, false);
    assert.equal(bt.main.can_focus, true);
    app.on_applet_removed_from_panel();
});

test('service error messages are contextual and do not expose raw daemon details', () => {
    const { CC } = environment();
    const secret = new Error('SSID test password ABC123');
    assert.equal(CC.operationError('network connection', secret), 'Could not connect or disconnect the network.');
    secret.name = 'AccessDenied';
    assert.match(CC.operationError('Bluetooth power', secret), /Permission denied/);
    secret.name = 'TimedOut';
    assert.match(CC.operationError('Bluetooth power', secret), /timed out/);
    assert.ok(!CC.operationError('network connection', secret).includes('ABC123'));
});

test('authentication errors are specific and a cancelled system prompt remains silent', () => {
    const { CC } = environment();
    const auth = new Error('Private SSID: example + secret');
    auth.name = 'org.freedesktop.NetworkManager.AgentManager.NoSecrets';
    assert.equal(CC.operationError('network connection', auth),
        'Authentication failed. Check the password and try again.');
    assert.equal(CC.operationError('network connection', auth).includes('secret'), false);
    const cancelled = new Error('User closed the secret agent');
    cancelled.name = 'Gio.IOErrorEnum.CANCELLED';
    assert.equal(CC.operationCancelled(cancelled), true);
    const service = new class extends CC.Service { trigger() { this.begin('network connection'); this.end('network connection', cancelled); } };
    service.trigger();
    assert.equal(service.error, '', 'user cancellation does not raise error banner');
    assert.equal(service.busy, false, 'pending operation is released');
    service.destroy();
});

test('new secure Wi-Fi profile delegates AP completion and password prompts to NetworkManager', () => {
    // NetworkService is split into layers; check every network source file.
    const networkDir = path.join(root, 'src/services/network');
    const source = [path.join(root, 'src/services/network.ts'),
        ...fs.readdirSync(networkDir).filter(name => name.endsWith('.ts')).map(name => path.join(networkDir, name))]
        .map(file => fs.readFileSync(file, 'utf8')).join('\n');
    assert.match(source, /add_and_activate_connection_async\(connection, row\.device, path/);
    assert.match(source, /new this\.nm\.SettingWireless\(\{ ssid: row\.accessPoint\.get_ssid\(\) \}\)/);
    assert.doesNotMatch(source, /key_mgmt:/, 'the daemon completes key management from the AP and device');
    assert.match(source, /SettingSecretFlags\.AGENT_OWNED/, 'Cinnamon owns password requests and storage');
    assert.doesNotMatch(source, /read_password|password_entry|sudo|pkexec/);
});

test('night light falls back to configured state if Color daemon is absent', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    env.colorProxy.g_name_owner = null;
    env.colorProxy.get_name_owner = () => null;
    app.services.desktop.toggleNightLight(); env.flush();
    assert.equal(app.services.desktop.nightState, 'On');
    assert.equal(app.services.desktop.nightHighlight, true);
    app.on_applet_removed_from_panel();
});

test('Bluetooth power uses BlueZ direct Set when Blueman is unavailable', () => {
    // alpha.16: without Blueman, clicking to enable calls rfkill unblock then org.bluez.Adapter1 Set(Powered).
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.bluemanProxy.g_name_owner = null;
    env.bluemanProxy.emit('notify::g-name-owner'); env.flush();
    // Force BT to powered=false and off-blocked so the next click enables it (triggering rfkill unblock).
    env.adapter.properties.Powered = false;
    env.adapter.properties.PowerState = 'off-blocked';
    env.manager.emit('interface-proxy-properties-changed'); env.flush();
    const before = env.calls.length;
    app.view.tiles.get('bluetooth').main.emit('clicked'); env.flush();
    // rfkill unblock bluetooth must be launched before the BlueZ Set call.
    assert.ok(env.launched.some(argv => argv[0] === 'rfkill' && argv[1] === 'unblock' && argv[2] === 'bluetooth'),
        'rfkill unblock bluetooth is launched before enabling via BlueZ');
    // The fallback must have issued exactly one Properties.Set call on the BlueZ adapter.
    const setCall = env.calls.slice(before).find(c => c.iface === 'org.freedesktop.DBus.Properties' && c.method === 'Set');
    assert.ok(setCall, 'BlueZ Set(Powered) was issued as fallback');
    assert.ok(setCall.objectPath.includes('/org/bluez'), 'target path is a BlueZ object');
    // Opening the detail page and clicking the manager button still works.
    app.view.tiles.get('bluetooth').arrow.emit('clicked');
    app.view.detailActions.children.at(-1).emit('clicked');
    assert.ok(env.launched.some(argv => argv[0] === 'blueman-manager'));
    app.on_applet_removed_from_panel();
});


test('NetworkManager global power uses supported Enable(b), never read-only NetworkingEnabled.Set', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.services.network.setNetworkingEnabled(false); env.flush();
    const call = env.calls.find(c => c.destination === env.client.get_dbus_name_owner() && c.method === 'Enable');
    assert.ok(call);
    assert.equal(call.iface, 'org.freedesktop.NetworkManager');
    assert.equal(call.params.signature, '(b)');
    assert.equal(call.params.value[0], false);
    assert.ok(!env.calls.some(c => c.method === 'Set' && c.params?.value?.[1] === 'NetworkingEnabled'));
    app.on_applet_removed_from_panel();
});

test('Wi-Fi signal icon maps meaningful levels including truly weak signals', () => {
    const { CC } = environment();
    assert.equal(CC.wifiIcon(5), 'network-wireless-signal-none-symbolic');
    assert.equal(CC.wifiIcon(27), 'network-wireless-signal-weak-symbolic');
    assert.equal(CC.wifiIcon(48), 'network-wireless-signal-ok-symbolic');
    assert.equal(CC.wifiIcon(69), 'network-wireless-signal-good-symbolic');
    assert.equal(CC.wifiIcon(90), 'network-wireless-signal-excellent-symbolic');
});

test('muted microphone stays visible in the grouped panel and updates when unmuted', () => {
    const env = environment(); const app = env.applet();
    assert.ok(app.panelIcons.has('microphone'));
    app.services.audio.toggleMute(true); env.flush();
    assert.equal(app.panelIcons.get('microphone').icon_name, 'microphone-sensitivity-muted-symbolic');
    app.services.audio.toggleMute(true); env.flush();
    assert.ok(app.panelIcons.has('microphone'));
    app.on_applet_removed_from_panel();
});

test('unconfigured VPN is hidden but the configured tile returns on profile changes', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    assert.ok(!app.view.layoutKey.includes('vpn'));
    env.client.get_connections = () => [{
        get_connection_type: () => 'vpn', get_uuid: () => 'test-uuid', get_id: () => 'Work VPN'
    }];
    env.client.emit('connection-added'); env.flush();
    assert.ok(app.view.layoutKey.includes('vpn'));
    app.on_applet_removed_from_panel();
});

test('Airplane mode turns off the wireless radios, keeps Ethernet, then restores earlier states', () => {
    const env = environment({ bluetooth: true, wifi: true }); const app = env.applet();
    app.menu.open(); env.flush();
    const tile = app.view.tiles.get('airplane');
    assert.ok(app.view.layoutKey.includes('airplane'));
    assert.equal(tile.indicator, null, 'flight toggle must not look like page navigation');
    tile.main.emit('clicked'); env.flush();
    assert.equal(env.client.networking_enabled, true, 'a cable emits nothing, as in GNOME and Windows');
    assert.equal(env.client.wireless_enabled, false);
    assert.equal(env.bluemanProxy.state, false);
    assert.equal(env.devices[0].state, 100, 'Ethernet stays connected');
    assert.equal(env.calls.some(call => call.method === 'Enable'), false);
    assert.ok(env.calls.some(call => call.method === 'blueman.SetBluetoothStatus' && call.params.value[0] === false));
    assert.equal(app.services.airplane.engaged, true);
    tile.main.emit('clicked'); env.flush();
    assert.equal(env.client.wireless_enabled, true);
    assert.equal(env.bluemanProxy.state, true);
    assert.equal(app.services.airplane.active, false);
    app.on_applet_removed_from_panel();
});

test('Airplane mode does not turn on a radio that was already off', () => {
    const env = environment({ bluetooth: true }); const app = env.applet();
    app.services.bluetooth.setPower(false); env.flush();
    const previous = env.calls.filter(call => call.method === 'blueman.SetBluetoothStatus').length;
    app.services.airplane.toggle(); env.flush();
    app.services.airplane.toggle(); env.flush();
    assert.equal(env.bluemanProxy.state, false);
    assert.equal(env.client.networking_enabled, true);
    assert.equal(env.calls.filter(call => call.method === 'blueman.SetBluetoothStatus').length, previous);
    app.on_applet_removed_from_panel();
});

test('DDC/CI parser keeps stable bus IDs and handles invalid brightness reports', () => {
    const { CC } = environment();
    const screens = CC.parseDdcDisplays('Display 1\n  I2C bus: /dev/i2c-7\n  Monitor: LEN:T23i-30:SN\n\nDisplay 2\n  I2C bus: /dev/i2c-8\n  Monitor: DEL:U2415:SN\n');
    assert.equal(screens.length, 2);
    assert.deepEqual(Array.from(screens, d => d.bus), [7,8]);
    assert.equal(screens[0].name, 'T23i-30');
    assert.equal(screens[1].ready, false);
    assert.deepEqual(JSON.parse(JSON.stringify(CC.parseDdcBrightness('VCP 10 C 57 100'))), { value: 57, maximum: 100 });
    assert.equal(CC.parseDdcBrightness('VCP 10 C 200 100'), null);
    assert.equal(CC.parseDdcBrightness('VCP 10 ERR'), null);
});

test('DDC brightness discovers once before opening and debounces writes per bus', () => {
    const env = environment({ ddc: true,
        ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\n' });
    const app = env.applet();
    assert.equal(env.subprocessCalls.filter(argv => argv[0] === 'ddcutil' && argv.includes('detect')).length, 1);
    assert.equal(app.services.ddc.displays[0].ready, true, 'confirmed before the first menu opening');
    app.menu.open(); env.flush();
    assert.equal(env.subprocessCalls.filter(argv => argv[0] === 'ddcutil' && argv.includes('detect')).length, 1, 'opening reuses the discovery');
    assert.equal(app.services.ddc.displays.length, 1);
    assert.equal(app.services.ddc.displays[0].ready, true);
    assert.equal(app.view.homeMonitorLevels.size, 1);
    app.view.show('displays'); env.flush();
    const control = app.view.monitorLevels.get(7);
    assert.ok(control);
    app.services.ddc.setBrightness(7, 0.31);
    app.services.ddc.setBrightness(7, 0.72);
    env.flush();
    const writes = env.subprocessCalls.filter(argv => argv.includes('setvcp'));
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].slice(-3), ['setvcp', '10', '72']);
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(env.timers.size, 0);
});

test('CUPS queue shows jobs on demand, refreshes and launches system-config-printer without shell', () => {
    const env = environment({ cups: true,
        jobsOutput: 'laser-18 operator 1024 Fri Oct 9 09:00:00 2026\ncolor-19 operator 2048 Fri Oct 9 09:01:00 2026' });
    const app = env.applet();
    assert.equal(env.subprocessCalls.length, 0);
    app.menu.open(); env.flush();
    assert.equal(app.services.printers.jobs.length, 2);
    assert.equal(app.view.printersRow.visible, true);
    app.view.show('printers'); env.flush();
    assert.equal(app.view.list.actor.get_children().length, 2);
    app.services.printers.openManager();
    assert.deepEqual(env.launched.at(-1), ['system-config-printer']);
    app.on_applet_removed_from_panel();
});

test('printer manager remains accessible without lpstat while the unavailable queue is reported honestly', () => {
    const env = environment({ cups: false, printerManager: true }); const app = env.applet();
    app.menu.open(); env.flush();
    assert.equal(app.view.printersRow.visible, true);
    assert.equal(app.services.printers.available, false);
    app.view.show('printers'); env.flush();
    app.services.printers.openManager();
    assert.deepEqual(env.launched.at(-1), ['system-config-printer']);
    assert.deepEqual(env.subprocessCalls, [['python3', '/test/applet/printer-status.py', '--capabilities']]);
    app.on_applet_removed_from_panel();
});

test('plugged but unmounted removable drive appears with mount action, excluding internal storage', () => {
    const env = environment(); const app = env.applet();
    let invoked = false;
    const external = {
        get_drive: () => ({ is_removable: () => true }), get_mount: () => null,
        get_identifier: () => '/dev/sdb1', get_name: () => 'USB Drive',
        can_mount: () => true,
        mount(...args) { invoked = true; args[3](this, {}); },
        mount_finish() { return true; }
    };
    const internal = { ...external, get_identifier: () => '/dev/sda1', get_drive: () => ({ is_removable: () => false }) };
    env.menuPlaceholder = null; app.menu.open(); env.flush();
    env.monitor.volumes = [external, internal]; env.monitor.emit('volume-added'); env.flush();
    assert.equal(app.services.drives.rows.length, 1);
    assert.equal(app.services.drives.rows[0].mounted, false);
    assert.equal(app.view.drivesRow.visible, true);
    app.services.drives.operate(app.services.drives.rows[0]); env.flush();
    assert.equal(invoked, false, 'no native mount or GTK dialog runs in the compositor');
    const request = env.subprocessCalls.find(argv => argv[1]?.endsWith('/removable-devices.py'));
    assert.equal(JSON.parse(request[2]).target.device, '/dev/sdb1');
    app.on_applet_removed_from_panel();
});

test('MPRIS only shows a media row when a player is active and calls native transport', () => {
    const env = environment({ mpris: true }); const app = env.applet();
    app.menu.open(); env.flush();
    assert.equal(app.view.mediaRow.visible, true);
    assert.equal(app.view.mediaTitle.text, 'Test song');
    assert.equal(app.view.mediaArtist.text, 'Test artist');
    const [stack] = app.view.mediaRow.get_children();
    const [header, body, position, controls] = stack.get_children();
    const [art, info] = body.get_children();
    assert.equal(header.get_children()[0], app.view.mediaSource, 'the app name is a button that opens the player');
    assert.deepEqual(app.view.mediaSource.child.get_children(), [app.view.mediaSourceIcon, app.view.mediaSourceName]);
    assert.equal(header.get_children().at(-1), app.view.mediaClose);
    assert.equal(position, app.view.mediaTimeline.actor);
    assert.equal(body.vertical, false);
    assert.ok(info.contains(app.view.mediaTitle));
    assert.equal(art, app.view.mediaArt);
    assert.deepEqual(controls.get_children(), [app.view.mediaPrev, app.view.mediaToggle, app.view.mediaNext]);
    for (const button of [...controls.get_children(), app.view.mediaClose]) assert.equal(button.track_hover, true);
    assert.match(app.view.mediaTitle.style, new RegExp('max-width: ' + (app.view.inner - 36) + 'px;'));
    app.view.mediaToggle.emit('clicked'); env.flush();
    assert.ok(env.calls.some(call => call.method === 'Pause'));
    app.on_applet_removed_from_panel();
    assert.equal(env.subscriptions.size, 0);
});

test('optional integrations stay hidden without packages and do not poll', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.printersRow.visible, false);
    assert.equal(app.view.brightness.selector.reactive, false);
    assert.equal(app.view.mediaRow.visible, false);
    assert.deepEqual(env.subprocessCalls, [['python3', '/test/applet/printer-status.py', '--capabilities']]);
    assert.equal(env.timers.size, 0);
    app.on_applet_removed_from_panel();
});

test('default shortcut order skips unavailable hardware and unconfigured VPN', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    const keys = view.grid.children.map(actor => [...view.tiles.entries()].find(([, tile]) => tile.actor === actor)?.[0]);
    assert.deepEqual(keys.slice(0, 6), ['network', 'bluetooth', 'airplane', 'microphone', 'notifications', 'nightlight']);
    assert.equal(keys.includes('vpn'), false, 'unconfigured VPN is not a default tile');
    app.on_applet_removed_from_panel();
});

test('alpha.13 Blueman uses the exact case-sensitive D-Bus path and quick toggle works', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(env.bluemanProxy.path, '/org/blueman/Applet');
    assert.equal(app.services.bluetooth.canTogglePower, true);
    const tile = app.view.tiles.get('bluetooth');
    tile.main.emit('clicked'); env.flush();
    assert.equal(env.bluemanProxy.state, false);
    assert.equal(env.calls.some(c => c.method === 'blueman.SetBluetoothStatus'), true);
    tile.main.emit('clicked'); env.flush();
    assert.equal(env.bluemanProxy.state, true);
    app.on_applet_removed_from_panel();
});

test('alpha.13 audio discovers multiple real output streams without output-added signals', () => {
    const env = environment({ audioPorts: 3, audioSignals: false });
    const app = env.applet(); app.menu.open(); env.flush();
    const devices = app.services.audio.devices();
    assert.equal(devices.length, 3, 'missed output-added does not create an empty list');
    assert.deepEqual(Array.from(devices, d => d.name), ['Test speakers', 'HDMI monitor', 'USB headset']);
    assert.deepEqual(Array.from(devices, d => d.active), [true, false, false]);
    app.view.output.selector.emit('clicked'); env.flush();
    assert.equal(app.view.levelsHeader.visible, true);
    assert.equal(app.view.outputPicker.actor.children.length, 3);
    const hdmi = app.view.outputPicker.actor.children[1];
    hdmi.emit('clicked'); env.flush();
    assert.equal(app.services.audio.control.selectedSink, env.sinks[1]);
    assert.equal(app.services.audio.outputName, 'HDMI monitor');
    assert.deepEqual(Array.from(app.services.audio.devices(), d => d.active), [false, true, false],
        'new fallback output is the only selected device');
    assert.equal(app.view.levelsHeader.visible, false);
    app.on_applet_removed_from_panel();
});

test('alpha.13 sound picker clears on close and never shows a vacant heading when reopened', () => {
    const env = environment({ audioPorts: 3, audioSignals: false });
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.output.selector.emit('clicked'); env.flush();
    assert.equal(app.view.outputPicker.actor.children.length, 3);
    app.menu.close(); env.flush();
    assert.equal(app.menu.actor.visible, false, 'the popup hides before its contents reset');
    app.menu.open(); env.flush();
    assert.equal(app.view.outputPicker.actor.visible, false);
    assert.equal(app.view.levelsHeader.visible, false);
    assert.equal(app.view.outputPicker.actor.children.length, 0);
    app.on_applet_removed_from_panel();
});

test('native brightness opens an external subpage with a back header and resets on reopen', () => {
    const env = environment({ brightness:true, ddc:true, ddcDetectOutput:
        'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\nDisplay 2\n I2C bus: /dev/i2c-8\n Monitor: LEN:T23i-30:SN\n' });
    const app=env.applet();app.menu.open();env.flush();const v=app.view;
    assert.equal(v.brightness.selector.visible,true);
    assert.equal(v.homeMonitorLevels.get(7).actor.visible,false);
    v.brightness.selector.emit('clicked');env.flush();
    assert.equal(v.current,'home');assert.equal(v.levelsPage,'brightness');
    assert.equal(v.levelsHeader.visible,true);assert.equal(v.levelsTitle.text,'External monitors');
    assert.equal(v.homeMonitorLevels.get(7).actor.visible,true);
    assert.equal(v.output.actor.visible,false);assert.equal(v.input.actor.visible,false);
    assert.equal(v.outputPicker.actor.visible,false);
    v.homeMonitorLevels.get(8).slider.setValue(.7);v.homeMonitorLevels.get(8).slider.emit('value-changed',.7);env.flush();
    assert.ok(env.subprocessCalls.some(args=>args.includes('setvcp')&&args.includes('8')));
    v.levelsBack.emit('clicked');env.flush();
    assert.equal(v.homeMonitorLevels.get(7).actor.visible,false);assert.equal(v.output.actor.visible,true);
    v.brightness.selector.emit('clicked');app.menu.close();app.menu.open();env.flush();
    assert.equal(v.levelsPage,'');assert.equal(v.homeMonitorLevels.get(7).actor.visible,false);
    app.on_applet_removed_from_panel();
});

test('alpha.15 percentage has a trailing slot and the slider fills remaining row width', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const level = app.view.detailOutput;
    assert.equal(level.valueLabel.visible, true);
    assert.match(level.valueLabel.style, /width: 38px;/);
    assert.equal(level.slider.actor.x_expand, true, 'the slider fills free width');
    assert.equal(level.slider.actor.x_align, env.context.imports.gi.Clutter.ActorAlign.FILL);
    assert.doesNotMatch(level.slider.actor.style || '', /(?:^|;)\s*width:/,
        'no hard-coded slider width that leaves idle space at right');
    assert.ok(Number(/width: (\d+)px/.exec(level.sliderRow.style)?.[1]) <= app.view.inner);
    app.on_applet_removed_from_panel();
});

test('alpha.14 volume device is named on first READY without selecting twice', () => {
    const env = environment({ audioPorts: 3, audioSignals: false });
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.output.selector.visible, true);
    assert.equal(app.view.output.deviceLabel.text, 'Test speakers');
    assert.ok(app.view.output.selector.accessible_name.includes('Test speakers'));
    assert.equal(app.view.output.picker.contains(app.view.output.selector), true,
        'the vertical level puts the device selector below its slider');
    const devices = app.services.audio.devices();
    assert.deepEqual(Array.from(devices, d => d.active), [true, false, false]);
    app.on_applet_removed_from_panel();
});

test('alpha.14 selected audio and unselected Wi-Fi use full-row actions, not trailing Select buttons', () => {
    const { CC } = environment();
    const list = new CC.KeyedList();
    list.resize(320);
    let selected = 0;
    list.update([{ key: 'output', name: 'HDMI audio', detail: 'DisplayPort',
        icon: 'audio-speakers-symbolic', rowAction: true, actionLabel: 'Select',
        action: () => selected++ }]);
    const row = list.actor.children[0];
    assert.equal(row.children.length, 1, 'only one click surface, no nested buttons');
    assert.equal(row.accessible_name, 'HDMI audio: Select');
    row.emit('clicked');
    assert.equal(selected, 1);
    list.update([{ key: 'output', name: 'HDMI audio', detail: 'Active device',
        icon: 'audio-speakers-symbolic', rowAction: true, active: true, enabled: false,
        actionLabel: 'Selected', action: () => selected++ }]);
    assert.equal(row.reactive, false);
    assert.equal(row.can_focus, false);
    assert.equal(row.pseudo.has('insensitive'), false, 'selected row remains visibly active');
    row.emit('clicked'); assert.equal(selected, 1);
    list.update([{ key: 'output', name: 'HDMI audio', detail: 'Disconnected',
        icon: 'audio-speakers-symbolic', actionLabel: 'Disconnect', action: () => selected++ }]);
    assert.equal(row.destroyed, true, 'replacing row roles drops stale focus and click callbacks');
    const safeRow = list.actor.children[0];
    assert.equal(safeRow.reactive, false, 'explicit-button rows have passive text');
    assert.equal(safeRow.children[2].label, 'Disconnect');
    safeRow.children[2].emit('clicked');
    assert.equal(selected, 2);
});

test('natural-height content keeps menu width stable when the output list expands', () => {
    const env = environment({ audioPorts: 3 }); const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    assert.equal(v.body.style_class, 'cc-body');
    const width = v.body.style;
    const root = v.root.style;
    v.output.selector.emit('clicked'); env.flush();
    assert.equal(v.outputPicker.actor.visible, true);
    assert.equal(v.body.style, width, 'natural-height body keeps the same width');
    assert.equal(v.root.style, root);
    assert.equal(v.levelsHeader.visible, true, 'picker header includes navigation');
    const chosen = v.outputPicker.actor.children[1];
    chosen.emit('clicked'); env.flush();
    assert.equal(v.outputPicker.actor.visible, false);
    assert.equal(v.body.style, width);
    app.on_applet_removed_from_panel();
});

test('DDC-only monitors share the fader row with passive model captions', () => {
    const env=environment({ddc:true,cups:true,ddcDetectOutput:
        'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\nDisplay 2\n I2C bus: /dev/i2c-8\n Monitor: LEN:T23i-30:SN\n'});
    const app=env.applet();app.menu.open();env.flush();const v=app.view;
    assert.equal(v.brightness.actor.visible,false);
    for(const [bus,caption] of [[7,'T23i-30 · 1'],[8,'T23i-30 · 2']]) {
        const level=v.homeMonitorLevels.get(bus);
        assert.equal(level.actor.get_parent(),v.brightnessControls);assert.equal(level.actor.visible,true);
        assert.equal(level.deviceLabel.text,caption);assert.equal(level.deviceLabel.get_parent().get_child_at_index(0),level.deviceLabel);
        assert.equal(level.selector.can_focus,false);assert.match(level.slider.actor.accessible_name,/T23i-30/);
    }
    assert.equal(v.levelsPanel.get_parent(),v.home);
    assert.ok(v.root.children.indexOf(v.body)<v.root.children.indexOf(v.footerGroup));
    assert.equal(v.printersRow.get_parent(),v.secondaryBox);
    app.on_applet_removed_from_panel();
});

test('alpha.14 percentage aligns at end while reserving enough space for 100%', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const level = app.view.detailOutput;
    assert.equal(level.valueLabel.x_align, env.context.imports.gi.Clutter.ActorAlign.END);
    assert.match(level.valueLabel.style, /width: 38px/);
    assert.equal(level.slider.actor.x_expand, true);
    const css = fs.readFileSync(path.join(root, 'package/stylesheet.css'), 'utf8');
    assert.doesNotMatch(css, /\.cc-scroll/);
    assert.match(css, /\.cc-selectable-row:hover/);
    app.on_applet_removed_from_panel();
});

// Alpha.15 regressions: screenshots from Cinnamon revealed all outputs carrying
// check-shaped glyphs, Wi-Fi connect plus signs, and viewport width jitter.
test('alpha.15 audio shows a check only on the one Cvc default sink', () => {
    const env = environment({ audioPorts: 3, audioSignals: false });
    const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    v.output.selector.emit('clicked'); env.flush();
    assert.equal(v.outputPicker.actor.children.length, 3);
    const rows = v.outputPicker.actor.children;
    assert.deepEqual(rows.map(row => row.children[0].children.at(-1).opacity), [255, 0, 0],
        'unselected audio rows have no check/plus icon, only the selected sink does');
    assert.deepEqual(Array.from(app.services.audio.devices(), d => d.active), [true, false, false]);
    // Emulate an async default-sink change whose active-output ID remains stale.
    app.services.audio.control.selectedSink = env.sinks[2];
    app.services.audio.control.emit('default-sink-changed'); env.flush();
    assert.deepEqual(Array.from(app.services.audio.devices(), d => d.active), [false, false, true],
        'default stream wins over stale UI device ID and never displays two checks');
    assert.deepEqual(v.outputPicker.actor.children.map(row => row.children[0].children.at(-1).opacity),
        [0, 0, 255]);
    app.on_applet_removed_from_panel();
});

test('alpha.15 selectable rows use a passive padlock, never a +, for secured Wi-Fi', () => {
    const { CC } = environment();
    const list = new CC.KeyedList();
    list.resize(334);
    list.update([
        { key: 'secured', name: 'Encrypted Wi-Fi', detail: 'Secured', icon: 'network-wireless-symbolic',
            rowAction: true, actionLabel: 'Connect', trailingIcon: 'system-lock-screen-symbolic' },
        { key: 'open', name: 'Open Wi-Fi', detail: 'Open network', icon: 'network-wireless-symbolic',
            rowAction: true, actionLabel: 'Connect' },
        { key: 'connected', name: 'Selected Wi-Fi', detail: 'Connected', icon: 'network-wireless-symbolic',
            rowAction: true, actionLabel: 'Disconnect', active: true }
    ]);
    const glyph = row => row.children[0].children.at(-1);
    assert.equal(glyph(list.actor.children[0]).icon_name, 'system-lock-screen-symbolic');
    assert.equal(glyph(list.actor.children[0]).opacity, CC.DIM_OPACITY);
    assert.equal(glyph(list.actor.children[1]).opacity, 0, 'open Wi-Fi does not show an add icon');
    assert.equal(glyph(list.actor.children[2]).icon_name, 'object-select-symbolic');
    assert.equal(glyph(list.actor.children[2]).opacity, 255);
});

test('alpha.15 NetworkManager derives secured status from AP flags instead of SSID text', () => {
    const env = environment({ wifi: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const accessPoint = new env.GObject();
    accessPoint.flags = 1; accessPoint.wpa_flags = 0; accessPoint.rsn_flags = 0;
    accessPoint.strength = 70;
    accessPoint.get_path = () => '/org/test/ap/secured';
    accessPoint.get_ssid = () => ({ get_size: () => 9, get_data: () => new Uint8Array([83, 101, 99, 117, 114, 101, 100, 65, 80]) });
    env.devices[1].aps = [accessPoint];
    app.view.show('wifi'); env.flush();
    const row = app.services.network.rows.find(item => item.kind === 'wifi');
    assert.equal(row.secure, true);
    const indicator = app.view.wifiList.actor.children[0].children[0].children.at(-1);
    assert.equal(indicator.icon_name, 'system-lock-screen-symbolic');
    app.on_applet_removed_from_panel();
});

test('alpha.15 page navigation keeps one fixed horizontal geometry budget', () => {
    const env = environment({ wifi: true, bluetooth: true, audioPorts: 3 });
    const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    const rootStyle = v.root.style;
    const pagesStyle = v.pages.style;
    const bodyStyle = v.body.style;
    assert.match(rootStyle, /min-width: \d+px; max-width: \d+px/);
    assert.match(pagesStyle, /min-width: \d+px; max-width: \d+px/);
    assert.match(bodyStyle, /min-width: \d+px; max-width: \d+px/);
    for (const page of ['network', 'bluetooth', 'home', 'nightlight', 'home']) {
        v.show(page); env.flush();
        assert.equal(v.root.style.replace(/min-height: \d+px;/, ''), rootStyle.replace(/min-height: \d+px;/, ''));
        assert.equal(v.pages.style, pagesStyle);
        assert.equal(v.body.style, bodyStyle);
        assert.equal(app.menu.isOpen, true);
    }
    v.output.selector.emit('clicked'); env.flush();
    assert.equal(v.root.style, rootStyle, 'expanded lists do not resize popup');
    // Even with a smaller monitor the new budget is applied once to every page.
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 300;
    v.fit(); v.refresh();
    const compact = v.root.style;
    v.show('bluetooth'); v.show('home');
    assert.equal(v.root.style, compact);
    app.on_applet_removed_from_panel();
});

test('vertical and compact home controls retain bounded values and theme accent', () => {
    const env = environment({ ddc: true, brightness: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\n' });
    const app = env.applet(); app.menu.open(); env.flush();
    const v = app.view;
    v.brightness.selector.emit('clicked'); env.flush();
    for (const level of [v.output, v.brightness, ...v.homeMonitorLevels.values()]) {
        const vertical=level.actor.classes.has('cc-level-vertical');
        assert.equal(level.slider.actor.x_expand, !vertical);
        assert.match(level.valueLabel.style, /width: 38px/);
        assert.equal(level.valueLabel.x_align, env.context.imports.gi.Clutter.ActorAlign[vertical ? 'CENTER' : 'END']);
        assert.doesNotMatch(level.slider.actor.style || '', /(?:^|;)\s*width:/);
    }
    app.on_applet_removed_from_panel();
});

test('power mode chooses an explicit profile and toggles between it and balanced', () => {
    const env = environment({ powerProfiles: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const pm = app.services.powerMode;
    const tile = app.view.tiles.get('power-mode');
    assert.equal(pm.active, 'balanced');
    tile.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'power-mode');
    assert.equal(app.view.list.actor.children.length, 3);
    app.view.list.actor.children[0].emit('clicked'); env.flush();
    assert.equal(pm.active, 'performance');
    assert.equal(pm.isPerformance, true);
    assert.equal(tile.actor.pseudo.has('active'), true);
    tile.main.emit('clicked'); env.flush();
    assert.equal(pm.active, 'balanced');
    assert.equal(tile.actor.pseudo.has('active'), false);
    tile.main.emit('clicked'); env.flush();
    assert.equal(pm.active, 'performance');
    pm.setProfile('power-saver'); env.flush();
    assert.equal(pm.isSaver, true);
    assert.equal(tile.actor.pseudo.has('active'), true, 'power saver is also a non-default active mode');
    app.on_applet_removed_from_panel();
});

test('alpha.16 separate Wi-Fi tile displays SSID and toggles WirelessEnabled', () => {
    const env = environment({ wifi: true });
    const app = env.applet(); app.menu.open(); env.flush();
    const tile = app.view.tiles.get('wifi');
    assert.ok(tile, 'wifi tile exists in view');

    // Initially Wi-Fi is enabled and connected to test network
    assert.equal(app.services.network.hasWifi, true);
    assert.equal(app.services.network.wifiEnabled, true);

    // The main area toggles Wi-Fi (issues a WirelessEnabled Set call).
    const before = env.calls.length;
    tile.main.emit('clicked'); env.flush();
    const setCall = env.calls.slice(before).find(c =>
        c.destination === env.client.get_dbus_name_owner() &&
        c.iface === 'org.freedesktop.DBus.Properties' &&
        c.method === 'Set'
    );
    assert.ok(setCall, 'WirelessEnabled was set via D-Bus Properties.Set');
    assert.equal(setCall.params.deep_unpack()[1], 'WirelessEnabled');
    assert.equal(setCall.params.deep_unpack()[2].deep_unpack(), false);

    // The chevron opens the wireless page.
    tile.arrow.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'wifi');

    app.on_applet_removed_from_panel();
});

test('alpha.16 advancedNetwork handles null ap without crashing', () => {
    const env = environment();
    const desktop = new env.CC.DesktopService();
    const fakeDevice = { get_path: () => '/org/freedesktop/NetworkManager/Devices/1' };

    // With null ap, it should fall back to general network settings without throwing
    desktop.advancedNetwork(fakeDevice, null);
    assert.ok(env.launched.some(argv => argv[0] === 'cinnamon-settings' && argv[1] === 'network'));
    desktop.destroy();
});


test('media timeline: accent color by default, the theme text color "without color", level sliders untouched', () => {
    const fg = { red: 240, green: 240, blue: 240, alpha: 255 };
    const env = environment({ mpris: true });
    const restore = themeNode(env, { foreground: fg, slider: { red: 250, green: 250, blue: 250, alpha: 255 } });
    try {
        const app = env.applet(); app.menu.open(); env.flush();
        const timeline = () => app.view.mediaTimeline.slider.actor.style;
        assert.equal(app.option('media-timeline-style'), 'accent');
        assert.match(timeline(), /-slider-active-background-color: rgba\(53,132,228,1\)/);
        app.preferences.set('media-timeline-style', 'mono'); env.flush();
        assert.match(timeline(), /-slider-active-background-color: rgba\(240,240,240,1\)/, 'white on a dark theme');
        assert.match(app.view.output.slider.actor.style, /-slider-active-background-color: rgba\(53,132,228,1\)/, 'only the timeline loses color');
        app.preferences.set('accent-source', 'none'); env.flush();
        assert.match(timeline(), /rgba\(240,240,240,1\)/, 'independent of the accent choice');
        app.preferences.set('media-timeline-style', 'accent'); env.flush();
        assert.doesNotMatch(timeline(), /-slider-active-background-color:/);
        app.on_applet_removed_from_panel();
    } finally { restore(); }
});

test('a muted volume level does not hide the theme accent from the probe (sliders follow the theme)', () => {
    const fg = { red: 240, green: 240, blue: 240, alpha: 255 }, green = { red: 53, green: 168, blue: 84, alpha: 255 };
    const env = environment({ bluetooth: true });
    const proto = env.Actor.prototype, original = proto.get_theme_node;
    // Inline style wins over the theme, as in St: a grey override reads back as grey.
    proto.get_theme_node = function () {
        const grey = /-slider-active-background-color: rgba\(127,127,127/.test(this.style || '');
        return { get_foreground_color: () => fg,
            lookup_color: name => name === '-slider-active-background-color' ? [true, grey ? { red: 127, green: 127, blue: 127, alpha: 140 } : green] : [false, null] };
    };
    try {
        const app = env.applet(); app.menu.open(); env.flush();
        const slider = app.view.output.slider.actor;
        const muted = 'min-width: 42px; -slider-active-background-color: rgba(127,127,127,0.55);';
        slider.set_style(muted);
        app.view.output.applyAccent = () => {};        // keep the muted look while the theme is read
        app.view.applyTheme();
        assert.equal(app.view.theme.accent.background, 'rgba(53,168,84,1)', 'the theme green, not the custom blue');
        assert.equal(slider.style, muted, 'the probe restores the inline style it lifted');
        app.on_applet_removed_from_panel();
    } finally { proto.get_theme_node = original; }
});

test('a status with no button beside it gets the free room ("Adapter is off" is not cut at 95px)', () => {
    const { CC } = environment();
    const item = new CC.ListItem(new CC.UIStyle());
    item.update({ name: '[LG] webOS TV', detail: 'Paired', icon: 'audio-card-symbolic', status: 'Adapter is off', enabled: false });
    item.fit(394);
    assert.equal(item.actionButton.visible, false);
    assert.match(item.statusText.style, /max-width: 149px;/, '38% of the row, up to 150px');
    item.update({ name: '[LG] webOS TV', detail: 'Paired', icon: 'audio-card-symbolic', status: 'Blocked', actionLabel: 'Connect', action() {} });
    item.fit(394);
    assert.match(item.statusText.style, /max-width: 95px;/, 'beside a button the status keeps its share');
});

test('Night light names its next change from the Cinnamon schedule', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const desktop = app.services.desktop, color = env.colorProxy;
    const state = (mode, active, paused = false) => {
        env.booleans['night-light-enabled'] = true; env.strings['night-light-schedule-mode'] = mode;
        Object.assign(color.properties || color, { NightLightActive: active, DisabledUntilTomorrow: paused });
        color.emit('g-properties-changed'); env.flush();
        return desktop.nightState;
    };
    env.doubles['night-light-schedule-from'] = 20.5; env.doubles['night-light-schedule-to'] = 6;
    const clock = (h, m) => new Date(2000, 0, 1, h, m).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    assert.equal(state('manual', false), 'Starts at ' + clock(20, 30));
    assert.equal(state('manual', true), 'On until ' + clock(6, 0));
    assert.equal(state('auto', false), 'Starts at sunset');
    assert.equal(state('auto', true), 'On until sunrise');
    assert.equal(state('always', true), 'Active now');
    assert.equal(state('manual', false, true), 'Paused until tomorrow');
    env.doubles['night-light-schedule-from'] = 99;
    assert.equal(state('manual', false), 'Scheduled', 'an invalid hour falls back to the plain state');
    app.view.refresh(); env.flush();
    assert.equal(app.view.tiles.get('nightlight').subtitle.text, 'Scheduled');
    app.on_applet_removed_from_panel(); env.flush();
});

test('volumes sharing one removable device name it, because Eject removes them all', () => {
    const env = environment(); const app = env.applet();
    const stick = { is_removable: () => true, can_eject: () => true, get_name: () => 'USB DISK 2.0' };
    const card = { is_removable: () => true, can_eject: () => true, get_name: () => 'SD Card Reader' };
    const volume = (device, name, drive, mounted) => ({ get_drive: () => drive, get_identifier: () => device, get_name: () => name,
        can_mount: () => true, can_eject: () => true,
        get_mount: () => mounted ? { get_root: () => ({ get_uri: () => 'file:///media/' + name }), can_unmount: () => true, can_eject: () => true,
            get_drive: () => drive, is_shadowed: () => false } : null });
    app.menu.open(); env.flush();
    env.monitor.volumes = [volume('/dev/sdb1', 'Live USB', stick, true), volume('/dev/sdb3', 'writable', stick, false),
        volume('/dev/mmcblk0p1', 'Photos', card, true)];
    env.monitor.emit('volume-added'); env.flush();
    const rows = app.services.drives.rows;
    assert.deepEqual(JSON.parse(JSON.stringify(rows.map(row => [row.name, row.device || '']))),
        [['Live USB', 'USB DISK 2.0'], ['Photos', ''], ['writable', 'USB DISK 2.0']]);
    app.view.show('drives'); env.flush();
    assert.equal(app.view.list.items.get('/dev/sdb1').detail.text, 'USB DISK 2.0 · Safely remove this device');
    assert.equal(app.view.list.items.get('/dev/sdb3').detail.text, 'USB DISK 2.0 · Not mounted');
    assert.equal(app.view.list.items.get('/dev/mmcblk0p1').detail.text, 'Safely remove this device', 'a single-volume card needs no device name');
    app.on_applet_removed_from_panel();
});

test('Wi-Fi signal bars use the same limits as Cinnamon and GNOME (80/55/30/5)', () => {
    const { CC } = environment();
    const level = value => CC.wifiIcon(value).replace('network-wireless-signal-', '').replace('-symbolic', '');
    assert.deepEqual([0, 5, 6, 30, 31, 55, 56, 80, 81, 100].map(level),
        ['none', 'none', 'weak', 'weak', 'ok', 'ok', 'good', 'good', 'excellent', 'excellent']);
});

test('a theme change made while the menu is closed shows the new accent, not the previous theme\'s', () => {
    // St hands out the previous theme's node to an unmapped popup; mapping restyles the root.
    const fg = { red: 48, green: 48, blue: 48, alpha: 255 };  // Mint-Y, Aqua and Pink share the text color
    const green = { red: 53, green: 168, blue: 84, alpha: 255 }, blue = { red: 31, green: 158, blue: 222, alpha: 255 };
    const pink = { red: 229, green: 73, blue: 128, alpha: 255 };
    const style = { mapped: false, current: green, previous: green };
    const env = environment({ bluetooth: true }), original = env.Actor.prototype.get_theme_node;
    env.Actor.prototype.get_theme_node = function () {
        const slider = style.mapped ? style.current : style.previous;
        return { get_foreground_color: () => fg, get_margin: () => 0, get_length: () => 10,
            lookup_double: () => [false, 0], lookup_color: name => name === '-slider-active-background-color' ? [true, slider] : [false, null] };
    };
    const main = env.context.imports.ui.main; main.themeManager = new env.GObject();
    try {
        const app = env.applet();
        const open = () => { app.menu.open(); style.mapped = true; app.view.root.emit('style-changed'); env.flush(); };
        const close = () => { app.menu.close(); style.mapped = false; env.flush(); };
        const accent = () => app.view.theme.accent?.background;
        open(); assert.equal(accent(), 'rgba(53,168,84,1)'); close();
        for (const [next, expected] of [[blue, 'rgba(31,158,222,1)'], [pink, 'rgba(229,73,128,1)']]) {
            style.previous = style.current; style.current = next;
            main.themeManager.emit('theme-set'); env.flush();
            open();
            assert.equal(accent(), expected, 'the accent follows the theme just chosen');
            close();
        }
        app.on_applet_removed_from_panel(); env.flush();
    } finally { env.Actor.prototype.get_theme_node = original; }
});

test('tile labels fill their text column, so a stale measured width never truncates them early', () => {
    // Muffin can report an earlier ellipsized width as the label's natural width; a START-aligned
    // label is then allocated that width and stays cut ("SEMDES-2…" with room to spare).
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush();
    const FILL = env.context.imports.gi.Clutter.ActorAlign.FILL;
    for (const id of ['wifi', 'bluetooth']) {
        const tile = app.view.tiles.get(id);
        assert.equal(tile.title.x_align, FILL, id + ' title');
        assert.equal(tile.subtitle.x_align, FILL, id + ' subtitle');
    }
    app.on_applet_removed_from_panel();
});
