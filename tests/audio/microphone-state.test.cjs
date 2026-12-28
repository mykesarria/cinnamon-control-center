'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function trackMuteWrites(stream) {
    const writes = [], original = stream.change_is_muted;
    stream.change_is_muted = function (muted) { writes.push(muted); return original.call(this, muted); };
    return writes;
}

test('startup, view refresh and applet reload preserve an already muted microphone without writes', () => {
    const env = environment(); env.source.is_muted = true;
    const writes = trackMuteWrites(env.source);
    for (let i = 0; i < 2; i++) {
        const app = env.applet(); app.menu.open(); env.flush();
        app.view.show('input'); env.flush(); app.view.refresh();
        app.services.audio.control.emit('stream-added', 1); env.flush();
        assert.equal(app.services.audio.inputMuted, true);
        assert.equal(app.view.tiles.get('microphone').subtitle.text, 'Muted');
        assert.equal(app.panelIcons.get('microphone').icon_name, 'microphone-sensitivity-muted-symbolic');
        assert.match(app.tooltip, /Microphone: Muted/);
        app.on_applet_removed_from_panel(); env.flush();
        assert.equal(env.source.is_muted, true);
    }
    assert.deepEqual(writes, [], 'initialization, redraw and teardown must never change capture mute');
});

test('a default microphone change reflects the new device state without unmuting the previous device', () => {
    const env = environment(); env.source.is_muted = true;
    const other = new env.source.constructor('Other microphone', 42);
    other.name = 'another-input'; other.is_muted = false;
    const oldWrites = trackMuteWrites(env.source), newWrites = trackMuteWrites(other);
    const app = env.applet(); const service = app.services.audio;
    service.control.get_sources = () => [env.source, other];
    service.control.selectedSource = other; service.control.emit('default-source-changed'); env.flush();
    assert.equal(service.inputMuted, false, 'a different source can have a different server-side mute state');
    assert.equal(env.source.is_muted, true, 'the old microphone remains muted');
    assert.deepEqual(oldWrites, []); assert.deepEqual(newWrites, []);
    service.control.selectedSource = env.source; service.control.emit('default-source-changed'); env.flush();
    assert.equal(service.inputMuted, true); assert.deepEqual(oldWrites, []);
    app.on_applet_removed_from_panel(); env.flush();
});

test('server reconnection and external mute updates are observed without automatic microphone writes', () => {
    const env = environment(); env.source.is_muted = true;
    const writes = trackMuteWrites(env.source); const app = env.applet();
    const service = app.services.audio; let ready = 0;
    service.control.get_state = () => ready;
    service.control.emit('state-changed'); env.flush(); assert.equal(service.hasInput, false);
    ready = 1; service.control.emit('state-changed'); env.flush();
    assert.equal(service.inputMuted, true); assert.deepEqual(writes, []);
    env.source.is_muted = false; env.source.emit('notify::is-muted'); env.flush();
    assert.equal(service.inputMuted, false); assert.deepEqual(writes, []);
    assert.equal(app.panelIcons.has('microphone'), true);
    app.on_applet_removed_from_panel(); env.flush();
});

test('zero input level is explicit and quiet without changing the server mute flag', () => {
    const env=environment();env.source.volume=0;env.source.is_muted=false;
    const writes=trackMuteWrites(env.source),app=env.applet();app.menu.open();env.flush();
    const audio=app.services.audio,tile=app.view.tiles.get('microphone');
    assert.equal(audio.inputVolume,0);assert.equal(audio.inputMuted,false);
    assert.equal(audio.inputIcon,'microphone-sensitivity-muted-symbolic');
    assert.equal(tile.subtitle.text,'Volume: 0%');assert.equal(tile.main.checked,true);
    assert.equal(app.view.homeInput.actor.visible,true);
    assert.equal(app.view.homeInput.image.icon_name,audio.inputIcon);
    for(const [value,level] of [[.2,'low'],[.5,'medium'],[.9,'high']]) {
        env.source.volume=Math.round(value*65536);env.source.emit('notify::volume');env.flush();
        assert.equal(audio.inputIcon,'microphone-sensitivity-'+level+'-symbolic');
    }
    assert.deepEqual(writes,[]);app.on_applet_removed_from_panel();env.flush();
});

