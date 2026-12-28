'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const snapshot = () => ({backend:'cups',total:1,printersTotal:1,
    printers:[{id:'Office',name:'Office',state:5,accepting:true,reasons:['cups-pki-expired','paused'],message:''}],
    jobs:[{id:1,printer:'Office',name:'',owner:'',state:3,reasons:['printer-stopped'],message:''}]});

function fixture(t, status=snapshot()) {
    const env=environment({cups:true,printerStatus:status});
    const app=env.applet();app.menu.open();env.flush();
    t.after(()=>{app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);assert.equal(env.subscriptions.size,0);});
    return {env,app,view:app.view,service:app.services.printers,status};
}

test('a queued job blocked by a stopped printer reports attention and the native reason',t=>{
    const {app,view,service}=fixture(t);view.show('printers');
    assert.equal(service.jobCount,1);assert.equal(service.needsAttention,true);
    assert.equal(view.printersLabel.text,'1 print job');assert.equal(view.printersAttention.visible,true);assert.equal(view.printersAttention.text,'Needs attention');assert.equal(view.printersRow.accessible_name,'Printers: 1 print job · Needs attention');
    assert.equal(app.panelIcons.get('printers').icon_name,'printer-error-symbolic');
    assert.match(service.printers[0].detail,/Printer certificate expired.*Paused/);
    assert.match(service.jobs[0].detail,/Printer stopped/);
    assert.equal(service.jobs[0].name,'Print job #1');
    assert.equal(service.jobs[0].state,3,'keep the reported job state even when its printer is stopped');
    assert.equal(view.list.items.get('Office-1').image.icon_name,'printer-error-symbolic');
    assert.match(view.list.items.get('Office-1').detail.text,/^Queued · .*Printer stopped/);
    const item=view.list.items.get('Office-1');
    item.detail.text='A printer message that needs more than one line. '.repeat(5);item.fit(292);
    assert.match(item.detail.style,/height: [1-9]\d*px;/);
    const layout=item.detail.clutter_text.get_layout().copy();layout.set_text(item.detail.text,-1);
    layout.set_width(210*1024);
    assert.equal(item.detail.style,'height: '+layout.get_pixel_size()[1]+'px;');
    item.update({name:'Short row',detail:'Short detail',icon:'printer-symbolic',rowAction:true});
    assert.equal(item.detail.style,null,'returning to one line clears the wrapped height');
});

test('printer errors remain visible even with no pending jobs',t=>{
    const status=snapshot();status.jobs=[];status.total=0;
    const {app,view,service}=fixture(t,status);
    assert.equal(service.summary,'Needs attention');
    assert.equal(view.printersIcon.icon_name,'printer-error-symbolic');
    assert.equal(app.panelIcons.has('printers'),true);
});

test('hidden printers skip opening queries and unsupported queue-manager actions stay disabled',t=>{
    const {env,app,view,status}=fixture(t);
    const find=env.context.imports.gi.GLib.find_program_in_path;
    env.context.imports.gi.GLib.find_program_in_path=name=>name==='system-config-printer'?null:find(name);
    status.total=75;view.show('printers');env.flush();
    assert.equal(view.list.items.get('more').actor.reactive,false);
    app.menu.close();app.preferences.set('show-printers',false);env.flush();
    const count=env.subprocessCalls.length;app.menu.open();env.flush();
    assert.equal(env.subprocessCalls.length,count);assert.equal(view.printersRow.visible,false);
});

test('normal printing progress is informational and unknown warnings keep their code',t=>{
    const status=snapshot();status.printers[0].state=4;
    status.printers[0].reasons=['connecting-to-device','warming-up-report'];
    status.jobs[0].state=5;status.jobs[0].reasons=['job-printing'];
    const {env,service}=fixture(t,status);
    assert.equal(service.needsAttention,false);assert.equal(service.summary,'1 print job');
    assert.match(service.printers[0].detail,/Connecting to printer/);
    status.printers[0].reasons=['vendor-problem-error'];status.printers[0].message='Native\nmessage';
    service.refresh(true);env.flush();
    assert.equal(service.needsAttention,true);
    assert.match(service.printers[0].detail,/Printer warning: vendor-problem.*Native message/);
});

