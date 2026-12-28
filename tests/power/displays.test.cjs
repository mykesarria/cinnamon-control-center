'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t, options = {}) {
    const env = environment({ displays: true, ...options });
    const service = new env.CC.DisplaysService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, service };
}
const choices = service => Array.from(service.choices, choice => choice.mode);

test('physical displays and quick modes exist without DDC and initial reads never change the display', t => {
    const { env, service } = fixture(t);
    assert.equal(service.ready, true);
    assert.equal(service.monitors.length, 2);
    assert.deepEqual(choices(service), ['builtin','external','extend','mirror']);
    assert.equal(service.mode, 'extend');
    assert.equal(service.monitors[0].detail, '1920 × 1080 · 60 Hz · Scale 100%');
    assert.equal(service.shortcut, 'Super+P');
    assert.deepEqual(env.displaySwitches, []);
    assert.deepEqual(env.settingsWrites, []);
    assert.equal(env.calls.some(c => /Apply|Set/.test(c.method)), false);
});

test('available projection modes follow real hardware, shared resolutions, API values and lid policy', t => {
    const { env, service } = fixture(t), data = env.displayData;
    data.state[1][0][2]['is-builtin'] = new env.context.imports.gi.GLib.Variant('b',false);
    service.refresh(); env.flush(); assert.deepEqual(choices(service), ['extend','mirror'], 'desktop displays do not invent a notebook panel');
    data.state[1][1][1][0][1] = 1280;
    service.refresh(); env.flush(); assert.deepEqual(choices(service), ['extend'], 'no mirror option without a common resolution');
    delete env.context.imports.gi.Meta.MonitorSwitchConfigType.ALL_LINEAR;
    assert.deepEqual(choices(service), [], 'an absent native enum cannot become a command');
    env.displayManager.canSwitch = false;
    assert.deepEqual(choices(service), []);
});

test('an explicit selection invokes the native projection operation and reads its resulting state', t => {
    const { env, service } = fixture(t);
    env.displayManager.switch_config = function (value) {
        env.displaySwitches.push(value); this.config = value;
        env.displayData.state[2] = env.displayData.state[2].slice(0,1);
        this.emit('monitors-changed');
    };
    service.select('builtin'); env.flush();
    assert.deepEqual(env.displaySwitches, [3]);
    assert.equal(service.mode, 'builtin');
    assert.equal(service.monitors[1].active, false);
    assert.equal(service.error, '');
    service.select('builtin'); env.flush(); assert.deepEqual(env.displaySwitches, [3], 'selected mode is not reapplied');
    assert.equal(env.calls.some(c => /Apply|Set/.test(c.method)), false);
    assert.equal(env.launched.length, 0, 'no xrandr or alternate hardware controller');
});

test('hotplug disables stale actions immediately and a single display keeps native settings available', t => {
    const { env, service } = fixture(t);
    env.displayManager.canSwitch = false;
    env.displayData.state[1].splice(1); env.displayData.state[2].splice(1);
    env.displayManager.emit('monitors-changed');
    service.select('external'); env.flush();
    assert.deepEqual(env.displaySwitches, []);
    assert.deepEqual(choices(service), []);
    assert.equal(service.monitors.length, 1);
    assert.equal(service.available, true);
});

test('display owner loss and late replies cannot restore obsolete capabilities', t => {
    const { env, service } = fixture(t);
    service.refresh();
    env.displayProxy.g_name_owner = null;
    env.displayProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.ready, false); assert.equal(service.monitors.length, 0);
    assert.deepEqual(choices(service), []);
    env.displayProxy.g_name_owner = ':replacement';
    env.displayProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.ready, true); assert.equal(service.monitors.length, 2);
});

test('a native operation that does not apply remains an error without a fallback write', t => {
    const { env, service } = fixture(t);
    env.displayManager.switch_config = () => {};
    service.select('mirror'); env.flush();
    assert.match(service.error, /could not apply/);
    assert.equal(service.mode, 'extend'); assert.equal(service.busy, false);
    assert.equal(env.launched.length, 0);
});

test('multiple external displays with the notebook panel off are described as external only', t => {
    const { env, service } = fixture(t);
    const external = structuredClone(env.displayData.state[1][1]);
    external[0] = ['DP-1','Test','Monitor','another'];
    env.displayData.state[1].push(external);
    env.displayData.state[2] = [env.displayData.state[2][1], [3840,0,1,0,false,[external[0]],{}]];
    service.refresh(); env.flush();
    assert.equal(service.mode, 'external');
    assert.equal(service.choices.find(c => c.mode === 'external').active, true);
});