test('panel microphone follows external mute and level changes without hiding its state or writing capture settings', () => {
    const env=environment(),writes=trackMuteWrites(env.source),app=env.applet();app.menu.open();env.flush();
    const image=app.panelIcons.get('microphone');
    assert.equal(app.view.homeInput.actor.visible,true);
    for(const [volume,muted,level] of [[.2,false,'low'],[.5,false,'medium'],[.9,false,'high'],
        [.9,true,'muted'],[0,true,'muted'],[0,false,'muted'],[.5,false,'medium']]) {
        env.source.volume=Math.round(volume*65536);env.source.is_muted=muted;
        env.source.emit('notify::volume');env.source.emit('notify::is-muted');env.flush();
        assert.equal(app.panelIcons.get('microphone'),image,'the indicator remains present across state changes');
        assert.equal(image.icon_name,'microphone-sensitivity-'+level+'-symbolic');
        assert.equal(app.view.tiles.get('microphone').image.icon_name,image.icon_name);
        assert.equal(app.view.homeInput.image.icon_name,image.icon_name);
        assert.ok(app.tooltip.includes('Microphone: '+(muted?'Muted':Math.round(volume*100)+'%')));
    }
    env.source.is_muted=true;env.source.emit('notify::is-muted');env.flush();
    app.preferences.set('panel-mode','compact');
    assert.deepEqual([...app.panelIcons.keys()],['center']);assert.match(app.tooltip,/Microphone: Muted/);
    app.preferences.set('panel-mode','grouped');assert.equal(app.panelIcons.get('microphone').icon_name,'microphone-sensitivity-muted-symbolic');
    app.preferences.set('show-microphone',false);assert.equal(app.panelIcons.has('microphone'),false);
    assert.doesNotMatch(app.tooltip,/Microphone:/);
    app.preferences.set('show-microphone',true);assert.equal(app.panelIcons.get('microphone').icon_name,'microphone-sensitivity-muted-symbolic');
    app.services.audio.control.get_default_source=()=>null;
    app.services.audio.control.emit('default-source-changed');env.flush();
    assert.equal(app.panelIcons.has('microphone'),false,'unavailable capture hardware has no invented state');
    assert.deepEqual(writes,[]);app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);
});

const STATE = '/test/config/control-center@cinnamon-dev-state.json';
test('a microphone left muted is muted again when the system brings it back unmuted at login', () => {
    const env = environment();
    let app = env.applet(); env.flush();
    app.services.audio.toggleMute(true); env.flush();
    assert.deepEqual(JSON.parse(env.files.get(STATE))['muted-inputs'], [env.source.name]);
    app.on_applet_removed_from_panel(); env.flush();
    env.source.is_muted = false;                         // the session came back with it on
    const writes = trackMuteWrites(env.source);
    app = env.applet(); env.flush();
    assert.equal(app.services.audio.inputMuted, true); assert.deepEqual(writes, [true]);
    app.services.audio.toggleMute(true); env.flush();      // the user turns it on: remembered too
    assert.equal(JSON.parse(env.files.get(STATE) || '{}')['muted-inputs'], undefined);
    app.on_applet_removed_from_panel(); env.flush();
    app = env.applet(); env.flush();
    assert.equal(app.services.audio.inputMuted, false, 'never turned on or off without the user');
    assert.deepEqual(writes, [true, false]);
    app.on_applet_removed_from_panel(); env.flush();
});

test('a muted state set by another tool is remembered, and an unremembered microphone is never touched', () => {
    const env = environment();
    let app = env.applet(); env.flush();
    env.source.change_is_muted(true); env.flush();        // e.g. the keyboard mute key
    assert.deepEqual(JSON.parse(env.files.get(STATE))['muted-inputs'], [env.source.name]);
    app.on_applet_removed_from_panel(); env.flush();
    const fresh = environment();
    fresh.files.set(STATE, JSON.stringify({ 'muted-inputs': ['some-other-mic', 42] }));
    const writes = trackMuteWrites(fresh.source);
    app = fresh.applet(); fresh.flush();
    assert.equal(app.services.audio.inputMuted, false); assert.deepEqual(writes, []);
    app.on_applet_removed_from_panel(); fresh.flush();
});
