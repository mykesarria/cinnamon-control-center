'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

const state = extra => ({ title: 'Não perturbe', subtitle: 'Desativado', icon: 'notifications-disabled-symbolic',
    active: false, enabled: true, ...extra });
const pixels = (actor, name) => Number(new RegExp('(?:^|;\\s*)' + name + ': (\\d+)px').exec(actor.style || '')?.[1]);
function tile(t, env, details = () => {}, toggle = true) {
    const widget = new env.CC.Tile(() => {}, details, toggle);
    t.after(() => widget.actor.destroy());
    return widget;
}

test('two-column narrow tiles keep the state and reserve two measured title lines within the real cell', t => {
    const env = environment();
    for (const width of [142, 134, 126]) {
        const widget = tile(t, env);
        widget.fit(width); widget.update(state());
        assert.equal(pixels(widget.actor, 'width'), width, 'a scrollbar must not enlarge the cell');
        assert.equal(widget.subtitle.visible, true, 'narrow width cannot hide the announced state');
        assert.equal(widget.title.clutter_text.line_wrap, true);
        assert.equal(pixels(widget.title, 'height'), 36, 'title gets two lines rather than overlapping the state');
        assert.equal(pixels(widget.title, 'max-width') + 24 + 4 + 10 + 26, width,
            'badge, padding and chevron fit beside the text');
        assert.equal(widget.main.accessible_name, 'Não perturbe: Turn on');
        assert.equal(widget.arrow.accessible_name, 'Não perturbe - More options');
    }
});

test('wide, narrow and wide transitions restore the one-line layout and retain the selected density', t => {
    const env = environment(), widget = tile(t, env);
    widget.update(state()); widget.fit(205, true);
    assert.equal(widget.title.clutter_text.line_wrap, false);
    assert.equal(pixels(widget.title, 'height'), NaN);
    widget.fit(134, true);
    assert.equal(widget.actor.classes.has('cc-tile-narrow'), true);
    assert.equal(widget.actor.classes.has('cc-tile-tall'), true);
    assert.equal(widget.subtitle.visible, true);
    widget.fit(205, false);
    assert.equal(widget.title.clutter_text.line_wrap, false);
    assert.doesNotMatch(widget.title.style, /height:/, 'wrapped height cannot linger on the wide layout');
    assert.equal(widget.actor.classes.has('cc-tile-narrow'), false);
    assert.equal(widget.actor.classes.has('cc-tile-tall'), false);
});

test('changing a narrow title remeasures it and an empty state alone hides its line', t => {
    const env = environment(), widget = tile(t, env);
    widget.fit(134); widget.update(state({ title: 'Wi-Fi', subtitle: '' }));
    assert.equal(pixels(widget.title, 'height'), 18);
    assert.equal(widget.subtitle.visible, false);
    widget.update(state({ title: 'Identificação muito extensa do dispositivo' }));
    assert.equal(pixels(widget.title, 'height'), 36);
    assert.equal(widget.subtitle.visible, true);
    widget.update(state({ title: 'Rede' }));
    assert.equal(pixels(widget.title, 'height'), 18, 'a later short title releases the second line');
});

test('narrow title height follows the measured font and converts physical pixels to CSS pixels', t => {
    const env = environment(), widget = tile(t, env);
    env.context.global.ui_scale = 2;
    let measuredWidth;
    widget.title.clutter_text.get_layout = () => ({ copy: () => ({ text: '', width: -1,
        set_text(value) { this.text = value; }, set_width(value) { this.width = value; measuredWidth = value; }, set_ellipsize() {},
        get_pixel_size() { return [120, this.width < 0 ? 54 : 162]; }
    }) });
    widget.update(state()); widget.fit(134);
    assert.equal(pixels(widget.title, 'height'), 54, 'two larger 54px lines are 54 CSS px at scale two');
    assert.equal(measuredWidth, pixels(widget.title, 'max-width') * 2 * 1024);
    assert.equal(widget.subtitle.visible, true);
});

test('navigation and standalone toggles reserve space for their actual indicators', t => {
    const env = environment(), navigation = tile(t, env, null, false), toggle = tile(t, env, null, true);
    for (const widget of [navigation, toggle]) { widget.update(state()); widget.fit(134); }
    assert.equal(pixels(navigation.title, 'max-width'), 134 - 59);
    assert.equal(pixels(toggle.title, 'max-width'), 134 - 38);
    assert.equal(toggle.subtitle.visible, true);
});


test('a wrapped title and its state define the card minimum so scrolling cannot shrink their background', t => {
    const env = environment(), widget = tile(t, env);
    widget.fit(134); widget.update(state());
    assert.ok(pixels(widget.actor, 'min-height') >= pixels(widget.title, 'height') + 18 + 3 + 16);
    widget.fit(205); widget.update(state({ title:'Rede', subtitle:'' }));
    assert.equal(pixels(widget.actor, 'min-height'), 60, 'a short wide tile releases the extra height');
    widget.fit(205,true);
    assert.equal(pixels(widget.actor, 'min-height'), 88, 'roomier density remains authoritative');
});


test('the staged button natural height protects against stale text metrics during theme reflow', t => {
    const env = environment(), widget = tile(t, env);
    widget.main.get_preferred_height = () => [0,81];
    widget.update(state()); widget.fit(134);
    assert.equal(pixels(widget.actor,'min-height'),81);
    widget.actor.get_stage = () => null;
    widget.main.get_preferred_height = () => { throw new Error('off-stage theme measurement'); };
    assert.doesNotThrow(() => widget.fit(134));
});

