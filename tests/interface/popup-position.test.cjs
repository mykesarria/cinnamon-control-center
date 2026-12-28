'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('floating panels anchor the popup to their actual rectangle on every side', () => {
    const env = environment(), S = env.context.imports.gi.St.Side;
    const area = { x: 0, y: 0, width: 1920, height: 1080 };
    env.context.global.workspace_manager.get_active_workspace = () => ({ get_work_area_for_monitor: () => area });
    for (const side of [S.TOP, S.BOTTOM, S.LEFT, S.RIGHT]) {
        const app = env.applet(side + 1, side);
        app.menu.actor.get_theme_node = () => ({ get_margin: () => 2 });
        app.panel = { actor: new env.Actor({ x: 100, y: 100, width: 44, height: 44 }) };
        Object.assign(app.menu.actor, { x: 700, y: 300, width: 400, height: 250 });
        const expected = { [S.TOP]: [700, 144], [S.BOTTOM]: [700, 144], [S.LEFT]: [144, 300], [S.RIGHT]: [144, 300] };
        assert.deepEqual([...app.menu._calculatePosition()], expected[side]);
        assert.equal(app.menu.sideFlipped, false, 'use the opposite side if the preferred side would overlap');
        Object.assign(app.panel.actor, { x: 1000, y: 700 });
        const moved = { [S.TOP]: [700, 744], [S.BOTTOM]: [700, 450], [S.LEFT]: [1044, 300], [S.RIGHT]: [600, 300] };
        assert.deepEqual([...app.menu._calculatePosition()], moved[side], 'follow the panel, not its distance to the screen edge');
        app.on_applet_removed_from_panel();
    }
});

test('panel geometry is transformed and popup positioning respects work areas, flips and other monitors', () => {
    const env = environment(), S = env.context.imports.gi.St.Side, app = env.applet(16, S.TOP);
    app.menu.actor.get_theme_node = () => ({ get_margin: () => 2 * (env.context.global.ui_scale || 1) });
    const area = { x: 2000, y: -1080, width: 1600, height: 1000 };
    const panel = new env.Actor(); app.panel = { actor: panel };
    panel.get_transformed_position = () => [2200, -180];
    panel.get_transformed_size = () => [1000, 40];
    env.context.imports.ui.main.layoutManager.findMonitorForActor = source => {
        assert.equal(source, panel); return { index: 1, x: 1920, y: -1080, width: 1920, height: 1080 };
    };
    env.context.global.workspace_manager.get_active_workspace = () => ({ get_work_area_for_monitor: index => {
        assert.equal(index, 1); return area;
    } });
    Object.assign(app.menu.actor, { x: 3500, y: -1200, width: 500, height: 300 });
    app.menu.sideFlipped = true;
    assert.deepEqual([...app.menu._calculatePosition()], [3100, -480], 'native flip is kept and neighboring panel bounds are respected');
    app.menu.sideFlipped = false;
    assert.deepEqual([...app.menu._calculatePosition()], [3100, -480], 'actual free space corrects a stale native flip decision');
    env.context.global.ui_scale = 2;
    assert.deepEqual([...app.menu._calculatePosition()], [3100, -480], 'stage dimensions must not be scaled twice');
    app.on_applet_removed_from_panel();
});

test('detached or unavailable panels preserve native positioning without premature measurements', () => {
    const env = environment(), app = env.applet();
    Object.assign(app.menu.actor, { x: 500, y: 300 });
    assert.deepEqual([...app.menu._calculatePosition()], [500, 300]);
    app.panel = { actor: new env.Actor() }; app.panel.actor.get_stage = () => null;
    app.panel.actor.get_transformed_position = () => { throw new Error('detached panel measured'); };
    assert.deepEqual([...app.menu._calculatePosition()], [500, 300]);
    app.panel.actor.get_stage = () => env.context.global.stage;
    env.context.imports.ui.main.layoutManager.findMonitorForActor = () => null;
    assert.deepEqual([...app.menu._calculatePosition()], [500, 300]);
    app.on_applet_removed_from_panel();
});

