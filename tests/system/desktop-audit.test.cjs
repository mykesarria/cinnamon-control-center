'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t) {
    const env = environment(), service = new env.CC.DesktopService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, service, bus: env.context.imports.gi.Gio.DBus.session };
}
function failure(name = 'AccessDenied') { const error = new Error('Private details'); error.name = name; return error; }

test('successful notification and night-light retries clear the previous setting error', t => {
    const { env, service } = fixture(t);
    for (const [settings, action] of [[service.notifications, 'toggleDnd'], [service.color, 'toggleNightLight']]) {
        const set = settings.set_boolean;
        settings.set_boolean = () => false; service[action](); assert.notEqual(service.error, '');
        settings.set_boolean = set; service[action](); assert.equal(service.error, '');
    }
    env.flush();
});

test('desktop launch entry points do nothing after disposal', t => {
    const { env, service } = fixture(t);
    service.destroy(); const before = env.launched.length;
    service.settings('network'); service.bluetoothManager(); service.networkLogin('https://example.test/login');
    service.advancedNetwork({ get_path: () => '/device' }, { get_path: () => '/accesspoint' });
    service.runCustom({ id: 'u', name: 'U', icon: '', command: 'unavailable', app: '', enabled: true }); service.lock(); service.logout(); service.powerDialog();
    assert.equal(env.launched.length, before);
});

test('successful settings, Bluetooth, network and URI launches recover from an earlier failure', t => {
    const { env, service } = fixture(t), util = env.context.imports.misc.util, spawn = util.trySpawn;
    for (const action of [() => service.settings(), () => service.bluetoothManager(),
        () => service.advancedNetwork({ get_path: () => '/device' }, { get_path: () => '/accesspoint' }),
        () => service.networkLogin('https://example.test/login')]) {
        util.trySpawn = () => { throw failure(); }; service.settings(); assert.notEqual(service.error, '');
        util.trySpawn = spawn; action(); assert.equal(service.error, '');
    }
});

test('a failed power dialog is never retried through the command that forwards the same Shutdown', () => {
    for (const name of ['org.example.UnknownMethodDenied', 'org.example.ServiceUnknownDenied',
        'org.example.NameHasNoOwnerExtra', 'org.freedesktop.DBus.Error.AccessDenied', 'org.freedesktop.DBus.Error.NoReply',
        'org.freedesktop.DBus.Error.UnknownMethod', 'org.freedesktop.DBus.Error.ServiceUnknown']) {
        const env = environment(), service = new env.CC.DesktopService(); env.flush();
        env.context.imports.gi.Gio.DBus.session.call = () => { throw failure(name); };
        service.powerDialog(); env.flush();
        assert.deepEqual(env.launched, [], name); assert.notEqual(service.error, ''); service.destroy();
    }
});

test('free-form custom commands respect Cinnamon command-line lockdown without logging arguments', t => {
    const { env, service } = fixture(t);
    env.context.imports.gi.GLib.shell_parse_argv = () => [true, ['private-executable', 'private-argument']];
    env.booleans['disable-command-line'] = true; service.lockdown.emit('changed', 'disable-command-line');
    service.runCustom({ id: 'p', name: 'P', icon: '', command: 'private-executable private-argument', app: '', enabled: true });
    assert.equal(service.canRunCustomCommand, false); assert.deepEqual(env.launched, []);
    env.booleans['disable-command-line'] = false; service.runCustom({ id: 'p', name: 'P', icon: '', command: 'private-executable private-argument', app: '', enabled: true });
    assert.equal(service.canRunCustomCommand, true); assert.equal(env.launched.length, 1);
    assert.ok(env.logs.every(log => !log.includes('private-')));
});

test('URL-handler lockdown prevents portal launches and invalid-URI fallback until policy is lifted', t => {
    const { env, service } = fixture(t);
    env.booleans['disable-application-handlers'] = true;
    service.lockdown.emit('changed', 'disable-application-handlers');
    assert.equal(service.canOpenUri, false);
    service.networkLogin('https://example.test/login'); service.networkLogin('file:///private');
    assert.deepEqual(env.launched, []);
    env.booleans['disable-application-handlers'] = false;
    assert.equal(service.canOpenUri, true); service.networkLogin('https://example.test/login');
    assert.deepEqual(env.launched.at(-1), ['uri', 'https://example.test/login']);
    service.networkLogin('file:///private'); assert.deepEqual(env.launched.at(-1), ['cinnamon-settings', 'network']);
});

