// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    // Refresh buttons, home tiles and toggle rows.
    export class RefreshButton {
        readonly actor: Native;
        private glyph = icon('view-refresh-symbolic', 16);
        private timeline = new Clutter.Timeline({ duration: 900, repeat_count: -1 });
        private scope = new Scope();
        private settings = St.Settings.get();
        private tooltip: Native;
        private phase: RefreshStatus['phase'] = 'idle';
        private resetId = 0;
        private targetIcon = '';
        constructor(private title: string, private status: RefreshStatus, action: () => void) {
            this.actor = new St.Button({ style_class: 'cc-icon-button cc-refresh-action', can_focus: true,
                track_hover: true, accessible_role: Atk.Role.PUSH_BUTTON });
            // St.Bin's x_align property uses St.Align, unlike the actor setter.
            this.actor.set_x_align(Clutter.ActorAlign.END);
            this.glyph.set_pivot_point(0.5, 0.5);
            this.actor.set_child(this.glyph);
            this.tooltip = new BatteryTooltip(this.actor, title);
            this.actor.connect('clicked', () => { action(); this.update(); });
            this.scope.connect(this.timeline, 'new-frame', () => {
                this.glyph.rotation_angle_z = this.timeline.get_elapsed_time() * 360 / 900;
            });
            this.scope.connect(this.actor, 'notify::mapped', () => this.update());
            this.scope.connect(this.settings, 'notify::animations-enabled', () => this.update());
            this.actor.connect('destroy', () => {
                this.glyph.remove_all_transitions();
                this.timeline.stop(); this.scope.destroy(); this.tooltip.destroy();
            });
            this.update();
        }
        update(): void {
            if (this.phase !== this.status.phase) {
                this.scope.cancel(this.resetId);
                this.phase = this.status.phase;
                this.resetId = this.phase === 'done' ? this.scope.later(1200, () => {
                    this.resetId = 0; this.update();
                }) : 0;
            }
            const phase = this.phase === 'done' && !this.resetId ? 'idle' : this.phase;
            const message = phase === 'running' ? _('Updating...') : phase === 'done' ?
                (this.status.message || _('Updated')) : phase === 'error' ? _('Refresh failed') : _('Refresh');
            this.changeIcon(phase === 'done' ? 'object-select-symbolic' : phase === 'error' ?
                'dialog-warning-symbolic' : 'view-refresh-symbolic');
            put(this.actor, 'accessible_name', this.title + ': ' + message);
            this.tooltip.set_text(this.title + (this.status.message ? '\n' + this.status.message : ''));
            this.actor.change_style_pseudo_class('busy', phase === 'running');
            if (phase === 'running') this.actor.add_accessible_state(Atk.StateType.BUSY);
            else this.actor.remove_accessible_state(Atk.StateType.BUSY);
            this.syncAnimation();
        }
        private changeIcon(name: string): void {
            const animate = this.actor.mapped && this.settings.animations_enabled;
            if (name === this.targetIcon && (animate ||
                (this.glyph.icon_name === name && this.glyph.opacity === 255 &&
                 this.glyph.rotation_angle_z === 0 && !this.timeline.is_playing()))) return;
            this.targetIcon = name;
            this.glyph.remove_all_transitions();
            // Swap while invisible so the old arrow never snaps upright on screen.
            const replace = (): void => {
                this.glyph.icon_name = this.targetIcon;
                this.glyph.rotation_angle_z = 0;
                this.syncAnimation();
            };
            if (!animate) { replace(); this.glyph.opacity = 255; return; }
            this.glyph.ease({ opacity: 0, duration: 100, mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onComplete: () => {
                    if (!this.scope.alive) return;
                    replace();
                    this.glyph.ease({ opacity: 255, duration: 150, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                        onComplete: () => { if (!this.scope.alive) return; } });
                } });
        }
        private syncAnimation(): void {
            if (this.status.phase === 'running' && this.glyph.icon_name === 'view-refresh-symbolic' &&
                this.actor.mapped && this.settings.animations_enabled) {
                if (!this.timeline.is_playing()) this.timeline.start();
            } else {
                this.timeline.stop();
                if (!this.actor.mapped || !this.settings.animations_enabled) this.glyph.rotation_angle_z = 0;
            }
        }
    }
    /** Quick actions and chevrons share a card surface but keep separate targets. */
    export class Tile {
        readonly actor: Native;
        readonly main: Native;
        readonly arrow: Native;
        private badge: Native;
        private image: Native;
        private title: Native;
        private subtitle: Native;
        private content: Native;
        private left: Native;
        private indicator: Native = null;
        private tall = false;
        private dense = false;
        private shellWidth = 0;
        private shellHeight = 60;
        private contentHeight = 60;
        private fitKey = '';
        private tint = '';
        private currentIcon = '';
        readonly pulse: Pulse;
        busy = false;
        constructor(action: (button: Native) => void, details: ((button: Native) => void) | null, private asToggle = false, showNavigation = true,
            private theme = new UIStyle()) {
            this.actor = new St.BoxLayout({ style_class: 'cc-tile-shell', reactive: false, x_expand: true,
                x_align: Clutter.ActorAlign.FILL });
            this.main = new St.Button({ style_class: 'cc-tile', can_focus: true, track_hover: true, x_expand: true, x_fill: true,
                y_expand: true, y_fill: true, accessible_role: asToggle ? Atk.Role.TOGGLE_BUTTON : Atk.Role.PUSH_BUTTON });
            const outer = new St.BoxLayout({ style_class: 'cc-tile-body', x_expand: true });
            this.left = new St.BoxLayout({ style_class: 'cc-tile-body', vertical: false, x_expand: true });
            // Icon slot: a bare glyph by default (accent-colored or, as 'mono', theme-colored when ON);
            // optionally a round, accent-filled badge (tile-icon-style 'circle').
            this.badge = new St.BoxLayout({ style_class: 'cc-tile-badge', y_align: Clutter.ActorAlign.CENTER,
                x_align: Clutter.ActorAlign.START });
            this.image = icon('preferences-system-symbolic', 16);
            this.image.x_expand = true; this.image.y_expand = true;
            this.image.x_align = Clutter.ActorAlign.CENTER;
            this.badge.add_actor(this.image);
            this.pulse = new Pulse(this.image);
            this.content = new St.BoxLayout({ vertical: true, style_class: 'cc-tile-content', x_expand: true,
                y_align: Clutter.ActorAlign.CENTER });
            // Fill the column (text still starts at the left): an allocation taken from Muffin's
            // natural width can keep an earlier ellipsized width and cut the text with room to spare.
            this.title = this.theme.label('', 'cc-tile-title'); this.title.x_align = Clutter.ActorAlign.FILL;
            this.subtitle = this.theme.label('', 'cc-tile-subtitle', true); this.subtitle.x_align = Clutter.ActorAlign.FILL;
            this.content.add_actor(this.title);
            this.content.add_actor(this.subtitle);
            this.left.add_actor(this.badge);
            this.left.add_actor(this.content);
            outer.add_actor(this.left);
            if (!details && !asToggle && showNavigation) {
                this.indicator = icon('go-next-symbolic', 13);
                this.indicator.add_style_class_name('cc-navigate-icon');
                this.indicator.opacity = DIM_OPACITY;
                outer.add_actor(this.indicator);
            }
            this.main.set_child(outer); this.main.connect('clicked', action);
            this.actor.add_actor(this.main);
            if (asToggle) buttonTooltip(this.main);
            this.arrow = details ? new St.Button({ style_class: 'cc-tile-arrow', can_focus: true, track_hover: true,
                y_expand: true, y_fill: true, y_align: Clutter.ActorAlign.FILL,
                accessible_role: Atk.Role.PUSH_BUTTON }) : null;
            if (details) {
                this.main.add_style_class_name('cc-tile-split');
                const chevron = icon('go-next-symbolic', 13); chevron.opacity = DIM_OPACITY;
                this.arrow.set_child(chevron);
                this.arrow.connect('clicked', details);
                this.actor.add_actor(this.arrow);
                buttonTooltip(this.arrow);
            }
        }
        /** Both density modes retain the horizontal alpha.9 icon/text alignment. */
        setLayout(tall: boolean): void {
            if (tall === this.tall) return;
            this.tall = tall;
            for (const [actor, cls] of [[this.actor, 'cc-tile-tall'], [this.main, 'cc-tile-main-tall']]) {
                if (tall) actor.add_style_class_name(cls); else actor.remove_style_class_name(cls);
            }
        }
        get minimumHeight(): number { return this.shellHeight; }
        get naturalHeight(): number { return this.contentHeight; }
        matchHeight(height: number): void {
            const next = Math.max(this.contentHeight, height);
            if (next === this.shellHeight) return;
            this.shellHeight = next; this.applyShell();
        }
        private applyShell(): void {
            if (this.shellWidth > 0)
                this.actor.set_style('width: ' + this.shellWidth + 'px; min-height: ' + this.shellHeight + 'px;' + (this.tint ? ' ' + this.tint.trim() : ''));
        }
        /** dense: short screens trade some vertical padding before the popup scrolls (tall stays tall). */
        /** What decides the text height at a given width: the title and whether there is a second line. */
        get textKey(): string { return this.title.text + '\0' + this.subtitle.visible; }
        fit(width: number, tall = false, dense = false): void {
            const w = Math.max(96, Math.floor(width)), narrow = w < 170;
            dense = dense && !tall;
            this.dense = dense;
            this.setLayout(tall);
            if (narrow) this.actor.add_style_class_name('cc-tile-narrow');
            else this.actor.remove_style_class_name('cc-tile-narrow');
            if (dense) this.actor.add_style_class_name('cc-tile-dense');
            else this.actor.remove_style_class_name('cc-tile-dense');
            const staged = Boolean(this.actor.get_stage());
            const key = JSON.stringify([w, tall, dense, this.title.text, this.subtitle.text, global.ui_scale, staged,
                // The system text size changes the font resolution, not the font name.
                Clutter.get_default_backend?.()?.get_resolution?.(),
                ...[this.title, this.subtitle].map(text => staged ? text.get_theme_node().get_font?.()?.to_string() : '')]);
            if (key === this.fitKey) return;
            this.fitKey = key;
            this.shellWidth = w;
            // Narrow CSS keeps the icon, label and chevron within the cell.
            const reserved = narrow ? 24 + 4 + 10 + (this.arrow ? 26 : this.indicator ? 21 : 0)
                : this.arrow ? 86 : 80;
            const labelWidth = Math.max(24, w - reserved);
            const scale = global.ui_scale || 1, layout = this.title.clutter_text.get_layout().copy();
            layout.set_width(-1); layout.set_ellipsize(Pango.EllipsizeMode.NONE); layout.set_text('Ag', -1);
            const lineHeight = layout.get_pixel_size()[1];
            let titleHeight = Math.ceil(lineHeight / scale);
            layout.set_text(this.title.text, -1);
            // Larger system text or a long name: a second line rather than a cut title.
            const wrap = narrow || layout.get_pixel_size()[0] > labelWidth * scale;
            this.title.clutter_text.line_wrap = wrap;
            this.title.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            if (wrap) {
                layout.set_width(Math.floor(labelWidth * scale * Pango.SCALE));
                titleHeight = Math.ceil(Math.max(lineHeight, Math.min(lineHeight * 2, layout.get_pixel_size()[1])) / scale);
            }
            this.title.set_style('max-width: ' + labelWidth + 'px;' + (wrap ? ' height: ' + titleHeight + 'px;' : ''));
            this.subtitle.set_style('max-width: ' + labelWidth + 'px;');
            put(this.subtitle, 'visible', Boolean(this.subtitle.text));
            const subtitle = this.subtitle.clutter_text.get_layout().copy();
            subtitle.set_width(-1); subtitle.set_text(this.subtitle.text, -1);
            const subtitleHeight = this.subtitle.visible ? Math.ceil(subtitle.get_pixel_size()[1] / scale) + 3 : 0;
            // The scroll viewport may shrink a row unless its content is also its minimum.
            this.contentHeight = Math.max(tall ? 88 : dense ? 52 : 60, titleHeight + subtitleHeight + (tall && !wrap ? 28 : dense ? 12 : 16));
            if (staged) this.contentHeight = Math.max(this.contentHeight,
                Math.ceil(this.main.get_preferred_height(-1)[1] / scale));
            this.shellHeight = this.contentHeight;
            this.applyShell();
        }
        update(state: TileState): void {
            if (state.icon !== this.currentIcon) {
                const first = !this.currentIcon;
                this.currentIcon = state.icon;
                if (state.icon.startsWith('/')) this.image.gicon = Gio.FileIcon.new(Gio.File.new_for_path(state.icon));
                else this.image.icon_name = state.icon;
                if (!first && !this.busy) fadeIn(this.image);
            }
            this.busy = Boolean(state.busy);
            this.pulse.set(this.busy);
            const textChanged = this.title.text !== state.title || this.subtitle.text !== state.subtitle;
            if (this.title.text !== state.title) put(this.title, 'text', state.title);
            if (this.subtitle.text !== state.subtitle) put(this.subtitle, 'text', state.subtitle);
            if (this.shellWidth && textChanged) this.fit(this.shellWidth, this.tall, this.dense);
            this.actor.change_style_pseudo_class('active', state.active);
            this.actor.change_style_pseudo_class('inactive', !state.active);
            this.tint = this.theme.activeTint(state.active); this.applyShell();
            const plain = this.theme.plainTileIcons;
            // 22 is a standard icon size that themes draw natively; Papirus's 24 px asset has more
            // padding and draws a smaller glyph (14 px) than its 22 px one (16 px).
            this.image.icon_size = plain ? 22 : 16;
            this.theme.paintTileIcon(this.badge, this.image, state.active);
            const checked = state.checked ?? state.active;
            put(this.main, 'accessible_name', this.asToggle ? state.actionDescription ||
                state.title + ': ' + (checked ? _('Turn off') : _('Turn on')) :
                this.indicator ? _('Open') + ' ' + state.title : state.title + ': ' + state.subtitle);
            describe(this.main, state.subtitle);
            if (this.asToggle) setChecked(this.main, checked);
            if (this.arrow) put(this.arrow, 'accessible_name', state.title + ' - ' + _('More options'));
            enable(this.main, state.enabled);
        }
    }

    /** A non-clickable row with the actual Cinnamon-themed switch as the hit target. */
    export class ToggleRow {
        readonly actor: Native;
        readonly button: Native;
        readonly title: Native;
        readonly detail: Native;
        readonly image: Native;
        readonly switchControl: Native;
        private textColumn: Native;
        constructor(onToggle: () => void, private theme = new UIStyle()) {
            this.actor = new St.BoxLayout({ style_class: 'cc-toggle-row', reactive: false, x_expand: true });
            this.image = icon('preferences-system-symbolic', 16);
            this.image.add_style_class_name('cc-list-icon');
            this.actor.add_actor(this.image);
            this.textColumn = new St.BoxLayout({ vertical: true, style_class: 'cc-list-text', x_expand: true });
            this.title = this.theme.label('', 'cc-list-name');
            this.detail = this.theme.label('', 'cc-meta-text', true);
            this.textColumn.add_actor(this.title); this.textColumn.add_actor(this.detail);
            this.actor.add_actor(this.textColumn);
            // A real PopupMenu.Switch automatically draws its ON/OFF appearance
            // using the selected Cinnamon theme (including Mint-Y variations).
            this.switchControl = new PopupMenu.Switch(false);
            this.switchControl.actor.add_style_class_name('toggle-switch-intl');
            this.switchControl.actor.remove_style_class_name('toggle-switch-us');
            this.switchControl.actor.accessible_role = Atk.Role.REDUNDANT_OBJECT;
            this.button = new St.Button({ style_class: 'cc-toggle-hit', can_focus: true,
                accessible_role: Atk.Role.CHECK_BOX });
            this.button.set_child(this.switchControl.actor);
            this.button.connect('clicked', onToggle);
            this.actor.add_actor(this.button);
        }
        fit(width: number): void {
            const w = Math.max(154, Math.floor(width));
            const contentWidth = Math.max(80, w - horizontalInset(this.actor, 20));
            this.actor.set_style('width: ' + contentWidth + 'px;');
            // The theme may change the native switch dimensions. Leave a generous
            // fixed budget and ellipsize the descriptive text, never the switch.
            put(this.image, 'visible', w >= 220);
            this.textColumn.set_style('width: ' + Math.max(35, contentWidth - (this.image.visible ? 116 : 76)) + 'px;');
        }
        update(title: string, detail: string, iconName: string, active: boolean, enabled = true): void {
            put(this.title, 'text', title);
            put(this.detail, 'text', detail);
            this.image.icon_name = iconName;
            this.switchControl.setToggleState(active);
            setChecked(this.button, active);
            this.actor.change_style_pseudo_class('active', active);
            this.theme.paintListIcon(this.image, active);
            this.actor.change_style_pseudo_class('insensitive', !enabled);
            put(this.button, 'accessible_name', title + ': ' + (active ? _('Turn off') : _('Turn on')));
            describe(this.button, detail);
            enable(this.button, enabled);
        }
    }
}