test('custom distance measures the visible gap on every side, including theme margins and HiDPI', () => {
    const env = environment(), S = env.context.imports.gi.St.Side;
    env.context.global.workspace_manager.get_active_workspace = () => ({
        get_work_area_for_monitor: () => ({ x: 0, y: 0, width: 1920, height: 1080 }) });
    for (const side of [S.TOP, S.BOTTOM, S.LEFT, S.RIGHT]) {
        const app = env.applet(side + 1, side), horizontal = side === S.TOP || side === S.BOTTOM;
        app.panel = { actor: new env.Actor({ x: 800, y: 500, width: horizontal ? 500 : 44, height: horizontal ? 44 : 500 }) };
        Object.assign(app.menu.actor, { x: 700, y: 300, width: 400, height: 250 });
        for (const scale of [1, 2]) for (const gap of [0, 2, 4, 16, 32]) {
            env.context.global.ui_scale = scale;
            const margins = { [S.TOP]: 6 * scale, [S.BOTTOM]: 10 * scale, [S.LEFT]: 4 * scale, [S.RIGHT]: 8 * scale };
            app.menu.actor.get_theme_node = () => ({ get_margin: edge => margins[edge] });
            app.preferences.set('popup-gap', gap);
            const [x, y] = app.menu._calculatePosition();
            const measured = side === S.TOP ? y + margins[S.TOP] - 544 :
                side === S.BOTTOM ? 500 - (y + 250 - margins[S.BOTTOM]) :
                side === S.LEFT ? x + margins[S.LEFT] - 844 : 800 - (x + 400 - margins[S.RIGHT]);
            assert.equal(measured, gap * scale, 'distance applies only once to the visible near edge');
            assert.equal(horizontal ? x : y, horizontal ? 700 : 300, 'distance does not shift the along-panel alignment');
        }
        app.on_applet_removed_from_panel();
    }
});

test('distance has a close default, safe bounds and independent instance values', () => {
    const env = environment(), app = env.applet(16), other = env.applet(17);
    assert.equal(app.option('popup-gap'), 2);
    for (const [value, expected] of [[NaN, 2], [Infinity, 2], ['12', 2], [null, 2], [-12, 0], [900, 32], [2.8, 3], [0, 0]]) {
        app.preferences.set('popup-gap', value); assert.equal(app.menu.panelGap(), expected);
        assert.equal(other.menu.panelGap(), 2);
    }
    app.preferences.set('popup-gap', 32); app.resetPopupSize(); assert.equal(app.menu.panelGap(), 2);
    app.on_applet_removed_from_panel(); other.on_applet_removed_from_panel();
});

test('zero distance really touches edge panels even when their work area excludes the theme margin', () => {
    const env = environment(), S = env.context.imports.gi.St.Side;
    for (const side of [S.TOP, S.BOTTOM, S.LEFT, S.RIGHT]) {
        const app = env.applet(side + 1, side), horizontal = side === S.TOP || side === S.BOTTOM;
        const area = { x: side === S.LEFT ? 44 : 0, y: side === S.TOP ? 44 : 0,
            width: horizontal ? 1920 : 1876, height: horizontal ? 1036 : 1080 };
        env.context.global.workspace_manager.get_active_workspace = () => ({ get_work_area_for_monitor: () => area });
        app.panel = { actor: new env.Actor({ x: side === S.RIGHT ? 1876 : 0, y: side === S.BOTTOM ? 1036 : 0,
            width: horizontal ? 1920 : 44, height: horizontal ? 44 : 1080 }) };
        Object.assign(app.menu.actor, { x: 500, y: 400, width: 400, height: 250 });
        app.menu.actor.get_theme_node = () => ({ get_margin: () => 2 });
        app.preferences.set('popup-gap', 0);
        const [x, y] = app.menu._calculatePosition();
        const gap = side === S.TOP ? y + 2 - 44 : side === S.BOTTOM ? 1036 - (y + 250 - 2) :
            side === S.LEFT ? x + 2 - 44 : 1876 - (x + 400 - 2);
        assert.equal(gap, 0);
        assert.ok(x + 2 >= area.x && x + 400 - 2 <= area.x + area.width);
        assert.ok(y + 2 >= area.y && y + 250 - 2 <= area.y + area.height);
        app.on_applet_removed_from_panel();
    }
});