test('session controls track live owners and screensaver D-Bus activation without starting services', t => {
    const { env, service } = fixture(t);
    assert.equal(service.canLock, true); assert.equal(service.canLogout, true); assert.equal(service.canPowerDialog, true);
    env.sessionProxy.g_name_owner = null; env.sessionProxy.emit('notify::g-name-owner');
    env.screenSaverProxy.g_name_owner = null; env.screenSaverProxy.emit('notify::g-name-owner'); env.flush();
    assert.equal(service.canLogout, false); assert.equal(service.canPowerDialog, false);
    assert.equal(service.canLock, true, 'an activatable native screensaver is usable while dormant');
    const before = env.calls.length; service.logout(); service.powerDialog(); service.lock(); env.flush();
    const actions = env.calls.slice(before).filter(call => ['Lock', 'Logout', 'Shutdown'].includes(call.method));
    assert.equal(actions.length, 1); assert.equal(actions[0].destination, 'org.cinnamon.ScreenSaver');
    env.activatableServices.length = 0;
    for (const callback of env.subscriptions.values()) if (callback.iface === 'org.freedesktop.DBus') callback();
    env.flush(); assert.equal(service.canLock, false);
    env.sessionProxy.g_name_owner = ':session.recovered'; env.sessionProxy.emit('notify::g-name-owner'); env.flush();
    service.logout(); env.flush(); assert.equal(env.calls.at(-1).destination, ':session.recovered');
    service.destroy(); assert.equal(env.subscriptions.size, 0);
});

test('Lock follows the away message and custom locker of Cinnamon 6.6 without its command-line tool', t => {
    const { env, service } = fixture(t);
    assert.equal(env.screenSaverProxies.length, 1, 'one proxy, supplied by Cinnamon');
    env.strings['custom-screensaver-command'] = 'private-locker --private-argument';
    service.lock(); assert.deepEqual(env.launched, [['private-locker', '--private-argument']], 'started as Cinnamon does, without a shell');
    assert.ok(env.logs.every(log => !log.includes('private-')));
    env.booleans['ask-for-away-message'] = true; service.lock();
    assert.deepEqual(env.launched.at(-1), ['cinnamon-screensaver-lock-dialog']);
    env.processEnvironment.XDG_SESSION_TYPE = 'wayland';
    assert.equal(service.canLock, false); service.lock(); assert.equal(env.launched.length, 2);
    env.strings['custom-screensaver-command'] = ''; env.booleans['ask-for-away-message'] = false;
    assert.equal(service.canLock, true, 'a live compatible D-Bus owner remains usable on Wayland');
    env.screenSaverProxy.g_name_owner = null;
    assert.equal(service.canLock, false, 'dormant Cinnamon activation alone does not establish Wayland support');
    env.processEnvironment.XDG_SESSION_TYPE = 'x11'; env.booleans['disable-lock-screen'] = true;
    assert.equal(service.canLock, false);
});

test('Lock is unavailable with an unreadable custom locker, or an away message and no screensaver to receive it', t => {
    const { env, service } = fixture(t);
    env.strings['custom-screensaver-command'] = 'private-locker "unclosed';
    assert.equal(service.canLock, false); service.lock(); assert.deepEqual(env.launched, []);
    env.strings['custom-screensaver-command'] = ''; env.booleans['ask-for-away-message'] = true;
    assert.equal(service.canLock, true);
    env.screenSaverProxy.g_name_owner = null; env.activatableServices.length = 0;
    for (const callback of env.subscriptions.values()) if (callback.iface === 'org.freedesktop.DBus') callback();
    env.flush(); assert.equal(service.canLock, false);
});

test('a Cinnamon without its screensaver module keeps the other session buttons', () => {
    const env = environment(); env.context.imports.misc.screenSaver = undefined;
    const service = new env.CC.DesktopService(); env.flush();
    assert.equal(service.canLock, false); assert.equal(service.canLogout, true); assert.equal(service.canPowerDialog, true);
    service.destroy(); env.flush();
});

test('Cinnamon 6.8 locks through its own controller, which knows the away message, the custom locker and Wayland', () => {
    const env = environment(), locks = [];
    const controller = env.context.imports.ui.main.screensaverController = { lockScreen(...args) { assert.equal(this, controller); locks.push(args); } };
    const service = new env.CC.DesktopService(); env.flush();
    assert.equal(env.screenSaverProxies.length, 0, 'the older proxy is not created');
    env.processEnvironment.XDG_SESSION_TYPE = 'wayland'; env.screenSaverProxy.g_name_owner = null; env.activatableServices.length = 0;
    env.strings['custom-screensaver-command'] = 'private-locker'; env.booleans['ask-for-away-message'] = true;
    env.context.imports.gi.GLib.find_program_in_path = () => null;
    const before = env.calls.length;
    assert.equal(service.canLock, true, 'Cinnamon itself chooses how to lock');
    service.lock(); env.flush();
    assert.deepEqual(locks, [[true]], 'the same call as Cinnamon\'s own user applet');
    assert.deepEqual(env.launched, []); assert.equal(env.calls.slice(before).some(call => call.method === 'Lock'), false);
    assert.equal(service.busy, false, 'a cancelled away message must not hold the session buttons');
    controller.lockScreen = () => { throw failure(); }; service.lock();
    assert.notEqual(service.error, ''); assert.equal(service.busy, false);
    env.booleans['disable-lock-screen'] = true; assert.equal(service.canLock, false);
    service.destroy(); env.flush(); assert.equal(env.timers.size, 0);
});

