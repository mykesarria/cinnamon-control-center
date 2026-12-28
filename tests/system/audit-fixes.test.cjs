'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('empty DDC discovery finishes and a later explicit refresh discovers a hotplugged monitor', () => {
    const env = environment({ ddc: true });
    const ddc = new env.CC.DdcService();
    ddc.detect(true); env.flush();
    assert.equal(ddc.scanning, false);
    assert.equal(ddc.listRefresh.phase, 'done');
    assert.equal(ddc.displays.length, 0);
    const Subprocess = env.context.imports.gi.Gio.Subprocess, create = Subprocess.new;
    Subprocess.new = (...args) => {
        const process = create(...args), finish = process.communicate_utf8_finish;
        process.communicate_utf8_finish = function () {
            return this.argv.includes('detect') ? [true, 'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:Test:SN\n', ''] : finish.call(this);
        };
        return process;
    };
    ddc.detect(true); env.flush();
    assert.equal(ddc.scanning, false);
    assert.equal(ddc.listRefresh.phase, 'done');
    assert.equal(ddc.displays[0].bus, 7);
    assert.equal(ddc.displays[0].ready, true);
    ddc.destroy(); env.flush(); assert.equal(env.timers.size, 0);
});

test('unchanged keyed rows stay attached and reordering preserves keyboard focus', () => {
    const env = environment(), list = new env.CC.KeyedList();
    const entries = ['a', 'b'].map(key => ({ key, name: key, detail: '', icon: 'network-wireless-symbolic', rowAction: true, action() {} }));
    list.update(entries);
    const button = list.items.get('a').actor;
    button.grab_key_focus();
    let removed = 0;
    const remove = list.actor.remove_actor;
    list.actor.remove_actor = function (actor) { removed++; remove.call(this, actor); };
    list.update(entries.map(e => ({ ...e, detail: 'Updated' })));
    assert.equal(removed, 0);
    assert.equal(env.context.global.stage.get_key_focus(), button);
    list.update([...entries].reverse());
    assert.equal(list.actor.get_child_at_index(0), button, 'the shown order holds while the list is open');
    list.resetOrder(); list.update([...entries].reverse());
    assert.equal(list.actor.get_child_at_index(1), button);
    assert.equal(env.context.global.stage.get_key_focus(), button);
    list.update([entries[1]]);
    assert.equal(env.context.global.stage.get_key_focus(), list.items.get('b').actor, 'a removed row hands focus to its neighbour');
    list.actor.destroy();
});

test('replaced media artwork releases its signals without retaining parent disposers', () => {
    const env = environment(), app = env.applet(), view = app.view;
    const before = view.scope.disposers.length;
    for (let i = 0; i < 30; i++) view.updateMediaArt('file:///test/cover-' + i + '.png');
    assert.equal(view.scope.disposers.length, before);
    assert.equal(view.mediaArtScope.disposers.length, 2);
    for (const { texture } of env.artLoads.slice(0, -1)) {
        assert.equal(texture.signals.size, 0);
        assert.equal(texture.destroyed, true);
    }
    const current = env.artLoads.at(-1).texture;
    current.opacity = 255; current.emit('notify::opacity');
    assert.equal(view.mediaArt.visible, true);
    view.updateMediaArt('');
    assert.equal(current.signals.size, 0);
    assert.equal(view.mediaArt.visible, false);
    assert.equal(view.mediaArtScope.disposers.length, 0);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('cancelled MPRIS proxy creation detaches from the parent before late callbacks', () => {
    const env = environment(), media = new env.CC.MediaService(); env.flush();
    const before = media.scope.disposers.length;
    const callbacks = [], Proxy = env.context.imports.gi.Gio.DBusProxy;
    Proxy.new_for_bus = (...args) => callbacks.push({ callback: args[7], cancellable: args[6] });
    Proxy.new_for_bus_finish = result => { if (result.error) throw result.error; return result; };
    for (let i = 0; i < 20; i++) {
        const name = 'org.mpris.MediaPlayer2.cancelled' + i;
        media.add(name); media.drop(name);
    }
    assert.equal(media.pendingNames.size, 0);
    assert.equal(media.scope.disposers.length, before);
    for (const { callback, cancellable } of callbacks) {
        assert.equal(cancellable.cancelled, true);
        callback(null, { error: new Error('Cancelled') });
    }
    assert.equal(media.scope.disposers.length, before);
    assert.equal(media.players.size, 0);
    media.destroy(); env.flush(); assert.equal(env.timers.size, 0);
});

test('native slider names include the live value and state without unsupported value attributes', () => {
    const env = environment(), changes = [];
    const level = new env.CC.LevelControl('Volume', value => changes.push(value), null, null, { passEvents: false });
    level.update(.43, 'audio-volume-high-symbolic', '', true);
    assert.match(level.slider.actor.accessible_name, /Volume: 43% - Muted/);
    assert.equal(level.valueAccessible, null);
    assert.equal(level.slider.actor.accessible_value_now, undefined);
    level.slider.setValue(.5); level.slider.emit('value-changed', .5);
    assert.match(level.slider.actor.accessible_name, /Volume: 50% - Muted/);
    assert.deepEqual(changes, [.5]);
    level.actor.destroy();
});

test('a platform-provided value factory is used only when available and its handlers are released', () => {
    const env = environment(), changes = [];
    class Accessible extends env.GObject {
        read(name) { return [...this.signals.values()].find(s => s.name === name).callback(this); }
        get_current_value() { return this.read('get-current-value'); }
        get_minimum_value() { return this.read('get-minimum-value'); }
        get_maximum_value() { return this.read('get-maximum-value'); }
        set_value(value) { this.emit('set-current-value', value); }
        notify(name) { this.emit('notify::' + name); }
    }
    const created = [];
    env.context.imports.gi.St.GenericAccessible = { new_for_actor(actor) {
        const accessible = new Accessible(); created.push({actor,accessible}); return accessible;
    } };
    const level = new env.CC.LevelControl('Volume', value => changes.push(value), null, null, { passEvents: false });
    const accessible = level.slider.actor.get_accessible();
    assert.equal(created[0].actor, level.slider.actor);
    level.update(.43, 'audio-volume-high-symbolic', '', true);
    assert.equal(accessible.get_current_value(), 43);
    assert.equal(accessible.get_minimum_value(), 0);
    assert.equal(accessible.get_maximum_value(), 100);
    accessible.set_value(50); assert.deepEqual(changes, [.5]);
    for (const value of [NaN, Infinity]) accessible.set_value(value);
    level.slider.actor.reactive = false; accessible.set_value(75);
    assert.deepEqual(changes, [.5]);
    level.actor.destroy(); assert.equal(accessible.signals.size, 0);
});
