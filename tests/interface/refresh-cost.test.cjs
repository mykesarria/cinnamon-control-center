'use strict';
// A refresh runs for every service change while the popup is open (each step of a volume drag, for
// example). Reading a GObject property from GJS takes under 1 µs, but writing one takes about 30 µs even
// with the same value (it notifies every listener), and a class or pseudo-class change restyles the
// widget and everything inside it. A refresh in which nothing changed must therefore write nothing.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const PROPERTIES = ['visible', 'text', 'accessible_name', 'reactive', 'can_focus', 'opacity', 'x_align', 'x_expand', 'x_fill', 'vscrollbar_policy', 'width', 'height', 'x', 'y'];
const every = root => { const all = [], walk = actor => { all.push(actor); actor.children.forEach(walk); }; walk(root); return all; };
const describe = actor => (actor.style_class || actor.constructor.name) + (actor.text ? ' "' + actor.text + '"' : '');

/** Runs `action` and lists every property write, class change and pseudo-class change under `root`. */
function writes(root, action) {
    const log = [], undo = [];
    for (const actor of every(root)) {
        for (const property of PROPERTIES) {
            const own = Object.getOwnPropertyDescriptor(actor, property);
            let value = actor[property];
            Object.defineProperty(actor, property, { configurable: true, enumerable: true, get: () => value,
                set: next => { log.push(property + ' of ' + describe(actor)); value = next; } });
            undo.push(() => { delete actor[property]; if (own) Object.defineProperty(actor, property, { ...own, ...('value' in own ? { value } : {}) }); });
        }
        const pseudo = actor.change_style_pseudo_class, add = actor.add_style_class_name, remove = actor.remove_style_class_name;
        const own = name => Object.prototype.hasOwnProperty.call(actor, name);
        const kept = ['change_style_pseudo_class', 'add_style_class_name', 'remove_style_class_name'].filter(own);
        actor.change_style_pseudo_class = function (name, on) {
            if (this.pseudo.has(name) !== Boolean(on)) log.push(':' + name + ' of ' + describe(actor));
            return pseudo.call(this, name, on);
        };
        actor.add_style_class_name = function (name) { if (!this.classes.has(name)) log.push('+' + name + ' of ' + describe(actor)); return add.call(this, name); };
        actor.remove_style_class_name = function (name) { if (this.classes.has(name)) log.push('-' + name + ' of ' + describe(actor)); return remove.call(this, name); };
        undo.push(() => {
            for (const [name, value] of [['change_style_pseudo_class', pseudo], ['add_style_class_name', add], ['remove_style_class_name', remove]])
                if (kept.includes(name)) actor[name] = value; else delete actor[name];
        });
    }
    try { action(); } finally { undo.reverse().forEach(restore => restore()); }
    return log;
}

function open(t, options = {}) {
    const env = environment({ wifi: true, bluetooth: true, brightness: true, audioPorts: 2, ...options });
    const app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    return { env, app, view };
}

for (const page of ['home', 'wifi', 'network', 'bluetooth', 'output', 'input', 'power', 'power-mode', 'nightlight', 'notifications', 'vpn'])
    test('refreshing the ' + page + ' page without a change writes nothing', t => {
        const { env, view } = open(t);
        view.show(page); env.flush(); view.refresh();
        assert.deepEqual(writes(view.root, () => view.refresh()), []);
    });

test('a control changed behind the refresh is still put right', t => {
    const { env, view } = open(t);
    const button = view.tiles.get('bluetooth').main;
    assert.equal(button.reactive, true);
    button.reactive = false; button.can_focus = false;
    view.refresh();
    assert.equal(button.reactive, true); assert.equal(button.can_focus, true);
    view.title.visible = false; view.show('wifi'); env.flush();
    assert.equal(view.title.visible, true);
});

test('the selected device keeps its normal look although it cannot be chosen again', t => {
    const { view, app } = open(t);
    view.show('output');
    const rows = [...view.list.items.values()];
    const selected = rows.find(row => row.actor.pseudo.has('active'));
    assert.ok(selected, 'one output is selected');
    assert.equal(selected.actor.reactive, false);
    assert.equal(selected.actor.pseudo.has('insensitive'), false);
    assert.equal(app.menu.isOpen, true);
});
