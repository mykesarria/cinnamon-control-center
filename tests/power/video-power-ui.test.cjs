'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function fixture(t, options = {}) {
    const env = environment(options), app = env.applet(); app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, app, view: app.view };
}
const a = '/org/freedesktop/UPower/KbdBacklight/a';
const b = '/org/freedesktop/UPower/KbdBacklight/b';
const monitor = (name = 'Original') => ({ key: 'bus-7', identity: name, bus: 7, name, value: 40, maximum: 100, ready: true });

test('keyboard slider and level choices cannot write to a device selected after their last render', t => {
    for (const mode of ['slider', 'levels']) {
        const maximum = mode === 'slider' ? 255 : 2;
        const { env, app, view } = fixture(t, { keyboardBrightness: true, keyboardBacklights: [
            { path: a, maximum, value: 0 }, { path: b, maximum, value: 0 }] });
        view.show('keyboard'); env.flush();
        const keyboard = app.services.power.keyboard, before = env.calls.filter(c => c.method === 'SetBrightness').length;
        const row = mode === 'levels' ? view.list.items.get('1') : null;
        keyboard.selectDevice(b); drain(env);
        assert.equal(keyboard.brightnessAvailable, true);
        if (row) row.actor.emit('clicked');
        else { view.keyboardLevel.slider.setValue(.8); view.keyboardLevel.slider.emit('value-changed', .8); }
        env.flush();
        assert.equal(env.calls.filter(c => c.method === 'SetBrightness').length, before, mode);
        assert.equal(env.keyboardStates.get(b).value, 0);
    }
});

test('screen slider and wheel keep their observed service target until the next render', t => {
    for (const action of ['slider', 'wheel']) {
        const { env, view } = fixture(t, { brightness: true });
        const before = env.calls.filter(c => ['SetPercentage','StepUp','StepDown'].includes(c.method)).length;
        env.screenProxy.g_name_owner = ':replacement'; env.screenProxy.emit('notify::g-name-owner'); drain(env);
        if (action === 'slider') { view.brightness.slider.setValue(.85); view.brightness.slider.emit('value-changed', .85); }
        else view.brightness.slider._onScrollEvent(null, { get_scroll_direction: () => env.context.imports.gi.Clutter.ScrollDirection.UP });
        env.flush();
        assert.equal(env.calls.filter(c => ['SetPercentage','StepUp','StepDown'].includes(c.method)).length, before, action);
        assert.equal(env.backlightValues.screen, 60);
    }
});

test('DDC gestures cannot follow a bus reused for a replacement monitor', t => {
    const { env, app, view } = fixture(t, { ddc: true }), ddc = app.services.ddc;
    ddc.displays = [monitor()]; view.refresh();
    const level = view.homeMonitorLevels.get(7);
    ddc.displays = [monitor('Replacement')];
    level.slider.setValue(.9); level.slider.emit('value-changed', .9); env.flush();
    assert.equal(env.subprocessCalls.some(argv => argv.includes('setvcp')), false);
    assert.equal(ddc.displays[0].value, 40);
});

test('a monitor change invalidates a queued DDC gesture before its debounce sends a command', t => {
    const { env, app, view } = fixture(t, { ddc: true }), ddc = app.services.ddc;
    ddc.displays = [monitor()]; view.refresh();
    view.homeMonitorLevels.get(7).slider.setValue(.9);
    view.homeMonitorLevels.get(7).slider.emit('value-changed', .9);
    env.context.imports.ui.main.layoutManager.emit('monitors-changed'); env.flush();
    assert.equal(env.subprocessCalls.some(argv => argv.includes('setvcp')), false);
});

test('removing a DDC detail control transfers focus before destroying its slider', t => {
    const { env, app, view } = fixture(t, { ddc: true });
    app.services.ddc.displays = [monitor()]; view.show('displays'); env.flush();
    view.monitorLevels.get(7).slider.actor.grab_key_focus();
    app.services.ddc.displays = []; view.refresh();
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
    assert.equal(view.monitorLevels.size, 0);
});

test('a keyboard range change moves focus away before replacing its slider with native levels', t => {
    const { env, app, view } = fixture(t, { keyboardBrightness: true, keyboardMaximum: 255 });
    view.show('keyboard'); env.flush(); view.keyboardLevel.slider.actor.grab_key_focus();
    env.keyboardState.maximum = 2; env.keyboardState.value = 1;
    env.keyboardProxy.emit('g-signal', ':upower', 'BrightnessChanged', new env.context.imports.gi.GLib.Variant('(i)', [1])); env.flush();
    assert.equal(view.keyboardLevel.actor.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), view.settingsButton);
    assert.equal(app.services.power.keyboard.maxLevel, 2);
});

test('an external monitor without confirmed brightness support never presents a fictitious 0% slider', t => {
    const { env, app, view } = fixture(t, { ddc: true });
    app.services.ddc.displays = [{ ...monitor(), value: 0, ready: false }];
    view.show('displays'); env.flush();
    assert.equal(view.monitorLevels.size, 0);
    assert.equal(view.monitorBrightnessHeading.visible, false);
    assert.equal(view.detailEmpty.visible, true, 'native display settings remain available');
});