test('unchanged tile geometry reuses text measurements but font, text, scale and staging changes invalidate them',t=>{
    const env=environment(),widget=tile(t,env);let reads=0,font='Sans 10';
    const getLayout=widget.title.clutter_text.get_layout;
    widget.title.clutter_text.get_layout=()=>{reads++;return getLayout();};
    widget.title.get_theme_node=()=>({get_font:()=>({to_string:()=>font})});
    widget.update(state());widget.fit(134);const initial=reads;
    for(let i=0;i<20;i++){widget.update(state());widget.fit(134);}
    assert.equal(reads,initial,'unrelated refreshes cannot repeat Pango layout copies');
    widget.update(state({title:'Other title'}));assert.ok(reads>initial);
    const beforeFont=reads;font='Sans 16';widget.fit(134);assert.ok(reads>beforeFont);
    const beforeScale=reads;env.context.global.ui_scale=2;widget.fit(134);assert.ok(reads>beforeScale);
    const beforeDetach=reads;widget.actor.get_stage=()=>null;widget.fit(134);assert.ok(reads>beforeDetach);
});

test('matching row heights can shrink after a neighbouring tile becomes short again',t=>{
    const env=environment(),first=tile(t,env),second=tile(t,env);
    first.actor.get_stage=second.actor.get_stage=()=>null;
    first.update(state({title:'Long notification title'}));second.update(state({title:'Wi-Fi'}));
    for(const widget of [first,second])widget.fit(134);
    let height=Math.max(first.naturalHeight,second.naturalHeight);
    first.matchHeight(height);second.matchHeight(height);assert.ok(height>60);
    first.update(state({title:'Wi-Fi'}));
    for(const widget of [first,second])widget.fit(134);
    height=Math.max(first.naturalHeight,second.naturalHeight);assert.equal(height,60);
    first.matchHeight(height);second.matchHeight(height);
    assert.equal(pixels(second.actor,'min-height'),60);
});

// Seen live with the system text at 125% and 150%: "Modo de ene…" on a tile of the default width.
test('with larger system text a title that no longer fits uses a second line instead of being cut', t => {
    const env = environment(), widget = tile(t, env); let size = 1;
    widget.title.get_theme_node = () => ({ get_font: () => ({ to_string: () => 'Sans ' + size }) });
    widget.title.clutter_text.get_layout = () => ({ copy: () => ({ text: '', width: -1, set_ellipsize() {},
        set_text(value) { this.text = value; }, set_width(value) { this.width = value / 1024; },
        get_pixel_size() {
            const natural = this.text.length * 8 * size, lines = this.width > 0 ? Math.max(1, Math.ceil(natural / this.width)) : 1;
            return [lines > 1 ? this.width : natural, 18 * size * lines];
        } }) });
    widget.update(state({ title: 'Modo energia' })); widget.fit(205);
    assert.equal(widget.title.clutter_text.line_wrap, false, 'it fits at the normal size');
    size = 1.5; widget.fit(205);
    assert.equal(widget.title.clutter_text.line_wrap, true);
    assert.equal(pixels(widget.title, 'height'), 54);
    assert.equal(widget.actor.classes.has('cc-tile-narrow'), false, 'the wide spacing stays');
    assert.ok(pixels(widget.actor, 'min-height') >= 54 + 21 + 16, 'the card grows with its title');
    widget.update(state({ title: 'Wi-Fi' }));
    assert.equal(widget.title.clutter_text.line_wrap, false);
    size = 1; widget.update(state({ title: 'Modo energia' })); widget.fit(205);
    assert.equal(widget.title.clutter_text.line_wrap, false, 'and it returns to one line');
    assert.equal(pixels(widget.title, 'height'), NaN);
});

test('a taller title on one page of shortcuts keeps the same row height on every page', t => {
    const env = environment({ wifi: true }), app = env.applet(); t.after(() => app.on_applet_removed_from_panel());
    app.preferences.set('buttons-per-page', 2); app.menu.open(); env.flush();
    const { view } = app, height = () => view.grid.get_children().map(actor => pixels(actor, 'min-height'));
    const other = view.tiles.get(view.tileKeys[2]);
    other.title.text = 'Um nome comprido demais para uma linha só'; other.fit(other.shellWidth); view.resizeTiles();
    const first = height(); view.selectTilePage(1); env.flush(); other.title.text = 'Um nome comprido demais para uma linha só';
    view.resizeTiles();
    assert.ok(first[0] > 60, 'the first page already reserves the taller row: ' + first);
    assert.deepEqual([...new Set(height())], [...new Set(first)], 'changing pages does not resize the popup');
});

test('a tile on another page is measured again when the system text size changes', t => {
    // The font name stays "Ubuntu Bold 10" at every text size; only the font resolution changes.
    const env = environment(), widget = tile(t, env); let dpi = 96;
    env.context.imports.gi.Clutter.get_default_backend = () => ({ get_resolution: () => dpi });
    widget.actor.get_stage = () => null;
    widget.title.clutter_text.get_layout = () => ({ copy: () => ({ set_ellipsize() {}, set_text() {}, set_width() {},
        get_pixel_size: () => [60, 18 * dpi / 96] }) });
    dpi = 288; widget.update(state()); widget.fit(205); const large = widget.naturalHeight;
    dpi = 96; widget.fit(205);
    assert.ok(large > 60); assert.equal(widget.naturalHeight, 60, 'the old measurement would keep the popup too tall');
});
