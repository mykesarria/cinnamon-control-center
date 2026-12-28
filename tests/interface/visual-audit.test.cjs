'use strict';
// Visual audit (Dec 2026): disabled actions look disabled, list refreshes sit in their headings,
// and a single laptop battery is listed once.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

test('disabled icon buttons are dimmed and re-enabled buttons regain full opacity', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const { CC } = env;
    assert.equal(app.view.tilePrevious.reactive, false, 'first page');
    assert.equal(app.view.tilePrevious.opacity, CC.DISABLED_OPACITY, 'the previous-page arrow does not look clickable');
    const button = CC.iconButton('edit-delete-symbolic', 'Clear', () => {});
    CC.enable(button, false); assert.equal(button.opacity, CC.DISABLED_OPACITY);
    CC.enable(button, true); assert.equal(button.opacity, 255);
    app.on_applet_removed_from_panel(); env.flush();
});

test('decorative level icons keep their contrast', () => {
    const env = environment({ brightness: true }); const app = env.applet(); app.menu.open(); env.flush();
    const decorative = app.view.brightness.mute;
    assert.equal(decorative.reactive, false);
    assert.notEqual(decorative.opacity, env.CC.DISABLED_OPACITY, 'never dimmed like a disabled action');
    app.on_applet_removed_from_panel(); env.flush();
});

test('Ethernet and Bluetooth refresh buttons sit in their section headings', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    view.show('network'); env.flush();
    assert.equal(view.refreshActions[0].actor.get_parent(), view.wiredHeader);
    assert.equal(view.wiredHeading.get_parent(), view.wiredHeader);
    assert.equal(view.detailActions.get_children().includes(view.refreshActions[0].actor), false);
    view.show('bluetooth'); env.flush();
    assert.equal(view.refreshActions.length, 1, 'the previous page refresh is released');
    assert.equal(view.refreshActions[0].actor.get_parent(), view.detailSectionHeader);
    view.show('output'); env.flush();
    assert.equal(view.refreshActions.length, 0);
    assert.equal(view.detailSectionHeader.get_children().filter(child => child.has_style_class_name('cc-refresh-action') && child !== view.printerRefreshButton.actor).length, 0);
    app.on_applet_removed_from_panel(); env.flush();
});

test('a single laptop battery is listed once under the system name', () => {
    const bat = '/org/freedesktop/UPower/devices/battery_BAT0';
    const env = environment({ battery: true, powerDevices: [{ path: bat, IsPresent: true, PowerSupply: true, Type: 2,
        Percentage: 5, State: 1, Model: 'DELL 9HKT537' }] });
    const power = new env.CC.PowerService(); env.flush();
    const rows = power.batteryRows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].key, bat, 'the device row keeps the charge-limit key');
    assert.equal(rows[0].name, 'System battery');
    assert.match(rows[0].detail, /^DELL 9HKT537 · /);
    power.destroy(); env.flush();
});

test('two batteries keep the combined summary and both devices', () => {
    const device = (path, model) => ({ path, IsPresent: true, PowerSupply: true, Type: 2, Percentage: 50, State: 2, Model: model });
    const env = environment({ battery: true, powerDevices: [device('/org/freedesktop/UPower/devices/battery_BAT0', 'Main'),
        device('/org/freedesktop/UPower/devices/battery_BAT1', 'Slice')] });
    const power = new env.CC.PowerService(); env.flush();
    assert.deepEqual(JSON.parse(JSON.stringify(power.batteryRows.map(row => row.name))), ['System battery', 'Main', 'Slice']);
    power.destroy(); env.flush();
});

const themeNode = (fg, slider = { red: 53, green: 132, blue: 228, alpha: 255 }, track = { red: 0, green: 0, blue: 0, alpha: 80 }) => ({
    get_foreground_color: () => fg, lookup_double: () => [false, 0],
    lookup_color: name => [true, name === '-slider-background-color' ? track : slider],
    get_length: () => 9, get_margin: () => 0, get_padding: () => 0, get_border_width: () => 0, get_horizontal_padding: () => 0
});

