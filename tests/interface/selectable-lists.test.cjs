'use strict';
// Lists the user picks from (Wi-Fi, networks, Bluetooth, sound devices...): saved networks are
// marked and listed first, and rows keep their place while the list is on screen.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function wifiFixture() {
    const env = environment({ wifi: true });
    const wifi = env.devices[1], saved = new Set();
    const makeAP = (id, strength, secure = true) => {
        const ap = new env.GObject(), bytes = Buffer.from(id);
        Object.assign(ap, { flags: secure ? 1 : 0, wpa_flags: 0, rsn_flags: secure ? 256 : 0, strength,
            get_path: () => '/test/ap/' + id, connection_valid: profile => profile.ssid === id,
            get_ssid: () => ({ get_size: () => bytes.length, get_data: () => bytes }) });
        return ap;
    };
    const profile = id => ({ ssid: id, get_uuid: () => 'uuid-' + id, get_id: () => id,
        get_connection_type: () => '802-11-wireless', get_setting_connection: () => ({ timestamp: 1 }) });
    wifi.get_available_connections = () => [...saved].map(profile);
    const app = env.applet(); app.menu.open(); env.flush();
    const names = () => app.view.wifiList.actor.get_children().map(row => row.accessible_name.split(':')[0]);
    const update = () => { wifi.emit('notify'); env.flush(); };
    const cleanup = () => { app.on_applet_removed_from_panel(); env.flush(); };
    return { env, app, wifi, saved, makeAP, names, update, cleanup };
}

test('saved Wi-Fi networks come right after the connected one and say "Saved"', () => {
    const f = wifiFixture();
    f.wifi.aps = [f.makeAP('Strong stranger', 90), f.makeAP('Home weak', 40), f.makeAP('Office', 60),
        f.makeAP('Cafe', 50, false), f.makeAP('Library', 30, false)];
    f.saved.add('Home weak'); f.saved.add('Office'); f.saved.add('Library');
    const rows = f.app.services.network.rows.filter(row => row.kind === 'wifi');
    assert.deepEqual([...rows.map(row => row.name)], ['Office', 'Home weak', 'Library', 'Strong stranger', 'Cafe']);
    const detail = name => rows.find(row => row.name === name).detail;
    assert.equal(detail('Office'), 'Saved · Secured');
    assert.equal(detail('Library'), 'Saved · Open network');
    assert.equal(detail('Strong stranger'), 'Secured');
    assert.equal(detail('Cafe'), 'Open network');
    assert.equal(rows.find(row => row.name === 'Office').saved, true);
    assert.equal(rows.find(row => row.name === 'Cafe').saved, false);
    f.cleanup();
});

test('the signal strength moves to the accessible description, beside the visible detail', () => {
    const f = wifiFixture();
    f.wifi.aps = [f.makeAP('Office', 60)]; f.saved.add('Office');
    f.app.view.show('wifi'); f.env.flush();
    const row = f.app.view.wifiList.actor.get_children()[0], accessible = {};
    row.set_accessible(accessible); f.update();
    assert.equal(accessible.description, 'Signal 60% · Saved · Secured');
    f.cleanup();
});

test('rows keep their place while the Wi-Fi list is open; reopening or refreshing re-sorts', () => {
    const f = wifiFixture();
    f.wifi.aps = [f.makeAP('A', 80), f.makeAP('B', 60), f.makeAP('C', 40)];
    f.app.view.show('wifi'); f.env.flush();
    assert.deepEqual(f.names(), ['A', 'B', 'C']);
    f.wifi.aps[2].strength = 95; f.wifi.aps.push(f.makeAP('D', 99)); f.update();
    assert.deepEqual(f.names(), ['A', 'B', 'C', 'D'], 'stronger signals and new networks never jump above the pointer');
    f.wifi.aps.splice(1, 1); f.update();
    assert.deepEqual(f.names(), ['A', 'C', 'D'], 'networks that vanish are removed in place');
    f.app.view.show('home'); f.app.view.show('wifi'); f.env.flush();
    assert.deepEqual(f.names(), ['D', 'C', 'A'], 'a fresh visit shows the current order');
    f.wifi.aps[0].strength = 100; f.update();
    assert.deepEqual(f.names(), ['D', 'C', 'A']);
    f.app.view.wifiRefreshButton.actor.emit('clicked'); f.env.flush();
    assert.deepEqual(f.names(), ['A', 'D', 'C'], 'the refresh button re-sorts on purpose');
    f.cleanup();
});

test('KeyedList keeps the shown order until reset, for every pickable list', () => {
    const env = environment(); const list = new env.CC.KeyedList();
    const rows = keys => keys.map(key => ({ key, name: key, detail: '', icon: 'x', rowAction: true }));
    const order = () => list.actor.get_children().map(actor => actor.accessible_name.split(':')[0]);
    list.update(rows(['a', 'b', 'c']));
    list.update(rows(['c', 'b', 'a', 'd']));
    assert.deepEqual(order(), ['a', 'b', 'c', 'd']);
    list.update(rows(['d', 'a']));
    assert.deepEqual(order(), ['a', 'd']);
    list.resetOrder();
    list.update(rows(['d', 'a']));
    assert.deepEqual(order(), ['d', 'a']);
    list.update([]); list.update(rows(['x', 'y'])); list.update(rows(['y', 'x']));
    assert.deepEqual(order(), ['x', 'y'], 'an emptied list starts a new order');
    list.actor.destroy();
});
