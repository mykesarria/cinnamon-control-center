'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('CSS secondary text is opt-in and reverts to native dimming on theme changes', () => {
    const { CC } = environment();
    const style = new CC.UIStyle();
    const label = style.label('Connected', 'cc-tile-subtitle', true);
    label.set_style('max-width: 90px;');
    for (const [found, value] of [[false, 0], [true, 0], [true, 1], [false, 0]]) {
        let cssLabelsEnabled = null;
        const root = { change_style_pseudo_class: (name, active) => {
            assert.equal(name, 'css-labels'); cssLabelsEnabled = active;
        }, get_theme_node: () => ({
            get_foreground_color: () => ({ red: 120, green: 196, blue: 240 }),
            lookup_double: (name, inherit) => {
                assert.equal(name, '-cc-use-css-label-colors');
                assert.equal(inherit, false);
                return [found, value];
            }
        }) };
        const slider = { get_theme_node: () => ({
            lookup_color: () => [true, { red: 120, green: 196, blue: 240, alpha: 255 }]
        }) };
        const palette = CC.probeTheme(root, slider);
        assert.equal(cssLabelsEnabled, found && value === 1);
        assert.equal(palette.dim, found && value === 1 ? null : 'rgba(120,196,240,0.68)');
        assert.equal(palette.text, 'rgba(120,196,240,1)');
        assert.ok(palette.accent);
        style.setDimColor(palette.dim);
        assert.match(label.style, /max-width: 90px;/);
        assert.equal(/color:/.test(label.style), !(found && value === 1));
    }
});

// Seen live with Mint-X, whose slider is drawn from images: get_color() logs a St-WARNING for each color it lacks.
test('a theme without slider colors is asked without a warning and keeps the applet\'s own slider', () => {
    const { CC } = environment(), warnings = [];
    const colors = { '-slider-active-background-color': { red: 53, green: 132, blue: 228, alpha: 255 } };
    const probe = defined => {
        const root = { change_style_pseudo_class() {}, get_theme_node: () => ({ get_foreground_color: () => ({ red: 74, green: 74, blue: 74 }),
            lookup_double: () => [false, 0] }) };
        const lookup = name => defined[name] ? [true, defined[name]] : [false, { red: 0, green: 0, blue: 0, alpha: 0 }];
        return CC.probeTheme(root, { get_theme_node: () => ({ lookup_color: (name, inherit) => { assert.equal(inherit, false); return lookup(name); },
            get_color: name => { const [found, color] = lookup(name); if (!found) warnings.push(name); return color; } }) });
    };
    assert.equal(probe({}).sliderFallback, true, 'an unpainted slider is painted by the applet');
    assert.equal(probe({}).accent, null);
    const painted = probe(colors);
    assert.equal(painted.sliderFallback, false);
    assert.ok(painted.accent);
    assert.deepEqual(warnings, []);
});
