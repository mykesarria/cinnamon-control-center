'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
function setup(t) {
    const env=environment(),app=env.applet(),api=env.context.imports.ui.messageTray,tray=env.context.imports.ui.main.messageTray;
    app.menu.open();env.flush();t.after(()=>{app.on_applet_removed_from_panel();env.flush();});
    const source=new api.SystemNotificationSource('Example application');
    const notice=(title='Example',body='Body')=>new api.Notification(source,title,body);
    const archive=n=>{tray.emit('notify-applet-update',n);env.flush();return n;};
    return {env,app,api,tray,source,notice,archive,service:app.services.notifications,center:app.view.notificationCenter,
        open:()=>app.view.show('notifications'),close:()=>app.view.show('home')};
}
test('native archive deduplicates identities, ignores transient and destroyed notices, and never reparents native actors',t=>{
    const {env,notice,archive,service,center,open,close}=setup(t);
    const n=notice(),container=new env.Actor();container.add_actor(n.actor);archive(n);archive(n);
    const transient=notice();transient.setTransient(true);archive(transient);const gone=notice();gone.destroy();archive(gone);
    assert.equal(service.count,1);assert.equal(center.counter.text,'1');open();assert.equal(n.actor.get_parent(),container);assert.equal(center.rows.size,1);
    close();assert.equal(service.count,1);assert.equal(transient._destroyed,false);n.destroy();env.flush();assert.equal(service.count,0);assert.equal(center.counter.visible,false);
});
test('native history survives an applet reload in session memory and releases its consumers and signals',()=>{
    const env=environment(),api=env.context.imports.ui.messageTray,tray=env.context.imports.ui.main.messageTray;
    const source=new api.SystemNotificationSource(),n=new api.Notification(source,'Existing','Body');
    env.context.imports.ui.appletManager={getRunningInstancesForUuid:uuid=>uuid==='notifications@cinnamon.org'?[{notifications:[n]}]:[]};
    api.extensionsHandlingNotifications=1;
    const s=new env.CC.NotificationsService();env.flush();assert.equal(s.count,1);assert.equal(api.extensionsHandlingNotifications,2);
    s.destroy();env.flush();assert.equal(api.extensionsHandlingNotifications,1);assert.equal(n._destroyed,false);assert.equal(source.signals.size,0);
    const reloaded=new env.CC.NotificationsService();env.flush();assert.equal(reloaded.count,1);assert.equal(tray._controlCenterNotifications.length,1);
    n.destroy();env.flush();assert.equal(reloaded.count,0);reloaded.destroy();env.flush();assert.equal(tray.signals.size,0);assert.equal(api.extensionsHandlingNotifications,1);
});
test('updates preserve rows and focus, render plain text, and reorder only when notification time changes',t=>{
    const {env,source,notice,archive,service,center,open}=setup(t);
    const n=archive(notice('First')),second=archive(notice('Second'));n._timestamp=new Date(1000);second._timestamp=new Date(2000);open();
    const id=service.items.find(i=>i.title==='First').id,row=center.rows.get(id);row.dismiss.grab_key_focus();
    n.update('<b>literal</b>','<script>literal</script>\nSecond line');n._titleLabel.text='Rendered title';n._timestamp=new Date(3000);source.notify(n);env.flush();
    assert.equal(center.rows.get(id),row);assert.equal(env.context.global.stage.get_key_focus(),row.dismiss);
    assert.equal(row.title.text,'Rendered title');assert.equal(row.body.text,'<script>literal</script>\nSecond line');assert.equal(service.items[0].id,id);assert.equal(center.list.children[0],row.actor);
});
test('notification text is passive and clicking it never invokes an action or loses the notification',t=>{
    const {env,notice,archive,center,open,service}=setup(t);const n=archive(notice());let calls=0;n.connect('clicked',()=>calls++);open();
    const row=center.rows.values().next().value;assert.equal(row.main.reactive,false);assert.equal(row.main.can_focus,false);assert.equal(row.open.visible,false);
    row.main.emit('clicked');env.flush();assert.equal(calls,0);assert.equal(n._destroyed,false);assert.equal(service.count,1);
    service.activate(service.items[0].id);assert.equal(calls,0,'a System Information notice has no invented open action');
    assert.notEqual(row.time.parent,row.dismiss.parent,'time is below the message, separate from the dismiss button');
});
test('an explicit default action is shown only when announced and runs after releasing the popup grab',t=>{
    const {env,app,notice,archive,center,open}=setup(t);let defaults=0,actions=[];const n=archive(notice());
    env.context.imports.ui.main.notificationDaemon={_notifications:{1:{notification:n,actions:['default','Open']}}};
    n.connect('clicked',()=>{assert.equal(app.menu.isOpen,false);defaults++;});open();const row=center.rows.values().next().value;
    assert.equal(row.open.visible,true);row.open.emit('clicked');env.flush();assert.equal(defaults,1);assert.equal(n._destroyed,true);
    app.menu.open();env.flush();const resident=notice();resident.setResident(true);resident.addButton('real-action','Open details');archive(resident);
    resident.connect('action-invoked',(_n,id)=>{assert.equal(app.menu.isOpen,false);actions.push(id);});open();
    center.rows.values().next().value.actions.children[0].emit('clicked');env.flush();assert.deepEqual(actions,['real-action']);assert.equal(resident._destroyed,false);
});
test('opening the native application requires an actual source application and open method',t=>{
    const {notice,archive,service}=setup(t);const n=archive(notice());n.source.app={};assert.equal(service.items[0].activatable,false);
    n.source.open=()=>{};assert.equal(service.items[0].activatable,true);n.source.app=null;assert.equal(service.items[0].activatable,false);
});
test('clear snapshots native records without reading display actors and leaves later arrivals alone',t=>{
    const {env,api,notice,archive,service}=setup(t);const first=archive(notice()),second=archive(notice());let later;
    first._titleLabel.get_text=()=>assert.fail('clear must not parse native display actors');
    first.connect('destroy',()=>{later=archive(notice('Arrived during clear'));});service.clear();env.flush();
    assert.equal(first.destroyReason,api.NotificationDestroyedReason.DISMISSED);assert.equal(second._destroyed,true);assert.equal(later._destroyed,false);assert.equal(service.count,1);
});
test('dismissal waits through showing and hiding transitions and disables only the pending dismiss action',t=>{
    const {env,tray,api,notice,archive,service,center,open,close}=setup(t);
    for(const state of [api.State.SHOWING,api.State.HIDING]){
        const n=archive(notice());tray._notification=n;tray._notificationState=state;open();service.dismiss(service.items[0].id);env.advance(100);
        assert.equal(n._destroyed,false);assert.equal(service.items[0].pending,true);assert.equal(center.rows.values().next().value.dismiss.reactive,false);
        tray._notificationState=api.State.SHOWN;env.advance(50);assert.equal(n._destroyed,true);tray._notification=null;close();env.flush();
    }
});
test('a stuck animation cannot leave infinite polling and teardown cancels deferred actions',t=>{
    const {env,app,tray,api,notice,archive,service}=setup(t);const n=archive(notice());tray._notification=n;tray._notificationState=api.State.SHOWING;
    service.dismiss(service.items[0].id);env.advance(5100);assert.equal(n._destroyed,false);assert.equal(service.items[0].pending,false);assert.match(service.error,/notification action/);
    service.dismiss(service.items[0].id);app.on_applet_removed_from_panel();env.flush();assert.equal(n._destroyed,false);assert.equal(env.timers.size,0);assert.equal(api.extensionsHandlingNotifications,0);
});
test('disabled and replaced native action buttons cannot be read or invoked from stale UI callbacks',t=>{
    const {env,notice,archive,service,center,open}=setup(t);const n=notice();n.setResident(true);n.addButton('blocked','Unavailable');n._actionArea.children[0].reactive=false;
    let calls=0;n.connect('action-invoked',()=>calls++);archive(n);open();assert.equal(center.rows.values().next().value.actions.children[0].reactive,false);
    const old=n._actionArea.children[0];service.activate(service.items[0].id,old);assert.equal(calls,0);n._actionArea.destroy_all_children();
    Object.defineProperty(old,'reactive',{get(){throw new Error('Disposed native button must not be read');}});service.activate(service.items[0].id,old);env.flush();assert.equal(calls,0);assert.equal(service.error,'');
});
test('destroyed records cannot expose a disposed native actor during an activation race',t=>{
    const {notice,archive,service}=setup(t);const n=archive(notice()),id=service.items[0].id;n._destroyed=true;
    Object.defineProperty(n.actor,'reactive',{get(){throw new Error('Disposed actor must not be read');}});service.activate(id);assert.equal(service.error,'');
});
test('a long history uses a discreet count and only grows the rendered list on request',t=>{
    const {env,notice,archive,center,service,open}=setup(t);
    for(let i=0;i<105;i++){const n=notice('Notice '+i,'x'.repeat(5000));if(i===0)n.urgency=3;archive(n);}
    assert.equal(center.counter.text,'99+');assert.equal(center.warning.visible,true);assert.match(center.button.accessible_name,/105 notifications/);assert.doesNotMatch(center.counter.style||'',/font-size|opacity/);
    open();assert.equal(center.rows.size,20);assert.equal(center.moreButton.visible,true);center.moreButton.emit('clicked');assert.equal(center.rows.size,40);assert.equal(service.items[0].body.length,4096);
    service.dismiss(service.items.at(-1).id);env.flush();assert.equal(center.warning.visible,false);
});
test('loading the last history page moves keyboard focus before hiding Show more',t=>{
    const {env,notice,archive,center,open}=setup(t);
    for(let i=0;i<21;i++)archive(notice('Notice '+i));
    open();center.moreButton.grab_key_focus();center.moreButton.emit('clicked');
    assert.equal(center.rows.size,21);assert.equal(center.moreButton.visible,false);
    assert.equal(env.context.global.stage.get_key_focus(),center.heading);
});
test('an unavailable notification action releases focus without closing the page',t=>{
    const {env,app,notice,archive,center,open}=setup(t),n=notice();n.setResident(true);n.addButton('details','Details');
    archive(n);open();const row=center.rows.values().next().value,button=row.actions.children[0];button.grab_key_focus();
    n._actionArea.children[0].reactive=false;archive(n);
    assert.equal(button.reactive,false);assert.equal(env.context.global.stage.get_key_focus(),center.heading);
    assert.equal(app.menu.isOpen,true);
});
test('removing a default action and disabling Clear cannot leave focus on an unavailable button',t=>{
    const {env,notice,archive,center,open,service}=setup(t),n=notice();
    const daemon=env.context.imports.ui.main.notificationDaemon={_notifications:{1:{notification:n,actions:['default','Open']}}};
    archive(n);open();const row=center.rows.values().next().value;row.open.grab_key_focus();
    daemon._notifications={};archive(n);
    assert.equal(row.open.visible,false);assert.equal(env.context.global.stage.get_key_focus(),center.heading);
    center.clearButton.grab_key_focus();service.records.get(n).pending=true;archive(n);
    assert.equal(center.clearButton.reactive,false);assert.equal(env.context.global.stage.get_key_focus(),center.heading);
});
test('changing a native action label or icon updates its existing button and preserves keyboard focus',t=>{
    const {env,notice,archive,center,open}=setup(t),n=notice();n.setResident(true);n.addButton('details','Old title');
    archive(n);open();const row=center.rows.values().next().value,button=row.actions.children[0],native=n._actionArea.children[0];
    button.grab_key_focus();native.label='New title';archive(n);
    assert.equal(row.actions.children[0],button);assert.equal(button.get_child().text,'New title');
    assert.equal(button.accessible_name,'New title');assert.equal(env.context.global.stage.get_key_focus(),button);
    native.label='';native.set_child(new env.Actor({icon_name:'document-open-symbolic'}));archive(n);
    assert.equal(button.get_child().icon_name,'document-open-symbolic');
    native.get_child().icon_name='folder-open-symbolic';archive(n);
    assert.equal(button.get_child().icon_name,'folder-open-symbolic');assert.equal(button.accessible_name,'Notification action');
    native.label='Restored title';archive(n);assert.equal(button.get_child().text,'Restored title');
    assert.equal(env.context.global.stage.get_key_focus(),button);
});
test('the header counter reserves its full text width and remeasures when the theme font changes',t=>{
    const {env,notice,archive,center,service}=setup(t);
    const width=()=>Number(/min-width: (\d+)px/.exec(center.counter.style||'')?.[1]);
    const notices=Array.from({length:10},()=>archive(notice()));
    assert.equal(center.counter.text,'10');assert.equal(width(),16);
    service.dismiss(service.records.get(notices[0]).id);env.flush();
    assert.equal(center.counter.text,'9');assert.equal(width(),8,'the counter can shrink again');
    env.context.global.ui_scale=2;
    center.counter.clutter_text.get_layout=()=>({copy:()=>({set_width(){},set_ellipsize(){},set_text(){},get_pixel_size:()=>[36,30]})});
    center.applyTheme();assert.equal(width(),18,'new font metrics are converted to CSS pixels');
});
test('the notification page uses the existing viewport, a bell asset, and no second popup or modal stack',t=>{
    const {app,center,open,close}=setup(t);open();assert.equal(center.popup,undefined);assert.equal(app.menu.childMenus.length,0);
    assert.equal(app.view.detail.contains(center.actor),true);assert.equal(app.view.body.contains(center.actor),true);assert.match(center.glyph.gicon.file.path,/glyphs\/cinnamon-control-center-notifications-symbolic\.svg$/);
    close();assert.equal(app.menu.isOpen,true);assert.equal(center.actor.visible,false);
});
test('keyboard Back and Escape restore the correct trigger while pointer navigation remains neutral',t=>{
    const {env,app,center}=setup(t),v=app.view,stage=env.context.global.stage,C=env.context.imports.gi.Clutter;
    v.keyboardNavigation=true;const trigger=v.tiles.get('notifications').arrow;trigger.emit('clicked');assert.equal(v.current,'notifications');
    v.root.emit('key-press-event',{get_key_symbol:()=>C.KEY_Escape});assert.equal(v.current,'home');assert.equal(app.menu.isOpen,true);assert.equal(stage.get_key_focus(),trigger);
    v.keyboardNavigation=false;center.button.emit('clicked');v.back.emit('clicked');assert.equal(stage.get_key_focus(),v.focusRest);
});
test('instances share one service and removing them releases all actors, signals and timers',()=>{
    const env=environment(),first=env.applet(1),second=env.applet(2),api=env.context.imports.ui.messageTray,stage=env.context.global.stage;
    assert.equal(first.services.notifications,second.services.notifications);assert.equal(api.extensionsHandlingNotifications,1);
    for(const app of [first,second]){app.menu.open();app.view.show('notifications');assert.equal(app.menu.childMenus.length,0);}
    first.on_applet_removed_from_panel();env.flush();assert.equal(api.extensionsHandlingNotifications,1);second.on_applet_removed_from_panel();env.flush();
    assert.equal(api.extensionsHandlingNotifications,0);assert.equal(env.context.imports.ui.main.uiGroup.children.length,0);assert.equal(stage.signals.size,0);assert.equal(env.timers.size,0);
});
test('unsupported native API hides the bell and retains Do Not Disturb settings',()=>{
    const env=environment();delete env.context.imports.ui.messageTray.State;const app=env.applet();app.menu.open();env.flush();
    assert.equal(app.view.notificationCenter.button.visible,false);assert.equal(env.context.imports.ui.messageTray.extensionsHandlingNotifications,0);
    assert.equal(app.panelIcons.has('notifications'),false);assert.equal(app.panelNotificationCount.get_parent(),null);
    app.view.tiles.get('notifications').arrow.emit('clicked');assert.equal(app.view.current,'notifications');assert.equal(app.view.quickToggle.visible,true);app.on_applet_removed_from_panel();env.flush();
});
test('empty history has no enabled clear action and closing the menu releases page visibility',t=>{
    const {app,center,open}=setup(t);open();assert.equal(center.empty.visible,true);assert.equal(center.clearButton.reactive,false);assert.equal(center.moreButton.visible,false);
    app.menu.close(false);assert.equal(center.isOpen,false);assert.equal(center.actor.visible,false);
});
test('a closed page counts records without consulting any retained native display actor',t=>{
    const {notice,archive,center}=setup(t);const n=archive(notice());n._titleLabel.get_text=()=>assert.fail('closed UI must not read notification actors');n.urgency=3;center.refresh();assert.equal(center.counter.text,'1');assert.equal(center.warning.visible,true);
});
test('unrelated UI refreshes do not repeatedly read or measure the notification history',t=>{
    const {env,app,source,notice,archive,center,service,open}=setup(t);const n=archive(notice());let reads=0;
    const read=Object.getOwnPropertyDescriptor(env.CC.NotificationsService.prototype,'items').get;
    Object.defineProperty(service,'items',{get(){reads++;return read.call(service);}});open();const initial=reads;
    for(let i=0;i<100;i++){app.view.refresh();center.refresh();}assert.equal(reads,initial,'no history work for unrelated audio/media updates');
    n.update('New title','Updated body');source.notify(n);env.flush();assert.equal(reads,initial+1);assert.equal(center.rows.values().next().value.title.text,'New title');
});
test('Tab and Shift+Tab remain in the existing root instead of creating another focus domain',t=>{
    const {env,app,open}=setup(t),stage=env.context.global.stage,C=env.context.imports.gi.Clutter;open();const steps=[];
    app.view.root.navigate_focus=(focus,direction,wrap)=>{steps.push({focus,direction,wrap});return true;};
    for(const shift of [0,C.ModifierType.SHIFT_MASK])stage.emit('captured-event',{type:()=>C.EventType.KEY_PRESS,get_source:()=>app.view.root,get_key_symbol:()=>C.KEY_Tab,get_state:()=>shift});
    assert.deepEqual(steps.map(s=>s.direction),[1,0]);assert.ok(steps.every(s=>s.wrap));
});
test('the center defaults to enabled and disabling releases its native integration without dismissing notices',t=>{
    const {env,app,api,tray,notice,archive,service,center,open}=setup(t);const n=archive(notice());open();
    assert.equal(app.option('show-notification-center'),true);const nativeWrites=env.settingsWrites.length;
    app.preferences.set('show-notification-center',false);env.flush();
    assert.equal(service.available,false);assert.equal(api.extensionsHandlingNotifications,0);assert.equal(tray.signals.size,0);
    assert.equal(n._destroyed,false);assert.equal(center.button.visible,false);assert.equal(center.rows.size,0);assert.equal(env.settingsWrites.length,nativeWrites);
    app.view.tiles.get('notifications').arrow.emit('clicked');assert.equal(app.view.title.text,'Do not disturb');assert.equal(app.view.quickToggle.visible,true);assert.equal(center.actor.visible,false);
    app.preferences.set('show-notification-center',true);env.flush();assert.equal(service.available,true);assert.equal(service.count,1);assert.equal(api.extensionsHandlingNotifications,1);assert.equal(center.button.visible,true);
});
test('an instance saved with the center disabled does not claim or listen to the native archive',()=>{
    const env=environment();env.files.set('/test/config/cinnamon/spices/control-center@cinnamon-dev/1.json',JSON.stringify({'show-notification-center':{value:false}}));
    const app=env.applet();assert.equal(app.option('show-notification-center'),false);assert.equal(app.services.notifications.available,false);
    assert.equal(env.context.imports.ui.messageTray.extensionsHandlingNotifications,0);assert.equal(env.context.imports.ui.main.messageTray.signals.size,0);
    app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);
});
test('center enablement is per instance and native consumption is shared only by enabled instances',()=>{
    const env=environment(),first=env.applet(1),second=env.applet(2),api=env.context.imports.ui.messageTray,service=first.services.notifications;
    first.preferences.set('show-notification-center',false);env.flush();assert.equal(service.available,true);assert.equal(api.extensionsHandlingNotifications,1);
    assert.equal(first.view.notificationCenter.button.visible,false);assert.equal(second.view.notificationCenter.button.visible,true);
    const notice=new api.Notification(new api.SystemNotificationSource(),'Shared notice','Body');env.context.imports.ui.main.messageTray.emit('notify-applet-update',notice);env.flush();
    assert.equal(first.panelIcons.has('notifications'),false);assert.equal(second.panelNotificationCount.text,'1');
    second.preferences.set('show-notification-center',false);env.flush();assert.equal(service.available,false);assert.equal(api.extensionsHandlingNotifications,0);
    first.preferences.set('show-notification-center',true);env.flush();assert.equal(api.extensionsHandlingNotifications,1);
    first.on_applet_removed_from_panel();env.flush();assert.equal(service.available,false);assert.equal(api.extensionsHandlingNotifications,0);
    second.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);
});