test('the monitors tile opens the page; settings shortcuts preserve the OS keybinding and close the popup', () => {
    const env = environment({ displays: true }), app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.tileKeys.includes('monitors'), true);
    app.view.tiles.get('monitors').main.emit('clicked'); env.flush();
    assert.equal(app.view.current, 'displays');
    assert.equal(app.view.detailHelp.visible, false);
    assert.equal(app.view.displayShortcut.text, 'Super+P');
    assert.equal(app.view.displayModesHeader.visible, true);
    assert.equal(app.view.list.items.has('mode:mirror'), true);
    assert.equal(app.view.connectedDisplays.items.has('monitor:eDP-1'), true);
    assert.equal(app.view.list.items.size, 4);
    assert.equal(app.view.connectedDisplaysHeading.visible, true);
    assert.equal(app.view.displayRefreshButton.actor.get_parent(), app.view.connectedDisplaysHeader);
    assert.equal(app.view.detailActions.children.length, 2, 'only separator and Display settings remain');
    app.view.detailActions.children[1].emit('clicked'); env.flush();
    assert.deepEqual(env.launched.at(-1), ['cinnamon-settings','display']);
    assert.equal(app.menu.isOpen, false);
    app.menu.open(); app.view.show('displays');
    assert.equal(env.hotkeys.size, 0);
    env.displayData.shortcuts = ['<Super>x']; app.services.displays.bindings.emit('changed::switch-monitor'); env.flush();
    assert.equal(app.services.displays.shortcut, 'Super+X');
    app.preferences.set('show-monitors', false); assert.equal(app.view.tileKeys.includes('monitors'), false);
    assert.deepEqual(env.displaySwitches, []);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    assert.equal(env.displayManager.signals.size, 0); assert.equal(env.displayProxy.signals.size, 0);
});

test('missing or malformed display state leaves settings available without invented modes', t => {
    const { env, service } = fixture(t);
    env.displayData.state = [1,[],null,{}]; service.refresh(); env.flush();
    assert.equal(service.ready, false);
    assert.deepEqual(choices(service), []);
    assert.equal(service.available, true);
    service.select('mirror'); assert.deepEqual(env.displaySwitches, []);
});

test('a partial or mixed three-display layout does not mark an all-display mode as selected', t => {
    const { env, service } = fixture(t);
    const third = [...env.displayData.state[1][1]]; third[0] = ['DP-1','Test','Monitor','third'];
    env.displayData.state[1].push(third);
    service.refresh(); env.flush();
    assert.equal(service.mode, null);
    assert.equal(service.choices.some(choice => choice.active), false);
    env.displayData.state[2][0][5].push(third[0]);
    service.refresh(); env.flush();
    assert.equal(service.mode, null, 'a mirrored pair plus an extended screen is not all-mirror');
});

test('display information names the scale and identifies the primary screen without marking mirrored panels twice', t => {
    const { env, service } = fixture(t), state = env.displayData.state;
    state[2][0][4] = false; state[2][1][4] = true; state[2][1][2] = 1.25;
    state[1][1][1][0][3] = 59.94;
    service.refresh(); env.flush();
    assert.equal(service.monitors[0].connector, 'HDMI-1');
    assert.equal(service.monitors[0].primary, true);
    assert.match(service.monitors[0].detail, /Scale 125%/);
    assert.match(service.monitors[0].detail, /59[.,]94 Hz/);
    state[2] = [[0,0,1,0,true,state[1].map(m => m[0]),{}]];
    service.refresh(); env.flush();
    assert.equal(service.mode, 'mirror');
    assert.equal(service.monitors.some(m => m.primary), false, 'a primary logical clone group is not a unique physical primary screen');
    state[2] = []; service.refresh(); env.flush();
    assert.equal(service.monitors.every(m => m.detail === 'Inactive'), true);
});

test('the shortcut hint omits hardware key names and keeps the first configured keyboard combination', t => {
    const { env, service } = fixture(t), Gtk = env.context.imports.gi.Gtk;
    env.displayData.shortcuts = ['XF86Display','<Super>x','<Super>p'];
    Gtk.accelerator_parse = key => { assert.equal(key, '<Super>x'); return [120,1]; };
    Gtk.accelerator_get_label = (key, mods) => { assert.equal(key, 120); assert.equal(mods, 1); return 'Super+X'; };
    assert.equal(service.shortcut, 'Super+X');
    env.displayData.shortcuts = ['XF86Display'];
    assert.equal(service.shortcut, '');
    assert.equal(env.hotkeys.size, 0);
});

