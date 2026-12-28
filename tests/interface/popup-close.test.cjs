'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('opening renders cached state once and starts auxiliary reads only after the first paint', () => {
    const env=environment({cups:true}),app=env.applet(),v=app.view;
    env.flush();let refreshes=0;const refresh=v.refresh;
    v.refresh=function(){refreshes++;return refresh.call(this);};
    const calls=[];
    for(const [service,key]of [[app.services.power,'readBrightness'],[app.services.power.keyboard,'refreshDevices'],
        [app.services.printers,'refresh'],[app.services.media,'refresh'],[app.services.ddc,'detect']])
        service[key]=(...args)=>calls.push([key,...args]);
    app.menu.open(false);
    assert.ok(refreshes<=1,'no second full refresh in open-state-changed');
    assert.equal(calls.length,0,'spawning helpers cannot block the opening click');
    app.menu.actor.emit('paint');assert.equal(calls.length,0,'reads are outside the paint handler too');
    env.flush();assert.equal(calls.length,5);assert.ok(calls.some(([key,force])=>key==='refresh'&&force===undefined),'printer opening respects its fresh-cache guard');
    app.menu.actor.emit('paint');env.flush();assert.equal(calls.length,5,'no per-frame queries');
    app.menu.close(false);app.menu.open(false);app.menu.close(false);app.menu.actor.emit('paint');env.flush();
    assert.equal(calls.length,5,'closing before the first frame cancels pending reads');
    app.menu.open(false);app.menu.actor.emit('paint');app.menu.close(false);env.flush();
    assert.equal(calls.length,5,'closing after paint also cancels scheduled reads');
    app.on_applet_removed_from_panel();env.flush();assert.equal(env.timers.size,0);
});

test('home and cached controls are prepared before the native menu becomes visible', () => {
    const env = environment({ wifi: true, bluetooth: true, brightness: true }); const app = env.applet();
    app.view.show('network'); app.view.tilePage = 1;
    const calls = env.calls.length;
    const prototype = env.context.imports.ui.applet.AppletPopupMenu.prototype, open = prototype.open;
    let prepared = false;
    prototype.open = function (animate) {
        assert.equal(animate, false, 'native sliding animation is bypassed');
        assert.equal(this.isOpen, false);
        assert.equal(app.view.current, 'home'); assert.equal(app.view.tilePage, 0);
        assert.equal(app.view.home.visible, true); assert.equal(app.view.footer.visible, true);
        assert.equal(app.view.output.actor.visible, true); assert.equal(app.view.brightness.actor.visible, true);
        assert.ok(app.view.grid.children.length); assert.ok(app.view.tileKeys.includes('wifi'));
        assert.equal(env.calls.length, calls, 'preparation uses cached capabilities');
        prepared = true; return open.call(this, animate);
    };
    app.on_applet_clicked(); assert.equal(prepared, true);
    assert.equal(app.menu.actor.opacity, 0); assert.equal(app.menu.actor.transitions.size, 1);
    assert.equal(app.menu.animating, true);
    env.flush(); assert.equal(app.menu.actor.opacity, 255); assert.equal(app.menu.animating, false);
    app.on_applet_removed_from_panel(); env.flush();
});

test('stable home reopens without repainting controls and renders updates made while closed', () => {
    const env = environment(), app = env.applet(), view = app.view;
    app.services.power.readBrightness = () => {};
    app.services.power.keyboard.refreshDevices = () => {};
    env.flush(); app.menu.open(false); env.flush(); app.menu.close(false);
    const original = view.refresh.bind(view);
    let refreshes = 0;
    view.refresh = () => { refreshes++; original(); };
    app.menu.open(false);
    assert.equal(refreshes, 0);
    app.menu.close(false);
    env.sink.volume = 16384;
    env.sink.emit('notify::volume');
    app.menu.open(false);
    assert.equal(view.output.slider.value, .25, 'the first visible frame has the latest value');
    assert.equal(refreshes, 1);
    env.flush();
    assert.equal(refreshes, 1, 'the queued panel update does not repaint a current view');
    app.on_applet_removed_from_panel(); env.flush();
});

