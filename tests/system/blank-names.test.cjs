'use strict';
// A network may be named only with spaces or invisible characters. The row must still have a readable name.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('a name with nothing visible gives the fallback', () => {
    const { CC } = environment();
    for (const name of ['', '   ', '\t', '\u0000\u0000', '\u200b\u200b', '\u202e ', '\u00a0', '\u2003\u3000'])
        assert.equal(CC.cleanLabel(name, 'Hidden network'), 'Hidden network', JSON.stringify(name));
    assert.equal(CC.cleanLabel(null, 'Network'), 'Network');
});

test('a visible name is kept', () => {
    const { CC } = environment();
    assert.equal(CC.cleanLabel('Café 😀', 'x'), 'Café 😀');
    assert.equal(CC.cleanLabel(' a', 'x'), ' a');
    assert.equal(CC.cleanLabel(0, 'x'), '0');
});
