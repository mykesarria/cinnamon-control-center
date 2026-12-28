'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function fixture(t) {
    const env = environment(), service = new env.CC.DrivesService('/test/applet');
    t.after(() => { service.destroy(); env.advance(100); assert.equal(env.timers.size, 0); });
    return { env, service };
}

function volume(key = '/dev/audit', extra = {}) {
    return { get_identifier: () => key, get_name: () => 'Removable storage',
        get_mount: () => null, get_drive: () => ({ is_removable: () => true }), can_mount: () => true, ...extra };
}

function holdMounts(env, _values) {
    const requests = [], Process = env.context.imports.gi.Gio.Subprocess, original = Process.new;
    Process.new = argv => {
        const process = original(argv);
        if (!argv[1]?.endsWith('/removable-devices.py')) return process;
        process.communicate_utf8_async = (_stdin, cancellable, callback) => {
            requests.push({ cancellable, process, request: JSON.parse(argv[2]), complete: (error, reply) => {
                process.communicate_utf8_finish = () => [true, JSON.stringify(reply ?? (error ?
                    {status:'error',error:error.name} : {status:'ok'})), ''];
                callback(process, {});
            }});
        };
        return process;
    };
    return requests;
}

test('unmounted portable volumes use their announced activation root without exposing remote filesystems', t => {
    const { env, service } = fixture(t);
    for (const scheme of ['mtp', 'gphoto2', 'afc']) {
        const phone = volume(null, { get_drive: () => null,
            get_activation_root: () => ({ get_uri: () => scheme + '://device/' }) });
        env.monitor.volumes = [phone]; const requests = holdMounts(env, [phone]);
        assert.equal(service.rows.length, 1, scheme);
        assert.equal(service.rows[0].mounted, false);
        service.operate(service.rows[0]); requests[0].complete(); env.advance(100);
        assert.equal(service.busy, false);
    }
    env.monitor.volumes = ['smb', 'file', 'sftp'].map(scheme => volume(null, { get_drive: () => null,
        get_activation_root: () => ({ get_uri: () => scheme + '://host/path' }) }));
    assert.equal(service.rows.length, 0);
});

test('two volumes without native identifiers keep independent stable identities even with the same name', t => {
    const { env, service } = fixture(t), first = volume(null), second = volume(null);
    env.monitor.volumes = [first, second];
    const initial = service.rows;
    assert.equal(initial.length, 2);
    assert.notEqual(initial[0].key, initial[1].key);
    first.get_name = () => 'New label';
    assert.equal(service.rows.find(row => row.volume === first).key, initial.find(row => row.volume === first).key);
    env.monitor.volumes = [second];
    const requests = holdMounts(env, [second]);
    service.operate(initial.find(row => row.volume === first));
    assert.equal(requests.length, 0, 'removing one homonym never redirects its action');
});

test('removing a volume cancels its pending operation immediately and late replies cannot finish another device', t => {
    const { env, service } = fixture(t), old = volume(), replacement = volume();
    const requests = holdMounts(env, [old, replacement]);
    env.monitor.volumes = [old]; service.operate(service.rows[0]); env.advance(100);
    assert.equal(service.busy, true);
    env.monitor.volumes = []; env.monitor.emit('volume-removed', old); env.advance(100);
    assert.equal(requests[0].cancellable.cancelled, true);
    assert.equal(service.busy, false);
    env.monitor.volumes = [replacement]; service.operate(service.rows[0]); env.advance(100);
    requests[0].complete(Object.assign(new Error(), { name: 'PermissionDenied' })); env.advance(100);
    assert.equal(service.busy, true); assert.equal(service.error, '');
    requests[1].complete(); env.advance(100); assert.equal(service.busy, false);
});

test('mount-removed during native unmount does not kill the helper before its completion', t => {
    const { env, service } = fixture(t), requests=holdMounts(env);
    const mount = { get_root: () => ({ get_uri: () => 'mtp://phone/' }), get_name: () => 'Phone', can_unmount: () => true };
    env.monitor.mounts = [mount]; service.operate(service.rows[0]); env.advance(100);
    env.monitor.mounts = []; env.monitor.emit('mount-removed', mount); env.advance(100);
    assert.notEqual(requests[0].cancellable.cancelled, true); assert.equal(service.busy, true);
    assert.equal(requests[0].process.success, true);
    requests[0].complete(); env.advance(100); assert.equal(service.error, ''); assert.equal(service.busy, false);
});

test('drive disconnection during eject waits for the native completion instead of reporting success early', t => {
    const { env, service } = fixture(t), requests=holdMounts(env);
    const drive = { is_removable: () => true, can_eject: () => true };
    const mounted = { can_unmount: () => true, get_drive: () => drive };
    env.monitor.volumes = [volume('/dev/eject', { get_mount: () => mounted, get_drive: () => drive })];
    service.operate(service.rows[0]); env.advance(100); assert.equal(service.busy, true);
    assert.equal(requests[0].request.action,'eject');
    env.monitor.emit('drive-disconnected', drive); env.advance(100);
    assert.notEqual(requests[0].cancellable.cancelled, true); assert.equal(service.busy, true);
    requests[0].complete(new Error('Backend failed'));env.advance(100);
    assert.equal(service.busy,false);assert.notEqual(service.error,'');
});

