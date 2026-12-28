'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('panel indicator sweep: every edge, both modes, battery text and orientation changes stay consistent', () => {
    const env0 = environment(), S = env0.context.imports.gi.St.Side;
    for (const side of [S.TOP, S.BOTTOM, S.LEFT, S.RIGHT]) for (const mode of ['grouped', 'compact']) for (const percentage of [true, false]) for (const battery of [true, false]) {
        const env = environment({ brightness: true, mpris: true, battery });
        const app = env.applet(1, side);
        app.preferences.set('panel-mode', mode); app.preferences.set('show-battery-percentage', percentage); env.flush();
        const children = app.panelBox.get_children();
        const icons = children.filter(child => child.icon_name);
        const label = `${side}/${mode}/${percentage}/${battery}`;
        assert.equal(app.panelBox.vertical, side === S.LEFT || side === S.RIGHT, label);
        assert.ok(icons.length >= 1, label);
        assert.equal(new Set(icons.map(i => i.icon_name)).size, icons.length, 'no duplicate icon ' + label);
        if (mode === 'compact') assert.deepEqual(icons.map(i => i.icon_name), ['preferences-system-symbolic'], label);
        assert.match(app.lastPanelTooltip, /^Control Center(\n.+)+$/, label);
        assert.equal(app.services.power.hasBattery, battery, label);
        // The percentage follows the battery icon: no battery, or the compact mode, shows none.
        assert.equal(children.includes(app.panelBatteryPercentage), mode === 'grouped' && percentage && battery, label);
        assert.equal(icons.some(i => /^battery-/.test(i.icon_name)), mode === 'grouped' && battery, label);
        // Turning the panel moves the icons to the new axis without duplicating them.
        const turned = side === S.TOP ? S.LEFT : S.TOP;
        app.on_orientation_changed(turned); env.flush();
        assert.equal(app.panelBox.vertical, turned === S.LEFT, label);
        assert.equal(app.panelBox.get_children().filter(c => c.icon_name).length, icons.length, label);
        app.menu.open(); env.flush(); app.menu.close(); env.flush();
        app.on_applet_removed_from_panel(); env.flush();
        assert.equal(env.timers.size, 0, label);
    }
});