test('the section refresh waits for both physical state and DDC discovery and coalesces repeated clicks', () => {
    const env = environment({ displays: true, ddc: true });
    const app = env.applet(); app.menu.open(); app.view.show('displays'); env.flush();
    const view = app.view, button = view.displayRefreshButton;
    const reads = () => env.calls.filter(c => c.method === 'GetCurrentState').length;
    const detects = () => env.subprocessCalls.filter(argv => argv[0] === 'ddcutil' && argv.includes('detect')).length;
    const beforeReads = reads(), beforeDetects = detects();
    button.actor.emit('clicked'); button.actor.emit('clicked');
    assert.equal(view.displayRefreshStatus.phase, 'running');
    assert.equal(reads(), beforeReads + 1); assert.equal(detects(), beforeDetects + 1);
    env.queue.shift()(); view.syncDisplayRefresh();
    assert.equal(app.services.displays.listRefresh.phase, 'done');
    assert.equal(view.displayRefreshStatus.phase, 'running', 'physical state alone does not finish the shared feedback');
    while (env.queue.length) env.queue.shift()();
    view.syncDisplayRefresh(); assert.equal(view.displayRefreshStatus.phase, 'done');
    env.flush(); assert.equal(button.glyph.icon_name, 'view-refresh-symbolic');
    assert.equal(app.menu.isOpen, true);
    assert.deepEqual(env.displaySwitches, []);
    assert.equal(view.detailActions.children.includes(button.actor), false);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('refresh errors from either display state or DDC remain visible on the shared section button', () => {
    for (const failing of ['state','ddc']) {
        const env = environment({ displays: true, ddc: true }), app = env.applet();
        app.menu.open(); app.view.show('displays'); env.flush();
        if (failing === 'state') {
            const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call;
            bus.call = function (...args) {
                if (args[3] === 'GetCurrentState') {
                    const error = new Error(); error.name = 'TimedOut';
                    env.queue.push(() => args[9](bus, { error })); return;
                }
                return call.apply(this, args);
            };
        } else {
            const Process = env.context.imports.gi.Gio.Subprocess, create = Process.new;
            Process.new = (...args) => { const process = create(...args); process.success = false; return process; };
        }
        app.view.displayRefreshButton.actor.emit('clicked'); env.flush();
        assert.equal(app.view.displayRefreshStatus.phase, 'error', failing);
        assert.equal(app.view.displayRefreshButton.glyph.icon_name, 'dialog-warning-symbolic');
        assert.ok(app.view.displayRefreshButton.tooltip.text.includes('\n'));
        assert.deepEqual(env.displaySwitches, []);
        app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    }
});

test('manual display refresh terminates when the owner vanishes and safely retries after recovery', t => {
    const { env, service } = fixture(t);
    service.refresh(true); service.refresh(true);
    env.displayProxy.g_name_owner = null; env.displayProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.listRefresh.phase, 'error');
    env.displayProxy.g_name_owner = ':recovered'; env.displayProxy.emit('notify::g-name-owner'); env.flush();
    service.refresh(true); env.flush();
    assert.equal(service.listRefresh.phase, 'done'); assert.equal(service.ready, true);
});

test('display and other detail pages do not inherit contextual prose from a previous page', () => {
    const env = environment({ displays: true, bluetooth: true }), app = env.applet();
    app.menu.open(); app.view.show('nightlight'); env.flush();
    assert.equal(app.view.detailHelp.visible, true);
    app.view.show('displays'); assert.equal(app.view.detailHelp.visible, false);
    app.view.show('bluetooth'); assert.equal(app.view.detailHelp.visible, false);
    assert.equal(app.view.displayModesHeader.visible, false);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('DisplaysService keeps ready state intact while an async refresh is in flight', t => {
    const { env, service } = fixture(t);
    assert.equal(service.ready, true);
    const bus = env.context.imports.gi.Gio.DBus.session, call = bus.call;
    let reply;
    bus.call = function (dest, path, iface, method, params, replyType, flags, timeout, cancel, callback) {
        if (method === 'GetCurrentState') {
            reply = () => call.call(this, dest, path, iface, method, params, replyType, flags, timeout, cancel, callback);
            return;
        }
        return call.call(this, dest, path, iface, method, params, replyType, flags, timeout, cancel, callback);
    };
    service.refresh(true);
    assert.equal(service.ready, true);
    assert.ok(choices(service).length > 0);
    reply(); env.flush();
    assert.equal(service.ready, true);
});

// Bytes 8-9 vendor, 10-11 product, 12-15 serial, 20 input type, 54+ descriptors: what Muffin builds the identity from.
function edid({ analog, name = '', serial = '' }) {
    const bytes = new Uint8Array(128); bytes.set([0, 255, 255, 255, 255, 255, 255, 0, 0x30, 0xae, 0xb2, 0x63, 1, 0, 0, 0]);
    bytes[20] = analog ? 0x0e : 0x80;
    [[0xfc, name], [0xff, serial]].forEach(([tag, text], index) => { if (text) bytes.set([0, 0, 0, tag, 0, ...Buffer.from(text + '\n')], 54 + 18 * index); });
    return bytes;
}
function single(env, connector, product, serial) {
    const { state } = env.displayData; state[1].splice(1); state[2].splice(1);
    state[1][0][0] = [connector, 'LEN', product, serial]; state[2][0][5] = [state[1][0][0]];
    state[1][0][2]['is-builtin'] = new env.context.imports.gi.GLib.Variant('b', false);
}

test('a VGA output fed by a DisplayPort signal is named after its plug, not the internal signal', t => {
    // Desktop boards convert DisplayPort to their VGA plug: the driver only knows DP-1, the EDID says analog.
    const env = environment({ displays: true });
    single(env, 'DisplayPort-0', 'L197', '0x00000001');
    env.files.set('/sys/class/drm/card1-DP-1/edid', edid({ analog: true, name: 'L197' }));
    env.files.set('/sys/class/drm/card1-HDMI-A-1/edid', new Uint8Array(0));
    env.files.set('/sys/class/drm/version', 'drm 1.1.0');
    const service = new env.CC.DisplaysService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); });
    assert.equal(service.monitors[0].connector, 'DisplayPort-0', 'still the identity used for the rows');
    assert.equal(service.monitors[0].port, 'VGA');
    service.refresh(); while (env.queue.length > 1) env.queue.shift()();
    assert.equal(service.monitors[0].port, 'VGA', 'known on the next read, without flashing the other name');
});