test('panel bell and count follow the native archive with the menu closed without reading notification actors',t=>{
    const {env,app,notice,archive}=setup(t);app.menu.close(false);
    const count=app.panelNotificationCount;
    assert.equal(app.panelIcons.has('notifications'),false);assert.equal(count.get_parent(),null);
    const first=notice();first._titleLabel.get_text=()=>assert.fail('panel count must not read notification text');archive(first);
    const bell=app.panelIcons.get('notifications');
    assert.match(bell.gicon.file.path,/glyphs\/cinnamon-control-center-notifications-symbolic\.svg$/);assert.equal(count.text,'1');
    assert.equal(app.panelBox.children[app.panelBox.children.indexOf(bell)+1],count);assert.match(app.tooltip,/1 notification/);
    const transient=notice();transient.setTransient(true);archive(transient);assert.equal(count.text,'1');
    const second=archive(notice());assert.equal(count.text,'2');assert.equal(app.panelIcons.get('notifications'),bell);
    first.destroy();env.flush();assert.equal(count.text,'1');assert.match(app.tooltip,/1 notification/);
    second.destroy();env.flush();assert.equal(app.panelIcons.has('notifications'),false);assert.equal(count.get_parent(),null);
    assert.equal(transient._destroyed,false);assert.equal(app.menu.isOpen,false);
});

