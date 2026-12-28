'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function portDevices(input = false) {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const control = service.control, stream = input ? env.source : env.sink;
    const type = input ? 'input' : 'output', first = input ? 21 : 11, second = first + 1;
    const devices = [
        { get_id: () => first, get_port: () => 'internal', description: 'Internal device', origin: '' },
        { get_id: () => second, get_port: () => 'headset', description: 'Headset device', origin: '' }
    ];
    stream.port = 'internal';
    stream.get_ports = () => [{ port: 'internal' }, { port: 'headset' }];
    control['lookup_' + type + '_id'] = id => devices.find(device => device.get_id() === id);
    const original = control.get_stream_from_device;
    control.get_stream_from_device = device => devices.includes(device) ? stream : original.call(control, device);
    const lookup = control.lookup_device_from_stream;
    control.lookup_device_from_stream = candidate => candidate === stream ? devices.find(device => device.get_port() === stream.port) : lookup.call(control, candidate);
    control.emit(type + '-removed', input ? 2 : 1);
    for (const device of devices) control.emit(type + '-added', device.get_id());
    stream.port = 'headset';
    control.emit('active-' + type + '-update', first); env.flush();
    return { env, service, control, stream, devices, first, second };
}

test('audio selects the current output port instead of the first device sharing its sink', () => {
    const { env, service, control, stream, first } = portDevices();
    assert.deepEqual(Array.from(service.devices(), device => device.active), [false, true], 'the sink is shared but the active port is the headset, despite a stale active-output ID');
    assert.equal(service.outputName, 'Headset device');
    stream.port = 'internal'; control.emit('active-output-update', first); env.flush();
    assert.deepEqual(Array.from(service.devices(), device => device.active), [true, false]);
    assert.equal(service.outputName, 'Internal device');
    service.destroy();
});

test('audio identifies the selected microphone port in both the list and its caption', () => {
    const { service } = portDevices(true);
    assert.deepEqual(Array.from(service.devices(true), device => device.active), [false, true]);
    assert.equal(service.inputName, 'Headset device');
    service.destroy();
});

test('audio waits for the requested port even after Cvc reports the new device ID', () => {
    const { env, service, control, stream, first, second } = portDevices();
    let calls = 0;
    control.change_output = () => calls++;
    service.select(first);
    control.emit('active-output-update', first);
    service.select(first);
    assert.equal(calls, 1);
    assert.equal(service.pendingSelection(), first);
    assert.equal(service.devices().find(device => device.active).id, second);

    stream.port = 'internal';
    stream.emit('notify::port');
    assert.equal(service.pendingSelection(), undefined);
    assert.equal(service.devices().find(device => device.active).id, first);
    env.flush();
    assert.equal(service.error, '');
    service.destroy();
});

test('an accepted selection times out if the default stays unchanged and allows a retry', () => {
    const env = environment({ audioPorts: 2 }), service = new env.CC.AudioService(); env.flush();
    const id = service.devices().find(device => !device.active).id;
    const previous = service.devices().find(device => device.active).id;
    const select = service.control.set_default_sink;
    service.control.set_default_sink = () => true;
    service.select(id);
    env.advance(1000);
    assert.equal(service.pendingSelection(), id);
    assert.equal(service.pendingSelection(true), undefined);
    assert.equal(service.devices().find(device => device.active).id, previous);

    env.flush();
    assert.equal(service.pendingSelection(), undefined);
    assert.match(service.error, /timed out/i);
    service.control.set_default_sink = select;
    service.select(id);
    assert.equal(service.pendingSelection(), undefined);
    assert.equal(service.devices().find(device => device.active).id, id);
    assert.equal(service.error, '');
    service.destroy();
});

test('a timed-out Cvc request leaves the previous active ID when stream mapping is unavailable', () => {
    const { env, service, control, first, second } = portDevices();
    control.get_stream_from_device = () => null;
    control.lookup_device_from_stream = () => null;
    control.get_sinks = () => [];
    service.select(second);
    control.emit('active-output-update', second);
    assert.equal(service.pendingSelection(), second);
    assert.equal(service.devices().find(device => device.active).id, first);
    env.flush();
    assert.match(service.error, /timed out/i);
    assert.equal(service.devices().find(device => device.active).id, first);
    service.destroy();
});

