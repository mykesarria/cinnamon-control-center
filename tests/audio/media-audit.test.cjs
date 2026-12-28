'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t) {
    const backend = {}, env = environment({ mpris: true, mediaProperties: backend });
    const V = env.context.imports.gi.GLib.Variant, props = env.mediaProxy.properties;
    env.context.imports.gi.GLib.get_monotonic_time = () => 100000000 + env.now() * 1000;
    Object.assign(props, { Rate: 1, CanSeek: true, Position: 30000000, Metadata: {
        'mpris:trackid': new V('o', '/test/track'), 'mpris:length': new V('x', 180000000),
        'xesam:title': 'Song', 'xesam:url': 'https://example.com/song' } });
    Object.assign(backend, props);
    const service = new env.CC.MediaService(); env.advance(100);
    t.after(() => { service.destroy(); env.flush();
        assert.equal(env.timers.size, 0); assert.equal(env.mediaProxy.signals.size, 0);
        assert.equal(env.subscriptions.size, 0); });
    function emit(values) {
        Object.assign(props, values); Object.assign(backend, values);
        env.mediaProxy.emit('g-properties-changed', new V('a{sv}', values), []);
    }
    function hold(method) {
        const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call.bind(bus), replies = [];
        bus.call = (...args) => {
            if (args[3] === method) {
                const callback = args[9]; args[9] = (...values) => replies.push(() => callback(...values));
            }
            call(...args);
        };
        return replies;
    }
    return { env, V, props, backend, service, emit, hold };
}

test('a disappearing player immediately releases a pending seek and cancels its request', t => {
    const { env, service, hold } = fixture(t), replies = hold('SetPosition');
    let cancellable;
    const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call.bind(bus);
    bus.call = (...args) => { if (args[3] === 'SetPosition') cancellable = args[8]; call(...args); };
    service.seek(.5, service.trackKey); env.advance(100);
    assert.equal(service.busy, true); assert.equal(replies.length, 1);
    env.mediaProxy.g_name_owner = null; env.mediaProxy.emit('notify::g-name-owner'); env.advance(100);
    assert.equal(service.busy, false, 'another player must not wait for the vanished owner timeout');
    assert.equal(cancellable.cancelled, true);
    replies.shift()(); env.advance(100);
    assert.equal(service.error, ''); assert.equal(service.player, null);
});

test('unrelated volume events cannot discard an in-flight capability reconciliation', t => {
    const { env, service, props, backend, hold, emit } = fixture(t), replies = hold('GetAll');
    props.CanGoNext = false; backend.CanGoNext = true;
    service.refresh(); env.advance(200); assert.equal(replies.length, 1);
    emit({ Volume: .75 }); replies.shift()(); env.advance(200);
    assert.equal(service.canControl('Next'), true, 'Volume does not invalidate playback capabilities');
    assert.equal(replies.length, 0, 'unrelated signals do not cause new property queries');
});

test('a newer playback event still rejects a stale capability reconciliation', t => {
    const { env, service, hold, emit } = fixture(t), replies = hold('GetAll');
    service.refresh(); env.advance(200);
    emit({ CanGoNext: false }); replies.shift()(); env.advance(200);
    assert.equal(service.canControl('Next'), false);
    replies.shift()(); env.advance(100); assert.equal(service.canControl('Next'), false);
});

test('rapid transport commands are serialized and a failure permits a later successful command', t => {
    const { env, service, hold } = fixture(t), replies = hold('Next');
    service.control('Next'); service.control('Next'); service.control('Previous'); env.advance(100);
    assert.equal(env.calls.filter(call => ['Next', 'Previous'].includes(call.method)).length, 1);
    assert.equal(service.busy, true);
    replies.shift()(); env.advance(200); assert.equal(service.busy, false);
    const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call.bind(bus); let fail = true;
    bus.call = (...args) => {
        if (args[3] === 'Previous' && fail) {
            fail = false; env.queue.push(() => args[9](bus, { error: new Error('Temporarily unavailable') }));
        } else call(...args);
    };
    service.control('Previous'); env.advance(200);
    assert.equal(service.busy, false); assert.notEqual(service.error, '');
    service.control('Previous'); env.advance(200); assert.equal(service.error, '');
});

