'use strict';
// Every icon and text inside a card starts on one inner line, and every trailing arrow ends on another.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment } = require('../harness.cjs');
const css = fs.readFileSync(path.join(__dirname, '../../package/stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Padding of the last rule for exactly this selector, as [top, right, bottom, left]. */
function padding(selector) {
    let found = null;
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        if (!selectors.split(',').some(item => item.trim() === selector)) continue;
        const value = body.match(/(?:^|;|\s)padding:\s*([^;]+);/)?.[1];
        if (value) found = value.trim().split(/\s+/).map(parseFloat);
    }
    assert.ok(found, 'no padding for ' + selector);
    const [top, right = top, bottom = top, left = right] = found;
    return [top, right, bottom, left];
}

test('both kinds of tile arrow end on the same line', () => {
    assert.equal(padding('.cc-tile')[1] + padding('.cc-navigate-icon')[1], padding('.cc-tile-arrow')[1]);
    assert.equal(padding('.cc-tile-narrow .cc-tile')[1] + padding('.cc-tile-narrow .cc-navigate-icon')[1],
        padding('.cc-tile-narrow .cc-tile-arrow')[1]);
});

test('an empty page starts its card on the same line as a list row', () => {
    assert.equal(padding('.cc-empty-card')[3], padding('.cc-selectable-row')[3]);
});

test('text outside the cards starts on the line of the section headings', () => {
    assert.equal(padding('.cc-help')[3], padding('.cc-section-heading')[3]);
    assert.equal(padding('.cc-detail .cc-level-title')[3], padding('.cc-section-heading')[3]);
});

test('the explanation of an empty page wraps instead of being cut', t => {
    const env = environment({ wifi: true }), app = env.applet(), { Pango } = env.context.imports.gi;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    for (const label of [app.view.detailEmptyInfo, app.view.wifiEmptyInfo]) {
        assert.equal(label.clutter_text.line_wrap, true);
        assert.equal(label.clutter_text.ellipsize, Pango.EllipsizeMode.NONE);
    }
});
