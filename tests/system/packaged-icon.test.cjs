'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment } = require('../harness.cjs');
const dist = path.join(__dirname, '../../dist/control-center@cinnamon-dev');

// Cinnamon appends <applet>/icons to the icon search path, which reloads every icon of the desktop.
test('the package has no icons directory for Cinnamon to register', () => {
    assert.equal(fs.existsSync(path.join(dist, 'icons')), false);
});

test('packaged glyphs load from their own existing files and stay symbolic', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const glyph = app.view.settingsButton.children[0];
    assert.match(glyph.gicon.file.path, /\/glyphs\/cinnamon-control-center-configure-symbolic\.svg$/);
    assert.equal(glyph.icon_type, env.context.imports.gi.St.IconType.SYMBOLIC);
    for (const name of ['configure', 'notifications'])
        assert.ok(fs.existsSync(path.join(dist, 'glyphs', 'cinnamon-control-center-' + name + '-symbolic.svg')));
});