test('unrelated removals and new capabilities do not cancel a current native mount dialog', t => {
    const { env, service } = fixture(t), current = volume();
    const requests = holdMounts(env, [current]);
    env.monitor.volumes = [current]; service.operate(service.rows[0]); env.advance(100);
    current.can_mount = () => false;
    env.monitor.emit('volume-changed', current);
    env.monitor.emit('volume-removed', volume('/dev/other'));
    env.monitor.emit('mount-removed', {}); env.monitor.emit('drive-disconnected', {}); env.advance(100);
    assert.equal(service.busy, true); assert.notEqual(requests[0].cancellable.cancelled, true);
    requests[0].complete(); env.advance(100); assert.equal(service.busy, false);
});

test('destroy cancels the isolated operation and ignores its late reply without publishing failure', t => {
    const { env, service } = fixture(t), current = volume();
    const requests = holdMounts(env, [current]); env.monitor.volumes = [current];
    service.operate(service.rows[0]); env.advance(100); service.destroy();
    assert.equal(requests[0].cancellable.cancelled, true);
    requests[0].complete(Object.assign(new Error(), { name: 'PermissionDenied' })); env.advance(100);
    assert.equal(service.busy, false); assert.equal(service.error, '');
});

test('stale mount and replacement-volume actions never initiate another native operation', t => {
    const { env, service } = fixture(t), current = volume(); let invoked = 0;
    current.mount = () => invoked++;
    env.monitor.volumes = [current]; const row = service.rows[0];
    current.get_mount = () => ({ can_unmount: () => true });
    service.operate(row); assert.equal(invoked, 0);
    assert.equal(env.subprocessCalls.some(argv=>argv[1]?.endsWith('/removable-devices.py')),false);
    env.monitor.volumes = [volume()]; service.operate(row); assert.equal(invoked, 0);
    assert.equal(env.subprocessCalls.some(argv=>argv[1]?.endsWith('/removable-devices.py')),false);
});

test('an authentication helper can wait without blocking the UI and is killed at its deadline', t => {
    const { env, service } = fixture(t), requests=holdMounts(env);
    env.monitor.volumes=[volume()]; service.operate(service.rows[0]); env.advance(10000);
    let responsive=false;service.scope.later(0,()=>responsive=true);env.advance(1);
    assert.equal(responsive,true);assert.equal(service.busy,true);
    assert.equal(requests[0].process.success,true);
    env.advance(300000);
    assert.equal(requests[0].process.success,false);assert.equal(service.busy,false);
    assert.match(service.error,/timed out/i);
});

test('helper cancellation, permission failure and malformed replies never escape into the compositor', t => {
    const { env, service }=fixture(t), Process=env.context.imports.gi.Gio.Subprocess, original=Process.new;
    let output;
    Process.new=argv=>{const process=original(argv);process.communicate_utf8_finish=()=>[true,output,''];return process;};
    env.monitor.volumes=[volume()];
    for (const [reply,error] of [[{status:'cancelled'},''],[{status:'error',error:'PermissionDenied'},'Permission denied. Check the system authorization.'],
        [null,'Could not mount or safely remove the device.'],['invalid json','Could not mount or safely remove the device.'],[{status:'ok'},'']]) {
        output=typeof reply==='string'?reply:JSON.stringify(reply);
        assert.doesNotThrow(()=>{service.operate(service.rows[0]);env.advance(100);});
        assert.equal(service.busy,false);assert.equal(service.error,error);
    }
});

test('anonymous volumes have no unsafe mount action and the root filesystem is never exposed', t => {
    const { env, service }=fixture(t);
    env.monitor.volumes=[volume(null),volume('/dev/root',{get_mount:()=>({get_root:()=>({get_uri:()=> 'file:///'})})})];
    assert.equal(service.rows.length,1);assert.equal(service.rows[0].enabled,false);
    service.operate(service.rows[0]);assert.equal(env.subprocessCalls.length,0);
});

test('another partition on the boot drive offers unmount instead of ejecting the whole drive', t => {
    const { env, service }=fixture(t), drive={is_removable:()=>true,can_eject:()=>true};
    const root={get_root:()=>({get_uri:()=> 'file:///'}),get_drive:()=>drive};
    const mount={get_root:()=>({get_uri:()=> 'file:///media/data'}),get_drive:()=>drive,
        get_volume:()=>env.monitor.volumes[0],can_unmount:()=>true};
    env.monitor.mounts=[root,mount];env.monitor.volumes=[volume('/dev/data',{get_mount:()=>mount,get_drive:()=>drive})];
    const row=service.rows[0];assert.equal(row.eject,false);assert.equal(row.enabled,true);
    service.operate(row);env.advance(100);
    assert.equal(JSON.parse(env.subprocessCalls[0][2]).action,'unmount');
});

