'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const drain = env => { while (env.queue.length) env.queue.shift()(); };

function fixture(t, options = {}) {
    const env = environment({ powerProfiles: true, ...options });
    const service = new env.CC.PowerModeService(); env.flush();
    t.after(() => { service.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
    return { env, service, bus: env.context.imports.gi.Gio.DBus.system, V: env.context.imports.gi.GLib.Variant };
}

test('withdrawn power profile cancels its pending operation and permits an available mode immediately', t => {
    const { env, service, bus, V } = fixture(t), pending = [], call = bus.call;
    bus.call = function (...args) { if (args[3] === 'Set') pending.push(args); else return call.apply(this, args); };
    service.setProfile('performance'); assert.equal(service.busy, true);
    env.powerProfilesProxy.properties.Profiles = [{ Profile: 'balanced' }, { Profile: 'power-saver' }];
    env.powerProfilesProxy.emit('g-properties-changed');
    assert.equal(service.busy, false, 'a withdrawn capability must not block valid modes until timeout');
    assert.equal(pending[0][8].cancelled, true);
    service.setProfile('power-saver'); assert.equal(pending.length, 2);
    pending[0][9](bus, new V('()', [])); drain(env);
    assert.equal(service.busy, true, 'the discarded operation cannot complete the new choice');
    env.powerProfilesProxy.properties.ActiveProfile = 'power-saver';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.busy, false); assert.equal(service.error, '');
});

test('power API fallback accepts only exact missing-contract errors, never similar error names', () => {
    for (const name of ['org.example.UnknownMethodDenied', 'org.example.UnknownInterfaceExtra',
        'org.example.NotUnknownObjectActually', 'org.freedesktop.DBus.Error.AccessDenied']) {
        const env = environment({ powerProfiles: true, powerProfilesApi: 'both' });
        const bus = env.context.imports.gi.Gio.DBus.system, call = bus.call;
        bus.call = function (...args) {
            if (args[3] === 'GetAll' && args[1] === '/org/freedesktop/UPower/PowerProfiles') {
                const error = new Error(); error.name = name; throw error;
            }
            return call.apply(this, args);
        };
        const service = new env.CC.PowerModeService(); env.flush();
        assert.equal(service.available, false, name);
        service.setProfile('performance'); assert.equal(env.calls.some(c => c.method === 'Set'), false);
        service.destroy(); env.flush(); assert.equal(env.timers.size, 0);
    }
});

test('power owner loss cancels the outstanding request and ignores its late error after recovery', t => {
    const { env, service, bus, V } = fixture(t), call = bus.call, pending = [];
    let owner = ':power.first'; env.powerProfilesProxy.get_name_owner = () => owner;
    env.powerProfilesProxy.emit('notify::g-name-owner'); env.flush();
    bus.call = function (...args) { if (args[3] === 'Set') pending.push(args); else return call.apply(this, args); };
    service.setProfile('performance');
    owner = ':power.second'; env.powerProfilesProxy.emit('notify::g-name-owner'); drain(env);
    assert.equal(service.busy, false); assert.equal(pending[0][8].cancelled, true);
    service.setProfile('power-saver'); assert.equal(service.busy, true);
    const failure = new Error(); failure.name = 'AccessDenied'; pending[0][9](bus, { error: failure });
    assert.equal(service.busy, true); assert.equal(service.error, '');
    env.powerProfilesProxy.properties.ActiveProfile = 'power-saver';
    env.powerProfilesProxy.emit('g-properties-changed'); pending[1][9](bus, new V('()', [])); env.flush();
    assert.equal(service.error, ''); assert.equal(service.busy, false);
});

test('a timed-out profile request is cancelled and a later confirmed retry clears the error', t => {
    const { env, service, bus } = fixture(t), call = bus.call, pending = [];
    bus.call = function (...args) { if (args[3] === 'Set') pending.push(args); else return call.apply(this, args); };
    service.setProfile('performance'); env.flush();
    assert.equal(service.busy, false); assert.match(service.error, /timed out/);
    assert.equal(pending[0][8].cancelled, true);
    service.setProfile('power-saver');
    env.powerProfilesProxy.properties.ActiveProfile = 'power-saver';
    env.powerProfilesProxy.emit('g-properties-changed'); env.flush();
    assert.equal(service.error, ''); assert.equal(service.active, 'power-saver');
});

test('power profile controls reject cached capabilities before the owner-change notification arrives', t => {
    const { env, service } = fixture(t);
    env.powerProfilesProxy.get_name_owner = () => ':replacement';
    const before = env.calls.length;
    service.setProfile('performance');
    assert.equal(env.calls.length, before, 'an old endpoint is not a current capability');
});
