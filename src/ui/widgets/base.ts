// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    // Theme-aware primitives: icons, labels, accents, tooltips and icon buttons.
    const opticalSizes = new Map<string, { size: number; glyph: number }>();
    /** Forget measured icon sizes (the icon theme changed). */
    export function clearOpticalIconSizes(): void { opticalSizes.clear(); }
    /**
     * The icon size whose drawn glyph is closest to `glyph` pixels. Icon themes pad their
     * symbolic artwork very differently: at 24px Papirus draws a 14px glyph, Mint-Y and Adwaita
     * about 22px. Measured once per theme from the alpha channel; `fallback` if anything fails.
     */
    export function opticalIconSize(names: string[], glyph: number, fallback: number, min = 16, max = 32): number {
        return opticalIcon(names, glyph, fallback, min, max).size;
    }
    /** Like opticalIconSize, plus the glyph actually drawn at that size (0 when unknown). */
    export function opticalIcon(names: string[], glyph: number, fallback: number, min = 16, max = 32): { size: number; glyph: number } {
        let theme: Native = null, key = '';
        try {
            const Gtk = imports.gi.Gtk;
            theme = Gtk.IconTheme.get_default();
            const themeName = Gtk.Settings.get_default()?.gtk_icon_theme_name || '';
            key = [themeName, glyph, min, max, ...names].join('\0');
            const known = opticalSizes.get(key);
            if (known !== undefined) return known;
            const measure = (name: string, size: number): number => {
                const pixbuf = theme.load_icon(name, size, Gtk.IconLookupFlags.FORCE_SIZE);
                if (!pixbuf?.get_has_alpha?.()) return 0;
                const width = pixbuf.get_width(), height = pixbuf.get_height(), stride = pixbuf.get_rowstride();
                const channels = pixbuf.get_n_channels(), pixels = pixbuf.get_pixels();
                let x0 = width, x1 = -1, y0 = height, y1 = -1;
                for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
                    if (pixels[y * stride + x * channels + 3] > 40) {
                        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
                    }
                return x1 < 0 ? 0 : Math.max(x1 - x0 + 1, y1 - y0 + 1);
            };
            let best = { size: fallback, glyph: 0 }, bestError = Infinity;
            for (let size = min; size <= max; size++) {
                const glyphs = names.map(name => measure(name, size)).filter(value => value > 0).sort((a, b) => a - b);
                if (!glyphs.length) continue;
                const drawn = glyphs[Math.floor(glyphs.length / 2)], error = Math.abs(drawn - glyph);
                if (error < bestError) { best = { size, glyph: drawn }; bestError = error; }
            }
            opticalSizes.set(key, best);
            return best;
        } catch (_error) {
            const failed = { size: fallback, glyph: 0 };
            if (key) opticalSizes.set(key, failed);
            return failed;
        }
    }
    export function horizontalInset(actor: Native, fallback = 0): number {
        if (!actor?.get_stage?.()) return fallback;
        try {
            const node = actor.get_theme_node();
            if (typeof node?.get_horizontal_padding !== 'function' && typeof node?.get_padding !== 'function')
                return fallback;
            const scale = global.ui_scale || 1;
            const padding = typeof node.get_horizontal_padding === 'function' ? node.get_horizontal_padding() :
                ((node.get_padding(St.Side.LEFT) || 0) + (node.get_padding(St.Side.RIGHT) || 0));
            const border = typeof node.get_border_width === 'function' ?
                ((node.get_border_width(St.Side.LEFT) || 0) + (node.get_border_width(St.Side.RIGHT) || 0)) : 0;
            const total = padding + border;
            return Number.isFinite(total) && total >= 0 ? Math.round(total / scale) : fallback;
        } catch (_error) {
            return fallback;
        }
    }
    export function constrainTooltip(bubble: Native, area: Native): void {
        if (!area) return;
        const node = bubble.get_theme_node();
        const marginX = node.get_margin(St.Side.LEFT) + node.get_margin(St.Side.RIGHT);
        const marginY = node.get_margin(St.Side.TOP) + node.get_margin(St.Side.BOTTOM);
        const width = Math.min(area.width, Math.ceil(bubble.get_preferred_width(-1)[1]));
        const height = Math.min(area.height, Math.ceil(bubble.get_preferred_height(width)[1]));
        // Preferred sizes include theme margins; explicit actor sizes do not.
        bubble.set_size(Math.max(1, width - marginX), Math.max(1, height - marginY));
        bubble.set_position(Math.round(clamp(bubble.x, area.x, area.x + area.width - width)),
            Math.round(clamp(bubble.y, area.y, area.y + area.height - height)));
    }
    export class BatteryTooltip extends imports.ui.tooltips.Tooltip {
        constructor(item: Native, text: string, private anchor: Native = null) { super(item, text); }
        set_text(text: string): void {
            if (this._tooltip.get_text() === text) return;
            super.set_text(text);
            if (this.visible) this.show();
        }
        show(): void {
            if (!this.item.mapped) { this.hide(); return; }
            this._tooltip.set_size(-1, -1);
            super.show();
            if (!this.visible) return;
            const area = Main.layoutManager.findMonitorForActor(this.item);
            if (this.anchor && area) {
                const [x, y] = this.anchor.get_transformed_position(), [width, height] = this.anchor.get_transformed_size();
                const bubbleWidth = Math.min(area.width, this._tooltip.get_preferred_width(-1)[1]);
                const bubbleHeight = Math.min(area.height, this._tooltip.get_preferred_height(bubbleWidth)[1]);
                const gap = 6 * (global.ui_scale || 1), below = y + height + gap;
                this._tooltip.set_position(x + (width - bubbleWidth) / 2,
                    below + bubbleHeight <= area.y + area.height ? below : y - gap - bubbleHeight);
            }
            constrainTooltip(this._tooltip, area);
        }
    }
    export function icon(name: string, size = 18): Native {
        const image = new St.Icon({ icon_type: St.IconType.SYMBOLIC, icon_size: size, y_align: Clutter.ActorAlign.CENTER });
        setIcon(image, name);
        return image;
    }
    /** Shows a theme icon, or one of the applet's own glyphs from its file. */
    export function setIcon(image: Native, name: string): void {
        const path = packagedGlyph(name);
        if (path) image.gicon = new Gio.FileIcon({ file: Gio.File.new_for_path(path) });
        else image.icon_name = name;
    }
    /** Icons may be dimmed with opacity. TEXT never is: opacity forces offscreen
     *  rendering and tints sub-pixel antialiased glyphs (blue/beige fringes). */
    export const DIM_OPACITY = 175;
    export function label(text = '', styleClass = '', dim = false): Native {
        const actor = new St.Label({ text, style_class: styleClass, y_align: Clutter.ActorAlign.CENTER, x_expand: true });
        actor.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        if (dim) actor.add_style_class_name('cc-dim');
        return actor;
    }
    /** Each popup owns its palette, including widgets temporarily detached by pagination. */
    export class UIStyle {
        private dimCss = '';
        private dimmed = new Set<Native>();
        textCss = '';
        accent: Accent | null = null;
        /** Tiles draw a bare glyph (default) instead of a glyph inside a filled circle. */
        plainTileIcons = true;
        /** A bare ON glyph takes the accent color; off, it keeps the theme text color like OFF glyphs. */
        colorTileIcons = true;
        /** The theme paints the active tile itself: an accent-colored glyph would vanish on it. */
        themeOwnsTiles = false;
        /** Accent for bare glyphs, made readable on the theme's own background. */
        private glyphCss: string | null = null;
        label(text = '', styleClass = '', dim = false): Native {
            const actor = label(text, styleClass, dim);
            if (!dim) return actor;
            const apply = actor.set_style.bind(actor);
            let css = '';
            const compose = (): string | null => (css + (css && this.dimCss ? ' ' : '') + this.dimCss) || null;
            actor.set_style = (value: string): void => { css = value || ''; apply(compose()); };
            actor.refreshDim = (): void => apply(compose());
            this.dimmed.add(actor);
            actor.connect('destroy', () => this.dimmed.delete(actor));
            actor.refreshDim();
            return actor;
        }
        setDimColor(color: string | null): void {
            const css = color ? 'color: ' + color + '; ' : '';
            if (css === this.dimCss) return;
            this.dimCss = css;
            for (const actor of this.dimmed) actor.refreshDim();
        }
        setAccent(accent: Accent | null, foreground: string): void {
            this.accent = accent;
            this.glyphCss = accent && 'color: ' + readableAccent(accent, foreground) + ';';
        }
        setTextColor(color: string | null): void { this.textCss = color ? 'color: ' + color + '; ' : ''; }
        activeTint(active: boolean): string {
            return active && this.accent ? 'background-color: ' + this.accent.tint + '; ' : '';
        }
        /**
         * Tile icon: bare glyph by default (accent-colored when on; the tile surface itself also
         * changes), or, as an option, the glyph inside a circle filled with the accent.
         */
        paintTileIcon(badge: Native, glyph: Native, active: boolean): void {
            if (!this.plainTileIcons) { this.paintActive(badge, glyph, active); return; }
            badge.change_style_pseudo_class('active', active);
            badge.set_style(null);
            glyph.set_style(active && this.colorTileIcons && !this.themeOwnsTiles ? this.glyphCss : null);
        }
        /** Row icons inside pages follow the tile icon style (bare glyph, without color, or circle). */
        paintListIcon(glyph: Native, active: boolean): void {
            if (!this.plainTileIcons) { this.paintActive(glyph, glyph, active); return; }
            glyph.change_style_pseudo_class('active', active);
            glyph.set_style(active && this.colorTileIcons ? this.glyphCss : null);
        }
        paintActive(surface: Native, glyph: Native, active: boolean): void {
            surface.change_style_pseudo_class('active', active);
            const paint = active && this.accent;
            const background = paint ? 'background-color: ' + paint.background + '; ' : null;
            const foreground = paint ? 'color: ' + paint.foreground + '; ' : null;
            surface.set_style(surface === glyph ? (background && foreground ? background + foreground : background || foreground) : background);
            if (surface !== glyph) glyph.set_style(foreground);
        }
    }

    /** ON-state accent: a surface color plus a readable glyph color. */
    export interface Accent { background: string; foreground: string; tint: string; chromatic: boolean; }
    function rgba(r: number, g: number, b: number, a: number): string { return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }
    function luminance(color: number[]): number {
        const [r, g, b] = color.map(value => {
            const channel = value / 255;
            return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function blend(from: number[], to: number[], amount: number): number[] {
        return from.map((value, index) => Math.round(value * (1 - amount) + to[index] * amount));
    }
    /** Typical row surface behind text of this color: St cannot tell the color of a theme's background image. */
    function surfaceFor(text: number[]): number[] { const level = luminance(text) > 0.18 ? 36 : 224; return [level, level, level]; }
    /** The same surface when active: it carries the accent's tint. */
    function activeSurface(text: number[], accent: Accent): number[] { return blend(surfaceFor(text), channels(accent.background), 0.16); }
    function channels(color: string): number[] { return (color.match(/[\d.]+/g) || []).slice(0, 3).map(Number); }
    /** Smallest share of `text` in the mix from `color` to `text` that reaches the contrast `ratio` on `surface`. */
    function readableShare(color: number[], text: number[], surface: number[], ratio: number, start = 0): number {
        const base = luminance(surface);
        for (let share = start; share < 1; share += 0.04) {
            const value = luminance(blend(color, text, share));
            if ((Math.max(value, base) + 0.05) / (Math.min(value, base) + 0.05) >= ratio) return share;
        }
        return 1;
    }
    /** The accent itself where it reads well (3:1); on light themes, darkened toward the text color until it does. */
    function readableAccent(accent: Accent, foreground: string): string {
        const text = channels(foreground), color = channels(accent.background);
        if (text.length < 3) return accent.background;
        const [r, g, b] = blend(color, text, readableShare(color, text, activeSurface(text, accent), 3));
        return rgba(r, g, b, 1);
    }
    /** Softer than the title, but still 4.5:1 on resting and active rows (light themes need a little more than 0.68). */
    export function secondaryText(foreground: string, accent: Accent | null): string {
        const text = channels(foreground), surfaces = [surfaceFor(text), ...(accent ? [activeSurface(text, accent)] : [])];
        const share = Math.max(...surfaces.map(surface => readableShare(surface, text, surface, 4.5, 0.68)));
        return rgba(text[0], text[1], text[2], Number(share.toFixed(2)));
    }
    export function accentFrom(r: number, g: number, b: number): Accent {
        // White glyphs need 3:1 contrast; brighter surfaces use dark glyphs.
        const light = luminance([r, g, b]) > 0.3;
        // A neutral accent (white/grey slider) cannot tell ON from OFF by color alone.
        const chromatic = (Math.max(r, g, b) - Math.min(r, g, b)) / 255 >= 0.18;
        return { background: rgba(r, g, b, 1), foreground: light ? 'rgba(0,0,0,0.87)' : 'rgba(255,255,255,1)',
            tint: rgba(r, g, b, 0.16), chromatic };
    }
    /** Parses the colorchooser value ("rgb(r,g,b)" / "rgba(...)" / "#rrggbb"). */
    export function accentFromCss(value: Native): Accent | null {
        const text = String(value || '');
        const rgb = /^\s*rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(text);
        if (rgb) return accentFrom(Number(rgb[1]), Number(rgb[2]), Number(rgb[3]));
        const hex = /^\s*#([0-9a-f]{6})/i.exec(text);
        return hex ? accentFrom(parseInt(hex[1].slice(0, 2), 16), parseInt(hex[1].slice(2, 4), 16),
            parseInt(hex[1].slice(4, 6), 16)) : null;
    }
    export interface ThemePalette { accent: Accent | null; dim: string | null; text: string | null;
        /** The theme asked, with -cc-use-css-label-colors, to color tiles and their text itself. */ ownColors: boolean;
        /** Root foreground as 'r,g,b,a', to detect a real theme change. */ foreground: string;
        /** The theme has no `.slider` colors (e.g. Mint-X styles only the legacy menu item). */ sliderFallback: boolean; }
    /**
     * Reads the ACTIVE Cinnamon theme: the text color (for dimmed secondary text) and
     * the slider's active color, which Mint-Y and the default theme define as their
     * accent. A selected popup item is NOT used: Mint-Y paints it neutral grey.
     * Any failure leaves the stylesheet's neutral fallbacks in charge.
     */
    export function probeTheme(root: Native, slider: Native): ThemePalette {
        const palette: ThemePalette = { accent: null, dim: null, text: null, ownColors: false, foreground: '', sliderFallback: false };
        try {
            const foreground = root.get_theme_node().get_foreground_color();
            if (foreground) {
                palette.foreground = [foreground.red, foreground.green, foreground.blue, foreground.alpha].join(',');
                palette.dim = secondaryText(palette.foreground, null);
                palette.text = rgba(foreground.red, foreground.green, foreground.blue, 1);
                const [hasCssLabels, cssLabels] = root.get_theme_node().lookup_double('-cc-use-css-label-colors', false);
                palette.ownColors = Boolean(hasCssLabels && cssLabels === 1);
                root.change_style_pseudo_class('css-labels', palette.ownColors);
                if (palette.ownColors) palette.dim = null;
            }
        } catch (_error) { /* neutral fallback */ }
        // Read the theme's own slider: the probe slider may carry our inline style (a muted level
        // is painted grey, a custom accent replaces the fill), which would hide the theme's color.
        const inline = slider.style;
        try {
            if (inline) slider.set_style(null);
            const node = slider.get_theme_node();
            // get_color() logs a warning for each color the theme leaves out.
            const read = (name: string): Native => { const [found, value] = node.lookup_color(name, false); return found ? value : null; };
            const color = read('-slider-active-background-color');
            if (color && color.alpha >= 100) palette.accent = accentFrom(color.red, color.green, color.blue);
            const track = read('-slider-background-color');
            palette.sliderFallback = !track?.alpha && !color?.alpha;
        } catch (_error) { /* neutral fallback */ } finally {
            if (inline) slider.set_style(inline);
        }
        return palette;
    }
    /** Opacity of a disabled icon button: themes only drop its background, leaving a full-contrast glyph. */
    export const DISABLED_OPACITY = 115;
    /**
     * Keyboard focus on an actor that just stopped accepting it would fall to the popup root and the
     * next Tab would restart at the top: hand it to the next control (or the previous one at the end).
     */
    export function passFocusOn(actor: Native, fallback: Native = null): void {
        // St navigates from a child of the container it is asked on, skipping the rest of that
        // child's subtree; so search outward one container at a time, nearest controls first.
        const ancestors: Native[] = [];
        for (let parent = actor.get_parent?.(); parent; parent = parent.get_parent?.()) {
            ancestors.push(parent);
            if (parent.has_style_class_name?.('cc-root')) break;
        }
        const root = ancestors[ancestors.length - 1];
        if (!root) return;
        const moved = (): boolean => { const focus = global.stage.get_key_focus(); return focus !== actor && !actor.contains?.(focus); };
        try {
            // Cinnamon's St has no DirectionType: navigate_focus takes Gtk's.
            const Direction = imports.gi.Gtk.DirectionType;
            for (const direction of [Direction.TAB_FORWARD, Direction.TAB_BACKWARD])
                for (const container of ancestors)
                    if (container.navigate_focus?.(actor, direction, false) && moved()) return;
        } catch (_error) { /* Fall back below. */ }
        // Never leave focus on a control that no longer accepts it.
        if (!moved()) (fallback ?? root).grab_key_focus?.();
    }
    /** Writes a property only when it changes. Reading one takes under 1 µs, but every write takes about
     *  30 µs even with the same value (GObject notifies all listeners), and a refresh sets hundreds. */
    export function put(object: Native, property: string, value: unknown): void {
        if (object[property] !== value) object[property] = value;
    }
    const enabledStates = new WeakMap<object, string>();
    /** dimmed: show it as unavailable. A row that is simply the current choice is disabled but not dimmed. */
    export function enable(actor: Native, enabled: boolean, focusFallback: Native = null, dimmed = !enabled): void {
        const state = enabled + ':' + dimmed;
        if (enabledStates.get(actor) === state && actor.reactive === enabled && actor.can_focus === enabled) return;
        enabledStates.set(actor, state);
        const focused = !enabled && actor.can_focus && global.stage?.get_key_focus?.() === actor;
        if (!enabled) { actor.fake_release?.(); actor.set_hover?.(false); }
        put(actor, 'reactive', enabled); put(actor, 'can_focus', enabled);
        if (focused) passFocusOn(actor, focusFallback);
        actor.change_style_pseudo_class('insensitive', dimmed);
        // Decorative icons (redundant to assistive technology) are not actions and keep their contrast.
        if (actor.has_style_class_name?.('cc-icon-button') && actor.accessible_role !== Atk.Role.REDUNDANT_OBJECT)
            actor.opacity = enabled ? 255 : DISABLED_OPACITY;
    }
    export function setChecked(button: Native, checked: boolean): void {
        button.checked = checked;
        if (checked) button.add_accessible_state(Atk.StateType.CHECKED);
        else button.remove_accessible_state(Atk.StateType.CHECKED);
    }
    export function describe(actor: Native, text: string): void {
        const accessible = actor.get_accessible();
        // Atk.Action shadows the object's description method on native buttons.
        if (accessible && Atk.Object.prototype.get_description.call(accessible) !== text)
            Atk.Object.prototype.set_description.call(accessible, text);
    }
    export function buttonTooltip(button: Native): void {
        const tooltip = new BatteryTooltip(button, button.accessible_name || '');
        button.connect('notify::accessible-name', () => tooltip.set_text(button.accessible_name || ''));
    }
    export function iconButton(name: string, title: string, action: () => void): Native {
        const button = new St.Button({ style_class: 'cc-icon-button', can_focus: true, track_hover: true,
            accessible_name: title, accessible_role: Atk.Role.PUSH_BUTTON });
        button.set_child(icon(name, 16));
        button.connect('clicked', action);
        buttonTooltip(button);
        return button;
    }
}