test('removal updates one native notification and certifies safety only after the helper finishes', t => {
    const {env,service}=fixture(t),requests=holdMounts(env);
    const drive={is_removable:()=>true,can_eject:()=>true};
    const mount={get_drive:()=>drive,can_unmount:()=>true};
    env.monitor.volumes=[volume('/dev/safe',{get_drive:()=>drive,get_mount:()=>mount})];
    service.operate(service.rows[0]);env.advance(100);
    assert.equal(env.trayNotifications.length,1);assert.equal(env.trayNotifications[0].title,'Removing device...');
    assert.equal(env.trayNotifications[0].resident,true);
    env.monitor.emit('drive-disconnected',drive);env.advance(100);
    assert.equal(service.busy,true);assert.equal(env.trayNotifications.length,1);
    requests[0].process.communicate_utf8_finish=()=>[true,JSON.stringify({status:'ok',safeToRemove:true}),''];
    // Complete via the production command callback while preserving this result.
    requests[0].complete(null,{status:'ok',safeToRemove:true});env.advance(100);
    assert.equal(service.busy,false);assert.equal(env.trayNotifications.at(-1).title,'Device can be safely removed');
    assert.equal(env.trayNotifications.at(-1).resident,false);
    assert.equal(env.trayNotifications[0].notice,env.trayNotifications.at(-1).notice);
});

test('cancellation, busy errors, interruption and timeout never announce safe removal', t => {
    const {env,service}=fixture(t),requests=holdMounts(env);
    env.monitor.volumes=[volume('/dev/cancel',{get_mount:()=>({can_unmount:()=>true})})];
    // Keep the native mount identity stable across row reads.
    const mount={can_unmount:()=>true};env.monitor.volumes[0].get_mount=()=>mount;
    for(const reply of [{status:'cancelled'},{status:'error',error:'Busy'}]){
        service.operate(service.rows[0]);requests.at(-1).complete(null,reply);env.advance(100);
        assert.equal(service.busy,false);assert.notEqual(env.trayNotifications.at(-1).title,'Device can be safely removed');
        assert.match(env.trayNotifications.at(-1).body,/Keep the device connected/);
    }
    service.operate(service.rows[0]);env.advance(3600001);
    assert.equal(env.trayNotifications.at(-1).title,'Could not remove device');
    requests.at(-1).complete(null,{status:'ok',safeToRemove:true});env.advance(100);
    assert.equal(env.trayNotifications.at(-1).title,'Could not remove device','late completion cannot replace failure with safe');
    service.operate(service.rows[0]);service.destroy();
    assert.equal(env.trayNotifications.at(-1).title,'Device removal interrupted');
});

test('a slow stick with data left to write is waited for instead of being reported as a failure', t => {
    const {env,service}=fixture(t),requests=holdMounts(env),drive={is_removable:()=>true,can_eject:()=>true};
    const mount={get_drive:()=>drive,can_unmount:()=>true};
    env.monitor.volumes=[volume('/dev/slow',{get_drive:()=>drive,get_mount:()=>mount})];
    service.operate(service.rows[0]);env.advance(20*60*1000);
    assert.equal(service.busy,true);assert.equal(env.trayNotifications.at(-1).title,'Removing device...');
    assert.equal(requests[0].process.success,true,'the helper still waits for the system');
    requests[0].complete(null,{status:'ok',safeToRemove:true});env.advance(100);
    assert.equal(env.trayNotifications.at(-1).title,'Device can be safely removed');assert.equal(service.error,'');
});

test('unmounting one volume never declares the whole device safe and ignores an inconsistent helper flag', t => {
    const {env,service}=fixture(t),requests=holdMounts(env),mount={can_unmount:()=>true};
    env.monitor.volumes=[volume('/dev/partition',{get_mount:()=>mount})];
    service.operate(service.rows[0]);requests[0].complete(null,{status:'ok',safeToRemove:true});env.advance(100);
    assert.equal(env.trayNotifications.at(-1).title,'Volume unmounted');
    assert.match(env.trayNotifications.at(-1).body,/Other volumes/);
});

test('a failed mount is left for the applet to announce; a failed removal announces itself', t => {
    const { env, service } = fixture(t), requests = holdMounts(env);
    env.monitor.volumes = [volume('/dev/mount')];
    service.operate(service.rows[0]); requests[0].complete(Object.assign(new Error(), { name: 'DeviceOperationFailed' })); env.advance(100);
    assert.equal(service.takeUnseenError(), 'Could not mount or safely remove the device.');
    const mount = { can_unmount: () => true };
    env.monitor.volumes = [volume('/dev/remove', { get_mount: () => mount })];
    service.operate(service.rows[0]); requests[1].complete(Object.assign(new Error(), { name: 'DeviceOperationFailed' })); env.advance(100);
    assert.equal(service.error, 'Could not mount or safely remove the device.');
    assert.equal(service.takeUnseenError(), '');
});
