// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    // Selectable rows, list items and keyed lists.
    export interface ListEntry {
        key: string; name: string; detail: string; icon: string; active?: boolean;
        enabled?: boolean; actionLabel?: string; actionIcon?: string; status?: string; action?: () => void;
        /** Optional passive indicator for an unselected row (e.g. locked Wi-Fi). */
        trailingIcon?: string;
        /** Longer description for assistive technologies (defaults to the visible detail). */
        accessibleDetail?: string;
        /** Selection/connection is performed by the whole row, without a second
         *  trailing button. Keep destructive operations on explicit buttons. */
        rowAction?: boolean;
        wrapDetail?: boolean;
        /** Connecting or otherwise in progress: the row icon pulses. */
        connecting?: boolean;
    }
    /** A single keyboard-focusable click target for selecting a sound device,
     *  connecting to Wi-Fi, or activating a saved VPN. Never nests buttons.
     *  The check mark conveys selected state; titles remain regular text. */
    export class SelectableRow {
        readonly actor: Native;
        private image: Native;
        private textColumn: Native;
        private name: Native;
        private detail: Native;
        private stateIcon: Native;
        private action: () => void = () => {};
        private available = true;
        private width = 305;
        private tint = '';
        readonly pulse: Pulse;
        constructor(private theme = new UIStyle()) {
            this.actor = new St.Button({ style_class: 'cc-selectable-row', can_focus: true, x_fill: true,
                accessible_role: Atk.Role.PUSH_BUTTON });
            const body = new St.BoxLayout({ style_class: 'cc-selectable-body', x_expand: true });
            this.image = icon('audio-speakers-symbolic', 16);
            this.image.add_style_class_name('cc-list-icon');
            this.pulse = new Pulse(this.image);
            body.add_actor(this.image);
            this.textColumn = new St.BoxLayout({ vertical: true, style_class: 'cc-list-text', x_expand: true,
                y_align: Clutter.ActorAlign.CENTER });
            this.name = this.theme.label('', 'cc-list-name');
            this.detail = this.theme.label('', 'cc-meta-text', true);
            this.textColumn.add_actor(this.name); this.textColumn.add_actor(this.detail);
            body.add_actor(this.textColumn);
            this.stateIcon = icon('object-select-symbolic', 15);
            this.stateIcon.opacity = DIM_OPACITY;
            body.add_actor(this.stateIcon);
            this.actor.set_child(body);
            this.actor.connect('clicked', () => { if (this.available) this.action(); });
        }
        fit(width: number): void {
            this.width = Math.max(154, Math.floor(width));
            const contentWidth = Math.max(80, this.width - horizontalInset(this.actor, 20));
            this.actor.set_style('width: ' + contentWidth + 'px; ' + this.tint);
            put(this.image, 'visible', this.width >= 218);
            // The right-hand icon is small and fixed; the name has all remaining
            // width, rather than competing with a redundant 100px Select button.
            const textWidth = Math.max(50, contentWidth - (this.image.visible ? 66 : 26));
            this.textColumn.set_style('width: ' + textWidth + 'px;');
            if (this.detail.clutter_text.line_wrap) {
                const scale = global.ui_scale || 1, layout = this.detail.clutter_text.get_layout().copy();
                layout.set_text(this.detail.text, -1); layout.set_width(textWidth * scale * Pango.SCALE);
                // St.BoxLayout otherwise allocates one line even when the detail wraps below it.
                this.detail.set_style('height: ' + Math.ceil(layout.get_pixel_size()[1] / scale) + 'px;');
            } else this.detail.set_style(null);
        }
        update(entry: ListEntry): void {
            this.image.icon_name = entry.icon;
            this.pulse.set(Boolean(entry.connecting) && !entry.active);
            put(this.name, 'text', entry.name);
            put(this.detail, 'text', entry.detail);
            put(this.detail, 'visible', Boolean(entry.detail));
            this.detail.clutter_text.line_wrap = Boolean(entry.wrapDetail);
            this.detail.clutter_text.single_line_mode = !entry.wrapDetail;
            this.detail.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            this.detail.clutter_text.ellipsize = entry.wrapDetail ? Pango.EllipsizeMode.NONE : Pango.EllipsizeMode.END;
            this.available = entry.enabled !== false;
            this.action = entry.action || (() => {});
            this.tint = this.theme.activeTint(Boolean(entry.active));
            this.actor.change_style_pseudo_class('active', Boolean(entry.active));
            // An unselected audio output must NOT get a check-shaped
            // object-select icon. A secured Wi-Fi network uses a padlock instead
            // of a +; an open/inactive row has an empty, fixed-width end slot.
            this.stateIcon.icon_name = entry.active ? 'object-select-symbolic' :
                (entry.trailingIcon || 'system-lock-screen-symbolic');
            put(this.stateIcon, 'opacity', entry.active ? 255 : entry.trailingIcon ? DIM_OPACITY : 0);
            this.theme.paintListIcon(this.image, Boolean(entry.active));
            put(this.actor, 'accessible_name', entry.name + ': ' +
                (entry.actionLabel || (entry.active ? _('Selected') : _('Select'))));
            describe(this.actor, entry.accessibleDetail || entry.detail);
            // A selected sound output is passive but must NOT look unavailable:
            // its active tint and check remain prominent, not greyed out.
            // (Not focusable: it is not a button. enable() hands keyboard focus on if it just got selected.)
            enable(this.actor, this.available, null, !this.available && !entry.active);
            if (entry.active) this.actor.add_accessible_state(Atk.StateType.SELECTED);
            else this.actor.remove_accessible_state(Atk.StateType.SELECTED);
            this.fit(this.width);
        }
    }
    /** Information is never a click target. The right-side action is a real button. */
    export class ListItem {
        readonly actor: Native;
        readonly actionButton: Native;
        readonly textColumn: Native;
        readonly actionIcon: Native;
        readonly statusText: Native;
        private name: Native;
        private detail: Native;
        private image: Native;
        private action: () => void = () => {};
        private width = 305;
        private actionName = '';
        private statusName = '';
        private accessibleName = '';
        private iconShown = false;
        private available = true;
        private rowTint = '';
        readonly pulse: Pulse;
        constructor(private theme = new UIStyle()) {
            this.actor = new St.BoxLayout({ style_class: 'cc-list-item', reactive: false, x_expand: true });
            this.image = icon('preferences-system-symbolic', 16);
            this.image.add_style_class_name('cc-list-icon'); this.actor.add_actor(this.image);
            this.pulse = new Pulse(this.image);
            this.textColumn = new St.BoxLayout({ vertical: true, style_class: 'cc-list-text', x_expand: true });
            this.name = this.theme.label('', 'cc-list-name'); this.detail = this.theme.label('', 'cc-meta-text', true);
            this.textColumn.add_actor(this.name); this.textColumn.add_actor(this.detail);
            this.actor.add_actor(this.textColumn);
            // The button's own text (St.Button.label) is the path every Cinnamon dialog uses.
            // A nested, custom St.Label rendered blank on most rows in a real session.
            this.actionButton = new St.Button({ style_class: 'cc-row-action', can_focus: true,
                accessible_role: Atk.Role.PUSH_BUTTON });
            buttonTooltip(this.actionButton);
            this.actionIcon = icon('go-next-symbolic', 13);
            this.actionButton.connect('clicked', () => { if (this.available) this.action(); });
            this.actor.add_actor(this.actionButton);
            this.statusText = this.theme.label('', 'cc-status-pill', true); this.statusText.x_expand = false;
            this.actor.add_actor(this.statusText);
        }
        fit(width: number): void {
            const w = Math.max(154, Math.floor(width));
            this.width = w;
            const contentWidth = Math.max(80, w - horizontalInset(this.actor, 20));
            this.actor.set_style('width: ' + contentWidth + 'px;' + (this.rowTint ? ' ' + this.rowTint.trim() : ''));
            const hasButton = Boolean(this.actionName);
            const compact = w < 275;
            put(this.image, 'visible', w >= 218);
            // Without a button beside it the status may take the room the button would have used
            // ("Adaptador desligado" was cut at 95px on a row with nothing else on the right).
            const statusBudget = this.statusName ? (hasButton ? Math.min(95, Math.floor(w * 0.26)) : Math.min(150, Math.floor(w * 0.38))) : 0;
            const actionBudget = hasButton ? (compact ? 34 : Math.min(111, Math.floor(w * (statusBudget ? 0.26 : 0.34)))) : 0;
            const actionInset = hasButton ? horizontalInset(this.actionButton, 20) : 0;
            this.actionButton.set_style('width: ' + (hasButton ? Math.max(12, actionBudget - actionInset) : 0) + 'px; ' + (this.available ? this.theme.textCss : ''));
            this.statusText.set_style('max-width: ' + statusBudget + 'px;');
            this.showAction(hasButton && !compact);
            const textWidth = Math.max(46, contentWidth - (this.image.visible ? 40 : 0) - (hasButton ? actionBudget + 10 : 0) - (statusBudget ? statusBudget + 10 : 0));
            this.textColumn.set_style('width: ' + textWidth + 'px;');
            if (this.detail.clutter_text.line_wrap) {
                const scale = global.ui_scale || 1, layout = this.detail.clutter_text.get_layout().copy();
                layout.set_text(this.detail.text, -1); layout.set_width(textWidth * scale * Pango.SCALE);
                // St.BoxLayout otherwise allocates one line even when the detail wraps below it.
                this.detail.set_style('height: ' + Math.ceil(layout.get_pixel_size()[1] / scale) + 'px;');
            } else this.detail.set_style(null);
        }
        private showAction(asText: boolean): void {
            if (!this.actionName) return;
            if (asText) {
                // Re-assigning also re-applies the style to the text, which fixes rows whose
                // text was created before the popup was first styled.
                this.actionButton.label = this.actionName; this.iconShown = false;
            } else if (!this.iconShown) {
                this.actionButton.set_child(this.actionIcon); this.iconShown = true;
            }
            // St.Button.label overwrites the accessible name with its text.
            put(this.actionButton, 'accessible_name', this.accessibleName);
        }
        update(entry: ListEntry): void {
            put(this.name, 'text', entry.name);
            put(this.detail, 'text', entry.detail);
            put(this.detail, 'visible', Boolean(entry.detail));
            this.image.icon_name = entry.icon;
            this.pulse.set(Boolean(entry.connecting) && !entry.active);
            this.detail.clutter_text.line_wrap = Boolean(entry.wrapDetail);
            this.detail.clutter_text.single_line_mode = !entry.wrapDetail;
            this.detail.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            this.detail.clutter_text.ellipsize = entry.wrapDetail ? Pango.EllipsizeMode.NONE : Pango.EllipsizeMode.END;
            this.actionName = entry.actionLabel || '';
            this.statusName = entry.status || '';
            this.actionIcon.icon_name = entry.actionIcon || 'go-next-symbolic';
            put(this.statusText, 'text', this.statusName);
            put(this.actionButton, 'visible', Boolean(this.actionName));
            put(this.statusText, 'visible', Boolean(this.statusName));
            this.available = entry.enabled !== false;
            this.actor.change_style_pseudo_class('active', Boolean(entry.active));
            this.rowTint = this.theme.activeTint(Boolean(entry.active));
            this.theme.paintListIcon(this.image, Boolean(entry.active));
            this.actor.change_style_pseudo_class('insensitive', !this.available && Boolean(this.actionName));
            this.action = entry.action || (() => {});
            this.accessibleName = entry.name + ' - ' + this.actionName;
            describe(this.actionButton, [entry.detail, entry.status].filter(Boolean).join(' · '));
            // A disconnected, blocked or unavailable device cannot activate an
            // operation. It is still described by its noninteractive text.
            enable(this.actionButton, this.available && Boolean(this.actionName));
            this.fit(this.width);
        }
    }
    /** Preserve actors and keyboard focus during asynchronous service updates. */
    export class KeyedList {
        readonly actor = new St.BoxLayout({ vertical: true, style_class: 'cc-list' });
        private items = new Map<string, ListItem | SelectableRow>();
        private parkedKey: string | null = null;
        private width = 305;
        /** Keys in the order shown. Rows keep their place until resetOrder(), so a row never
         *  moves under the pointer because a signal or state changed; new rows go last. */
        private order: string[] = [];
        /** Rows shown so far. St styles every row of a page when it appears, so a long list starts with one screen. */
        private limit = Infinity;
        private entries: ListEntry[] = [];
        constructor(private theme = new UIStyle()) {}
        /** Shows only the first rows again; grow() brings the others. */
        startWith(rows: number): void {
            this.limit = rows;
            this.entries.slice(rows).forEach(entry => { const item = this.items.get(entry.key); if (item) put(item.actor, 'visible', false); });
        }
        exceeds(rows: number): boolean { return rows > this.limit; }
        get incomplete(): boolean { return this.exceeds(this.entries.length); }
        grow(rows: number): void {
            const from = this.limit; this.limit += rows;
            this.entries.slice(from, this.limit).forEach((entry, index) => this.place(entry, from + index));
        }
        resize(width: number): void {
            this.width = Math.max(154, Math.floor(width));
            this.actor.set_style('width: ' + this.width + 'px;');
            for (const item of this.items.values()) item.fit(this.width);
        }
        resetOrder(): void { this.order = []; }
        update(entries: ListEntry[]): void {
            if (!entries.length && !this.items.size) { this.entries = entries; return; }
            if (this.order.length) {
                const rank = new Map(this.order.map((key, index) => [key, index] as [string, number]));
                const shown = this.order.length;
                entries = entries.map((entry, index) => ({ entry, rank: rank.get(entry.key) ?? shown + index }))
                    .sort((a, b) => a.rank - b.rank).map(item => item.entry);
            }
            // Rows that join a list already on screen fade in; the first rows arrive with their page.
            const known = this.order.length ? new Set(this.order) : null;
            this.order = entries.map(entry => entry.key); this.entries = entries;
            const focus = global.stage.get_key_focus();
            const focused = [...this.items].find(([_key, item]) => focus && item.actor.contains(focus));
            if (focused) {
                const entry = entries.find(value => value.key === focused[0]);
                if (!entry || entry.enabled === false ||
                    ((focused[1] instanceof SelectableRow) !== Boolean(entry.rowAction)) ||
                    (focused[1] instanceof ListItem && !entry.actionLabel)) {
                    this.actor.grab_key_focus(); this.parkedKey = focused[0];
                }
            }
            const present = new Set(entries.map(e => e.key));
            for (const [key, item] of this.items) {
                if (!present.has(key)) { item.actor.destroy(); this.items.delete(key); }
            }
            entries.forEach((entry, index) => {
                if (index < this.limit) this.place(entry, index, Boolean(known) && !known!.has(entry.key));
                else { const item = this.items.get(entry.key); if (item) put(item.actor, 'visible', false); }
            });
            this.restoreParkedFocus(entries.slice(0, this.limit));
        }
        private place(entry: ListEntry, index: number, fade = false): void {
            let item = this.items.get(entry.key);
            // A row may change between informational and interactive forms
            // after a service update; replace it without retaining stale clicks.
            if (item && ((item instanceof SelectableRow) !== Boolean(entry.rowAction))) {
                item.actor.destroy(); this.items.delete(entry.key); item = undefined; fade = true;
            }
            const created = !item;
            if (!item) {
                item = entry.rowAction ? new SelectableRow(this.theme) : new ListItem(this.theme);
                this.items.set(entry.key, item);
            }
            item.update(entry);
            put(item.actor, 'visible', true);
            if (item.actor.get_parent() !== this.actor) this.actor.insert_child_at_index(item.actor, index);
            else if (this.actor.get_child_at_index(index) !== item.actor) this.actor.set_child_at_index(item.actor, index);
            if (created && fade) fadeIn(item.actor, this.actor);
        }
        /**
         * Focus parked on the list while its row was busy or replaced returns to that row, or the
         * nearest focusable one, as soon as one exists; otherwise it stays parked for the next update.
         */
        private restoreParkedFocus(entries: ListEntry[]): void {
            if (this.parkedKey === null) return;
            if (global.stage.get_key_focus() !== this.actor) { this.parkedKey = null; return; }
            const keys = entries.map(entry => entry.key);
            const at = Math.max(0, keys.indexOf(this.parkedKey));
            const order = [...keys.slice(at), ...keys.slice(0, at).reverse()];
            const focusable = (item: ListItem | SelectableRow | undefined): Native =>
                item instanceof ListItem ? item.actionButton : item?.actor;
            const row = order.map(key => focusable(this.items.get(key)))
                .find(actor => actor?.can_focus && actor.visible && actor.reactive !== false);
            if (!row) return;
            this.parkedKey = null;
            row.grab_key_focus();
        }
    }
}
