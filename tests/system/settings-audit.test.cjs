'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment } = require('../harness.cjs');
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package/settings-schema.json'), 'utf8'));

test('every applet option survives hostile saved values: no throw, bounded size, safe header', () => {
    const garbage = [null, undefined, NaN, -Infinity, 1e12, -5, '', 'x'.repeat(5000), '‮\u0000bad', {}, [], true, 3.7];
    const keys = Object.keys(schema).filter(key => schema[key].type && !['label', 'button', 'custom', 'layout'].includes(schema[key].type));
    for (const value of garbage) {
        const env = environment({ brightness: true, keyboardBrightness: true, mpris: true, ddc: true, displays: true });
        const app = env.applet(); app.menu.open(); env.flush();
        for (const key of keys) {
            if (['shortcut-order', 'custom-shortcuts'].includes(key) && value !== null && !Array.isArray(value) && typeof value !== 'object') continue;
            app.preferences.set(key, value); env.flush();
        }
        app.view.fit(); app.view.refresh(); env.flush();
        assert.ok(app.view.width >= 154 && app.view.width <= 800, 'width ' + app.view.width + ' for ' + String(value));
        assert.ok(app.view.homeIcon.icon_size >= 16 && app.view.homeIcon.icon_size <= 48);
        assert.equal(/[\u0000-\u001f‮]/.test(app.view.title.text), false);
        assert.ok(app.view.pageSize() >= 1 && app.view.pageSize() <= 12);
        for (const page of ['home', 'displays', 'keyboard']) { app.view.show(page); env.flush(); }
        app.menu.close(); env.flush();
        app.on_applet_removed_from_panel(); env.flush();
        assert.equal(env.timers.size, 0);
    }
});

test('each preference appears once in the settings window and every option is reachable', () => {
    const layout = schema['preferences-layout'], seen = new Map();
    for (const [id, entry] of Object.entries(layout)) if (entry && Array.isArray(entry.keys) && entry.type === 'section')
        for (const key of entry.keys) seen.set(key, [...(seen.get(key) || []), id]);
    const shortcutIds = schema['shortcut-order'].default.map(entry => 'show-' + entry.id);
    for (const key of shortcutIds) seen.set(key, [...(seen.get(key) || []), 'shortcut-order-editor']);
    const duplicates = [...seen].filter(([, places]) => places.length > 1);
    assert.deepEqual(duplicates, [], 'one switch per setting: a second copy looks like a separate option');
    const internal = new Set(['preferences-layout', 'shortcut-order', 'custom-shortcuts']);
    const unreachable = Object.keys(schema).filter(key => !internal.has(key) && !seen.has(key));
    assert.deepEqual(unreachable, []);
});