test('audio clears a pending selection when its device is removed or the service is destroyed', () => {
    const env = environment({ audioPorts: 3 }), service = new env.CC.AudioService(); env.flush();
    const [, second, third] = service.devices();
    service.control.set_default_sink = () => true;
    service.select(third.id);
    const removed = env.sinks.pop();
    service.control.emit('stream-removed', removed.id);
    assert.equal(service.pendingSelection(), undefined);
    assert.equal(service.error, 'Could not select the audio device.');
    service.select(second.id);
    assert.equal(service.pendingSelection(), second.id);
    service.destroy(); env.flush();
    assert.equal(service.pendingSelection(), undefined);
    assert.equal(env.timers.size, 0);
});

test('audio avoids native port lookup while a hotplug stream has an inconsistent port list', () => {
    const { env, service, control, stream } = portDevices();
    let unsafeCalls = 0;
    stream.port = 'removed-port';
    const original = control.lookup_device_from_stream;
    control.lookup_device_from_stream = candidate => {
        if (candidate === stream) { unsafeCalls++; throw new Error('Native lookup would abort with an invalid port'); }
        return original.call(control, candidate);
    };
    control.emit('stream-added', stream.id); env.flush();
    assert.equal(unsafeCalls, 0, 'try/catch cannot catch a native C assertion');
    assert.equal(service.devices().some(device => device.active), false, 'a port no longer announced is not marked selected');
    service.outputName;
    assert.equal(unsafeCalls, 0, 'captions must not repeat an unsafe stream lookup');
    service.destroy();
});

test('audio observes stream-changed events for fallback device descriptions', () => {
    const env = environment({ audioPorts: 2 }), service = new env.CC.AudioService(); env.flush();
    let updates = 0; service.subscribe(() => updates++);
    env.sinks[1].description = 'Updated USB device';
    service.control.emit('stream-changed', env.sinks[1].id); env.flush();
    assert.ok(updates > 0, 'external stream changes must reach the UI');
    assert.equal(service.devices()[1].name, 'Updated USB device');
    service.destroy();
});

test('audio clears a volume failure after an accepted retry without unmuting the microphone', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const push = env.source.push_volume;
    env.source.is_muted = true; env.source.push_volume = () => false;
    service.setVolume(.7, true); assert.ok(service.error);
    env.source.push_volume = push;
    service.setVolume(.6, true); env.flush();
    assert.equal(service.error, ''); assert.equal(env.source.is_muted, true);
    assert.equal(env.source.volume, Math.round(.6 * 65536)); service.destroy();
});

test('audio clears a mute failure after an accepted retry', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const change = env.sink.change_is_muted;
    env.sink.change_is_muted = () => false;
    service.toggleMute(); assert.ok(service.error);
    env.sink.change_is_muted = change;
    service.toggleMute(); env.flush();
    assert.equal(service.error, ''); assert.equal(env.sink.is_muted, true); service.destroy();
});

test('audio clears device-selection failure after an accepted fallback selection', () => {
    const env = environment({ audioPorts: 2 }), service = new env.CC.AudioService(); env.flush();
    const id = service.devices().find(device => !device.active).id, select = service.control.set_default_sink;
    service.control.set_default_sink = () => false;
    service.select(id); assert.ok(service.error);
    service.control.set_default_sink = select;
    service.select(id); env.flush();
    assert.equal(service.error, ''); assert.equal(service.devices().find(device => device.active).id, id);
    service.destroy();
});

test('audio rolls back its local volume if native push throws before accepting it', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const previous = env.sink.volume;
    env.sink.push_volume = () => { throw new Error('Disconnected'); };
    service.setVolume(.9); env.flush();
    assert.equal(env.sink.volume, previous); assert.ok(service.error); service.destroy();
});

test('audio remembers early UI devices without exposing an unavailable mixer', () => {
    const env = environment({ defer: true }), service = new env.CC.AudioService();
    service.control.get_state = () => 0;
    service.control.emit('output-added', 1); service.control.emit('input-added', 2);
    assert.equal(service.ready, false);
    assert.equal(service.devices().length, 0); assert.equal(service.devices(true).length, 0);
    service.control.get_state = () => 1;
    service.control.emit('state-changed'); env.flush();
    assert.equal(service.devices().length, 1); assert.equal(service.devices(true).length, 1);
    service.destroy();
});

test('audio keeps output and input independent and never changes capture mute for a volume adjustment', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    service.control.get_default_sink = () => null;
    service.control.emit('default-sink-changed'); env.flush();
    assert.equal(service.hasOutput, false); assert.equal(service.hasInput, true);
    const outputVolume = env.sink.volume;
    service.setVolume(.8); service.toggleMute();
    assert.equal(env.sink.volume, outputVolume);
    env.source.is_muted = true;
    service.setVolume(0, true); assert.equal(service.inputVolume, 0); assert.equal(service.inputMuted, true);
    service.setVolume(1, true); assert.equal(service.inputVolume, 1); assert.equal(service.inputMuted, true);
    service.destroy();
});