test('a non-seekable player retains readable timing without position writes', t => {
    const { env, service, emit } = fixture(t);
    emit({ CanSeek: false }); env.advance(300);
    assert.ok(service.timeline); assert.equal(service.timeline.canSeek, false);
    service.seek(.5, service.trackKey);
    assert.equal(env.calls.some(call => call.method === 'SetPosition'), false);
    assert.equal(service.canControl('PlayPause'), true);
});

test('reverse playback uses the announced rate and stops its local clock at zero', t => {
    const { env, service, emit } = fixture(t);
    emit({ Rate: -2, Position: 3000000 }); env.advance(300);
    env.advance(3000); assert.equal(service.timeline.position, 0);
    emit({ PlaybackStatus: 'Paused', Position: 30000000 }); env.advance(300);
    env.advance(3000); assert.equal(service.timeline.position, 30000000);
});

test('selection follows playing players and drops disconnected owners without redirecting controls', t => {
    const { env, service, props, V, emit } = fixture(t);
    emit({ PlaybackStatus: 'Paused' }); env.advance(300);
    const second = new env.Proxy({ ...props, PlaybackStatus: 'Playing', Metadata: {
        'mpris:trackid': new V('o', '/other/track'), 'mpris:length': new V('x', 60000000), 'xesam:title': 'Other' } });
    second.g_name_owner = ':other';
    const gio = env.context.imports.gi.Gio, create = gio.DBusProxy.new_for_bus;
    gio.DBusProxy.new_for_bus = (...args) => args[5] === 'org.mpris.MediaPlayer2.Player'
        ? env.queue.push(() => args[7](null, second)) : create(...args);
    service.add('org.mpris.MediaPlayer2.other'); env.advance(100);
    assert.equal(service.player.proxy, second);
    service.control('Next'); env.advance(300);
    assert.equal(env.calls.find(call => call.method === 'Next').destination, ':other');
    second.g_name_owner = null; second.emit('notify::g-name-owner'); env.advance(100);
    assert.equal(service.player.proxy, env.mediaProxy);
    assert.equal(service.busy, false); assert.equal(second.signals.size, 0);
});

test('the player name opens the player only when it can be raised, and reads as text otherwise', () => {
    const env = environment({ mpris: true });
    const app = env.applet(); app.menu.open(); env.advance(200);
    const source = app.view.mediaSource;
    assert.equal(source.reactive, false, 'no CanRaise: not a control');
    assert.equal(source.opacity, 255); assert.equal(source.accessible_name, 'Test player');
    env.mediaRootProxy.properties.CanRaise = true; env.mediaRootProxy.emit('g-properties-changed'); env.advance(200);
    assert.equal(source.reactive, true); assert.equal(source.accessible_name, 'Open Test player');
    source.emit('clicked'); env.advance(200);
    assert.equal(app.menu.isOpen, false, 'the popup gets out of the way');
    assert.equal(env.calls.filter(c => c.method === 'Raise').length, 1);
    app.on_applet_removed_from_panel(); env.flush();
});

test('a track without artist leaves no empty line under the title', () => {
    const env = environment({ mpris: true }), V = env.context.imports.gi.GLib.Variant;
    const app = env.applet(); app.menu.open(); env.advance(200);
    assert.equal(app.view.mediaArtist.visible, true);
    env.mediaProxy.properties.Metadata = { ...env.mediaProxy.properties.Metadata, 'xesam:artist': new V('as', []) };
    env.mediaProxy.emit('g-properties-changed'); env.advance(800);
    assert.equal(app.view.mediaArtist.text, ''); assert.equal(app.view.mediaArtist.visible, false);
    app.on_applet_removed_from_panel(); env.flush();
});