test('pending notifications share the Do Not Disturb indicator and respect the center preference independently',t=>{
    const {env,app,notice,archive}=setup(t);env.booleans['display-notifications']=false;
    const n=archive(notice());
    assert.equal(app.panelIcons.get('notifications').icon_name,'notifications-disabled-symbolic');
    assert.equal(app.panelNotificationCount.text,'1');assert.match(app.tooltip,/1 notification · Do not disturb/);
    app.preferences.set('show-notification-center',false);env.flush();
    assert.equal(app.panelIcons.get('notifications').icon_name,'notifications-disabled-symbolic');assert.equal(app.panelNotificationCount.get_parent(),null);
    assert.equal(n._destroyed,false);app.preferences.set('show-notifications',false);assert.equal(app.panelIcons.has('notifications'),false);
    app.preferences.set('show-notification-center',true);env.flush();
    assert.equal(app.panelNotificationCount.text,'1');assert.equal(app.panelIcons.get('notifications').icon_name,'notifications-disabled-symbolic');
    n.destroy();env.flush();assert.equal(app.panelIcons.has('notifications'),false);
    app.preferences.set('show-notifications',true);assert.equal(app.panelIcons.has('notifications'),true);assert.equal(app.panelNotificationCount.get_parent(),null);
});

test('compact mode uses one bell and a bounded count then restores the normal central icon when empty',t=>{
    const {env,app,notice,archive,service}=setup(t);app.preferences.set('panel-mode','compact');app.menu.close(false);
    assert.deepEqual([...app.panelIcons.keys()],['center']);
    for(let i=0;i<105;i++)archive(notice('Notice '+i));
    assert.deepEqual([...app.panelIcons.keys()],['notifications']);assert.equal(app.panelBox.children.length,2);
    assert.equal(app.panelNotificationCount.text,'99+');assert.match(app.tooltip,/105 notifications/);
    const count=app.panelNotificationCount;
    app.preferences.set('panel-mode','grouped');app.preferences.set('panel-mode','compact');
    assert.equal(app.panelBox.children.filter(actor=>actor===count).length,1);
    service.clear();env.flush();assert.deepEqual([...app.panelIcons.keys()],['center']);assert.equal(app.panelBox.children.length,1);
    assert.equal(count.get_parent(),null);assert.equal(count.text,'');
});

