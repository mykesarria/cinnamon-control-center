'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('battery level and charging state update both UI icons even if UPower keeps a coarse full icon', () => {
    const env = environment({ battery: true, brightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    env.batteryProxy.properties.IconName = 'battery-full-symbolic';
    const cases = [
        [75, 2, 'battery-level-80-symbolic', 'On battery', false],
        [75, 1, 'battery-level-80-charging-symbolic', 'Charging', true],
        [94, 1, 'battery-level-90-charging-symbolic', 'Charging', true],
        [95, 1, 'battery-full-charging-symbolic', 'Charging', true],
        [99, 1, 'battery-full-charging-symbolic', 'Charging', true],
        [100, 1, 'battery-full-charging-symbolic', 'Charging', true],
        [100, 4, 'battery-level-100-charged-symbolic', 'Fully charged', false],
        [99, 2, 'battery-level-100-symbolic', 'On battery', false],
        [75, 5, 'battery-level-80-symbolic', 'Not charging', false],
        [75, 6, 'battery-level-80-symbolic', 'Waiting to discharge', false],
        [0, 3, 'battery-level-0-symbolic', 'Fully discharged', false],
        [20, 0, 'battery-level-20-symbolic', 'Battery status unavailable', false]
    ];
    for (const [percentage, state, name, text, charging] of cases) {
        Object.assign(env.batteryProxy.properties, { Percentage: percentage, State: state });
        env.batteryProxy.emit('g-properties-changed'); env.flush();
        assert.equal(app.services.power.icon, name);
        assert.equal(app.services.power.charging, charging);
        assert.equal(app.services.power.batterySummary, percentage + '% · ' + text);
        assert.equal(app.view.batteryIcon.icon_name, name); assert.equal(app.panelIcons.get('battery').icon_name, name);
        assert.equal(app.view.battery.text, percentage + '%'); assert.equal(app.panelBatteryPercentage.text, percentage + '%');
    }
    app.on_applet_removed_from_panel();
});

test('all percentages, battery states, UPS and coarse levels use stock battery icon names', () => {
    const paths = ['/org/freedesktop/UPower/devices/battery_secondary', '/org/freedesktop/UPower/devices/ups_test'];
    const env = environment({ battery: true, powerDevices: paths.map((path, i) => ({ path, IsPresent: true,
        PowerSupply: true, Type: i === 0 ? 2 : 3, Percentage: 99, State: 1, BatteryLevel: 1 })) });
    const power = new env.CC.PowerService(); env.flush();
    // Catalog present in Mint/Adwaita, including inherited legacy symbolic icons.
    const stock = new Set([
        ...Array.from({ length: 11 }, (_, n) => `battery-level-${n * 10}-symbolic`),
        ...Array.from({ length: 10 }, (_, n) => `battery-level-${n * 10}-charging-symbolic`),
        'battery-full-charging-symbolic', 'battery-level-100-charged-symbolic', 'ac-adapter-symbolic',
        'battery-low-symbolic', 'battery-caution-symbolic', 'battery-good-symbolic', 'battery-full-symbolic', 'battery-missing-symbolic'
    ]);
    for (const state of [0, 1, 2, 3, 4, 5, 6]) {
        for (let percentage = 0; percentage <= 100; percentage++) {
            for (const limited of [false, true])
                assert.ok(stock.has(env.CC.batteryIcon(percentage, state, limited)), `${percentage}/${state}/${limited}`);
            Object.assign(env.batteryProxy.properties, { Percentage: percentage, State: state });
            for (const p of env.powerDeviceProxies.values()) Object.assign(p.properties, { Percentage: percentage, State: state });
            assert.ok(stock.has(power.icon));
            for (const row of power.batteryRows) assert.ok(stock.has(row.icon), `${row.key}/${percentage}/${state}`);
        }
    }
    assert.equal(env.CC.batteryIcon(94.99, 1), 'battery-level-90-charging-symbolic');
    assert.equal(env.CC.batteryIcon(95, 1), 'battery-full-charging-symbolic');
    for (const percentage of [NaN, Infinity, -1, 101])
        for (const state of [1, 2, 4]) assert.ok(stock.has(env.CC.batteryIcon(percentage, state)));
    for (const type of [2, 3]) {
        for (const level of [0, 1, 3, 4, 6, 7, 8, 99]) {
            Object.assign(env.batteryProxy.properties, { Type: type, Percentage: 99, State: 1, BatteryLevel: level });
            for (const p of env.powerDeviceProxies.values()) p.properties.BatteryLevel = level;
            assert.ok(stock.has(power.icon));
            for (const row of power.batteryRows) assert.ok(stock.has(row.icon));
        }
    }
    power.destroy();
});

test('battery header opens energy details and retains an explicit link to power settings', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    const button = app.view.batteryBox;
    assert.equal(button.can_focus, true); assert.equal(button.track_hover, true);
    assert.equal(button.y_align, env.context.imports.gi.St.Align.MIDDLE); assert.equal(button.y_fill, false);
    assert.equal(button.accessible_role, env.context.imports.gi.Atk.Role.PUSH_BUTTON);
    assert.equal(button.accessible_name, app.services.power.batterySummary + '. Energy');
    const calls = env.calls.length, writes = env.settingsWrites.length;
    button.emit('clicked', 0);
    assert.equal(app.menu.isOpen, true); assert.equal(app.view.current, 'power');
    assert.equal(env.calls.length, calls); assert.equal(env.settingsWrites.length, writes);
    app.view.detailActions.get_children().find(a => a.accessible_name === 'Power settings').emit('clicked');
    assert.equal(app.menu.isOpen, false); assert.deepEqual(env.launched.at(-1), ['cinnamon-settings', 'power']);
    app.on_applet_removed_from_panel();
});

test('battery removal transfers focus away from the disappearing header button', () => {
    const env = environment({ battery: true }); const app = env.applet(); app.menu.open(); env.flush();
    app.view.batteryBox.grab_key_focus(); env.batteryProxy.properties.IsPresent = false;
    env.batteryProxy.emit('g-properties-changed'); env.flush();
    assert.equal(app.view.batteryBox.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), app.view.settingsButton);
    assert.equal(app.menu.isOpen, true); assert.equal(app.panelIcons.has('battery'), false);
    app.on_applet_removed_from_panel();
});
