'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const entry = extra => ({ key: 'device', name: 'Dispositivo', detail: 'Estado anunciado pelo serviço',
    icon: 'drive-removable-media-symbolic', ...extra });
function accessible(actor) {
    const object = { description: null, set_description(value) { this.description = value; } };
    actor.set_accessible(object); return object;
}
function cleanup(t, env, actor) {
    t.after(() => { actor.destroy(); env.flush(); assert.equal(env.timers.size, 0); });
}
const pixels = (style, name) => Number(new RegExp('(?:^|;\\s*)' + name + ': (\\d+)px').exec(style || '')?.[1]);

test('informational wrapped details reserve measured height in CSS pixels and wrap long words', t => {
    const env = environment(), item = new env.CC.ListItem(); cleanup(t, env, item.actor);
    env.context.global.ui_scale = 2;
    item.detail.clutter_text.get_layout = () => ({ copy: () => ({ set_text() {}, set_width() {}, get_pixel_size: () => [120, 108] }) });
    item.update(entry({ detail: 'A'.repeat(180), wrapDetail: true })); item.fit(250);
    assert.equal(item.detail.clutter_text.line_wrap_mode, env.context.imports.gi.Pango.WrapMode.WORD_CHAR);
    assert.equal(pixels(item.detail.style, 'height'), 54);
    item.update(entry({ wrapDetail: false }));
    assert.doesNotMatch(item.detail.style || '', /height:/, 'a later short row must shrink again');
});

test('empty informational details do not reserve a second text line', t => {
    const env = environment(), item = new env.CC.ListItem(); cleanup(t, env, item.actor);
    item.update(entry({ detail: '' })); assert.equal(item.detail.visible, false);
    item.update(entry({ detail: 'Novo estado' })); assert.equal(item.detail.visible, true);
});

test('a row with both an action and a status reserves space for both at wide and narrow sizes', t => {
    const env = environment(), item = new env.CC.ListItem(); cleanup(t, env, item.actor);
    item.update(entry({ actionLabel: 'Conectar', status: 'Bloqueado' }));
    for (const width of [154, 218, 305]) {
        item.fit(width);
        const text = pixels(item.textColumn.style, 'width'), action = pixels(item.actionButton.style, 'width');
        const status = pixels(item.statusText.style, 'max-width');
        assert.ok(status > 0, 'status has a bounded width');
        assert.ok(text + action + status + (item.image.visible ? 70 : 33) <= width, String(width));
    }
});

test('accessible descriptions retain runtime details without changing the action names', t => {
    const env = environment(), tile = new env.CC.Tile(() => {}, null), toggle = new env.CC.ToggleRow(() => {}),
        row = new env.CC.SelectableRow(), item = new env.CC.ListItem();
    for (const widget of [tile, toggle, row, item]) cleanup(t, env, widget.actor);
    const tileAT = accessible(tile.main), toggleAT = accessible(toggle.button), rowAT = accessible(row.actor), itemAT = accessible(item.actionButton);
    tile.update({ title: 'Rede', subtitle: 'Portal exige autenticação', icon: 'network-wireless-symbolic', active: true, enabled: true });
    toggle.update('Luz noturna', 'Pausada até amanhã', 'weather-clear-night-symbolic', true);
    row.update(entry({ detail: 'Mouse · Bateria 43% · Adaptador USB', actionLabel: 'Conectar' }));
    item.update(entry({ detail: 'Dispositivo ocupado', status: 'Em uso', actionLabel: 'Ejetar' }));
    assert.equal(tileAT.description, 'Portal exige autenticação');
    assert.equal(toggleAT.description, 'Pausada até amanhã');
    assert.equal(rowAT.description, 'Mouse · Bateria 43% · Adaptador USB');
    assert.equal(row.actor.accessible_name, 'Dispositivo: Conectar');
    assert.match(itemAT.description, /Dispositivo ocupado.*Em uso/);
    row.update(entry({ detail: '' })); assert.equal(rowAT.description, '', 'removed details are cleared');
});

test('Atk.Object descriptions do not call the conflicting Atk.Action method exposed by buttons', t => {
    const env = environment(), row = new env.CC.SelectableRow(); cleanup(t, env, row.actor);
    const object = { get_description() { throw new Error('Atk.Action description requires an action index'); },
        set_description() { throw new Error('Atk.Action description requires an action index'); } };
    row.actor.set_accessible(object);
    row.update(entry());
    assert.equal(object.description, 'Estado anunciado pelo serviço');
});