test('unchanged fitting and theme refresh keep the same grid children attached', () => {
    const env = environment({ wifi: true, bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const grid = app.view.grid, children = grid.get_children(), remove = grid.remove_actor;
    let removed = 0;
    grid.remove_actor = function (child) { removed++; return remove.call(this, child); };
    app.view.fit(); app.view.refresh(); app.menu.actor.emit('style-changed'); env.flush();
    assert.equal(removed, 0); assert.deepEqual(grid.get_children(), children);
    env.context.imports.ui.main.layoutManager.primaryMonitor.width = 300;
    app.view.fit(); app.view.refresh(); env.flush();
    assert.equal(app.view.columns, 1); assert.ok(removed > 0, 'a changed column count still reflows');
    app.on_applet_removed_from_panel(); env.flush();
});

test('opening respects disabled effects and animation preferences', () => {
    for (const disabled of ['animations', 'menus', 'explicit']) {
        const env = environment(), app = env.applet();
        if (disabled === 'animations') env.stSettings.animations_enabled = false;
        if (disabled === 'menus') env.context.imports.ui.main.wm.desktop_effects_menus = false;
        app.menu.open(disabled !== 'explicit');
        assert.equal(app.menu.actor.opacity, 255); assert.equal(app.menu.actor.transitions.size, 0);
        assert.equal(app.menu.animating, false);
        app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    }
});

test('rapid reopening cancels an old close and clears its fixed geometry', () => {
    const env = environment(), app = env.applet(); app.menu.open(); env.flush();
    app.menu.animateClose = true; app.menu.close(true); app.menu.actor.set_size(100, 100);
    let oldCloseCompleted = false;
    app.menu.actor.ease({ opacity: 0, duration: 200, onComplete: () => { oldCloseCompleted = true; app.menu.actor.hide(); } });
    app.menu.open(true);
    assert.equal(app.menu.actor.width, -1); assert.equal(app.menu.actor.height, -1);
    const fade = app.menu.actor.transitions.get('opacity');
    app.menu.open(true); assert.equal(app.menu.actor.transitions.get('opacity'), fade, 'opening twice does not restart');
    env.flush(); assert.equal(oldCloseCompleted, false); assert.equal(app.menu.actor.visible, true);
    assert.equal(app.menu.actor.opacity, 255);
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});

test('outside dismissal preserves the current page throughout the close animation and opens home next time', () => {
    const env = environment({ wifi: true, bluetooth: true, powerProfiles: true });
    const app = env.applet(); app.menu.animateClose = true;
    for (const page of ['network', 'wifi', 'bluetooth', 'power-mode', 'input', 'notifications', 'nightlight', 'printers', 'drives', 'output', 'displays', 'vpn']) {
        app.menu.open(); env.flush(); app.view.show(page);
        const header = app.view.title.text;
        app.menu.passEvents = true;
        app.menu.close(true); // PopupMenuManager uses this same close call for an outside click.
        assert.equal(app.menu.isOpen, false, page + ' closes with one dismissal');
        assert.equal(app.menu.actor.visible, true, 'Cinnamon is still fading the actor');
        assert.equal(app.view.current, page, 'no intermediate navigation to home');
        assert.equal(app.view.home.visible, false);
        assert.equal(app.view.title.text, header);
        assert.equal(app.menu.passEvents, false);
        assert.equal(app.services.network.scanOpen, false, 'scanning stops without changing the page');
        env.flush(); assert.equal(app.view.current, page, 'late service updates cannot repaint home');
        app.menu.finishClose();
        assert.equal(app.menu.actor.visible, false);
        app.menu.open(); env.flush();
        assert.equal(app.view.current, 'home'); assert.equal(app.view.home.visible, true);
        app.menu.close(false);
    }
    app.on_applet_removed_from_panel(); env.flush();
});

test('expanded audio stays expanded while fading then resets before the next visible frame', () => {
    const env = environment({ audioPorts: 3 }); const app = env.applet();
    app.menu.open(); env.flush(); app.view.output.selector.emit('clicked'); env.flush();
    assert.equal(app.view.outputPicker.actor.visible, true);
    app.menu.animateClose = true; app.menu.close(true); env.flush();
    assert.equal(app.view.outputPicker.actor.visible, true, 'no collapse during fade');
    app.menu.finishClose(); app.menu.open(); env.flush();
    assert.equal(app.view.outputPicker.actor.visible, false);
    assert.equal(app.view.outputPicker.actor.children.length, 0);
    app.on_applet_removed_from_panel(); env.flush();
});

test('rapid media popup reopening clears page and pagination', () => {
    const env = environment({ mpris: true, wifi: true, bluetooth: true }); const app = env.applet();
    env.mediaProxy.properties.Metadata['xesam:title'] = 'Long title '.repeat(20);
    env.mediaProxy.emit('g-properties-changed'); app.menu.open(); env.flush();
    app.menu.animateClose = true; app.menu.close(true);
    app.menu.open(); env.flush(); app.view.selectTilePage(1); app.view.show('network');
    app.menu.close(true); app.menu.open(); env.flush();
    assert.equal(app.view.current, 'home'); assert.equal(app.view.tilePage, 0);
    app.menu.close(false); app.on_applet_removed_from_panel(); env.flush();
});

test('expanded monitor levels and pagination do not collapse while the popup fades', () => {
    const env = environment({ brightness:true, wifi: true, bluetooth: true, ddc: true, ddcDetectOutput:
        'Display 1\n I2C bus: /dev/i2c-7\n Monitor: LEN:T23i-30:SN\n' });
    const app = env.applet(); app.menu.open(); env.flush();
    app.view.brightness.selector.emit('clicked'); app.view.selectTilePage(1); env.flush();
    assert.equal(app.view.levelsPage,'brightness'); assert.equal(app.view.tilePage, 1);
    app.menu.animateClose = true; app.menu.close(true); env.flush();
    assert.equal(app.view.levelsPage,'brightness'); assert.equal(app.view.tilePage, 1);
    app.menu.finishClose(); app.menu.open(); env.flush();
    assert.equal(app.view.levelsPage,''); assert.equal(app.view.tilePage, 0);
    app.on_applet_removed_from_panel(); env.flush();
});