test('audio removes old stream listeners and ignores later events after replacement and destruction', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    let updates = 0; service.subscribe(() => updates++);
    const replacement = new env.sink.constructor('Replacement', 77);
    service.control.selectedSink = replacement; env.sinks.push(replacement);
    service.control.emit('default-sink-changed'); env.flush();
    updates = 0;
    assert.equal(env.sink.signals.size, 0);
    env.sink.emit('notify::volume'); env.flush(); assert.equal(updates, 0);
    const control = service.control; service.destroy(); env.flush();
    assert.equal(control.closed, true); assert.equal(control.signals.size, 0);
    assert.equal(env.source.signals.size, 0); assert.equal(replacement.signals.size, 0);
    replacement.emit('notify::volume'); control.emit('state-changed'); env.flush(); assert.equal(updates, 0);
});

test('audio refuses stale volume and mute targets after a default output or input changes', () => {
    for (const input of [false, true]) {
        const env = environment(), service = new env.CC.AudioService(); env.flush();
        const old = input ? service.inputVolumeTarget : service.volumeTarget;
        const replacement = new env.sink.constructor('Replacement', 77);
        service.control[input ? 'selectedSource' : 'selectedSink'] = replacement;
        service.control.emit(input ? 'default-source-changed' : 'default-sink-changed');
        const current = input ? service.inputVolumeTarget : service.volumeTarget;
        assert.equal(current.stream, replacement); assert.notEqual(current, old);
        service.setVolume(.8, input, old); service.toggleMute(input, old);
        assert.equal(replacement.volume, 32768); assert.equal(replacement.is_muted, false);
        assert.equal(old.stream.volume, 32768); assert.equal(old.stream.is_muted, false);
        service.setVolume(.8, input, current); service.toggleMute(input, current); env.flush();
        assert.equal(replacement.volume, Math.round(.8 * 65536)); assert.equal(replacement.is_muted, true);
        service.destroy();
    }
});

test('audio refuses an old gesture after a port changes on the same output or input stream', () => {
    for (const input of [false, true]) {
        const { env, service, stream } = portDevices(input);
        const previous = input ? service.inputVolumeTarget : service.volumeTarget;
        assert.equal(previous.port, 'headset');
        stream.port = 'internal';
        service.setVolume(.9, input, previous); service.toggleMute(input, previous);
        assert.equal(stream.volume, 32768); assert.equal(stream.is_muted, false);
        const current = input ? service.inputVolumeTarget : service.volumeTarget;
        assert.notEqual(current, previous); assert.equal(current.stream, previous.stream);
        assert.equal(current.port, 'internal');
        service.setVolume(.9, input, current); service.toggleMute(input, current); env.flush();
        assert.equal(stream.volume, Math.round(.9 * 65536)); assert.equal(stream.is_muted, true);
        service.destroy();
    }
});

test('audio gesture identities stay stable across renders and remain independent for input and output', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const output = service.volumeTarget, input = service.inputVolumeTarget;
    for (let i = 0; i < 3; i++) {
        service.control.emit('stream-changed', env.sink.id); env.flush();
        assert.equal(service.volumeTarget, output); assert.equal(service.inputVolumeTarget, input);
    }
    env.source.port = 'new-capture-port';
    assert.notEqual(service.inputVolumeTarget, input); assert.equal(service.volumeTarget, output);
    const nextInput = service.inputVolumeTarget;
    service.control.selectedSink = new env.sink.constructor('Other output', 77);
    service.control.emit('default-sink-changed'); env.flush();
    assert.notEqual(service.volumeTarget, output); assert.equal(service.inputVolumeTarget, nextInput);
    service.destroy();
    assert.equal(service.volumeTarget, null); assert.equal(service.inputVolumeTarget, null);
});

test('audio never invokes native port selection with an inconsistent hotplug port', () => {
    for (const input of [false, true]) {
        const { env, service, control, stream, devices, second } = portDevices(input);
        let actions = 0;
        devices[1].has_ports = () => true;
        control[input ? 'change_input' : 'change_output'] = () => actions++;
        stream.port = 'removed-port';
        control.emit('stream-changed', stream.id); env.flush();
        service.select(second, input);
        assert.equal(actions, 0); assert.ok(service.error);
        stream.port = 'internal';
        control.emit('stream-changed', stream.id); env.flush();
        service.select(second, input);
        assert.equal(actions, 1); assert.equal(service.error, '');
        service.destroy();
    }
});

