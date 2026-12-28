'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { environment, root } = require('../harness.cjs');

test('runtime and distributable metadata identify the same release', () => {
    const { CC } = environment();
    for (const file of ['package.json', 'package/metadata.json', 'package-lock.json'])
        assert.equal(JSON.parse(fs.readFileSync(path.join(root, file))).version, CC.VERSION);
});

test('real GError domains and remote D-Bus names are classified without reading private messages', () => {
    const env = environment();
    const gio = env.context.imports.gi.Gio;
    gio.io_error_quark = () => 42;
    gio.IOErrorEnum = { CANCELLED: 19, PERMISSION_DENIED: 14, TIMED_OUT: 24 };
    gio.DBusError = { get_remote_error: error => error.remote || null };
    const nativeError = code => ({ code, domain: 42, message: 'private network password',
        matches: (domain, value) => domain === 42 && value === code });
    assert.equal(env.CC.operationCancelled(nativeError(19)), true);
    assert.match(env.CC.operationError('network connection', nativeError(14)), /Permission denied/);
    assert.match(env.CC.operationError('network connection', nativeError(24)), /timed out/);
    assert.match(env.CC.operationError('network connection', { name: 'Gio.DBusError', code: 36,
        remote: 'org.freedesktop.NetworkManager.AgentManager.NoSecrets' }), /Authentication failed/);
    assert.equal(env.CC.operationCancelled({ remote: 'org.bluez.Error.Canceled' }), true);
    assert.equal(env.CC.operationCancelled({ ...nativeError(19), matches: () => false }), false);
});

test('launch failures reach the caller instead of being swallowed by the desktop launcher', () => {
    const env = environment();
    const failure = new Error('missing command');
    env.context.imports.misc.util.trySpawn = () => { throw failure; };
    let caught;
    env.CC.launch(['missing-command'], error => { caught = error; });
    assert.equal(caught, failure);
});

test('launchAwait rejects a nonzero exit and does not start commands after removal', () => {
    const env = environment();
    const proc = { communicate_utf8_async: (_input, _cancel, callback) => env.queue.push(() => callback(proc, {})),
        communicate_utf8_finish: () => [true, '', ''], get_successful: () => false, force_exit() {} };
    env.context.imports.gi.Gio.Subprocess.new = () => proc;
    const scope = new env.CC.Scope();
    let caught;
    env.CC.launchAwait(['rfkill', 'unblock', 'bluetooth'], scope, error => { caught = error; });
    env.flush();
    assert.equal(caught.message, 'CommandFailed');
    scope.destroy();
    env.context.imports.gi.Gio.Subprocess.new = () => { throw new Error('must not launch'); };
    env.CC.launchAwait(['rfkill'], scope, () => assert.fail('removed scope must not call back'));
});

test('DDC rediscovery waits until queued monitor writes settle', () => {
    const env = environment({ ddc: true, ddcDetectOutput: 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:Test:SN\n' });
    const service = new env.CC.DdcService();
    service.detect(); env.flush();
    service.setBrightness(7, 0.7);
    service.detect(true);
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 1);
    env.flush();
    assert.equal(service.displays[0].value, 70);
    service.detect(true); env.flush();
    assert.equal(env.subprocessCalls.filter(argv => argv.includes('detect')).length, 2);
    service.destroy();
});

test('a hung optional command times out once, terminates and reports a timeout', () => {
    const env = environment();
    let killed = 0, callbacks = 0;
    env.context.imports.gi.Gio.Subprocess.new = () => ({
        communicate_utf8_async() {}, force_exit() { killed++; }
    });
    const scope = new env.CC.Scope();
    env.CC.commandAsync(['ddcutil'], scope, (output, error) => {
        callbacks++;
        assert.equal(output, null);
        assert.match(env.CC.operationError('external brightness', error), /timed out/);
    });
    env.flush(); scope.destroy();
    assert.equal(killed, 1);
    assert.equal(callbacks, 1);
});
