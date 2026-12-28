'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const uuid = short => '0000' + short + '-0000-1000-8000-00805f9b34fb';

test('BlueZ device data sweep: battery bounds, icons, names and profiles decide what the list may do', () => {
    const cases = [
        // [properties, battery, expected: battery, icon, generic (connectable here), name]
        [{ Icon: 'audio-headset', UUIDs: [uuid('110b'), uuid('111e')] }, 55, 55, 'audio-headset-symbolic', true, 'Device'],
        [{ Icon: 'audio-card', UUIDs: [uuid('110a'), uuid('110b')] }, null, null, 'audio-card-symbolic', true, 'Device'],
        [{ Icon: 'input-mouse', UUIDs: [uuid('1812')] }, 100, 100, 'input-mouse-symbolic', true, 'Device'],
        [{ Icon: 'phone', UUIDs: [uuid('1105'), uuid('112f')] }, -1, null, 'phone-symbolic', false, 'Device'],
        [{ Icon: '../../evil', UUIDs: [] }, 55.5, null, 'bluetooth-symbolic', true, 'Device'],
        [{ Icon: 'input-gaming', UUIDs: ['03B80E5A-EDE8-4B33-A751-6CE34EC4C700'] }, 0, 0, 'input-gaming-symbolic', true, 'Device'],
        [{ Alias: '‮TV\u0000 da sala', Icon: 'video-display' }, null, null, 'video-display-symbolic', true, 'TV da sala'],
    ];
    for (const [properties, charge, battery, icon, generic, name] of cases) {
        const env = environment({ bluetooth: true });
        const object = env.manager.get_objects()[1], get = object.get_interface;
        if (charge !== null) {
            const proxy = new env.Proxy({ Percentage: charge });
            object.get_interface = n => n === 'org.bluez.Battery1' ? proxy : get(n);
        }
        Object.assign(env.btDevice.properties, { Alias: 'Device' }, properties);
        const app = env.applet(); app.menu.open(); env.flush(); app.view.show('bluetooth'); env.flush();
        const device = app.services.bluetooth.devices[0], label = JSON.stringify(properties);
        assert.equal(device.battery, battery, label);
        assert.equal(device.icon, icon, label);
        assert.equal(device.generic, generic, label);
        assert.equal(device.name.replace(/\s+/g, ' ').trim(), name, label);
        const row = app.view.list.items.get(device.path);
        assert.equal(/[\u0000-\u001f‮]/.test(row.name.text), false, label);
        if (battery !== null) assert.match(row.detail.text, new RegExp(battery + '%'), label);
        app.on_applet_removed_from_panel(); env.flush();
        assert.equal(env.timers.size, 0, label);
    }
});
