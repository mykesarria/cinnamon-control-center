'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

// Creating a process takes 20 to 40 ms on the Dell: two or three frames of the animation it used to land in.
function counted(t) {
    const env = environment(), app = env.applet(), calls = [];
    env.flush(); t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    for (const [service, method] of [['printers', 'refresh'], ['ddc', 'detect'], ['power', 'readBrightness']])
        app.services[service][method] = () => calls.push(service);
    app.view.visible = () => true;
    return { env, app, calls };
}

test('opening the popup starts the helpers only after its fade, and reads the levels at once', t => {
    const { env, app, calls } = counted(t);
    app.menu.open(true); app.menu.actor.emit('paint'); env.advance(100);
    assert.deepEqual(calls, ['power']);
    env.advance(100); assert.deepEqual(calls.sort(), ['ddc', 'power', 'printers']);
});

test('closing the popup before that starts no helper', t => {
    const { env, app, calls } = counted(t);
    app.menu.open(true); app.menu.actor.emit('paint'); env.advance(50); app.menu.close(); env.advance(1000);
    assert.deepEqual(calls, ['power']);
});

test('the Printers page is shown before its queue is read, and only if it is still open', t => {
    const { env, app, calls } = counted(t);
    Object.defineProperty(app.services.printers, 'busy', { get: () => false });
    app.menu.open(); env.flush(); calls.length = 0;
    app.view.show('printers'); env.advance(180); assert.deepEqual(calls, []);
    env.advance(200); assert.deepEqual(calls, ['printers']);
    app.view.show('home'); calls.length = 0;
    app.view.show('printers'); env.advance(50); app.view.show('home'); env.advance(1000); assert.deepEqual(calls, []);
});