test('panel count follows panel orientation and icon size and is released with its applet',()=>{
    const env=environment({battery:true}),app=env.applet(),api=env.context.imports.ui.messageTray,S=env.context.imports.gi.St.Side;
    const count=app.panelNotificationCount,n=new api.Notification(new api.SystemNotificationSource(),'Notice','Body');
    env.context.imports.ui.main.messageTray.emit('notify-applet-update',n);env.flush();
    app.getPanelIconSize=()=>24;app.on_panel_icon_size_changed();assert.equal(app.panelIcons.get('notifications').icon_size,24);
    for(const orientation of [S.LEFT,S.RIGHT,S.TOP,S.BOTTOM]){
        app.on_orientation_changed(orientation);
        assert.equal(app.panelBox.vertical,orientation===S.LEFT||orientation===S.RIGHT);
        const index=app.panelBox.children.indexOf(app.panelIcons.get('notifications'));
        assert.equal(app.panelBox.children[index+1],count);assert.equal(app.panelBox.children.filter(actor=>actor===count).length,1);
        assert.equal(app.panelBox.children[app.panelBox.children.indexOf(app.panelIcons.get('battery'))+1],app.panelBatteryPercentage);
    }
    app.on_applet_removed_from_panel();env.flush();assert.equal(count.destroyed,true);assert.equal(n._destroyed,false);assert.equal(env.timers.size,0);
});
test('disabling cancels only deferred center actions and re-enabling imports notices kept by another applet',t=>{
    const {env,app,api,tray,source,notice,archive,service}=setup(t);const n=archive(notice());
    tray._notification=n;tray._notificationState=api.State.SHOWING;service.dismiss(service.items[0].id);app.preferences.set('show-notification-center',false);env.flush();assert.equal(n._destroyed,false);
    const incoming=notice('Received while the center was off');
    env.context.imports.ui.appletManager={getRunningInstancesForUuid:()=>[{notifications:[n,incoming]}]};tray.emit('notify-applet-update',incoming);env.flush();assert.equal(service.count,0);
    tray._notification=null;app.preferences.set('show-notification-center',true);env.flush();assert.equal(service.count,2);assert.equal(n._destroyed,false);assert.equal(incoming._destroyed,false);
});
test('timed-out notification actions re-enable UI buttons and stop prunes destroyed notices',t=>{
    const {env,app,tray,api,notice,archive,service,center,open}=setup(t);
    const n=archive(notice()),stale=archive(notice('Stale'));open();
    tray._notification=n;tray._notificationState=api.State.SHOWING;
    const row=center.rows.get(service.items.find(i=>i.title==='Example').id);
    service.dismiss(service.items.find(i=>i.title==='Example').id);env.advance(100);
    assert.equal(row.dismiss.reactive,false);
    env.advance(5100);
    assert.equal(service.items.find(i=>i.title==='Example').pending,false);
    assert.equal(row.dismiss.reactive,true);
    app.preferences.set('show-notification-center',false);env.flush();
    stale.destroy();
    app.preferences.set('show-notification-center',true);env.flush();
    app.preferences.set('show-notification-center',false);env.flush();
    assert.equal(tray._controlCenterNotifications.includes(stale),false);
    assert.equal(tray._controlCenterNotifications.includes(n),true);
});
test('dismissing a focused notification hands focus to the one that takes its place, then the new last one',t=>{
    const {env,notice,archive,center,open,service}=setup(t);
    for(const title of ['First','Second','Third'])archive(notice(title));
    open();
    const focus=()=>env.context.global.stage.get_key_focus();
    const order=()=>center.list.get_children();
    const top=[...center.rows.values()].find(r=>r.actor===order()[0]);
    top.dismiss.grab_key_focus();
    const topId=[...center.rows].find(([,r])=>r===top)[0];
    service.dismiss(topId);env.flush();
    const nowTop=[...center.rows.values()].find(r=>r.actor===order()[0]);
    assert.equal(focus(),nowTop.dismiss,'the row that took its place');
    const last=[...center.rows.values()].find(r=>r.actor===order().at(-1));
    last.dismiss.grab_key_focus();
    service.dismiss([...center.rows].find(([,r])=>r===last)[0]);env.flush();
    const newLast=[...center.rows.values()].find(r=>r.actor===order().at(-1));
    assert.equal(focus(),newLast.dismiss,'the new last row');
    assert.notEqual(focus(),center.heading);
});
test('notification times are relative: clock today, Yesterday, day and month this year, full date before',()=>{
    const {CC}=environment(),now=new Date(2026,11,13,14,45);
    assert.match(CC.notificationTime(new Date(2026,11,13,9,5),now),/^09:05$/);
    assert.match(CC.notificationTime(new Date(2026,11,12,23,59),now),/^Yesterday, 23:59$/);
    assert.match(CC.notificationTime(new Date(2026,9,2,8,0),now),/^02\/10, 08:00$|^10\/02, 08:00$/);
    assert.match(CC.notificationTime(new Date(2025,0,31,8,0),now),/2025, 08:00$/);
    assert.equal(CC.notificationTime(null,now),'');
});

