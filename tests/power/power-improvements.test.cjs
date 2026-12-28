'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const bat = '/org/freedesktop/UPower/devices/battery_BAT0';
const mouse = '/org/freedesktop/UPower/devices/mouse_test';
const batteryDevice = (extra = {}) => ({ path: bat, IsPresent: true, PowerSupply: true, Type: 2,
    Percentage: 80, State: 5, BatteryLevel: 1, Model: 'Laptop battery',
    ChargeThresholdSupported: true, ChargeThresholdSettingsSupported: 3,
    ChargeThresholdEnabled: false, ChargeEndThreshold: 80, ...extra });
const variant = (env, value) => new env.context.imports.gi.GLib.Variant('', value);

test('a hardware change during a brightness write is reconciled with a new read', () => {
    const env = environment({ brightness: true }); const power = new env.CC.PowerService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call;
    let finish;
    bus.call = (...args) => args[3] === 'SetPercentage' ? finish = args[9] : original(...args);
    power.setBrightness(.8); env.flush();
    env.backlightValues.screen = 35; env.screenProxy.emit('g-signal', ':power', 'Changed', variant(env, []));
    finish(bus, variant(env, [80])); env.flush();
    assert.equal(power.brightness, .35); assert.equal(power.error, ''); power.destroy();
});

test('queued slider writes are serialized and the latest requested value wins', () => {
    const env = environment({ brightness: true }); const power = new env.CC.PowerService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call, writes = [];
    bus.call = (...args) => args[3] === 'SetPercentage' ? writes.push(args) : original(...args);
    power.setBrightness(.7); env.flush(); power.setBrightness(.2); power.setBrightness(.9); env.flush();
    assert.equal(writes.length, 1);
    writes[0][9](bus, variant(env, [70])); env.flush();
    assert.equal(writes.length, 2); assert.equal(writes[1][4].deep_unpack()[0], 90);
    env.backlightValues.screen = 90; writes[1][9](bus, variant(env, [90])); env.flush();
    assert.equal(power.brightness, .9); power.destroy();
});

test('brightness replies from a lost daemon cannot revive stale values', () => {
    const env = environment({ brightness: true }); const power = new env.CC.PowerService(); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call; let finish;
    bus.call = (...args) => args[3] === 'SetPercentage' ? finish = args[9] : original(...args);
    power.setBrightness(.8); env.flush();
    env.screenProxy.g_name_owner = null; env.screenProxy.emit('notify::g-name-owner'); env.flush();
    finish(bus, variant(env, [80])); env.flush();
    assert.equal(power.brightnessAvailable, false); assert.equal(power.brightness, .6); power.destroy();
});