test('unchanged descriptions do not send redundant accessibility updates', t => {
    const env = environment(), row = new env.CC.SelectableRow(); cleanup(t, env, row.actor);
    const object = accessible(row.actor), prototype = env.context.imports.gi.Atk.Object.prototype;
    const original = prototype.set_description; let updates = 0;
    prototype.set_description = function (text) { updates++; original.call(this, text); };
    row.update(entry()); row.update(entry());
    assert.equal(updates, 1);
    row.update(entry({ detail: 'Estado alterado' }));
    assert.equal(updates, 2); assert.equal(object.description, 'Estado alterado');
});

test('mute has toggle semantics and exposes its real muted state to accessibility', t => {
    const env = environment(), level = new env.CC.LevelControl('Microphone', () => {}, () => {}, null, { passEvents: false });
    cleanup(t, env, level.actor);
    level.update(.8, 'microphone-sensitivity-muted-symbolic', '', true);
    assert.equal(level.mute.accessible_role, env.context.imports.gi.Atk.Role.TOGGLE_BUTTON);
    assert.equal(level.mute.accessibleStates.has(env.context.imports.gi.Atk.StateType.CHECKED), true);
    level.update(0, 'microphone-sensitivity-muted-symbolic', '', false);
    assert.equal(level.mute.accessibleStates.has(env.context.imports.gi.Atk.StateType.CHECKED), false,
        'zero volume is not an invented mute flag');
});

test('changing a slider between horizontal and vertical ends the old drag before changing its axis', t => {
    const env = environment(), menu = { passEvents: false }, level = new env.CC.LevelControl('Volume', () => {}, null, null, menu, null, undefined, null, true);
    cleanup(t, env, level.actor);
    for (const compact of [true, false]) {
        let released = false;
        level.device = { ungrab() { released = true; } }; level.slider._dragging = true; menu.passEvents = true;
        level.slider._releaseId = level.slider.actor.connect('button-release-event', () => {});
        level.slider._motionId = level.slider.actor.connect('motion-event', () => {});
        level.setCompact(compact);
        assert.equal(released, true); assert.equal(level.slider._dragging, false); assert.equal(menu.passEvents, false);
        assert.equal(level.slider._releaseId, 0); assert.equal(level.slider._motionId, 0);
    }
});

test('an action becoming informational cannot leave keyboard focus on its hidden button', t => {
    const env = environment(), list = new env.CC.KeyedList(); cleanup(t, env, list.actor);
    list.update([entry({ actionLabel: 'Montar' })]);
    const item = list.items.get('device'); item.actionButton.grab_key_focus();
    list.update([entry({ actionLabel: '' })]);
    assert.equal(item.actionButton.visible, false);
    assert.equal(env.context.global.stage.get_key_focus(), list.actor);
});

test('accessibility cannot change a hidden slider through a previously retained accessible object', t => {
    const env = environment(), writes = [];
    class Accessible extends env.GObject { notify() {} }
    env.context.imports.gi.St.GenericAccessible = { new_for_actor: () => new Accessible() };
    const level = new env.CC.LevelControl('Volume', value => writes.push(value), null, null, { passEvents: false });
    cleanup(t, env, level.actor);
    const object = level.slider.actor.get_accessible();
    level.slider.actor.mapped = true; object.emit('set-current-value', 30);
    level.slider.actor.mapped = false; object.emit('set-current-value', 90);
    assert.deepEqual(writes, [.3]);
});

test('an unmapped refresh control stops motion and does not replay an expired success on return', t => {
    const env = environment(), status = new env.CC.RefreshStatus(() => {}), button = new env.CC.RefreshButton('Atualizar', status, () => status.start());
    cleanup(t, env, button.actor);
    button.actor.mapped = true; button.actor.emit('clicked');
    button.actor.mapped = false; button.actor.emit('notify::mapped');
    assert.equal(button.timeline.is_playing(), false);
    status.finish(); button.update(); env.flush();
    button.actor.mapped = true; button.actor.emit('notify::mapped'); env.flush();
    assert.equal(button.glyph.icon_name, 'view-refresh-symbolic');
    assert.equal(button.timeline.is_playing(), false);
});
