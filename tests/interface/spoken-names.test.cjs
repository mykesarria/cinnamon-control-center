'use strict';
// A screen reader user moves with Tab and hears only names: every stop needs one, and no two on a page may sound the same.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const PAGES = ['home', 'network', 'wifi', 'bluetooth', 'vpn', 'virtual-networks', 'nightlight', 'notifications', 'output', 'input',
    'power', 'power-mode', 'keyboard', 'displays', 'drives', 'printers'];

/** Controls Tab stops at: focusable, and shown together with everything around them. */
function stops(actor, found = []) {
    if (!actor || actor.visible === false || actor.destroyed) return found;
    if (actor.can_focus) found.push(actor);
    for (const child of actor.children || []) stops(child, found);
    return found;
}
const text = actor => [actor.text, ...(actor.children || []).map(text)].filter(Boolean).join(' ');

test('every control reached with the keyboard has its own spoken name on every page', t => {
    const env = environment({ wifi: true, bluetooth: true, battery: true, brightness: true, keyboardBrightness: true, mpris: true,
        displays: true, ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: TEST:Monitor:1\n', powerProfiles: true,
        cups: true, pythonCups: true });
    const mount = { can_unmount: () => true };
    env.monitor.volumes = ['one', 'two'].map(name => ({ get_identifier: () => '/dev/' + name, get_name: () => 'Stick ' + name,
        get_mount: () => mount, get_drive: () => ({ is_removable: () => true }) }));
    const app = env.applet(), view = app.view; app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    const problems = [];
    for (const page of PAGES) {
        view.show(page); env.flush();
        const seen = new Map();
        for (const actor of stops(view.root)) {
            const label = String(actor.accessible_name || '').trim(), where = page + ': ' + (actor.style_class || actor.constructor.name) + ' "' + text(actor) + '"';
            if (!label) problems.push('no name: ' + where);
            else if (seen.has(label)) problems.push('same name "' + label + '": ' + where);
            seen.set(label, actor);
        }
        assert.ok(seen.size, page + ' has something to reach');
    }
    assert.deepEqual(problems, []);
});

test('opening a page by keyboard says which page it is', () => {
    const env = environment({ wifi: true, bluetooth: true, brightness: true, ddc: true,
        ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: TEST:Monitor:1\n' });
    const app = env.applet(), view = app.view; app.menu.open(); env.flush(); view.keyboardNavigation = true;
    for (const actor of [view.back, view.levelsBack]) actor.accessible = { description: '' };
    const heard = () => {
        const actor = env.context.global.stage.get_key_focus();
        return actor.accessible_name + ', ' + actor.accessible?.description;
    };
    view.show('wifi'); assert.equal(heard(), 'Back, Wi-Fi');
    view.show('bluetooth'); assert.equal(heard(), 'Back, Bluetooth');
    view.show('home', false); view.brightness.selector.emit('clicked'); env.flush();
    assert.equal(view.levelsPage, 'brightness'); assert.equal(heard(), 'Back, External monitors');
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});