test('audio still delegates UI devices whose inactive profile does not yet have a stream', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const profile = { get_id: () => 56, get_port: () => 'hdmi', has_ports: () => true, description: 'Inactive HDMI profile' };
    const lookup = service.control.lookup_output_id;
    service.control.lookup_output_id = id => id === 56 ? profile : lookup.call(service.control, id);
    service.control.emit('output-added', 56); env.flush();
    assert.equal(service.devices().find(device => device.id === 56).active, false);
    service.select(56);
    assert.equal(service.control.selectedOutput, profile, 'Cvc owns the required profile activation');
    assert.equal(service.error, ''); service.destroy();
});

test('audio does not mark a physical device active when the default stream is virtual', () => {
    const env = environment(), service = new env.CC.AudioService(); env.flush();
    const virtualSink = Object.assign(new env.GObject(), { id: 99, name: 'virtual_echo_cancel', description: 'Virtual', is_virtual: true, volume: 32768, is_muted: false });
    service.control.get_default_sink = () => virtualSink;
    service.control.emit('default-sink-changed', 99); env.flush();
    assert.deepEqual(Array.from(service.devices(), device => device.active), [false]);
    service.destroy();
});

test('unplugged ports (HDMI with no screen, empty headset jack) are not offered unless they are in use', () => {
    const env = environment({ audioPorts: 2 }), service = new env.CC.AudioService(); env.flush();
    const control = service.control, sinks = control.get_sinks(), hdmi = sinks[1];
    const hdmiDevice = { get_id: () => 7, description: 'HDMI / DisplayPort 2 Output', origin: 'Card', port_available: false };
    const jack = new (sinks[0].constructor)('Headset Mono Microphone', 32);
    const jackDevice = { get_id: () => 8, description: 'Headset Mono Microphone', origin: 'Card', port_available: false };
    const sources = [env.source, jack];
    control.get_sources = () => sources;
    const lookup = control.lookup_device_from_stream.bind(control), streamOf = control.get_stream_from_device.bind(control);
    control.lookup_device_from_stream = stream => stream === hdmi ? hdmiDevice : stream === jack ? jackDevice : lookup(stream);
    control.get_stream_from_device = device => device === hdmiDevice ? hdmi : device === jackDevice ? jack : streamOf(device);
    control.emit('stream-changed'); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(service.devices().map(d => d.name))), ['Test speakers'], 'the rescan does not bring the HDMI port back');
    assert.deepEqual(JSON.parse(JSON.stringify(service.devices(true).map(d => d.name))), ['Test microphone']);
    // Plugging a screen in makes the port available: it is offered again.
    hdmiDevice.port_available = true; control.emit('stream-changed'); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(service.devices().map(d => d.name))), ['Test speakers', 'HDMI / DisplayPort 2 Output']);
    // The device in use stays listed and checked even when its port reports unavailable.
    hdmiDevice.port_available = false; control.selectedSink = hdmi; control.emit('default-sink-changed'); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(service.devices().map(d => [d.name, d.active]))), [['Test speakers', false], ['HDMI / DisplayPort 2 Output', true]]);
    service.destroy(); env.flush();
});

test('output follows Cinnamon "allow-amplified-volume": the real level is shown and never cut back to 100%', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const audio = app.services.audio, sink = env.sink, sound = audio.sound;
    sink.volume = 85197; sink.emit('notify::volume'); env.flush(); // 130%, set by the volume keys
    assert.equal(audio.outputScale, 1);
    assert.equal(audio.volume, 1, 'without amplification the slider tops out');
    assert.equal(audio.volumeText, '130%', 'but the real level is not hidden');
    assert.equal(audio.icon, 'audio-volume-high-symbolic');
    sound.set_boolean('allow-amplified-volume', true); env.flush();
    assert.ok(Math.abs(audio.outputScale - 99957 / 65536) < 1e-9);
    assert.ok(Math.abs(audio.volume - 85197 / 99957) < 1e-9, 'the slider maps 0..153%');
    app.view.refresh(); env.flush();
    assert.equal(app.view.output.valueLabel.text, '130%');
    audio.setVolume(audio.volume, false, audio.volumeTarget); env.flush();
    assert.equal(sink.volume, 85197, 'touching the slider keeps 130% instead of cutting to 100%');
    audio.setVolume(1); env.flush(); assert.equal(sink.volume, 99957);
    audio.setVolume(0.5, true); env.flush(); assert.equal(env.source.volume, 32768, 'microphones are never amplified');
    sound.set_boolean('allow-amplified-volume', false); env.flush();
    audio.setVolume(1); env.flush(); assert.equal(sink.volume, 65536);
    app.on_applet_removed_from_panel(); env.flush();
});