test('the theme probe reports the foreground and themes without slider colors', () => {
    const { CC } = environment();
    const root = { change_style_pseudo_class() {}, get_theme_node: () => themeNode({ red: 255, green: 255, blue: 255, alpha: 255 }) };
    const none = { red: 0, green: 0, blue: 0, alpha: 0 };
    const legacy = { get_theme_node: () => themeNode(null, none, none) };
    const modern = { get_theme_node: () => themeNode(null) };
    assert.equal(CC.probeTheme(root, legacy).sliderFallback, true, 'Mint-X: no .slider colors');
    assert.equal(CC.probeTheme(root, legacy).accent, null);
    assert.equal(CC.probeTheme(root, modern).sliderFallback, false);
    assert.equal(CC.probeTheme(root, modern).foreground, '255,255,255,255');
});

test('switching themes re-reads colors once the popup really restyles, not from the previous theme', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    let fg = { red: 70, green: 70, blue: 70, alpha: 255 };
    view.root.get_theme_node = () => themeNode(fg);
    view.output.slider.actor.get_theme_node = () => themeNode(fg);
    view.applyTheme(); env.flush();
    assert.match(view.theme.dimCss, /rgba\(70,70,70,0\.\d+\)/);
    let applied = 0; const apply = view.applyTheme.bind(view);
    view.applyTheme = () => { applied++; apply(); };
    view.root.emit('style-changed'); env.flush();
    assert.equal(applied, 0, 'mapping or pseudo-class restyles with the same colors are ignored');
    fg = { red: 255, green: 255, blue: 255, alpha: 255 };   // the new (dark) theme is now in effect
    view.root.emit('style-changed'); env.flush();
    assert.equal(applied, 1);
    assert.match(view.theme.dimCss, /rgba\(255,255,255,0\.68\)/, 'secondary text follows the new theme');
    app.on_applet_removed_from_panel(); env.flush();
});

test('a theme without slider colors gets the neutral track and the accent fill', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, none = { red: 0, green: 0, blue: 0, alpha: 0 };
    view.root.get_theme_node = () => themeNode({ red: 30, green: 30, blue: 30, alpha: 255 });
    view.output.slider.actor.get_theme_node = () => themeNode(null, none, none);
    view.applyTheme();
    assert.equal(view.root.pseudo.has('slider-fallback'), true);
    assert.ok(view.levelAccent, 'the custom accent paints the fill');
    view.output.slider.actor.get_theme_node = () => themeNode(null);
    view.applyTheme();
    assert.equal(view.root.pseudo.has('slider-fallback'), false, 'a theme with slider colors keeps its own');
    app.on_applet_removed_from_panel(); env.flush();
});

