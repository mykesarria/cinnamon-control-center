'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

/** Shows a list together with the page that holds it, as opening that page does. */
function showList(view, viewport) {
    for (let actor = viewport; actor !== view.root; actor = actor.get_parent()) actor.visible = true;
}
function accessPoint(env, name, strength, path) {
    const ap = new env.GObject(); const bytes = Buffer.from(name);
    Object.assign(ap, { strength, flags: 1, wpa_flags: 0, rsn_flags: 0,
        get_path: () => '/test/ap/' + path,
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    return ap;
}

test('Wi-Fi puts the connected network first then strongest signals across adapters, keeping the strongest duplicate', () => {
    const env = environment({ wifi: true }); const first = env.devices[1];
    const connected = accessPoint(env, 'Connected', 10, 'connected');
    const weak = accessPoint(env, 'A weak', 15, 'weak');
    const strong = accessPoint(env, 'Z strong', 88, 'strong');
    const meshWeak = accessPoint(env, 'Mesh', 25, 'mesh-weak');
    const meshStrong = accessPoint(env, 'Mesh', 70, 'mesh-strong');
    first.state = 100;
    first.aps = [weak, meshWeak, connected, strong, meshStrong]; first.get_active_access_point = () => connected;
    const second = new first.constructor(); second.get_path = () => '/test/device/second-wifi';
    second.aps = [accessPoint(env, 'Second adapter', 95, 'second')]; env.devices.push(second);
    const service = new env.CC.NetworkService(); env.flush();
    const rows = service.rows.filter(row => row.kind === 'wifi');
    assert.deepEqual(Array.from(rows, row => row.name), ['Connected', 'Second adapter', 'Z strong', 'Mesh', 'A weak']);
    assert.equal(rows[3].accessPoint, meshStrong);
    first.aps.reverse();
    assert.deepEqual(Array.from(service.rows.filter(row => row.kind === 'wifi'), row => row.name), Array.from(rows, row => row.name));
    service.destroy();
});

test('Wi-Fi signal ties are stable and a connected duplicate survives a stronger access point', () => {
    const { CC } = environment();
    const rows = [
        { key: 'same', name: 'Mesh', kind: 'wifi', active: false, strength: 90 },
        { key: 'same', name: 'Mesh', kind: 'wifi', active: true, strength: 20 },
        { key: 'z', name: 'Z network', kind: 'wifi', active: false, strength: 70 },
        { key: 'b', name: 'A network', kind: 'wifi', active: false, strength: 70 },
        { key: 'a', name: 'A network', kind: 'wifi', active: false, strength: 70 }
    ];
    const sorted = CC.deduplicateNetworks(rows);
    assert.deepEqual(Array.from(sorted, row => row.key), ['same', 'a', 'b', 'z']);
    assert.equal(sorted[0].strength, 20);
});

test('inactive Ethernet cannot break the relative order of Wi-Fi signal strengths', () => {
    const { CC } = environment();
    const wired = { key: 'wired', name: 'Ethernet', kind: 'wired', active: false };
    const weak = { key: 'weak', name: 'A weak', kind: 'wifi', active: false, strength: 17 };
    const strong = { key: 'strong', name: 'Z strong', kind: 'wifi', active: false, strength: 95 };
    const middle = { key: 'middle', name: 'Middle', kind: 'wifi', active: false, strength: 50 };
    for (const input of [[weak, wired, strong, middle], [strong, wired, weak, middle], [middle, strong, wired, weak]]) {
        const result = CC.deduplicateNetworks(input).filter(row => row.kind === 'wifi');
        assert.deepEqual(Array.from(result, row => row.key), ['strong', 'middle', 'weak']);
    }
});

test('Wi-Fi shows signal order on entry, holds it while open and re-sorts on refresh', () => {
    const env = environment({ wifi: true }), device = env.devices[1];
    env.devices[0].state = 30;
    const connected = accessPoint(env, 'Connected', 10, 'connected');
    const weak = accessPoint(env, 'A weak', 15, 'weak');
    const strong = accessPoint(env, 'Z strong', 88, 'strong');
    const middle = accessPoint(env, 'Middle', 50, 'middle');
    device.state = 100; device.aps = [weak, connected, strong, middle];
    device.get_active_access_point = () => connected;
    const app = env.applet(); app.menu.open(); app.view.show('wifi'); env.flush();
    const visibleNames = () => app.view.wifiList.actor.get_children().map(actor =>
        [...app.view.wifiList.items.values()].find(item => item.actor === actor).name.text);
    assert.deepEqual(visibleNames(), ['Connected', 'Z strong', 'Middle', 'A weak']);
    weak.strength = 95; weak.emit('notify'); env.flush();
    assert.deepEqual(visibleNames(), ['Connected', 'Z strong', 'Middle', 'A weak'], 'no row moves under the pointer');
    app.view.wifiRefreshButton.actor.emit('clicked'); env.flush();
    assert.deepEqual(visibleNames(), ['Connected', 'A weak', 'Z strong', 'Middle']);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('all long collections get bounded scrolling while short collections keep their natural height and full width', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush(); const view = app.view;
    assert.equal(view.listScrolls.length, 5);
    const records = view.listScrolls;
    view.availableHeight = 700; view.root.get_preferred_size = () => [0, 0, 420, 720];
    for (const record of records) {
        for (const item of records) item.viewport.visible = false;
        showList(view, record.viewport);
        record.viewport.get_preferred_size = () => [0, 0, 392, 520];
        record.content.get_preferred_size = () => [0, 0, 392, 900];
        view.fitListScrolls();
        assert.equal(record.viewport.hscrollbar_policy, env.context.imports.gi.St.PolicyType.NEVER);
        assert.equal(record.viewport.vscrollbar_policy, env.context.imports.gi.St.PolicyType.AUTOMATIC);
        assert.equal(record.viewport.enable_mouse_scrolling, true);
        assert.match(record.viewport.style, record.viewport === view.outputScroll ? /max-height: 218px;/ : /max-height: 500px;/);
        assert.doesNotMatch(record.viewport.style, /(?:^|;\s*)height:/);
        record.content.get_preferred_size = () => [0, 0, 392, 100]; view.fitListScrolls();
        assert.equal(record.viewport.vscrollbar_policy, env.context.imports.gi.St.PolicyType.NEVER);
    }
    assert.equal(view.root.get_parent(), app.menu.actor);
    app.on_applet_removed_from_panel();
});

test('keyboard focus reveals clipped rows and scrollbar dragging keeps the popup event handling intact', () => {
    const env = environment({ wifi: true }); const app = env.applet(); app.menu.open(); env.flush(); const view = app.view;
    const { viewport, content } = view.listScrolls.find(record => record.viewport === view.wifiScroll);
    viewport.visible = true; viewport.get_transformed_position = () => [0, 100]; viewport.get_transformed_size = () => [300, 200];
    const row = new env.Actor({ can_focus: true }); content.add_actor(row);
    row.get_transformed_position = () => [0, 550]; row.get_transformed_size = () => [300, 50];
    const bar = viewport.get_vscroll_bar(), adjustment = bar.get_adjustment(); adjustment.set_value(50);
    row.grab_key_focus(); env.context.global.stage.emit('notify::key-focus');
    assert.equal(adjustment.get_value(), 350);
    row.get_transformed_position = () => [0, 90]; env.context.global.stage.emit('notify::key-focus');
    assert.equal(adjustment.get_value(), 340);
    bar.emit('scroll-start'); assert.equal(app.menu.passEvents, true);
    bar.emit('scroll-stop'); assert.equal(app.menu.passEvents, false);
    view.show('bluetooth'); assert.equal(adjustment.get_value(), 0, 'new pages start at the top');
    bar.emit('scroll-start'); app.menu.close(); assert.equal(app.menu.passEvents, false);
    app.on_applet_removed_from_panel();
});

test('simultaneous scroll viewports on displays share budget without starving short lists', () => {
    const env = environment({ displays: true }); const app = env.applet(); app.menu.open(); env.flush(); const view = app.view;
    for (const item of view.listScrolls) item.viewport.visible = false;
    showList(view, view.detailScroll); showList(view, view.monitorsScroll);
    view.availableHeight = 500;
    view.root.get_preferred_size = () => [0, 0, 420, 740];
    view.detailScroll.get_preferred_size = () => [0, 0, 392, 180];
    view.list.actor.get_preferred_size = () => [0, 0, 392, 180];
    view.monitorsScroll.get_preferred_size = () => [0, 0, 392, 460];
    view.monitorsBox.get_preferred_size = () => [0, 0, 392, 460];
    view.fitListScrolls();
    assert.match(view.detailScroll.style, /max-height: 180px;/);
    assert.match(view.monitorsScroll.style, /max-height: 220px;/);
    assert.equal(view.detailScroll.vscrollbar_policy, env.context.imports.gi.St.PolicyType.NEVER);
    assert.equal(view.monitorsScroll.vscrollbar_policy, env.context.imports.gi.St.PolicyType.AUTOMATIC);
    app.on_applet_removed_from_panel();
});

test('only the lists of the page being shown share its height', t => {
    const env = environment({ wifi: true, bluetooth: true }), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    t.after(() => { app.on_applet_removed_from_panel(); env.flush(); });
    view.wifiScroll.visible = true; // left on by an earlier visit; its page is hidden now
    view.show('bluetooth');
    let hidden = 0; const fit = view.wifiList.resize;
    view.wifiList.resize = function (width) { hidden++; return fit.call(this, width); };
    view.list.actor.get_preferred_size = () => [0, 0, view.inner, 2000];
    view.wifiList.actor.get_preferred_size = () => [0, 0, view.inner, 1400];
    view.availableHeight = 600;
    view.root.get_preferred_size = () => [0, 0, view.width, 200 + 300];
    view.detailScroll.get_preferred_size = () => [0, 0, view.inner, 300];
    view.wifiScroll.get_preferred_size = () => [0, 0, view.inner, 1100];
    view.fitListScrolls();
    assert.match(view.detailScroll.style, /max-height: 400px;/, '600 available less 200 of other content');
    assert.equal(hidden, 0, 'a hidden list is not measured or resized');
});