// Cinnamon's tray: add() hooks the source; with Do not disturb on, a new notification is
// discarded at once (DISMISSED) and never reaches the applets.
function dndTray(env) {
    const tray = env.context.imports.ui.main.messageTray;
    tray._notificationsEnabled = true; tray._sources = [];
    tray.add = function (source) {
        this._sources.push(source);
        source.connect('notify', (_s, notice) => { if (!this._notificationsEnabled) notice.destroy(2); });
    };
    return tray;
}

test('Do not disturb keeps a copy from applications already seen, and Cinnamon stays untouched', () => {
    const env = environment(), tray = dndTray(env), api = env.context.imports.ui.messageTray, add = tray.add;
    const early = new api.SystemNotificationSource('Mail'); tray.add(early); // exists before the applet
    const app = env.applet(); app.menu.open(); env.flush();
    const service = app.services.notifications;
    assert.equal(tray.add, add, 'no Cinnamon function is replaced');
    // An application first seen later is followed from its first archived notification on.
    const late = new api.SystemNotificationSource('Battery'); tray.add(late);
    const shown = new api.Notification(late, 'Battery low', ''); late.notify(shown); tray.emit('notify-applet-update', shown); env.flush();
    assert.equal(service.count, 1);
    tray._notificationsEnabled = false;
    early.notify(new api.Notification(early, 'New message', 'From a colleague')); env.flush();
    const critical = new api.Notification(late, 'Battery critically low', 'Plug in now'); critical.setUrgency(3);
    late.notify(critical); env.flush();
    assert.equal(critical._destroyed, true, 'Cinnamon still decides: nothing is shown during Do not disturb');
    assert.equal(service.count, 3);
    assert.equal(service.important, true, 'a critical one raises the warning mark');
    const copies = () => service.items.filter(i => i.title !== 'Battery low');
    const items = copies();
    assert.deepEqual(JSON.parse(JSON.stringify(items.map(i => [i.source, i.title, i.body, i.activatable, i.actions.length]))),
        [['Battery', 'Battery critically low', 'Plug in now', false, 0], ['Mail', 'New message', 'From a colleague', false, 0]]);
    app.view.show('notifications'); env.flush();
    assert.equal(app.view.notificationCenter.rows.size, 3);
    // With notifications enabled again the tray shows them itself: no copy is kept.
    tray._notificationsEnabled = true;
    early.notify(new api.Notification(early, 'Shown normally', '')); env.flush();
    assert.equal(service.count, 3);
    service.dismiss(items[0].id); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(copies().map(i => i.title))), ['New message']);
    service.clear(); env.flush();
    assert.equal(service.count, 0);
    app.on_applet_removed_from_panel(); env.flush();
    assert.equal(late.signals.size, 1, 'only the tray\'s own handler remains');
});