test('the printer list forces fresh data while warm popup reopens reuse the short-lived queue',t=>{
    const {env,app,view,status}=fixture(t);
    env.context.imports.gi.GLib.get_monotonic_time=()=>100000000+env.now()*1000;
    status.jobs.push({...status.jobs[0],id:2});status.total=2;
    view.show('printers');env.flush();
    assert.equal(app.services.printers.jobCount,2);
    assert.equal(view.printerRefreshButton.actor.get_parent(),view.detailSectionHeader);
    assert.ok(view.detail.get_children().indexOf(view.detailSectionHeader)<view.detail.get_children().indexOf(view.detailScroll));
    assert.equal(view.refreshActions.length,0,'no second refresh at the bottom');
    assert.equal(view.printerRefreshButton.actor.visible,true);
    view.show('output');assert.equal(view.printerRefreshButton.actor.visible,false);
    status.jobs=[];status.total=0;
    const reads=env.subprocessCalls.length;
    app.menu.close();app.menu.open();env.flush();
    assert.equal(app.services.printers.jobCount,2,'reopening within 15 seconds reuses the last confirmed queue');
    assert.equal(env.subprocessCalls.length,reads,'no repeated helper spawn during rapid openings');
    env.advance(15001);app.menu.close();app.menu.open();env.flush();
    assert.equal(app.services.printers.jobCount,0,'an expired queue is refreshed after painting');
});

test('a failed refresh retains the last known queue without presenting it as current or empty',t=>{
    const {env,view,service,status}=fixture(t);view.show('printers');env.flush();
    status.error='denied';service.refresh(true);env.flush();
    assert.equal(service.ready,false);assert.equal(service.jobs.length,1);
    assert.equal(service.summary,'Printing service unavailable');
    assert.equal(view.detailSectionTitle.text,'Last known printer status');
    assert.equal(view.detailEmpty.visible,false);assert.equal(view.errorBox.visible,true);
    delete status.error;status.jobs=[];status.total=0;
    Object.assign(status.printers[0],{state:3,reasons:['none']});
    service.refresh(true);env.flush();
    assert.equal(service.ready,true);assert.equal(service.error,'');assert.equal(service.needsAttention,false);
    assert.equal(service.jobs.length,0);assert.equal(service.summary,'No pending jobs');
    assert.equal(view.detailSectionTitle.text,'Printers and jobs');
});

test('an unstarted CUPS daemon stays out of global error banners and panel alerts',t=>{
    const status={error:'unavailable'};
    const {app,view,service}=fixture(t,status);
    assert.equal(service.ready,false);
    assert.equal(service.error,'');
    assert.equal(service.listRefresh.phase,'error');
    assert.equal(view.errorBox.visible,false);
    assert.equal(app.panelIcons.has('printers'),false);
    view.show('printers');app.menu.open();
    assert.equal(service.error,'');
    assert.equal(view.errorBox.visible,false);
});

test('common IPP supply and tray reasons read as plain words, unknown ones stay visible',t=>{
    const reasons=[['media-low-warning','Low paper'],['media-needed-error','Load paper'],['toner-empty-error','Out of toner'],
        ['marker-supply-empty-warning','Out of ink'],['marker-waste-full-error','Waste ink container full'],
        ['input-tray-missing-error','Paper tray missing'],['output-area-full-warning','Output tray full'],
        ['opc-near-eol-warning','Drum nearly worn out'],['timed-out-error','Printer not responding'],
        ['cups-missing-filter-warning','Printer driver missing'],['other-warning','Printer warning'],
        ['vendor-quirk-warning','Printer warning: vendor-quirk']];
    const status={backend:'cups',total:0,printersTotal:reasons.length,attention:true,jobs:[],
        printers:reasons.map(([reason],i)=>({id:'P'+i,name:'Printer '+i,state:3,accepting:true,reasons:[reason],message:''}))};
    const {service}=fixture(t,status);
    reasons.forEach(([reason,label],i)=>{
        assert.equal(service.printers[i].detail,'Idle · '+label,reason);
        assert.equal(service.printers[i].warning,true,reason);
    });
    assert.equal(service.summary,'Needs attention');
});
