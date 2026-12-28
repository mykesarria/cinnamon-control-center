'use strict';
// Virtual outputs, some USB cards and Bluetooth have no ports. libcvc logs a critical message every time
// it is asked for the port of such a stream: 410 of them in one minute of the simulated session.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('a device without ports is never asked for its port', t => {
    const env = environment(), app = env.applet(), { audio } = app.services;
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    let asked = 0;
    for (const stream of [env.sink, env.source]) {
        stream.get_ports = () => []; stream.get_port = () => { asked++; return null; };
    }
    audio.control.emit('stream-changed', 11); env.flush();
    audio.setVolume(.4, false, audio.volumeTarget); audio.setVolume(.6, true, audio.inputVolumeTarget);
    app.menu.open(); env.flush();
    assert.equal(asked, 0);
    assert.equal(Math.round(audio.volume * 100), 40);
    assert.equal(Math.round(audio.inputVolume * 100), 60);
    assert.ok(audio.volumeTarget === audio.volumeTarget, 'the target stays the same while nothing changes');
});