test('a muted level loses the accent fill and dims its value, and regains both when unmuted', () => {
    const env = environment(); const { CC } = env;
    const level = new CC.LevelControl('Volume', () => {}, () => {}, () => {}, { passEvents: false }, null, undefined, null, true);
    level.applyAccent({ background: '#3584e4', foreground: '#ffffff', tint: 'rgba(53,132,228,0.2)' });
    level.update(.41, 'audio-volume-medium-symbolic', 'Speaker', false);
    assert.match(level.slider.actor.style, /#3584e4/);
    level.update(.41, 'audio-volume-muted-symbolic', 'Speaker', true);
    assert.doesNotMatch(level.slider.actor.style, /#3584e4/, 'no bright fill while muted');
    assert.match(level.slider.actor.style, /(?:^|[ ;])color: rgba\(127,127,127,1\)/, 'the handle turns grey too, opaque over the seam of the track');
    assert.match(level.slider.actor.style, /rgba\(127,127,127,0\.55\)/);
    assert.equal(level.slider.value, .41, 'the level keeps its position');
    assert.equal(level.valueLabel.opacity, CC.DISABLED_OPACITY);
    assert.equal(level.slider.actor.pseudo.has('muted'), true);
    level.update(.41, 'audio-volume-medium-symbolic', 'Speaker', false);
    assert.match(level.slider.actor.style, /#3584e4/);
    assert.equal(level.valueLabel.opacity, 255);
    level.actor.destroy(); env.flush();
    assert.doesNotMatch(level.slider.actor.style, /(?:^|[ ;])color:/, 'the theme colors the handle again');
});

test('the device caption gets the room the selector really leaves, re-fitting once styles arrive', () => {
    const env = environment(); const { CC } = env;
    const level = new CC.LevelControl('Microphone', () => {}, () => {}, () => {}, { passEvents: false }, null, undefined, null, true);
    level.update(0, 'microphone-sensitivity-muted-symbolic', 'Digital Microphone with a very long name', true);
    level.fit(136);
    assert.match(level.deviceLabel.style, /max-width: 84px/, 'unstyled: the conservative 36px reserve');
    level.selector.get_theme_node = () => ({ get_horizontal_padding: () => 14 });
    level.selector.get_child().get_theme_node = () => ({ get_length: () => 4 });
    level.selectorChevron.get_preferred_width = () => [13, 13];
    level.fit(136);
    assert.match(level.deviceLabel.style, /max-width: 89px/, '120px row - 14 padding - 4 spacing - 13 chevron');
    level.actor.destroy(); env.flush();
});

test('unavailable list rows keep a card and pt-BR says Equilibrado', () => {
    const fs = require('node:fs'), path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8');
    const rule = /\.cc-selectable-row:insensitive\s*\{([^}]*)\}/.exec(css);
    assert.ok(rule, 'an explicit rule for unavailable rows');
    assert.match(rule[1], /background-color:\s*rgba\(127,127,127,0\.0[1-9]\)/);
    assert.doesNotMatch(css, /\.cc-selectable-row:insensitive[^{]*\{\s*background-color:\s*transparent/);
    const po = fs.readFileSync(path.join(__dirname, '../..', 'po', 'pt_BR.po'), 'utf8');
    assert.match(po, /msgid "Balanced"\nmsgstr "Equilibrado"/);
});

test('a control disabled while it has keyboard focus hands focus to the next control', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const { CC } = env, view = app.view, Gtk = env.context.imports.gi.Gtk, stage = env.context.global.stage;
    const target = view.settingsButton, inner = view.tileNext.get_parent();
    // The nearest container has nothing after the arrow; an outer one does (St skips the arrow's subtree).
    const calls = [];
    inner.navigate_focus = (from, direction) => { calls.push(['inner', direction]); return false; };
    view.root.navigate_focus = (from, direction) => {
        calls.push(['root', direction]);
        if (direction !== Gtk.DirectionType.TAB_FORWARD) return false;
        target.grab_key_focus(); return true;
    };
    CC.enable(view.tileNext, true); view.tileNext.grab_key_focus();
    CC.enable(view.tileNext, false);
    assert.equal(stage.get_key_focus(), target, 'focus moved on');
    assert.deepEqual(calls[0], ['inner', Gtk.DirectionType.TAB_FORWARD], 'nearest container first');
    assert.deepEqual(calls.at(-1), ['root', Gtk.DirectionType.TAB_FORWARD]);
    // Nothing after it anywhere: the previous control.
    calls.length = 0;
    view.root.navigate_focus = (from, direction) => {
        calls.push(['root', direction]);
        if (direction !== Gtk.DirectionType.TAB_BACKWARD) return false;
        target.grab_key_focus(); return true;
    };
    CC.enable(view.tileNext, true); view.tileNext.grab_key_focus();
    CC.enable(view.tileNext, false);
    assert.equal(stage.get_key_focus(), target);
    assert.ok(calls.some(c => c[1] === Gtk.DirectionType.TAB_BACKWARD), 'searched backward after forward failed');
    // No control at all: never left on the disabled one.
    view.root.navigate_focus = () => true;   // claims success without moving
    CC.enable(view.tileNext, true); view.tileNext.grab_key_focus();
    CC.enable(view.tileNext, false);
    assert.equal(stage.get_key_focus(), view.root, 'last resort: the popup root');
    // Focus elsewhere (or a pointer click) is left alone.
    calls.length = 0; target.grab_key_focus();
    CC.enable(view.tileNext, true); CC.enable(view.tileNext, false);
    assert.equal(stage.get_key_focus(), target);
    app.on_applet_removed_from_panel(); env.flush();
});

test('choosing a row marks it selected for assistive technology', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    app.view.show('output'); env.flush();
    const row = app.view.list.actor.children[0];
    assert.equal(row.accessible_name, 'Test speakers: Selected');
    assert.equal(row.accessibleStates.has(env.context.imports.gi.Atk.StateType.SELECTED), true);
    app.on_applet_removed_from_panel(); env.flush();
});

test('focus parked during a busy power-mode change returns to the nearest row when it ends', () => {
    const env = environment({ powerProfiles: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view; view.show('power-mode'); env.flush();
    const rows = () => view.list.actor.children;
    const saver = rows().find(row => row.accessible_name.startsWith('Power saver'));
    assert.ok(saver, 'power saver row'); saver.grab_key_focus();
    saver.emit('clicked'); env.flush();
    const focus = env.context.global.stage.get_key_focus();
    assert.notEqual(focus, view.list.actor, 'focus is not left on the list container');
    assert.equal(focus.can_focus, true);
    assert.ok(rows().includes(focus), 'it stays among the mode rows');
    app.on_applet_removed_from_panel(); env.flush();
});

test('the power-mode tile names the mode its main action switches to', () => {
    const env = environment({ powerProfiles: true }); const app = env.applet(); app.menu.open(); env.flush();
    const power = app.view.services.powerMode;
    assert.equal(power.active, 'balanced');
    assert.equal(power.toggleTarget, 'power-saver', 'no saved choice: power saver');
    assert.equal(power.toggleTargetName, 'Power saver');
    const names = []; const walk = actor => { if (actor.accessible_name) names.push(actor.accessible_name); (actor.children || []).forEach(walk); };
    walk(app.view.root);
    assert.ok(names.some(text => /Switch to Power saver/.test(text)), 'tile name says where it goes');
    assert.ok(!names.some(text => /Restore selected power mode/.test(text)));
    app.on_applet_removed_from_panel(); env.flush();
});

test('group A polish: spacing breaks, ghost header and pager buttons, clear focus ring, Shut Down label', () => {
    const fs = require('node:fs'), path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.match(css, /\.cc-separator\s*\{[^}]*background-color:\s*transparent/, 'groups are separated by space');
    assert.match(css, /\.cc-header \.cc-icon-button,\s*\.cc-header \.cc-battery-indicator\s*\{\s*background-color:\s*transparent/);
    assert.match(css, /\.cc-icon-button\.cc-pager-arrow\s*\{[^}]*background-color:\s*transparent/);
    assert.match(css, /:focus\s*\{\s*box-shadow:\s*inset 0 0 0 2px/);
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view;
    for (const arrow of [view.tilePrevious, view.tileNext, view.controlsPrevious, view.controlsNext])
        assert.equal(arrow.has_style_class_name('cc-pager-arrow'), true);
    assert.equal(view.powerButton.accessible_name, 'Shut Down', 'named like Log out, which also asks first');
    app.on_applet_removed_from_panel(); env.flush();
});

test('the printers row shows "Needs attention" only when there is a problem', () => {
    const env = environment({ cups: true }); const app = env.applet(); app.menu.open(); env.flush();
    const view = app.view, printers = view.services.printers;
    printers.ready = true; printers.available = true; printers.attention = false; printers.printers = []; printers.jobs = []; printers.jobCount = 0;
    view.refresh(); env.flush();
    assert.equal(view.printersAttention.visible, false);
    assert.equal(view.printersLabel.text, 'No pending jobs');
    printers.attention = true; view.refresh(); env.flush();
    assert.equal(view.printersAttention.visible, true);
    assert.equal(view.printersLabel.visible, false, 'no empty dimmed label next to the notice');
    assert.equal(view.printersRow.accessible_name, 'Printers: Needs attention');
    app.on_applet_removed_from_panel(); env.flush();
});

test('an engaged mute toggle has a stronger surface than a disabled or idle button', () => {
    const fs = require('node:fs'), path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /\.cc-slider-row \.cc-icon-button:checked\s*\{\s*background-color:\s*rgba\(127,127,127,(0\.\d+)\)/.exec(css);
    assert.ok(rule && Number(rule[1]) >= 0.18, 'muted state is visibly "on"');
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const mute = app.view.output.mute;
    assert.equal(mute.has_style_class_name('cc-icon-button'), true);
    assert.equal(mute.get_parent().has_style_class_name('cc-slider-row'), true, 'the selector matches the real hierarchy');
    app.on_applet_removed_from_panel(); env.flush();
});

test('tile icons are bare glyphs by default and a circle only when chosen', () => {
    const env = environment({ bluetooth: true }); const app = env.applet(); app.menu.open(); env.flush();
    const tile = () => app.view.tiles.get('bluetooth');
    assert.equal(app.preferences.getValue?.('tile-icon-style') ?? 'icon', 'icon', 'default comes from the schema');
    assert.equal(tile().badge.style ?? null, null, 'no filled circle');
    assert.match(tile().image.style, /color: rgba\(53,132,228,1\)/, 'an ON glyph takes the accent color');
    assert.equal(tile().image.icon_size, 22, 'a bare glyph is larger, in scale with the tile text');
    assert.equal(app.view.root.pseudo.has('circle-icons'), false);
    const off = [...app.view.tiles.values()].find(t => !t.badge.pseudo.has('active'));
    assert.ok(off && !off.image.style, 'an OFF glyph keeps the theme text color');
    app.preferences.set('tile-icon-style', 'circle'); env.flush();
    assert.match(tile().badge.style, /background-color: rgba\(53,132,228,1\)/, 'circle filled with the accent');
    assert.match(tile().image.style, /color: rgba\(255,255,255,1\)/);
    assert.equal(tile().image.icon_size, 16);
    assert.equal(app.view.root.pseudo.has('circle-icons'), true);
    app.preferences.set('tile-icon-style', 'mono'); env.flush();
    assert.equal(tile().badge.style ?? null, null, 'mono: still a bare glyph');
    assert.equal(tile().image.style ?? null, null, 'mono: an ON glyph keeps the theme text color');
    assert.equal(tile().image.icon_size, 22);
    assert.equal(tile().badge.pseudo.has('active'), true, 'the ON state is still tracked');
    assert.match(tile().actor.style, /background-color: rgba\(53,132,228,0\.16\)/, 'the tile surface still shows ON');
    app.preferences.set('tile-icon-style', 'icon'); env.flush();
    assert.match(tile().image.style, /color: rgba\(53,132,228,1\)/, 'colored again');
    assert.equal(tile().badge.style ?? null, null, 'switching back clears the circle');
    app.on_applet_removed_from_panel(); env.flush();
});

test('the tile icon preference is in the schema, the Appearance section and the catalogs', () => {
    const fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '../..');
    const schema = JSON.parse(fs.readFileSync(path.join(root, 'package', 'settings-schema.json'), 'utf8'));
    assert.equal(schema['tile-icon-style'].default, 'icon');
    assert.deepEqual(Object.values(schema['tile-icon-style'].options), ['icon', 'mono', 'circle']);
    assert.ok(schema['preferences-layout'].appearance.keys.includes('tile-icon-style'));
    const po = fs.readFileSync(path.join(root, 'po', 'pt_BR.po'), 'utf8');
    for (const id of ['Tile icons', 'Icon only', 'Icon only, without color', 'Icon in a circle']) assert.match(po, new RegExp('msgid "' + id + '"\\nmsgstr "[^"]+"'));
});

test('the stylesheet never uses negative margins (St sizes such actors as unbounded)', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8');
    assert.doesNotMatch(css, /margin[a-z-]*:\s*[^;]*-\d/);
});

test('alignment grid: ghost buttons and bare glyphs sit on the cards\' 10px inner line', () => {
    const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8');
    const px = (selector, prop) => {
        const block = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(css)?.[1] || '';
        return (new RegExp('(?:^|[;\\s])' + prop + ':\\s*([^;]+);').exec(block)?.[1] || '').trim();
    };
    // Header: 3px + 7px ghost padding (Back, settings); the logo carries the 7px itself.
    assert.equal(px('.cc-header', 'padding'), '0 3px 8px 3px');
    assert.equal(px('.cc-icon-button', 'padding'), '7px');
    assert.equal(px('.cc-home-icon', 'padding-left'), '7px');
    // Pager: 5px row + 5px arrow padding.
    assert.equal(px('.cc-pager', 'padding'), '0 5px');
    assert.equal(px('.cc-icon-button.cc-pager-arrow', 'padding'), '5px');
    // Cards and rows: 10px.
    assert.equal(px('.cc-advanced-action', 'padding'), '10px');
    assert.match(css, /\.cc-selectable-row \{\s*padding: 7px 10px;/);
    // Section actions: 5px margin + 5px padding; notification Dismiss: 6px row + 4px padding.
    assert.match(css, /\.cc-section-row \.cc-icon-button \{ padding: 5px; margin-right: 5px; \}/);
    assert.match(css, /\.cc-notification-row \{ padding: 8px 6px 8px 10px;/);
    assert.match(css, /\.cc-notification-row \.cc-icon-button \{ padding: 4px;/);
    // A bare tile glyph takes only its width; the footer table adds no rounding overflow.
    assert.match(css, /\.cc-root \.cc-tile-badge \{ width: 22px; \}/);
    assert.match(css, /spacing-columns: 0px;/);
    // The player is the one wider card: 18px sides (its × has no right padding).
    assert.equal(px('.cc-media-stack', 'padding'), '12px 18px');
    assert.match(css, /\.cc-media-close \{ padding: 6px 0 6px 12px;/);
    // Invisible separators add no dead space.
    assert.match(css, /\.cc-separator \{[^}]*margin: 0;/);
});

function fakeIconTheme(env, glyphFor) {
    const Gtk = env.context.imports.gi.Gtk;
    const pixbuf = size => {
        const g = glyphFor(size), pixels = new Uint8Array(size * size * 4), start = Math.floor((size - g) / 2);
        for (let y = start; y < start + g; y++) for (let x = start; x < start + g; x++) pixels[(y * size + x) * 4 + 3] = 255;
        return { get_has_alpha: () => true, get_width: () => size, get_height: () => size, get_rowstride: () => size * 4,
            get_n_channels: () => 4, get_pixels: () => pixels };
    };
    let loads = 0;
    Gtk.IconLookupFlags = { FORCE_SIZE: 16 };
    Gtk.Settings = { get_default: () => ({ gtk_icon_theme_name: 'Fake-' + glyphFor(24) }) };
    Gtk.IconTheme = { get_default: () => ({ load_icon: (_name, size) => { loads++; return pixbuf(size); } }) };
    return () => loads;
}

test('optical icon size gives every icon theme about the same glyph inside the session circles', () => {
    const env = environment(), { CC } = env;
    const names = ['system-lock-screen-symbolic', 'system-shutdown-symbolic'];
    // Papirus-like: a fixed 14px drawing up to 24px, then larger artwork.
    let loads = fakeIconTheme(env, size => size <= 24 ? 14 : size - 3);
    assert.equal(CC.opticalIconSize(names, 20, 24), 25, 'the first size with larger artwork (22px glyph)');
    assert.deepEqual({ ...CC.opticalIcon(names, 20, 24) }, { size: 25, glyph: 22 });
    const counted = loads(); CC.opticalIconSize(names, 20, 24);
    assert.equal(loads(), counted, 'measured once per theme');
    // Mint-Y-like: glyph is ~90% of the size.
    CC.clearOpticalIconSizes();
    fakeIconTheme(env, size => Math.round(size * 0.9));
    assert.equal(CC.opticalIconSize(names, 20, 24), 22);
    // No icon theme: the old fixed size.
    CC.clearOpticalIconSizes();
    env.context.imports.gi.Gtk.IconTheme = { get_default: () => { throw new Error('no theme'); } };
    assert.equal(CC.opticalIconSize(names, 20, 24), 24);
});

test('session buttons keep a 40px circle with a ~16px symbol, like the other icons', () => {
    const env = environment();
    fakeIconTheme(env, size => size <= 24 ? size - 6 : size - 4);   // Papirus-like padding: 16px glyph at 22
    const app = env.applet(); env.flush();
    const sizes = app.view.sessionIcons.map(icon => [icon.icon_size, icon.style]);
    assert.ok(sizes.every(([size, style]) => size === 22 && /^padding: 9px; border-radius: 20px;$/.test(style)), JSON.stringify(sizes));
    app.on_applet_removed_from_panel(); env.flush();
    const plain = environment(), other = plain.applet(); plain.flush();
    assert.ok(other.view.sessionIcons.every(icon => icon.icon_size === 24 && /padding: 8px;/.test(icon.style)), 'no icon theme: the old 40px circle');
    other.on_applet_removed_from_panel(); plain.flush();
});

test('every detail page uses the same vertical rhythm between its groups', () => {
    const fs = require('node:fs'), path = require('node:path');
    const css = fs.readFileSync(path.join(__dirname, '../..', 'package', 'stylesheet.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const spacing = selector => Number(new RegExp('(^|\\n)' + selector.replace('.', '\\.') + '\\s*\\{[^}]*spacing:\\s*(\\d+)px').exec(css)?.[2]);
    const detail = spacing('.cc-detail');
    assert.ok(detail > 0);
    for (const page of ['.cc-network-page', '.cc-notification-center'])
        assert.equal(spacing(page), detail, page + ' (Wi-Fi, Ethernet, notifications) spaces its groups like the other pages');
});
