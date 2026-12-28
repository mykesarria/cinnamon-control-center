'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('the stock panel tooltip is bounded without replacing its theme or native anchoring', () => {
    const env = environment(), area = { x: -400, y: -200, width: 400, height: 300 };
    env.context.imports.ui.main.layoutManager.findMonitorForActor = () => area;
    const bubble = new env.Actor({ naturalWidth: 1200, naturalHeight: 60 });
    const tooltip = { _tooltip: bubble, visible: false,
        show() { bubble.set_position(-1000, -300); this.visible = true; } };
    const show = tooltip.show;
    env.context.imports.ui.applet.Applet.prototype._applet_tooltip = tooltip;
    const app = env.applet(); env.flush(); tooltip.show();
    assert.equal(bubble.x, area.x); assert.equal(bubble.width, area.width);
    assert.ok(bubble.y >= area.y && bubble.y + bubble.height <= area.y + area.height);
    assert.equal(bubble.style, undefined); assert.equal(bubble.clutter_text.line_wrap, undefined);
    area.width = 1600; tooltip.show();
    assert.equal(bubble.width, 1200, 'a later larger monitor uses the natural width again');
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(tooltip.show, show); assert.equal(env.timers.size, 0);
});
