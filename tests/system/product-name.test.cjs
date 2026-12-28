'use strict';
// The product name follows Cinnamon's own glossary for "Control Center" (cinnamon.mo), so the
// panel tooltip, the Applets list, the context menu and the preferences all use one name.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const NAMES = { pt_BR: 'Centro de Controle', es: 'Centro de control' };
function entries(file) {
    const text = fs.readFileSync(path.join(__dirname, '../..', 'po', file), 'utf8'), out = [];
    const unquote = block => block.split('\n').map(line => (/^(?:msgid|msgstr)?\s*"(.*)"$/.exec(line.trim()) || [])[1] || '').join('');
    for (const chunk of text.split(/\n\s*\n/)) {
        const id = /msgid ((?:"[^\n]*"\n?)+)/.exec(chunk), str = /msgstr ((?:"[^\n]*"\n?)+)/.exec(chunk);
        if (id && str) out.push([unquote(id[1]), unquote(str[1])]);
    }
    return out;
}
for (const [locale, name] of Object.entries(NAMES)) {
    test(`every ${locale} string naming the applet uses "${name}"`, () => {
        const named = entries(locale + '.po').filter(([id]) => id.includes('Control Center'));
        assert.ok(named.length >= 8);
        for (const [id, str] of named) assert.ok(str.includes(name), `${id} -> ${str}`);
        for (const [id, str] of entries(locale + '.po').filter(([id]) => id))
            assert.doesNotMatch(str, /Control Center|[Cc]entral de control|\b(?:la|na|a) central\b|\bel centro\b/, id);
    });
}
