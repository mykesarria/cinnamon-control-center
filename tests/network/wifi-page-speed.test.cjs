'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function accessPoint(env, name, strength) {
    const ap = new env.GObject(), bytes = Buffer.from(name);
    Object.assign(ap, { strength, flags: 1, wpa_flags: 0, rsn_flags: 0, get_path: () => '/test/ap/' + name,
        get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
    return ap;
}
function crowded(count, extra = {}) {
    const env = environment({ wifi: true, ...extra }), wifi = env.devices[1];
    wifi.aps = Array.from({ length: count }, (_, i) => accessPoint(env, 'Net ' + String(i).padStart(2, '0'), 90 - i));
    return { env, wifi };
}
const notify = (object, name) => object.emit('notify', { name, get_name: () => name });
const shown = view => view.wifiList.actor.get_children().filter(actor => actor.visible !== false);
const names = view => shown(view).map(actor => actor.accessible_name.split(':')[0]);

// St styles every row of a page the moment it appears: 40 networks took half a second on the Dell.
test('Wi-Fi opens with one screen of rows and completes the list right after, in order', () => {
    const { env } = crowded(40), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    for (const visit of ['first', 'second']) {
        view.show('wifi', false);
        const first = names(view);
        assert.ok(first.length * 50 >= view.availableHeight - 180 && first.length < 30, visit + ' visit: ' + first.length);
        assert.equal(first[0], 'Net 00');
        env.advance(150); assert.equal(shown(view).length, first.length, 'nothing is added during the page animation');
        env.advance(1500);
        assert.deepEqual(names(view), Array.from({ length: 40 }, (_, i) => 'Net ' + String(i).padStart(2, '0')));
        view.show('home', false); env.flush();
    }
    app.on_applet_removed_from_panel();
});

// The scroll bar arriving at the end changed the width, so all 40 rows were styled again in one go.
test('completing the list never changes the width of the rows', () => {
    const { env } = crowded(40), app = env.applet(), view = app.view, widths = [];
    app.menu.open(); env.flush();
    view.wifiScroll.get_vscroll_bar().get_preferred_size = () => [0, 0, 4, 0];
    view.wifiList.actor.get_preferred_size = () => [0, 0, view.inner, shown(view).length < 40 ? 100 : 2000];
    const resize = view.wifiList.resize; view.wifiList.resize = function (width) { widths.push(width); return resize.call(this, width); };
    view.show('wifi', false); env.flush();
    assert.equal(shown(view).length, 40);
    assert.ok(widths.length > 1); assert.deepEqual([...new Set(widths)], [view.inner - 4]);
    app.on_applet_removed_from_panel();
});

test('leaving the Wi-Fi page or closing the popup stops completing the list', () => {
    const { env } = crowded(40), app = env.applet(), view = app.view;
    app.menu.open(); env.flush();
    for (const leave of [() => view.show('home', false), () => app.menu.close()]) {
        if (!app.menu.isOpen) app.menu.open();
        view.show('wifi', false); const before = shown(view).length;
        leave(); env.flush(); assert.equal(shown(view).length, before);
    }
    app.on_applet_removed_from_panel();
});

test('a network found while the page is open still appears after the list was completed', () => {
    const { env, wifi } = crowded(20), app = env.applet(), view = app.view;
    app.menu.open(); env.flush(); view.show('wifi', false); env.flush();
    for (let i = 0; i < 9; i++) wifi.aps.push(accessPoint(env, 'New ' + i, 99));
    wifi.emit('access-point-added', wifi.aps.at(-1)); env.flush();
    assert.equal(shown(view).length, 29);
    app.on_applet_removed_from_panel();
});

test('a scan burst updates the network state once, and unrelated access point data not at all', () => {
    const { env, wifi } = crowded(40), service = new env.CC.NetworkService(); env.flush();
    service.setListOpen(true, {}); env.flush();
    let work = 0, updates = 0; const refresh = service.refresh;
    service.refresh = function () { work++; return refresh.call(this); };
    service.subscribe(() => updates++);
    for (const ap of wifi.aps) { notify(ap, 'last-seen'); notify(ap, 'max-bitrate'); }
    env.flush(); assert.deepEqual([work, updates], [0, 0]);
    for (const ap of wifi.aps) { ap.strength = 5; notify(ap, 'strength'); }
    for (const ap of wifi.aps) { notify(wifi, 'access-points'); wifi.emit('access-point-added', ap); }
    env.flush(); assert.deepEqual([work, updates], [1, 1]);
    notify(wifi, 'state'); assert.equal(work, 2, 'the device itself still updates at once');
    service.destroy();
});