test('the port keeps its name for digital screens, real VGA outputs and unreadable or ambiguous EDIDs', t => {
    const read = (connector, product, blobs) => {
        const env = environment({ displays: true }); single(env, connector, product, '0x00000001');
        blobs.forEach((blob, index) => env.files.set('/sys/class/drm/card' + index + '-DP-1/edid', blob));
        const service = new env.CC.DisplaysService(); env.flush();
        const port = service.monitors[0].port; service.destroy(); env.flush(); return port;
    };
    assert.equal(read('DP-1', 'T23', [edid({ analog: false, name: 'T23' })]), 'DP-1');
    assert.equal(read('VGA-1', 'T23', [edid({ analog: true, name: 'T23' })]), 'VGA-1');
    assert.equal(read('DVI-I-1', 'T23', [edid({ analog: true, name: 'T23' })]), 'DVI-I-1');
    assert.equal(read('DP-1', 'T23', []), 'DP-1');
    assert.equal(read('DP-1', 'T23', [new Uint8Array(40), new Uint8Array(128)]), 'DP-1');
    assert.equal(read('DP-1', 'T23', [edid({ analog: true, name: 'Other' })]), 'DP-1');
    assert.equal(read('DP-1', '0x63b2', [edid({ analog: true })]), 'VGA', 'screens without a name use the product code');
    assert.equal(read('DP-1', 'T23', [edid({ analog: true, name: 'T23' }), edid({ analog: false, name: 'T23' })]), 'DP-1',
        'two equal screens on different plugs cannot be told apart');
});

test('the monitors page shows the plug', () => {
    const env = environment({ displays: true }); single(env, 'DP-1', 'L197', '0x00000001');
    env.files.set('/sys/class/drm/card1-DP-1/edid', edid({ analog: true, name: 'L197' }));
    const app = env.applet(); app.menu.open(); env.flush(); app.view.show('displays'); env.flush();
    const detail = app.view.connectedDisplays.items.get('monitor:DP-1').detail.text;
    assert.match(detail, /VGA/); assert.doesNotMatch(detail, /DP-1|DisplayPort/);
    app.on_applet_removed_from_panel(); env.flush();
});

test('monitors that could not be read, for example while the PC was waking up, are read again on opening', () => {
    const env = environment({ displays: true }), app = env.applet(), displays = app.services.displays;
    const bus = env.context.imports.gi.Gio.DBus.session, original = bus.call; let busy = true, reads = 0;
    bus.call = function (...args) {
        if (args[3] === 'GetCurrentState') {
            reads++;
            if (busy) { args[9](bus, { error: Object.assign(new Error(), { name: 'TimedOut' }) }); return; }
        }
        return original.apply(this, args);
    };
    env.displayManager.emit('monitors-changed'); env.flush();
    assert.equal(displays.ready, false); assert.equal(displays.monitors.length, 0);
    busy = false; app.menu.open(); app.menu.actor.emit('paint'); env.flush();
    assert.equal(displays.ready, true); assert.equal(displays.monitors.length, 2);
    const before = reads; app.menu.close(); env.flush(); app.menu.open(); app.menu.actor.emit('paint'); env.flush();
    assert.equal(reads, before, 'a good reading is kept until the monitors change');
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});
