'use strict';
// Cinnamon creates a tooltip and a context menu for every applet and never destroys them, so each reload
// (or move to another panel) left 17 actors on the stage, and with them the whole former applet in memory.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function parts(log, prototype) {
    prototype._applet_context_menu = { isOpen: true, close(animate) { log.push('close ' + animate); }, destroy() { log.push('destroy menu'); } };
    prototype._applet_tooltip = { hide() {}, set_text() {}, destroy() { log.push('destroy tooltip'); } };
}

test('removing the applet destroys the tooltip and the context menu Cinnamon made for it', () => {
    const env = environment(), log = [], prototype = env.context.imports.ui.applet.Applet.prototype;
    parts(log, prototype);
    const app = env.applet(); env.flush();
    assert.deepEqual(log, []);
    app.on_applet_removed_from_panel(); env.flush();
    assert.deepEqual(log.sort(), ['close false', 'destroy menu', 'destroy tooltip']);
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(log.length, 3, 'only once');
});

test('a Cinnamon that already destroyed them does not stop the release', () => {
    const env = environment(), prototype = env.context.imports.ui.applet.Applet.prototype;
    parts([], prototype);
    prototype._applet_context_menu.destroy = prototype._applet_tooltip.destroy = () => { throw new Error('already finalized'); };
    const app = env.applet(); env.flush();
    assert.doesNotThrow(() => app.on_applet_removed_from_panel());
});