test('pending session actions block every other session action before UI redraw, then recover from errors', t => {
    const { env, service, bus } = fixture(t), pending = [];
    bus.call = (...args) => pending.push(args);
    service.lock(); service.logout(); service.powerDialog(); assert.equal(pending.length, 1);
    assert.equal(pending[0][3], 'Lock'); assert.equal(service.busy, true);
    pending[0][9](bus, { error: failure() }); assert.equal(service.busy, false); assert.notEqual(service.error, '');
    service.logout(); assert.equal(pending.length, 2); assert.equal(service.error, '');
    service.powerDialog(); assert.equal(pending.length, 2);
    pending[1][9](bus, new env.context.imports.gi.GLib.Variant('()', []));
    service.powerDialog(); assert.equal(pending.length, 3); assert.equal(pending[2][3], 'Shutdown');
    service.destroy(); pending[2][9](bus, { error: failure() }); assert.equal(service.error, '');
});

test('out-of-order activation reads cannot revive a removed screen-lock capability', t => {
    const { env, service, bus } = fixture(t), pending = [];
    env.screenSaverProxy.g_name_owner = null;
    bus.call = (...args) => pending.push(args);
    for (let i = 0; i < 2; i++)
        for (const callback of env.subscriptions.values()) if (callback.iface === 'org.freedesktop.DBus') callback();
    assert.equal(pending.length, 2);
    const V = env.context.imports.gi.GLib.Variant;
    pending[1][9](bus, new V('(as)', [[]])); assert.equal(service.canLock, false);
    pending[0][9](bus, new V('(as)', [['org.cinnamon.ScreenSaver']])); assert.equal(service.canLock, false);
});

test('Log out and Lock follow administrator lockdown live, with the menu open, and recover when it is lifted', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, desktop = app.services.desktop;
    const state = () => [view.lockButton.reactive, view.logoutButton.reactive, view.powerButton.reactive];
    assert.deepEqual(state(), [true, true, true]);
    const policy = (key, value) => { env.booleans[key] = value; desktop.lockdown.emit('changed', key); env.flush(); };
    policy('disable-log-out', true);
    assert.deepEqual(state(), [true, false, true], 'Shut Down keeps the native dialog, which applies its own policy');
    const before = env.calls.length; desktop.logout(); env.flush();
    assert.equal(env.calls.slice(before).some(call => call.method === 'Logout'), false);
    policy('disable-lock-screen', true);
    assert.deepEqual(state(), [false, false, true]);
    desktop.lock(); env.flush();
    assert.equal(env.calls.slice(before).some(call => call.method === 'Lock'), false);
    assert.deepEqual(env.launched.filter(argv => /screensaver/.test(argv[0])), []);
    policy('disable-log-out', false); policy('disable-lock-screen', false);
    assert.deepEqual(state(), [true, true, true]);
    desktop.logout(); env.flush();
    const logout = env.calls.filter(call => call.method === 'Logout').at(-1);
    assert.deepEqual(JSON.parse(JSON.stringify(logout.params.deep_unpack())), [0], 'mode 0 keeps Cinnamon\'s confirmation');
    app.on_applet_removed_from_panel(); env.flush();
});

test('the saved state is optional: a first start is silent, an unreadable file is reported', () => {
    for (const [content, reported] of [[undefined, false], ['{broken', true]]) {
        const env = environment(), path = env.CC.SessionState.path();
        if (content !== undefined) env.files.set(path, content);
        assert.equal(env.CC.SessionState.get('anything'), undefined);
        assert.equal(env.logs.some(log => log.includes('session state read')), reported);
    }
});

test('session controls that arrive after the applet was removed, or never, change nothing', () => {
    for (const failed of [false, true]) {
        const env = environment(); let ready;
        env.context.imports.misc.gnomeSession.SessionManager = callback => { ready = callback; };
        const service = new env.CC.DesktopService(); env.flush();
        assert.equal(service.canLogout, false);
        if (failed) { ready(null, new Error('No session')); assert.equal(service.canPowerDialog, false); }
        service.destroy(); ready(env.sessionProxy, null); assert.equal(service.canLogout, false);
        env.flush(); assert.equal(env.timers.size, 0);
    }
});