test('screen wheel adjustments use native hardware steps and keyboard has a toggle with level options', () => {
    const env = environment({ brightness: true, keyboardBrightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    const { Clutter } = env.context.imports.gi;
    app.view.brightness.slider._onScrollEvent(null, { get_scroll_direction: () => Clutter.ScrollDirection.UP });
    app.view.tiles.get('keyboard').main.emit('clicked'); env.flush();
    assert.equal(app.services.power.brightness, .7); assert.equal(app.services.power.keyboard.brightness, 0);
    assert.equal(env.calls.filter(c => c.method === 'StepUp').length, 1);
    assert.equal(env.calls.filter(c => c.method === 'SetBrightness').length, 1);
    assert.equal(env.calls.filter(c => c.method === 'SetPercentage').length, 0);
    app.on_applet_removed_from_panel();
});

test('keyboard brightness can turn off, screen slider keeps its safety floor, absent keyboards stay hidden', () => {
    const env = environment({ brightness: true, keyboardBrightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.services.power.keyboard.setLevel(0); app.services.power.setBrightness(0); env.flush();
    assert.equal(app.services.power.keyboard.brightness, 0); assert.equal(app.services.power.brightness, .01);
    assert.equal(app.view.tileKeys.includes('keyboard'), true);
    assert.equal(app.view.keyboardBrightness, undefined);
    app.on_applet_removed_from_panel();
    const absent = environment({ brightness: true }); const other = absent.applet(); other.menu.open(); absent.flush();
    assert.equal(other.view.tileKeys.includes('keyboard'), false); other.on_applet_removed_from_panel();
});

test('battery estimates follow charging/discharging state and unknown estimates are omitted', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    Object.assign(env.batteryProxy.properties, { TimeToEmpty: 8100 }); env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.match(app.services.power.batterySummary, /2 h 15 min remaining/);
    assert.match(app.view.batteryTooltip.text, /2 h 15 min remaining/);
    assert.match(app.view.batteryBox.accessible_name, /2 h 15 min remaining/);
    Object.assign(env.batteryProxy.properties, { State: 1, TimeToFull: 1200 });
    assert.match(app.services.power.batterySummary, /20 minutes until fully charged/);
    for (const time of [0, -1, NaN, Infinity]) {
        env.batteryProxy.properties.TimeToFull = time;
        assert.equal(app.services.power.batterySummary, '42% · Charging');
    }
    env.batteryProxy.properties.State = 4;
    assert.equal(app.services.power.icon, 'battery-level-100-charged-symbolic');
    app.on_applet_removed_from_panel();
});

test('charge-limited status distinguishes plugged in from charging and pending discharge', () => {
    const env = environment({ battery: true, powerDevices: [batteryDevice({ ChargeThresholdEnabled: true })] });
    const app = env.applet(); app.menu.open(); env.flush();
    Object.assign(env.batteryProxy.properties, { Percentage: 80, State: 5 }); env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.match(app.services.power.batterySummary, /Plugged in · charge limit reached/);
    assert.equal(app.view.batteryIcon.icon_name, 'ac-adapter-symbolic');
    env.batteryProxy.properties.State = 6;
    assert.match(app.services.power.batterySummary, /Waiting to discharge/);
    assert.doesNotMatch(app.services.power.batterySummary, /charge limit reached/);
    app.on_applet_removed_from_panel();
});

test('energy lists individual batteries, UPS and coarse peripheral levels without invented percentages', () => {
    const env = environment({ powerDevices: [batteryDevice(),
        { path: mouse, IsPresent: true, Type: 5, Model: 'Mouse\u202e', Percentage: 99, BatteryLevel: 3, State: 2 },
        { path: '/org/freedesktop/UPower/devices/ups_test', IsPresent: true, Type: 3, Percentage: 65, State: 2 },
        { path: '/org/freedesktop/UPower/devices/line_power', IsPresent: true, Type: 1 },
        { path: '/org/freedesktop/UPower/devices/battery_absent', IsPresent: false, Type: 2 }] });
    const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.batteryBox.visible, true, 'peripherals remain discoverable on desktops without a main battery');
    app.view.batteryBox.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'power'); assert.equal(app.view.list.items.size, 3);
    const row = app.services.power.batteryRows.find(r => r.key === mouse);
    assert.equal(row.name, 'Mouse'); assert.match(row.detail, /Low battery/); assert.doesNotMatch(row.detail, /99%/);
    assert.equal(row.canLimit, false); assert.equal(app.view.list.items.get(mouse).actionButton.visible, false);
    assert.equal(app.view.list.items.get(mouse).detail.clutter_text.line_wrap, true);
    assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
    app.on_applet_removed_from_panel();
});

test('UPower hotplug, removal and daemon restart release per-device signals', () => {
    const env = environment({ powerDevices: [batteryDevice()] }); const power = new env.CC.PowerService(); env.flush();
    const proxy = env.powerDeviceProxies.get(bat);
    assert.ok(proxy.signals.size > 0);
    env.upowerProxy.emit('g-signal', ':upower', 'DeviceRemoved', variant(env, [bat])); env.flush();
    assert.equal(power.batteryRows.length, 0); assert.equal(proxy.signals.size, 0);
    env.upowerProxy.emit('g-signal', ':upower', 'DeviceAdded', variant(env, [bat])); env.flush();
    assert.equal(power.batteryRows.length, 1);
    env.upowerProxy.g_name_owner = null; env.upowerProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(power.batteryRows.length, 0); assert.equal(proxy.signals.size, 0);
    env.upowerProxy.g_name_owner = ':new'; env.upowerProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(power.batteryRows.length, 1);
    power.destroy(); assert.equal(proxy.signals.size, 0); assert.equal(env.timers.size, 0);
});

test('a removal during enumeration cannot recreate the removed battery', () => {
    const env = environment({ powerDevices: [batteryDevice()] });
    const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let enumerate;
    bus.call = (...args) => args[3] === 'EnumerateDevices' ? enumerate = args[9] : original(...args);
    const power = new env.CC.PowerService(); env.flush();
    env.upowerProxy.emit('g-signal', ':upower', 'DeviceRemoved', variant(env, [bat]));
    enumerate(bus, variant(env, [[bat]])); env.flush(); assert.equal(power.batteryRows.length, 0); power.destroy();
});

test('charge limits are explicit, restricted to supported system batteries, and read back', () => {
    const env = environment({ powerDevices: [batteryDevice()] }); const app = env.applet(); app.menu.open(); app.view.show('power'); env.flush();
    assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
    app.view.list.items.get(bat).actionButton.emit('clicked');
    env.flush();
    const writes = env.calls.filter(c => c.method === 'EnableChargeThreshold');
    assert.equal(writes.length, 1); assert.equal(writes[0].objectPath, bat);
    assert.deepEqual(Array.from(writes[0].params.deep_unpack()), [true]);
    assert.equal(app.services.power.batteryRows.find(r => r.key === bat).limited, true);
    assert.equal(app.services.power.busy, false); assert.equal(app.services.power.error, '');
    env.powerDeviceProxies.get(bat).properties.ChargeThresholdSupported = false;
    app.services.power.setChargeLimit(bat, false); env.flush();
    assert.equal(env.calls.filter(c => c.method === 'EnableChargeThreshold').length, 1);
    app.on_applet_removed_from_panel();
});

test('charge-limit actions require advertised settings, including after reload and capability changes', () => {
    for (const settings of [undefined, null, 0, 8, -1, 1.5, '3', true, NaN, Infinity, 0x100000003, 1, 2, 3, 4, 6, 7, 11]) {
        const env = environment({ powerDevices: [batteryDevice({ ChargeThresholdSettingsSupported: settings })] });
        const power = new env.CC.PowerService(); env.flush();
        const supported = [1, 2, 3, 4, 6, 7, 11].includes(settings);
        assert.equal(power.batteryRows[0].canLimit, supported, String(settings));
        assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
        if (!supported) {
            power.setChargeLimit(bat, true); env.flush();
            assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
        }
        power.destroy();
    }
    const env = environment({ powerDevices: [batteryDevice({ ChargeThresholdSettingsSupported: undefined,
        ChargeThresholdEnabled: true })] });
    for (let reload = 0; reload < 2; reload++) {
        const app = env.applet(); app.menu.open(); app.view.show('power'); env.flush();
        const action = app.view.list.items.get(bat).actionButton;
        assert.equal(action.visible, false, 'legacy boolean alone must not expose an action');
        assert.match(app.services.power.batteryRows[0].detail, /Charge limit enabled.*80%/);
        action.emit('clicked'); env.flush();
        assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
        if (reload === 1) {
            const p = env.powerDeviceProxies.get(bat);
            p.properties.ChargeThresholdSettingsSupported = 3;
            p.emit('g-properties-changed', variant(env, { ChargeThresholdSettingsSupported: 3 }), []); env.flush();
            assert.equal(action.visible, true);
            delete p.properties.ChargeThresholdSettingsSupported;
            p.emit('g-properties-changed', variant(env, {}), ['ChargeThresholdSettingsSupported']); env.flush();
            assert.equal(action.visible, false);
        }
        app.on_applet_removed_from_panel(); env.flush();
    }
});

test('a native UPower write failure withdraws the action until the device or service is replaced', () => {
    const env = environment({ powerDevices: [batteryDevice()] }), app = env.applet();
    env.context.imports.gi.Gio.DBusError = { get_remote_error: error => error.remote || null };
    app.menu.open(); app.view.show('power'); env.flush();
    const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call;
    const failure = { code: 36, remote: 'org.freedesktop.UPower.GeneralError',
        message: 'failed on setting charging threshold: private driver path: Erro de entrada/saída' };
    bus.call = (...args) => args[3] === 'EnableChargeThreshold' ?
        env.queue.push(() => args[9](bus, { error: failure })) : call(...args);
    const action = app.view.list.items.get(bat).actionButton;
    action.emit('clicked'); assert.equal(app.services.power.busy, true); env.flush();
    assert.equal(app.services.power.batteryRows.find(r => r.key === bat).limited, false);
    assert.match(app.services.power.error, /UPower could not write/);
    assert.equal(app.view.errorLabel.text, app.services.power.error); assert.equal(app.view.errorBox.visible, true);
    assert.doesNotMatch(app.view.errorLabel.text, /private driver path/);
    assert.match(app.services.power.batteryRows.find(r => r.key === bat).detail, /Charge limit disabled/);
    assert.equal(app.services.power.batteryRows.find(r => r.key === bat).canLimit, false);
    assert.match(app.services.power.batteryRows.find(r => r.key === bat).detail, /Charge limit unavailable/);
    assert.equal(action.visible, false);
    app.services.power.setChargeLimit(bat, true); env.flush();
    assert.equal(app.services.power.busy, false);
    app.services.power.clearError(); env.flush();
    assert.equal(action.visible, false);
    const proxy = env.powerDeviceProxies.get(bat);
    proxy.emit('g-properties-changed', variant(env, { Percentage: 70 }), []); env.flush();
    assert.equal(action.visible, false);
    proxy.emit('g-properties-changed', variant(env, { ChargeThresholdSettingsSupported: 3 }), []); env.flush();
    assert.equal(action.visible, true);
    action.emit('clicked'); env.flush(); assert.equal(action.visible, false);
    assert.equal(app.services.power.busy, false);
    for (const error of [{ ...failure, message: 'not authorized' }, { ...failure, remote: 'another.Service.GeneralError' }])
        assert.doesNotMatch(env.CC.operationError('charge limit', error), /UPower could not write/);
    bus.call = call;
    env.upowerProxy.g_name_owner = ':fixed'; env.upowerProxy.emit('notify::g-name-owner'); env.flush();
    const restored = app.view.list.items.get(bat).actionButton;
    assert.equal(restored.visible, true); restored.emit('clicked'); env.flush();
    assert.equal(app.services.power.batteryRows.find(r => r.key === bat).limited, true);
    assert.equal(restored.label, 'Disable charge limit'); assert.equal(app.services.power.error, '');
    assert.equal(app.view.errorBox.visible, false);
    app.on_applet_removed_from_panel(); env.flush();
});

test('unsupported batteries have no action and unavailable native methods are not retried', () => {
    for (const supported of [false, undefined]) {
        const env = environment({ powerDevices: [batteryDevice({ ChargeThresholdSupported: supported })] });
        const app = env.applet(); app.menu.open(); app.view.show('power'); env.flush();
        assert.equal(app.view.list.items.get(bat).actionButton.visible, false);
        app.services.power.setChargeLimit(bat, true); env.flush();
        assert.equal(env.calls.some(c => c.method === 'EnableChargeThreshold'), false);
        app.on_applet_removed_from_panel();
    }
    for (const name of ['org.freedesktop.UPower.NotSupported', 'org.freedesktop.DBus.Error.UnknownMethod', 'AccessDenied', 'Timeout']) {
        const env = environment({ powerDevices: [batteryDevice()] }), power = new env.CC.PowerService(); env.flush();
        const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call; let writes = 0;
        bus.call = (...args) => {
            if (args[3] !== 'EnableChargeThreshold') return call(...args);
            writes++; const error = new Error(); error.name = name;
            env.queue.push(() => args[9](bus, { error }));
        };
        power.setChargeLimit(bat, true); env.flush();
        const recoverable = ['AccessDenied', 'Timeout'].includes(name);
        assert.equal(power.batteryRows[0].canLimit, recoverable);
        power.setChargeLimit(bat, true); env.flush();
        assert.equal(writes, recoverable ? 2 : 1); power.destroy();
    }
});

test('failed or unconfirmed charge-limit writes do not claim success', () => {
    for (const fail of [true, false]) {
        const env = environment({ powerDevices: [batteryDevice()] }); const power = new env.CC.PowerService(); env.flush();
        const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call;
        bus.call = (...args) => {
            if (args[3] !== 'EnableChargeThreshold') return original(...args);
            const error = new Error(); error.name = 'AccessDenied';
            args[9](bus, fail ? { error } : variant(env, []));
        };
        power.setChargeLimit(bat, true); env.flush();
        assert.equal(power.batteryRows[0].limited, false); assert.equal(power.busy, false);
        assert.match(power.error, fail ? /Permission denied/ : /Could not change the battery charge limit/); power.destroy();
    }
});

test('both profile APIs expose descriptions, limitation reasons and sanitized application holds', () => {
    for (const powerProfilesApi of ['modern', 'legacy']) {
        const env = environment({ powerProfiles: true, powerProfilesApi }); const app = env.applet(); app.menu.open(); env.flush();
        Object.assign(env.powerProfilesProxy.properties, { ActiveProfile: 'performance', PerformanceDegraded: 'high-operating-temperature',
            ActiveProfileHolds: [{ Profile: 'performance', ApplicationId: 'test\u202e-app.desktop', Reason: 'Rendering\nvideo' },
                { Profile: 'unknown', ApplicationId: 'bad.desktop' }] });
        env.powerProfilesProxy.emit('g-properties-changed'); env.flush(); app.view.show('power-mode');
        assert.match(app.view.tiles.get('power-mode').subtitle.text, /Performance · Limited/);
        assert.match(app.services.powerMode.degradation, /high temperature/);
        assert.ok(app.services.powerMode.modes.every(m => m.detail));
        assert.equal(app.services.powerMode.holds.length, 1);
        assert.equal(app.services.powerMode.holds[0].name.includes('\u202e'), false);
        assert.match(app.services.powerMode.holds[0].detail, /Rendering video/);
        assert.equal(app.view.list.items.has('degraded'), true);
        env.powerProfilesProxy.properties.PerformanceDegraded = 'new-reason';
        assert.equal(app.services.powerMode.degradation, 'Performance is temporarily limited');
        env.powerProfilesProxy.properties.PerformanceDegraded = '';
        assert.equal(app.services.powerMode.degradation, '');
        app.on_applet_removed_from_panel();
    }
});

test('charge-limit readback never overwrites a newer property change or a removed device', () => {
    for (const remove of [false, true]) {
        const env = environment({ powerDevices: [batteryDevice()] }); const power = new env.CC.PowerService(); env.flush();
        const bus = env.context.imports.gi.Gio.DBus.system, original = bus.call; let readback;
        bus.call = (...args) => args[3] === 'Get' ? readback = args[9] : original(...args);
        power.setChargeLimit(bat, true); env.flush();
        if (remove) env.upowerProxy.emit('g-signal', ':upower', 'DeviceRemoved', variant(env, [bat]));
        else {
            const p = env.powerDeviceProxies.get(bat); p.properties.ChargeThresholdEnabled = false; p.emit('g-properties-changed');
        }
        readback(bus, variant(env, [variant(env, true)])); env.flush();
        assert.equal(power.busy, false); assert.equal(Boolean(power.error), !remove);
        assert.equal(power.batteryRows.some(r => r.limited), false); power.destroy();
    }
});

test('drag completion refreshes the quantized hardware value and keyboard errors surface in the shared UI', () => {
    const env = environment({ brightness: true, keyboardBrightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.brightness.slider._dragging = true;
    app.view.brightness.slider.setValue(.78); env.backlightValues.screen = 75;
    app.services.power.readBrightness(); env.flush();
    assert.equal(app.view.brightness.slider.value, .78);
    app.view.brightness.slider._dragging = false; app.view.brightness.slider.emit('drag-end'); env.flush();
    assert.equal(app.view.brightness.slider.value, .75);
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call;
    bus.call = (...args) => args[3] === 'SetBrightness' ? args[9](bus, { error: new Error('WriteFailed') }) : original(...args);
    app.services.power.keyboard.setLevel(0); env.flush();
    assert.equal(app.services.power.error, 'Could not change brightness.'); assert.equal(app.view.errorBox.visible, true);
    app.services.power.clearError(); env.flush(); assert.equal(app.view.errorBox.visible, false);
    app.on_applet_removed_from_panel(); assert.equal(env.timers.size, 0); assert.equal(app.view.batteryTooltip.destroyed, true);
});

test('coarse main battery levels never become a precise percentage in the header or panel', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    Object.assign(env.batteryProxy.properties, { BatteryLevel: 3, Percentage: 99 });
    env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.battery.text, 'Battery'); assert.equal(app.panelBatteryPercentage.text, '');
    assert.match(app.services.power.batterySummary, /Low battery/);
    assert.equal(app.view.batteryIcon.icon_name, 'battery-low-symbolic');
    app.on_applet_removed_from_panel();
});

test('a degraded Performance profile does not mark the other profiles as limited, and several reasons stay generic', () => {
    const env = environment({ powerProfiles: true }); const app = env.applet(); app.menu.open(); env.flush();
    Object.assign(env.powerProfilesProxy.properties, { ActiveProfile: 'balanced', PerformanceDegraded: 'lap-detected' });
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    const tile = app.view.tiles.get('power-mode'), mode = app.services.powerMode;
    assert.equal(tile.subtitle.text, 'Balanced', 'the daemon reports it whatever the active profile');
    assert.equal(mode.limited, false);
    assert.doesNotMatch(tile.main.accessible_name, /lap|limited/i);
    app.view.show('power-mode'); env.flush();
    assert.equal(app.view.list.items.has('degraded'), true, 'the page still explains why Performance is limited');
    env.powerProfilesProxy.properties.PerformanceDegraded = 'lap-detected,high-operating-temperature';
    assert.equal(mode.degradation, 'Performance is temporarily limited');
    env.powerProfilesProxy.properties.PerformanceDegraded = ' lap-detected ';
    assert.match(mode.degradation, /on your lap/);
    app.on_applet_removed_from_panel(); env.flush();
});

const actionNames = view => view.detailActions.children.filter(child => child.visible && child.accessible_name).map(child => child.accessible_name);

test('a PC without batteries offers no battery page; plugging a wireless mouse brings it', () => {
    const env = environment({ powerProfiles: true, powerDevices: [] });
    const app = env.applet(); app.menu.open(); env.flush(); app.view.show('power-mode'); env.flush();
    assert.deepEqual(actionNames(app.view), ['Power settings']);
    app.on_applet_removed_from_panel(); env.flush();
    const other = environment({ powerProfiles: true, powerDevices: [{ path: mouse, IsPresent: true, Type: 5, Percentage: 60, BatteryLevel: 1, State: 2 }] });
    const second = other.applet(); second.menu.open(); other.flush(); second.view.show('power-mode'); other.flush();
    assert.deepEqual(actionNames(second.view), ['Energy', 'Power settings']);
    other.upowerProxy.emit('g-signal', ':upower', 'DeviceRemoved', variant(other, [mouse])); other.flush();
    assert.deepEqual(actionNames(second.view), ['Power settings'], 'and unplugging it takes the page away while it is open');
    second.on_applet_removed_from_panel(); other.flush();
});

test('without a system battery the header shows the device that has one, never a battery of the PC', () => {
    const header = devices => {
        const env = environment({ powerDevices: devices }), app = env.applet(); app.menu.open(); env.flush();
        const view = app.view, shown = [view.batteryBox.visible, view.batteryIcon.icon_name, view.battery.visible ? view.battery.text : null, view.batteryBox.accessible_name];
        app.on_applet_removed_from_panel(); env.flush(); return shown;
    };
    const wireless = { path: mouse, IsPresent: true, Type: 5, Model: 'M185', Percentage: 60, BatteryLevel: 1, State: 2 };
    const keyboard = { path: '/org/freedesktop/UPower/devices/keyboard_test', IsPresent: true, Type: 6, Model: 'K270', Percentage: 25, BatteryLevel: 1, State: 2 };
    assert.deepEqual(header([wireless]), [true, 'input-mouse-symbolic', '60%', 'M185: 60% · On battery. Energy']);
    assert.deepEqual(header([wireless, keyboard]).slice(0, 3), [true, 'input-keyboard-symbolic', '25%'], 'the one closest to running out');
    assert.deepEqual(header([{ ...wireless, BatteryLevel: 6, Percentage: 55 }]).slice(0, 3), [true, 'input-mouse-symbolic', null], 'no invented percentage');
    assert.equal(header([])[0], false);
});
