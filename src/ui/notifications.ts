// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export class NotificationCenter {
        readonly button: Native;
        readonly actor = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-center' });
        private scope = new Scope();
        private glyph = icon('cinnamon-control-center-notifications-symbolic', 16);
        private counter: Native;
        private warning = icon('dialog-warning-symbolic', 10);
        private header: Native;
        private heading: Native;
        private clearButton: Native;
        private list = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-list' });
        private empty: Native;
        private moreButton: Native;
        private rows = new Map<number, Native>();
        private active = false;
        private limit = 20;
        private width = 320;
        private renderKey = '';
        private indicatorKey = '';
        constructor(private parent: Native, private service: NotificationsService, private desktop: DesktopService,
            private theme: UIStyle, onOpen: () => void, onLayoutChanged: () => void, private enabled: () => boolean) {
            this.button = iconButton('cinnamon-control-center-notifications-symbolic', _('Notifications'), () => {
                if (this.scope.alive) onOpen();
            });
            this.button.add_style_class_name('cc-notification-button');
            const indicator = new St.BoxLayout({ style_class: 'cc-notification-indicator' });
            indicator.add_actor(this.glyph);
            this.counter = theme.label('', 'cc-notification-count'); this.counter.x_expand = false;
            indicator.add_actor(this.counter); indicator.add_actor(this.warning); this.button.set_child(indicator);
            this.actor.accessible_name = _('Notifications'); this.actor.accessible_role = Atk.Role.PANEL;
            const header = this.header = new St.BoxLayout({ style_class: 'cc-section-row', x_expand: true });
            this.heading = theme.label('', 'cc-section-heading', true); header.add_actor(this.heading);
            this.clearButton = iconButton('edit-delete-symbolic', _('Clear notifications'), () => service.clear());
            header.add_actor(this.clearButton); this.actor.add_actor(header);
            this.actor.add_actor(this.list);
            this.empty = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-empty', x_align: Clutter.ActorAlign.CENTER });
            this.empty.add_actor(icon('cinnamon-control-center-notifications-symbolic', 24));
            const emptyLabel = theme.label(_('No notifications'), 'cc-subtitle', true);
            emptyLabel.x_expand = false; emptyLabel.x_align = Clutter.ActorAlign.CENTER;
            emptyLabel.clutter_text.set_line_alignment?.(Pango.Alignment.CENTER);
            this.empty.add_actor(emptyLabel); this.actor.add_actor(this.empty);
            this.moreButton = new St.Button({ style_class: 'cc-advanced-action', can_focus: true,
                accessible_name: _('Show more notifications') });
            this.moreButton.set_child(theme.label(_('Show more notifications'), 'cc-subtitle'));
            this.moreButton.connect('clicked', () => { this.limit += 20; this.refresh(); onLayoutChanged(); });
            this.actor.add_actor(this.moreButton);
            this.scope.add(service.subscribe(() => this.refresh()));
            this.scope.add(desktop.subscribe(() => this.refresh()));
            this.actor.visible = false; this.refresh();
        }
        get available(): boolean { return this.enabled() && this.service.available; }
        get isOpen(): boolean { return this.active && this.parent.isOpen && this.available; }
        setOpen(open: boolean): void {
            this.active = open; this.actor.visible = open && this.available;
            if (open) { this.limit = 20; this.renderKey = ''; this.refresh(); }
        }
        fit(width: number): void {
            this.header.set_style('width: ' + width + 'px;');
            this.moreButton.set_style('width: ' + Math.max(80, width - horizontalInset(this.moreButton, 24)) + 'px;');
            if (this.width === width) return;
            this.width = width; this.renderKey = '';
            this.actor.set_style('width: ' + width + 'px;');
            this.refresh();
        }
        applyTheme(): void {
            this.renderKey = ''; this.indicatorKey = '';
            for (const row of this.rows.values()) row.width = -1;
            this.refresh();
        }
        private activate(id: number, action: Native = null): void {
            this.parent.close(false);
            this.scope.later(0, () => this.service.activate(id, action));
        }
        private enableAction(button: Native, enabled: boolean): void {
            const focused = !enabled && button.contains(global.stage.get_key_focus());
            // enable() hands keyboard focus to the next control; the heading (plain text) is only
            // the last resort, so focus never stays on an unavailable button.
            enable(button, enabled, this.heading);
            if (focused && button.contains(global.stage.get_key_focus())) this.heading.grab_key_focus();
        }
        refresh(): void {
            if (!this.scope.alive) return;
            const count = this.service.count, important = this.service.important;
            const indicatorKey = [this.available, count, important, this.desktop.dnd].join(':');
            if (indicatorKey !== this.indicatorKey) {
                this.indicatorKey = indicatorKey; this.button.visible = this.available;
                this.counter.text = count > 99 ? '99+' : String(count); this.counter.visible = count > 0;
                // St.Label can retain the narrower request of the previous count.
                if (this.counter.get_stage()) this.counter.get_theme_node();
                const layout = this.counter.clutter_text.get_layout().copy();
                layout.set_width(-1); layout.set_ellipsize(Pango.EllipsizeMode.NONE);
                layout.set_text(this.counter.text, -1);
                this.counter.set_style('min-width: ' + Math.ceil(layout.get_pixel_size()[0] / (global.ui_scale || 1)) + 'px;');
                this.warning.visible = important;
                this.button.accessible_name = _('Notifications') + ': ' + plural('%d notification', '%d notifications', count) +
                    (important ? ' · ' + _('Important notifications') : '') + (this.desktop.dnd ? ' · ' + _('Do not disturb') : '');
                setIcon(this.glyph, this.desktop.dnd ? 'notifications-disabled-symbolic' : 'cinnamon-control-center-notifications-symbolic');
            }
            if (!this.available) {
                this.actor.visible = false;
                for (const row of this.rows.values()) row.actor.destroy();
                this.rows.clear(); this.renderKey = ''; return;
            }
            if (!this.isOpen) return;
            const key = [this.service.revision, this.width, this.limit].join(':');
            if (key === this.renderKey) return;
            this.renderKey = key;
            const items = this.service.items, visible = items.slice(0, this.limit), ids = new Set(visible.map(item => item.id));
            this.heading.text = plural('%d notification', '%d notifications', count);
            let refocus = -1;
            for (const [id, row] of this.rows) if (!ids.has(id)) {
                if (row.actor.contains(global.stage.get_key_focus())) {
                    refocus = this.list.get_children().indexOf(row.actor);
                    this.heading.grab_key_focus();
                }
                row.actor.destroy(); this.rows.delete(id);
            }
            // Row padding: 10px left, 6px right (the Dismiss glyph sits on the 10px inner line).
            const rowWidth = Math.max(90, this.width - 16), textWidth = Math.max(60, rowWidth);
            visible.forEach((item, index) => {
                let row = this.rows.get(item.id);
                if (!row) { row = this.createRow(item.id); this.rows.set(item.id, row); this.list.add_actor(row.actor); }
                if (this.list.get_child_at_index(index) !== row.actor) this.list.set_child_at_index(row.actor, index);
                const measure = row.width !== rowWidth || row.title.text !== item.title || row.body.text !== item.body ||
                    row.warning.visible !== (item.urgency >= imports.ui.messageTray.Urgency.HIGH);
                row.source.text = item.source; row.title.text = item.title; row.body.text = item.body;
                row.body.visible = Boolean(item.body); row.time.text = item.time; row.time.visible = Boolean(item.time);
                const clockWidth = row.time.get_preferred_width(-1)[1] / (global.ui_scale || 1);
                row.metadata.vertical = clockWidth + 70 > textWidth;
                row.source.set_style('max-width: ' + Math.max(20, textWidth - (row.metadata.vertical ? 20 : clockWidth + 26)) + 'px;');
                row.main.accessible_name = item.source + ': ' + item.title + (item.body ? '. ' + item.body : '');
                row.dismiss.accessible_name = _('Dismiss') + ': ' + item.title;
                row.open.accessible_name = _('Open notification') + ': ' + item.title;
                this.enableAction(row.open, !item.pending && item.activatable); this.enableAction(row.dismiss, !item.pending);
                row.open.visible = item.activatable;
                row.warning.visible = item.urgency >= imports.ui.messageTray.Urgency.HIGH;
                if (item.gicon) row.icon.gicon = item.gicon;
                else row.icon.icon_name = item.iconName;
                if (measure) {
                    row.width = rowWidth; row.actor.set_style('width: ' + rowWidth + 'px;');
                    for (const [actor, lines] of [[row.title, 2], [row.body, 4]] as Array<[Native, number]>) {
                        const layout = actor.clutter_text.get_layout().copy(), scale = global.ui_scale || 1;
                        layout.set_ellipsize(Pango.EllipsizeMode.NONE);
                        layout.set_width(-1); layout.set_text('Ag', -1); const line = layout.get_pixel_size()[1];
                        const width = actor === row.title ? Math.max(40, textWidth - (item.urgency >= imports.ui.messageTray.Urgency.HIGH ? 48 : 30)) : textWidth;
                        layout.set_width(Math.floor(width * scale * Pango.SCALE)); layout.set_text(actor.text, -1);
                        const height = Math.ceil(Math.min(line * lines, Math.max(line, layout.get_pixel_size()[1])) / scale);
                        actor.set_style('width: ' + width + 'px; height: ' + height + 'px;');
                    }
                }
                const same = row.buttons.length === item.actions.length && row.buttons.every((button: Native, i: number) => button === item.actions[i].button);
                if (!same) {
                    if (row.actions.contains(global.stage.get_key_focus())) this.heading.grab_key_focus();
                    row.actions.destroy_all_children(); row.buttons = item.actions.map(action => action.button);
                    for (const action of item.actions) {
                        const button = new St.Button({ style_class: 'cc-notification-action', can_focus: true, track_hover: true });
                        button.set_x_align(Clutter.ActorAlign.START);
                        button.connect('clicked', () => this.activate(item.id, action.button)); row.actions.add_actor(button);
                    }
                }
                row.actions.visible = item.actions.length > 0;
                row.actions.get_children().forEach((button: Native, i: number) => {
                    const action = item.actions[i], glyph = action.iconName || 'go-next-symbolic';
                    button.accessible_name = action.title || _('Notification action');
                    button.set_style('max-width: ' + textWidth + 'px;');
                    if (action.title ? button.get_child()?.text !== action.title : button.get_child()?.icon_name !== glyph)
                        button.set_child(action.title ? this.theme.label(action.title) : icon(glyph, 16));
                    this.enableAction(button, !item.pending && action.enabled);
                });
            });
            this.enableAction(this.moreButton, count > this.limit);
            this.empty.visible = count === 0; this.list.visible = count > 0; this.moreButton.visible = count > this.limit;
            this.enableAction(this.clearButton, items.some(item => !item.pending));
            // A dismissed row hands focus to the row that took its place (or the new last one), so
            // repeated Dismiss presses clear the list; an emptied list passes focus on.
            if (refocus >= 0 && global.stage.get_key_focus() === this.heading) {
                const next = visible.length ? this.rows.get(visible[Math.min(refocus, visible.length - 1)].id) : null;
                if (next?.dismiss.can_focus) next.dismiss.grab_key_focus();
                else passFocusOn(this.heading);
            }
        }
        private createRow(id: number): Native {
            const actor = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-row' });
            const main = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-text', reactive: false,
                accessible_role: Atk.Role.NOTIFICATION });
            const header = new St.BoxLayout({ style_class: 'cc-notification-header' });
            const title = this.theme.label('', 'cc-list-name'), body = this.theme.label('', 'cc-subtitle cc-notification-body', true);
            header.add_actor(title);
            const warning = icon('dialog-warning-symbolic', 12); header.add_actor(warning);
            warning.y_align = Clutter.ActorAlign.START; warning.set_style('margin-top: 4px;');
            const dismiss = iconButton('window-close-symbolic', _('Dismiss'), () => this.service.dismiss(id)); header.add_actor(dismiss);
            dismiss.set_y_align(Clutter.ActorAlign.START);
            for (const label of [title, body]) {
                label.clutter_text.line_wrap = true; label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            }
            main.add_actor(header); main.add_actor(body);
            actor.add_actor(main);
            const open = new St.Button({ style_class: 'cc-notification-action', can_focus: true, track_hover: true,
                accessible_name: _('Open notification') });
            open.set_child(this.theme.label(_('Open'))); open.connect('clicked', () => this.activate(id));
            open.set_x_align(Clutter.ActorAlign.START); actor.add_actor(open);
            const actions = new St.BoxLayout({ vertical: true, style_class: 'cc-notification-actions' }); actor.add_actor(actions);
            const footer = new St.BoxLayout({ style_class: 'cc-notification-metadata' });
            const origin = new St.BoxLayout({ style_class: 'cc-notification-header', x_expand: true });
            const image = icon('dialog-information-symbolic', 14); origin.add_actor(image);
            const source = this.theme.label('', 'cc-meta-text', true); origin.add_actor(source); footer.add_actor(origin);
            const time = this.theme.label('', 'cc-meta-text', true);
            time.x_expand = false; time.x_align = Clutter.ActorAlign.END;
            time.set_style('text-align: right;'); footer.add_actor(time);
            actor.add_actor(footer);
            return { actor, source, time, title, body, icon: image, warning, dismiss, main, open, actions, metadata: footer, buttons: [], width: -1 };
        }
        destroy(): void { this.scope.destroy(); this.actor.destroy(); this.rows.clear(); }
    }
}
