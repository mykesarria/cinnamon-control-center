'use strict';
// Seen live: with a theme that paints the active tile itself (-cc-use-css-label-colors) the accent-colored
// icon vanished on its own color; on light Mint themes it measured 1.9 to 2.7:1 and secondary text 3.3 to 4.4:1.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const light = value => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b);
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, k) => a.map((value, i) => value * (1 - k) + b[i] * k);
const parse = css => /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(css).slice(1).map(Number);

function open(t, foreground, accent, ownColors = false) {
    const env = environment({ wifi: true }), app = env.applet(); app.menu.open(); env.flush();
    const color = ([red, green, blue]) => ({ red, green, blue, alpha: 255 });
    const node = { get_foreground_color: () => color(foreground), lookup_double: () => [ownColors, ownColors ? 1 : 0], lookup_color: () => [true, color(accent)],
        get_length: () => 9, get_margin: () => 0, get_padding: () => 0, get_border_width: () => 0, get_horizontal_padding: () => 0 };
    app.view.root.get_theme_node = () => node; app.view.output.slider.actor.get_theme_node = () => node;
    app.view.applyTheme(); app.view.refresh(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    const glyph = () => { const image = app.view.tiles.get('wifi').image; app.view.theme.paintTileIcon(app.view.tiles.get('wifi').badge, image, true); return image.style; };
    const row = () => { const image = new env.context.imports.gi.St.Icon({}); app.view.theme.paintListIcon(image, true); return image.style; };
    return { app, glyph, row };
}

test('a theme that paints the tiles itself also decides their icon color', t => {
    const { glyph, row } = open(t, [120, 196, 240], [120, 196, 240], true);
    assert.equal(glyph() || '', '', 'the accent would vanish on the theme surface');
    assert.match(row(), /color: rgba/, 'rows inside pages keep the applet surface and its accent');
});

for (const [name, foreground, accent] of [['Mint-Y', [48, 48, 48], [53, 168, 84]], ['Mint-L', [30, 30, 30], [146, 179, 114]],
    ['Mint-X', [74, 74, 74], [53, 132, 228]], ['Mint-Y-Aqua', [48, 48, 48], [31, 158, 222]], ['a light third-party theme', [18, 50, 82], [21, 166, 240]]]) {
    test('active icons and secondary text stay readable on ' + name, t => {
        const { app, glyph, row } = open(t, foreground, accent), surface = [225, 225, 225], active = mix(surface, accent, 0.16);
        for (const style of [glyph(), row()]) {
            const color = parse(style).slice(0, 3);
            assert.ok(contrast(color, active) >= 3, style + ' ' + contrast(color, active).toFixed(2));
            assert.notDeepEqual(color, foreground, 'still tells ON from OFF by its color');
        }
        const [r, g, b, alpha] = parse(app.view.theme.dimCss);
        // The active tile and row are tinted with the accent, which takes some of the contrast away.
        for (const back of [surface, active])
            assert.ok(contrast(mix(back, [r, g, b], alpha), back) >= 4.5, app.view.theme.dimCss + ' ' + contrast(mix(back, [r, g, b], alpha), back).toFixed(2));
        assert.ok(alpha < 1, 'secondary text is still softer than the title');
    });
}

test('colors that already read well are left exactly as the theme defines them', t => {
    const { app, glyph } = open(t, [255, 255, 255], [53, 132, 228]);
    assert.match(glyph(), /color: rgba\(53,132,228,1\)/);
    assert.match(app.view.theme.dimCss, /rgba\(255,255,255,0\.68\)/);
});