test('kept copies survive an applet reload and every signal is released', () => {
    const env = environment(), tray = dndTray(env), api = env.context.imports.ui.messageTray;
    const source = new api.SystemNotificationSource('Chat'); tray.add(source);
    let service = new env.CC.NotificationsService(); env.flush();
    tray._notificationsEnabled = false;
    source.notify(new api.Notification(source, 'Ping', 'Hello')); env.flush();
    assert.equal(service.count, 1);
    service.destroy(); env.flush();
    assert.equal(source.signals.size, 1, 'only the tray\'s own handler remains');
    service = new env.CC.NotificationsService(); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(service.items.map(i => i.title))), ['Ping'], 'session memory, never written to disk');
    source.notify(new api.Notification(source, 'Second', '')); env.flush();
    assert.equal(new Set(service.items.map(i => i.id)).size, 2, 'IDs stay unique across the reload');
    assert.equal([...env.files.values()].some(text => /Ping|Hello/.test(String(text))), false);
    service.destroy(); env.flush();
});
test('an empty history hides the zero-height list so the empty state keeps the section rhythm',t=>{
    const {env,notice,archive,center,open}=setup(t);open();
    assert.equal(center.list.visible,false,'no empty list doubling the gap above "No notifications"');
    const n=archive(notice());assert.equal(center.list.visible,true);
    n.destroy();env.flush();assert.equal(center.list.visible,false);
});
