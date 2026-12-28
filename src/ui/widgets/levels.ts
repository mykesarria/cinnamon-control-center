// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    // Sliders, level controls and the media timeline.
    function scrollUp(event: Native): boolean | null {
        const direction = event.get_scroll_direction();
        if (direction === Clutter.ScrollDirection.UP) return true;
        if (direction === Clutter.ScrollDirection.DOWN) return false;
        if (Clutter.ScrollDirection.SMOOTH !== undefined && direction === Clutter.ScrollDirection.SMOOTH &&
            typeof event.get_scroll_delta === 'function') {
            const [, dy] = event.get_scroll_delta();
            if (dy < -0.05) return true;
            if (dy > 0.05) return false;
        }
        return null;
    }
    class BacklightSlider extends SliderAPI.Slider {
        constructor(private step: (up: boolean) => void) { super(0); }
        _onScrollEvent(_actor: Native, event: Native): Native {
            const up = scrollUp(event);
            if (up !== null) this.step(up);
            return Clutter.EVENT_STOP;
        }
        _onKeyPressEvent(actor: Native, event: Native): Native {
            const key = event.get_key_symbol();
            if (key === Clutter.KEY_Left || key === Clutter.KEY_Right) {
                const rtl = this.actor?.get_direction?.() === St.TextDirection.RTL;
                this.step((key === Clutter.KEY_Right) !== rtl); return Clutter.EVENT_STOP;
            }
            return super._onKeyPressEvent(actor, event);
        }
    }
    /** Keep Cinnamon's themed painting and drag lifecycle; only the axis changes. */
    export class VerticalSlider extends SliderAPI.Slider {
        private vertical = true;
        /** Vertical track length; short screens trade some of it before the popup scrolls. */
        private track = 128;
        constructor(private step: ((up: boolean) => void) | null = null) {
            super(0);
            this.actor.set_direction(St.TextDirection.LTR);
            this.syncScale();
            this.actor.add_accessible_state(Atk.StateType.VERTICAL);
        }
        syncScale(): void {
            const scale = global.ui_scale || 1;
            this.actor.set_size(this.vertical ? Math.round(42 * scale) : -1, Math.round((this.vertical ? this.track : 26) * scale));
        }
        setTrack(length: number): void {
            if (length === this.track) return;
            this.track = length; this.syncScale();
            // A fixed-size actor is measured without clearing its relayout flags, so Clutter stops a
            // second resize in the same pass at the slider: invalidate its row so the cards remeasure.
            this.actor.get_parent()?.queue_relayout?.();
        }
        setVertical(value: boolean): void {
            this.vertical = value; this.syncScale();
            if (value) this.actor.add_accessible_state(Atk.StateType.VERTICAL);
            else this.actor.remove_accessible_state(Atk.StateType.VERTICAL);
        }
        _sliderRepaint(area: Native): void {
            if (!this.vertical) { super._sliderRepaint(area); return; }
            const [width, height] = area.get_surface_size(), cr = area.get_context();
            cr.translate(0, height); cr.rotate(-Math.PI / 2);
            super._sliderRepaint({ get_context: () => cr, get_surface_size: () => [height, width],
                get_theme_node: () => area.get_theme_node() });
        }
        _moveHandle(x: number, y: number): void {
            if (!this.vertical) { super._moveHandle(x, y); return; }
            const [ok, _localX, localY] = this.actor.transform_stage_point(x, y);
            if (!ok) return;
            const radius = this.actor.get_theme_node().get_length('-slider-handle-radius');
            this.setValue(1 - clamp((localY - radius) / Math.max(1, this.actor.height - 2 * radius)));
            this.emit('value-changed', this.value);
        }
        _onScrollEvent(actor: Native, event: Native): Native {
            const up = this.step ? scrollUp(event) : null;
            if (up !== null) {
                this.step!(up); return Clutter.EVENT_STOP;
            }
            return super._onScrollEvent(actor, event);
        }
        _onKeyPressEvent(actor: Native, event: Native): Native {
            const key = event.get_key_symbol();
            if (!this.vertical) {
                if (this.step && [Clutter.KEY_Left, Clutter.KEY_Right].includes(key)) {
                    this.step(key === Clutter.KEY_Right); return Clutter.EVENT_STOP;
                }
                return super._onKeyPressEvent(actor, event);
            }
            if (![Clutter.KEY_Up, Clutter.KEY_Down, Clutter.KEY_Left, Clutter.KEY_Right].includes(key)) return Clutter.EVENT_PROPAGATE;
            const up = key === Clutter.KEY_Up || key === Clutter.KEY_Right;
            if (this.step) this.step(up);
            else {
                this.setValue(clamp(this.value + (up ? .05 : -.05)));
                this.emit('value-changed', this.value); this.emit('drag-end');
            }
            return Clutter.EVENT_STOP;
        }
    }
    function sliderAccessible(slider: Native): Native {
        const factory = St.GenericAccessible?.new_for_actor;
        // Cinnamon 6.6 lacks this native factory; its slider still exposes role/name and keyboard input.
        if (typeof factory !== 'function') return null;
        const accessible = factory(slider.actor), scope = new Scope();
        scope.connect(accessible, 'get-current-value', () => clamp(slider.value) * 100);
        scope.connect(accessible, 'get-minimum-value', () => 0);
        scope.connect(accessible, 'get-maximum-value', () => 100);
        scope.connect(accessible, 'get-minimum-increment', () => 0);
        scope.connect(accessible, 'set-current-value', (_accessible: Native, value: number) => {
            if (!Number.isFinite(value) || !slider.actor.reactive || slider.actor.mapped === false) return;
            slider.setValue(clamp(value / 100)); slider.emit('value-changed', slider.value);
        });
        slider.actor.set_accessible(accessible);
        slider.actor.connect('destroy', () => scope.destroy());
        return accessible;
    }
    export function mediaTime(microseconds: number): string {
        const seconds = Math.floor(Math.max(0, microseconds) / 1000000);
        const pad = (value: number): string => String(value).padStart(2, '0');
        return seconds >= 3600 ? Math.floor(seconds / 3600) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
            : Math.floor(seconds / 60) + ':' + pad(seconds % 60);
    }
    /** Native slider; only its visible clock ticks, never a periodic D-Bus query. */
    export class MediaTimeline {
        readonly actor = new St.BoxLayout({ vertical: false, style_class: 'cc-media-position', x_expand: true, visible: false });
        readonly slider = new SliderAPI.Slider(0);
        private scope = new Scope();
        private elapsed: Native;
        private total: Native;
        private accessible: Native;
        private active = false;
        private key = '';
        private duration = 0;
        private dragging = false;
        private device: Native = null;
        private timer = 0;
        private pending = 0;
        private missingKey = '';
        private missingTimer = 0;
        constructor(private service: MediaService, private menu: Native, theme: UIStyle) {
            this.elapsed = theme.label('', 'cc-media-time', true); this.elapsed.x_expand = false;
            this.total = theme.label('', 'cc-media-time', true); this.total.x_expand = false;
            this.elapsed.clutter_text.ellipsize = this.total.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
            this.slider.actor.x_expand = true;
            this.slider.actor.accessible_role = Atk.Role.SLIDER;
            this.accessible = sliderAccessible(this.slider);
            this.actor.add_actor(this.elapsed); this.actor.add_actor(this.slider.actor); this.actor.add_actor(this.total);
            this.slider.connect('drag-begin', () => { this.dragging = true; menu.passEvents = true; });
            this.slider.connect('value-changed', (_slider: Native, value: number) => {
                if (!this.slider.actor.reactive) return;
                this.preview(clamp(value));
                if (!this.dragging) {
                    this.scope.cancel(this.pending);
                    this.pending = this.scope.later(120, () => { this.pending = 0; this.commit(); });
                }
            });
            this.slider.connect('drag-end', () => {
                if (!this.dragging) return;
                this.dragging = false; this.device = null; menu.passEvents = false; this.commit();
            });
            this.slider.actor.connect('button-press-event', (_actor: Native, event: Native) => {
                this.device = event.get_device(); return Clutter.EVENT_STOP;
            });
            this.slider.actor.connect('scroll-event', () => Clutter.EVENT_STOP);
            // Cinnamon's slider moves 10% per arrow key (20 s of a 3:20 song): seek by time instead.
            // captured-event reaches the slider before its own key handler.
            this.slider.actor.connect('captured-event', (_actor: Native, event: Native) => {
                if (event.type() !== Clutter.EventType.KEY_PRESS || !this.slider.actor.reactive || !this.duration) return Clutter.EVENT_PROPAGATE;
                const symbol = event.get_key_symbol(), seconds = 1000000;
                const steps: Record<number, number> = { [Clutter.KEY_Right]: 5 * seconds, [Clutter.KEY_Left]: -5 * seconds,
                    [Clutter.KEY_Page_Up]: 30 * seconds, [Clutter.KEY_Page_Down]: -30 * seconds };
                let target: number;
                if (symbol === Clutter.KEY_Home) target = 0;
                else if (symbol in steps) target = this.slider.value * this.duration + steps[symbol];
                else return Clutter.EVENT_PROPAGATE;
                this.slider.setValue(clamp(target / this.duration)); this.preview(this.slider.value);
                this.scope.cancel(this.pending);
                this.pending = this.scope.later(250, () => { this.pending = 0; this.commit(); });
                return Clutter.EVENT_STOP;
            });
            this.actor.connect('destroy', () => { this.cancelInput(); this.scope.destroy(); this.slider.disconnectAll(); });
        }
        applyAccent(accent: Accent | null): void {
            this.slider.actor.set_style('min-width: 48px;' + (accent ? ' -slider-active-background-color: ' + accent.background +
                '; -slider-active-border-color: ' + accent.background + ';' : ''));
        }
        private preview(value: number): void {
            put(this.elapsed, 'text', mediaTime(value * this.duration));
            put(this.total, 'text', mediaTime(this.duration));
            const name = _('Playback position') + ': ' + this.elapsed.text + ' / ' + this.total.text;
            if (name !== this.slider.actor.accessible_name) {
                put(this.slider.actor, 'accessible_name', name);
                this.accessible?.notify('accessible-value');
            }
        }
        private commit(): void {
            this.scope.cancel(this.pending); this.pending = 0;
            if (this.active && this.service.timeline?.key === this.key && this.service.busy) {
                this.pending = this.scope.later(120, () => { this.pending = 0; this.commit(); }); return;
            }
            if (this.active) this.service.seek(this.slider.value, this.key);
        }
        private cancelInput(): void {
            this.scope.cancel(this.pending); this.pending = 0;
            if (this.dragging) {
                this.device?.ungrab();
                for (const id of [this.slider._releaseId, this.slider._motionId]) if (id) this.slider.actor.disconnect(id);
                this.slider._dragging = false; this.dragging = false;
                this.device = null; this.menu.passEvents = false;
            }
        }
        update(active: boolean): void {
            if (!this.scope.alive) return;
            const opened = active && !this.active;
            this.active = active;
            this.scope.cancel(this.timer); this.timer = 0;
            const state = this.service.timeline;
            const player = this.service.player;
            if (!active || !state || state.key !== this.key || !state.canSeek) this.cancelInput();
            if (state || !player || !active) {
                this.scope.cancel(this.missingTimer); this.missingTimer = 0; this.missingKey = '';
            } else if (this.key && this.missingKey !== player.key) {
                this.missingKey = player.key;
                this.scope.cancel(this.missingTimer);
                this.missingTimer = this.scope.later(600, () => { this.missingTimer = 0; this.update(this.active); });
            }
            const waiting = active && Boolean(player) && Boolean(this.key) && Boolean(this.missingTimer || this.service.timingPending);
            put(this.actor, 'visible', Boolean(state) || waiting);
            enable(this.slider.actor, Boolean(state?.canSeek));
            if (state) {
                this.key = state.key; this.duration = state.duration;
                if (!this.dragging && !this.pending) {
                    this.slider.setValue(state.position / state.duration); this.preview(this.slider.value);
                }
            } else if (waiting) {
                this.slider.setValue(0);
                put(this.elapsed, 'text', '–:––');
                put(this.total, 'text', player!.duration ? mediaTime(player!.duration) : '–:––');
                put(this.slider.actor, 'accessible_name', _('Playback position') + ': ' + _('Updating...'));
            }
            if (opened) this.service.refreshPosition();
            if (active && state && this.service.playing) {
                // Wake just after the next whole second of playback, so the clock never skips one.
                const rate = Math.abs(this.service.player?.rate || 1) || 1;
                const intoSecond = (state.position / 1000) % 1000;
                const delay = Math.max(50, Math.min(1000, Math.round((1000 - intoSecond) / rate) + 20));
                this.timer = this.scope.later(delay, () => this.update(this.active));
            }
        }
    }
    /** Volume label plus a compact output selector; the slider stays separate.
     *  The selector expands devices inline in the popup, like GNOME quick settings. */
    export class LevelControl {
        private static readonly horizontalPadding = 16;
        static readonly mutedFill = 'color: rgba(127,127,127,1); -slider-active-background-color: rgba(127,127,127,0.55); -slider-active-border-color: rgba(127,127,127,0.55);';
        readonly actor: Native;
        readonly slider: Native;
        readonly selector: Native;
        private header: Native;
        private headerTitle: Native;
        private headerIcon: Native = null;
        private sliderRow: Native;
        private pickerName = '';
        private titleText: string;
        private valueLabel: Native;
        private deviceLabel: Native;
        private captionTooltip: BatteryTooltip;
        private selectorChevron: Native;
        private image: Native;
        private mute: Native;
        private device: Native = null;
        private changing = false;
        /** Largest level as a multiple of 100% (Cinnamon's amplified output goes above it). */
        private scale = 1;
        private sliderAccent: string | null = null;
        private valueAccessible: Native;
        private accessiblePosition = '';
        private muted = false;
        private target: Native = undefined;
        private compact = false;
        private picker: Native;
        private hasPicker: boolean;
        private fitKey = '';
        private syncAccessible(text: string): void {
            const name = this.titleText + ': ' + text + (this.muted ? ' - ' + _('Muted') : '');
            put(this.slider.actor, 'accessible_name', name);
            const value = clamp(this.slider.value) * 100;
            const position = value + ':' + name;
            if (position !== this.accessiblePosition) {
                this.accessiblePosition = position;
                this.valueAccessible?.notify('accessible-value');
            }
        }
        private setSliderStyle(): void {
            // The track expands into the free space between the icon and the
            // right-aligned percentage; its width is not guessed in pixels.
            // A muted level keeps its position but loses the accent: a bright fill read as "playing".
            // Cinnamon paints the handle with `color`: grey too, still there because it can be moved.
            const fill = this.muted ? LevelControl.mutedFill : this.sliderAccent;
            this.slider.actor.set_style('min-width: ' + (this.vertical && !this.compact ? 42 : 45) + 'px;' +
                (fill ? ' ' + fill : ''));
        }
        constructor(title: string, onValue: (value: number, target?: Native) => void,
            onIcon: ((target?: Native) => void) | null, onSelect: (() => void) | null, private menu: Native,
            headingIcon: string | null = onSelect ? 'audio-volume-high-symbolic' : null, private theme = new UIStyle(),
            onStep: ((up: boolean, target?: Native) => void) | null = null, private vertical = false) {
            this.titleText = title;
            this.hasPicker = Boolean(onSelect);
            this.actor = new St.BoxLayout({ vertical: true, style_class: 'cc-level' });
            if (vertical) {
                this.actor.add_style_class_name('cc-level-vertical');
                this.actor.x_expand = true; this.actor.x_align = Clutter.ActorAlign.CENTER;
            }
            this.header = new St.BoxLayout({ style_class: 'cc-level-heading', x_expand: true });
            if (headingIcon) {
                this.headerIcon = icon(headingIcon, 16);
                this.header.add_actor(this.headerIcon);
            }
            this.headerTitle = this.theme.label(title, 'cc-level-title');
            if (headingIcon) this.headerTitle.set_style('font-size: 1em;');
            // A permanently expanding title consumed the entire header width
            // before the output-device name received any allocation. Let the
            // short title use its natural width and give the rest to the picker.
            this.headerTitle.x_expand = false;
            this.header.add_actor(this.headerTitle);
            this.selector = new St.Button({ style_class: onSelect && !vertical ? 'cc-monitor-summary cc-audio-summary' : 'cc-device-selector', can_focus: Boolean(onSelect),
                track_hover: Boolean(onSelect), x_expand: Boolean(onSelect), x_fill: true, accessible_role: Atk.Role.PUSH_BUTTON });
            this.deviceLabel = this.theme.label('', 'cc-device-name', true);
            this.deviceLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this.deviceLabel.reactive = !this.hasPicker;
            const tooltipOwner = this.hasPicker ? this.selector : this.deviceLabel;
            this.captionTooltip = new BatteryTooltip(tooltipOwner, '', tooltipOwner);
            this.actor.connect('destroy', () => this.captionTooltip.destroy());
            this.deviceLabel.x_align = Clutter.ActorAlign.END;
            this.selectorChevron = icon('go-next-symbolic', 13);
            if (onSelect) {
                if (vertical) {
                    const device = new St.BoxLayout({ style_class: 'cc-device-selector-content', x_align: Clutter.ActorAlign.CENTER });
                    this.deviceLabel.x_expand = false;
                    device.add_actor(this.deviceLabel); device.add_actor(this.selectorChevron);
                    this.selector.set_child(device);
                } else {
                    this.header.add_actor(this.deviceLabel);
                    this.header.add_actor(this.selectorChevron);
                    this.selector.set_child(this.header);
                    this.header = this.selector;
                }
                this.selector.connect('clicked', onSelect);
            } else {
                if (!vertical) {
                    const selectorRow = new St.BoxLayout({ style_class: 'cc-device-selector-content', x_expand: true });
                    selectorRow.add_actor(this.deviceLabel); selectorRow.add_actor(this.selectorChevron);
                    this.selector.set_child(selectorRow);
                }
                enable(this.selector, false);
                if (!vertical) this.header.add_actor(this.selector);
                if (headingIcon && !vertical) this.header.add_style_class_name('cc-level-summary');
            }
            this.actor.add_actor(this.header);
            this.sliderRow = new St.BoxLayout({ style_class: 'cc-slider-row', x_expand: true });
            if (vertical) {
                this.sliderRow.vertical = true;
                if (this.headerIcon) this.headerIcon.visible = false;
                this.headerTitle.clutter_text.line_wrap = false;
                this.headerTitle.x_expand = true; this.headerTitle.x_align = Clutter.ActorAlign.CENTER;
            }
            this.mute = new St.Button({ style_class: 'cc-icon-button', can_focus: Boolean(onIcon),
                track_hover: Boolean(onIcon), accessible_name: title,
                accessible_role: onIcon ? Atk.Role.TOGGLE_BUTTON : Atk.Role.REDUNDANT_OBJECT });
            this.image = icon('audio-volume-high-symbolic', 18);
            this.mute.set_child(this.image);
            if (onIcon) buttonTooltip(this.mute);
            if (onIcon) this.mute.connect('clicked', () => onIcon(this.target)); else { this.mute.accessible_role = Atk.Role.REDUNDANT_OBJECT; enable(this.mute, false); }
            this.sliderRow.add_actor(this.mute);
            const step = onStep ? (up: boolean) => onStep(up, this.target) : null;
            this.slider = vertical ? new VerticalSlider(step) : step ? new BacklightSlider(step) : new SliderAPI.Slider(0);
            this.valueAccessible = sliderAccessible(this.slider);
            // The theme's slider receives the remaining width automatically.
            // The percentage stays at the trailing edge of the same fixed row.
            this.slider.actor.x_expand = !vertical;
            this.slider.actor.x_align = vertical ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL;
            this.slider.actor.can_focus = true;
            this.slider.actor.accessible_name = title;
            this.slider.actor.accessible_role = Atk.Role.SLIDER;
            this.slider.connect('value-changed', (_slider: Native, value: number) => {
                this.valueLabel.text = this.scale === 1 ? percent(value) : Math.round(clamp(value) * this.scale * 100) + '%';
                this.syncAccessible(this.valueLabel.text);
                if (!this.changing) onValue(clamp(value), this.target);
            });
            this.slider.connect('drag-begin', () => { menu.passEvents = true; });
            this.slider.connect('drag-end', () => { menu.passEvents = false; this.device = null; });
            this.slider.actor.connect('button-press-event', (_actor: Native, event: Native) => {
                this.device = event.get_device(); return Clutter.EVENT_STOP;
            });
            this.slider.actor.connect('scroll-event', () => Clutter.EVENT_STOP);
            this.slider.actor.connect('notify::reactive', () => { if (!this.slider.actor.reactive) this.cancelInput(); });
            this.actor.connect('notify::mapped', () => { if (!this.actor.mapped) this.cancelInput(); });
            this.slider.actor.connect('destroy', () => {
                this.cancelInput(); this.slider.disconnectAll();
            });
            this.sliderRow.add_actor(this.slider.actor);
            this.valueLabel = this.theme.label('0%', 'cc-level-value', true);
            this.valueLabel.x_expand = false;
            this.sliderRow.add_actor(this.valueLabel);
            if (vertical) {
                this.sliderRow.set_child_at_index(this.valueLabel, 0);
                this.sliderRow.set_child_at_index(this.mute, 2);
                this.mute.x_align = St.Align.MIDDLE; this.mute.x_fill = false;
                this.mute.set_x_align(Clutter.ActorAlign.CENTER);
            }
            this.actor.add_actor(this.sliderRow);
            if (vertical) {
                this.picker = new St.Bin({ style_class: 'cc-level-picker', x_align: St.Align.MIDDLE,
                    y_align: St.Align.MIDDLE, x_fill: Boolean(onSelect), y_fill: false });
                this.deviceLabel.x_expand = false; this.deviceLabel.x_align = Clutter.ActorAlign.CENTER;
                this.picker.set_child(onSelect ? this.selector : this.deviceLabel); this.actor.add_actor(this.picker);
            }
            this.syncAccessible('0%');
        }
        /** Only vertical sliders have a track that can shorten. */
        /** A vertical column, whose length can change; a horizontal level only has a width. */
        get hasTrack(): boolean { return this.vertical && !this.compact; }
        setTrack(length: number): void { if (this.vertical) this.slider.setTrack(length); }
        setCompact(value: boolean): void {
            if (!this.vertical || this.compact === value) return;
            this.cancelInput();
            this.compact = value;
            this.actor.remove_style_class_name(value ? 'cc-level-vertical' : 'cc-level-compact');
            this.actor.add_style_class_name(value ? 'cc-level-compact' : 'cc-level-vertical');
            this.slider.setVertical(!value); this.sliderRow.vertical = !value;
            this.slider.actor.x_expand = value;
            this.slider.actor.x_align = value ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.CENTER;
            this.headerTitle.x_align = value ? Clutter.ActorAlign.START : Clutter.ActorAlign.CENTER;
            this.headerTitle.x_expand = !value;
            if (this.headerIcon) this.headerIcon.visible = value;
            this.selector.x_fill = !value;
            this.selector.x_align = value ? St.Align.END : St.Align.MIDDLE;
            const caption = this.hasPicker ? this.selector : this.deviceLabel;
            caption.get_parent().remove_actor(caption);
            if (value) {
                this.header.add_actor(caption);
                caption.x_expand = true; caption.set_x_align(Clutter.ActorAlign.END);
                this.sliderRow.set_child_at_index(this.mute, 0);
                this.sliderRow.set_child_at_index(this.valueLabel, 2);
            } else {
                this.picker.set_child(caption);
                caption.x_expand = caption === this.selector;
                caption.set_x_align(caption === this.selector ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.CENTER);
                this.sliderRow.set_child_at_index(this.valueLabel, 0);
                this.sliderRow.set_child_at_index(this.mute, 2);
            }
            this.picker.visible = !value;
        }
        setScale(scale: number): void { this.scale = Number.isFinite(scale) && scale >= 1 ? scale : 1; }
        setPickerAvailable(value: boolean): void {
            if (!this.hasPicker) return;
            if (!value && this.selector.contains(global.stage.get_key_focus())) this.slider.actor.grab_key_focus();
            enable(this.selector, value);
            this.selector.track_hover = value;
            put(this.deviceLabel, 'reactive', !value);
            const owner = value ? this.selector : this.deviceLabel;
            if (this.captionTooltip.item !== owner) {
                this.captionTooltip.destroy();
                this.captionTooltip = new BatteryTooltip(owner, this.deviceLabel.text, this.selector);
            }
            put(this.selectorChevron, 'visible', value);
            this.selector.accessible_role = value ? Atk.Role.PUSH_BUTTON : Atk.Role.REDUNDANT_OBJECT;
        }
        get caption(): string { return this.deviceLabel.text; }
        /** Selector width that is not caption: its padding plus, when it opens a picker, the chevron and spacing. */
        private selectorChrome(withChevron: boolean): number {
            const scale = global.ui_scale || 1;
            try {
                const padding = this.selector.get_theme_node().get_horizontal_padding() / scale;
                if (!withChevron) return Math.ceil(padding) || 14;
                const content = this.selector.get_child();
                const spacing = content?.get_theme_node().get_length('spacing') / scale || 0;
                const chevron = this.selectorChevron.get_preferred_width(-1)[1] / scale || 0;
                return chevron ? Math.ceil(padding + spacing + chevron) : 36;
            } catch (_error) { return withChevron ? 36 : 14; }
        }
        get minimumWidth(): number {
            const layout = this.headerTitle.clutter_text.get_layout().copy();
            layout.set_width(-1); layout.set_ellipsize(Pango.EllipsizeMode.NONE);
            layout.set_text(this.headerTitle.text, -1);
            return Math.max(84, Math.ceil(layout.get_pixel_size()[0] / (global.ui_scale || 1)) + LevelControl.horizontalPadding);
        }
        fit(width: number): void {
            if (this.vertical) {
                const outer = Math.max(80, Math.floor(width));
                const inner = outer - LevelControl.horizontalPadding;
                const scale = global.ui_scale || 1;
                const captionShown = this.hasPicker ? this.selector.visible : this.deviceLabel.visible;
                const chrome = this.hasPicker ? this.selectorChrome(this.selector.can_focus) : 0;
                const key = [1, outer, this.compact ? 1 : 0, this.deviceLabel.text, captionShown ? 1 : 0,
                    this.selector.can_focus ? 1 : 0, this.headerTitle.text, this.sliderAccent || '', scale, chrome].join('\0');
                if (this.fitKey === key) return;
                this.fitKey = key;
                if (this.slider instanceof VerticalSlider) this.slider.syncScale();
                // St adds padding to CSS widths; the column's allocation already includes it.
                this.actor.width = Math.round(outer * scale);
                this.header.set_style('width: ' + inner + 'px;');
                this.sliderRow.set_style('width: ' + inner + 'px;');
                const hasCaption = this.deviceLabel.text && (this.hasPicker ? this.selector.visible : this.deviceLabel.visible);
                const captionWidth = this.compact ? (hasCaption ? Math.floor(inner * .55) : 0) : inner;
                const captionLimit = Math.max(24, captionWidth - chrome);
                const captionLayout = this.deviceLabel.clutter_text.get_layout().copy();
                captionLayout.set_width(-1); captionLayout.set_ellipsize(Pango.EllipsizeMode.NONE);
                captionLayout.set_text(this.deviceLabel.text, -1);
                // A previously ellipsized St.Label can retain its narrow natural request.
                const captionSize = Math.min(captionLimit, Math.ceil(captionLayout.get_pixel_size()[0] / scale));
                this.deviceLabel.set_style('width: ' + captionSize + 'px; max-width: ' + captionLimit + 'px;');
                this.headerTitle.set_style('font-size: 1em; max-width: ' + Math.max(24, this.compact ? inner - captionWidth - (captionWidth ? 40 : 24) : inner) + 'px;');
                put(this.valueLabel, 'visible', true); this.valueLabel.x_align = this.compact ? Clutter.ActorAlign.END : Clutter.ActorAlign.CENTER;
                this.valueLabel.set_style('min-width: 38px; text-align: ' + (this.compact ? 'right' : 'center') + ';');
                this.setSliderStyle(); return;
            }
            const w = Math.max(154, Math.floor(width));
            const scale = global.ui_scale || 1;
            const inset = horizontalInset(this.actor, this.vertical ? LevelControl.horizontalPadding : 0);
            const contentWidth = Math.max(80, w - inset);
            const key = [0, w, contentWidth, this.sliderAccent || ''].join('\0');
            if (this.fitKey === key) return;
            this.fitKey = key;
            if (this.vertical) this.actor.width = Math.round(w * scale);
            this.actor.set_style('width: ' + contentWidth + 'px;');
            this.header.set_style('width: ' + contentWidth + 'px;');
            this.sliderRow.set_style('width: ' + contentWidth + 'px;');
            put(this.valueLabel, 'visible', w >= 230);
            // The old 48px percentage actor was wider than the text, leaving an
            // apparent ~25px empty margin on the right of sliders. Allocate only
            // the space needed for "100%" and let the track take the remainder.
            this.valueLabel.set_style('width: ' + (w >= 230 ? 38 : 0) + 'px;');
            this.valueLabel.x_align = Clutter.ActorAlign.END;
            this.setSliderStyle();
            this.deviceLabel.set_style('max-width: ' + Math.max(48, Math.floor(contentWidth * 0.58)) + 'px;');
        }
        applyAccent(accent: Accent | null): void {
            this.fitKey = '';
            this.sliderAccent = accent ? '-slider-active-background-color: ' + accent.background +
                '; -slider-active-border-color: ' + accent.background + ';' : null;
            this.setSliderStyle();
        }
        cancelInput(): void {
            if (!this.slider._dragging && !this.device) return;
            this.device?.ungrab();
            if (this.slider._dragging) {
                for (const id of [this.slider._releaseId, this.slider._motionId]) if (id) this.slider.actor.disconnect(id);
            }
            this.slider._releaseId = this.slider._motionId = 0;
            this.slider._dragging = false; this.device = null; this.menu.passEvents = false;
        }
        update(value: number, image: string, deviceName: string, muted = false, valueText = percent(value), target: Native = undefined): void {
            if (target !== this.target) this.cancelInput();
            this.target = target;
            this.image.icon_name = image;
            put(this.deviceLabel, 'text', deviceName || (this.hasPicker ? _('Output devices') : ''));
            put(this.deviceLabel, 'visible', Boolean(this.deviceLabel.text));
            this.captionTooltip.set_text(this.deviceLabel.text);
            put(this.selector, 'visible', this.hasPicker);
            this.syncPickerLabel();
            put(this.mute, 'accessible_name', this.mute.can_focus ? (muted ? _('Unmute') : _('Mute')) + ': ' + this.titleText : this.titleText);
            if (this.mute.can_focus) setChecked(this.mute, muted);
            if (!this.slider._dragging && value !== this.slider.value) {
                this.changing = true; this.slider.setValue(value); this.changing = false;
            }
            if (!this.slider._dragging) put(this.valueLabel, 'text', valueText);
            if (muted !== this.muted) {
                this.muted = muted;
                this.slider.actor.change_style_pseudo_class('muted', muted);
                this.valueLabel.opacity = muted ? DISABLED_OPACITY : 255;
                this.setSliderStyle();
            }
            this.syncAccessible(this.valueLabel.text);
        }
        setTitle(value: string, accessibleName = value): void {
            this.titleText = accessibleName;
            put(this.headerTitle, 'text', value);
        }
        setPickerLabel(name = ''): void { this.pickerName = name; this.syncPickerLabel(); }
        private syncPickerLabel(): void {
            put(this.selector, 'accessible_name', this.pickerName || _('Select output device') + ': ' + this.deviceLabel.text);
        }
    }
}
