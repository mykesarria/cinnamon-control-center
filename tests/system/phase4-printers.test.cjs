'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const snapshot = () => ({ backend: 'cups', total: 75, printersTotal: 1, attention: true,
    jobs: Array.from({ length: 50 }, (_,i) => ({ id: i+1, printer: 'Office', state: 3 })),
    printers: [{ id: 'Office', state: 3, accepting: true }] });

function fixture(t, status=snapshot()) {
    const env=environment({ cups:true, printerStatus:status }), service=new env.CC.PrintersService('/test/applet');
    service.refresh(true);env.flush();
    t.after(()=>{service.destroy();env.flush();assert.equal(env.timers.size,0);assert.equal(env.subscriptions.size,0);});
    return {env,service,status};
}

test('a warning outside the visible rows remains in the panel summary',t=>{
    const {env,service,status}=fixture(t);
    assert.equal(service.jobs.some(j=>j.warning),false);
    assert.equal(service.needsAttention,true);assert.equal(service.summary,'75 print jobs · Needs attention');
    assert.equal(service.icon,'printer-error-symbolic');assert.equal(service.truncated,true);
    status.attention=false;service.refresh(true);env.flush();
    assert.equal(service.needsAttention,false);assert.equal(service.summary,'75 print jobs');
});

test('aggregate attention metadata is validated rather than truthy-coerced',t=>{
    for(const value of ['false',1,null]) {
        const status=snapshot();status.attention=value;
        const {service}=fixture(t,status);
        assert.equal(service.ready,false);assert.equal(service.listRefresh.phase,'error');
    }
});

test('old snapshots without aggregate metadata still use their confirmed row warnings',t=>{
    const status=snapshot();delete status.attention;status.jobs[0].state=4;
    const {service}=fixture(t,status);
    assert.equal(service.ready,true);assert.equal(service.needsAttention,true);
});

test('empty reason keywords do not invent a printer warning',t=>{
    const status=snapshot();status.attention=false;status.printers[0].reasons=['','  ','none'];
    const {service}=fixture(t,status);
    assert.equal(service.needsAttention,false);
    assert.doesNotMatch(service.printers[0].detail,/Printer warning/);
});

test('the CLI-only fallback cannot present previous Python printer metadata as current',t=>{
    const {env,service}=fixture(t);
    const find=env.context.imports.gi.GLib.find_program_in_path;
    env.context.imports.gi.GLib.find_program_in_path=name=>name==='python3'?null:find(name);
    service.refresh(true);env.flush();
    assert.equal(service.ready,true);assert.equal(service.jobCount,0);
    assert.equal(service.printers.length,0);assert.equal(service.printerCount,0);
    assert.equal(service.needsAttention,false);assert.equal(service.summary,'No pending jobs');
});

test('removed service cannot launch a printer manager from a stale UI action',t=>{
    const {env,service}=fixture(t),before=env.launched.length;
    service.destroy();service.openManager('Office');service.openManager();
    assert.equal(env.launched.length,before);
});
