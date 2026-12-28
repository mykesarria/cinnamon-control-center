// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** "14:31" today, "Yesterday, 14:31", "12/10, 14:31" this year, the full date otherwise. */
    export function notificationTime(date: Native, now = new Date()): string {
        if (typeof date?.getTime !== 'function' || !Number.isFinite(date.getTime())) return '';
        const clock = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const day = (value: Date): number => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
        const days = Math.round((day(now) - day(date)) / 86400000);
        if (days === 0) return clock;
        if (days === 1) return _('Yesterday') + ', ' + clock;
        const sameYear = date.getFullYear() === now.getFullYear();
        return date.toLocaleDateString([], sameYear ? { day: '2-digit', month: '2-digit' } :
            { day: '2-digit', month: '2-digit', year: 'numeric' }) + ', ' + clock;
    }
    export interface NotificationItem {
        id: number; source: string; title: string; body: string; time: string; timestamp: number;
        urgency: number; pending: boolean; activatable: boolean; gicon: Native; iconName: string;
        actions: Array<{ button: Native; title: string; iconName: string; enabled: boolean }>;
    }
    /**
     * A copy of a notification Cinnamon discarded because Do not disturb was on (it never shows
     * them nor hands them to applets). Kept like GNOME does, in session memory only.
     */
    interface HeldNotification {
        id: number; source: string; title: string; body: string; timestamp: Date;
        urgency: number; gicon: Native; iconName: string;
    }
    const cleanText = (value: Native): string => String(value || '')
        .replace(/[\x00-\x08\x0b-\x1f\x7f\u200b-\u200d\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').slice(0, 4096);
    /** Adapt Cinnamon's archive; notification actors always remain owned by Cinnamon. */
    export class NotificationsService extends Service {
        private tray = Main.messageTray;
        private api = imports.ui.messageTray;
        private records = new Map<Native, { id: number; scope: Scope; pending: boolean }>();
        private serial = 0;
        private users = new Set<Native>();
        private integration: Scope | null = null;
        private held: HeldNotification[] = [];
        revision = 0;
        private invalidate(): void { this.revision++; this.changed(); }
        constructor(enabled = true) {
            super();
            if (enabled) this.setEnabled(true);
        }
        setEnabled(enabled: boolean, owner: Native = this): void {
            if (!this.scope.alive) return;
            if (enabled) this.users.add(owner); else this.users.delete(owner);
            if (this.users.size) {
                if (!this.integration) this.start();
            } else if (this.integration) this.stop();
        }
        private start(): void {
            if (typeof this.tray?.connect !== 'function' || typeof this.api.extensionsHandlingNotifications !== 'number' ||
                typeof this.api.State?.SHOWN !== 'number') return;
            const integration = this.integration = new Scope();
            this.api.extensionsHandlingNotifications++;
            integration.add(() => this.api.extensionsHandlingNotifications--);
            integration.connect(this.tray, 'notify-applet-update', (_tray, notice) => this.remember(notice));
            // Session memory survives an applet reload. Never write notification contents to disk.
            const history = Array.isArray(this.tray._controlCenterNotifications) ? this.tray._controlCenterNotifications : [];
            this.tray._controlCenterNotifications = [];
            // Copies kept from an earlier instance reserve their IDs before the archive is renumbered.
            this.held = Array.isArray(this.tray._controlCenterHeld) ? this.tray._controlCenterHeld : [];
            this.tray._controlCenterHeld = this.held;
            for (const record of this.held) this.serial = Math.max(this.serial, record.id);
            for (const notice of history) this.remember(notice);
            this.watchDiscards(integration);
            try {
                for (const applet of imports.ui.appletManager.getRunningInstancesForUuid('notifications@cinnamon.org'))
                    for (const notice of applet.notifications || []) this.remember(notice);
            } catch (_error) { /* The native notification applet is optional. */ }
            this.ready = true;
            this.invalidate();
        }
        get available(): boolean { return this.ready && this.scope.alive; }
        /**
         * Copy each new notification as it arrives (Source 'notification-added' comes before the
         * tray decides), and keep the copy when the tray discarded it for Do not disturb.
         */
        private watchDiscards(integration: Scope): void {
            const watched = new Set<Native>();
            const watch = (source: Native): void => {
                if (!source || watched.has(source) || typeof source.connect !== 'function' || source.isTransient) return;
                watched.add(source);
                let copy: { notice: Native; record: HeldNotification } | null = null;
                integration.connect(source, 'notification-added', (_source, notice) => {
                    copy = notice && !notice.isTransient ? { notice, record: this.snapshot(notice) } : null;
                });
                // Connected after the tray's own handler, so it runs once the tray has decided.
                integration.connect(source, 'notify', (_source, notice) => {
                    const pending = copy; copy = null;
                    if (!pending || pending.notice !== notice || !notice._destroyed || this.tray._notificationsEnabled !== false) return;
                    this.held.push({ ...pending.record, id: ++this.serial });
                    if (this.held.length > 100) this.held.splice(0, this.held.length - 100);
                    this.invalidate();
                });
                integration.connect(source, 'destroy', () => watched.delete(source));
            };
            const known = [...(Array.isArray(this.tray._sources) ? this.tray._sources : []),
                ...(Array.isArray(Main.notificationDaemon?._sources) ? Main.notificationDaemon._sources : [])];
            for (const source of known) watch(source);
            // Sources created later (a new application) are handed to the tray's add().
            const tray = this.tray, original = tray.add;
            if (typeof original === 'function') {
                const wrapper = function (this: Native, source: Native, ...rest: Native[]): Native {
                    const result = original.call(this, source, ...rest);
                    try { watch(source); } catch (error) { report('notification watch', error); }
                    return result;
                };
                tray.add = wrapper;
                integration.add(() => { if (tray.add === wrapper) tray.add = original; });
            }
        }
        private snapshot(notice: Native): HeldNotification {
            return { id: 0, source: cleanLabel(notice.source?.title, _('Notification')),
                title: cleanLabel(notice._titleLabel?.get_text?.() ?? notice.title),
                body: cleanText(notice._bodyUrlHighlighter?.actor?.get_text?.() ?? notice.body),
                timestamp: typeof notice._timestamp?.getTime === 'function' ? notice._timestamp : new Date(),
                urgency: Number(notice.urgency) || 0, gicon: notice._icon?.gicon || null,
                iconName: notice._icon?.icon_name || 'dialog-information-symbolic' };
        }
        private remember(notice: Native): void {
            if (!this.integration?.alive || !notice || notice._destroyed || notice.isTransient) return;
            if (!this.records.has(notice)) {
                const entry = { id: ++this.serial, scope: new Scope(), pending: false };
                this.records.set(notice, entry);
                this.tray._controlCenterNotifications.push(notice);
                entry.scope.connect(notice, 'destroy', () => {
                    entry.scope.destroy(); this.records.delete(notice);
                    this.tray._controlCenterNotifications = this.tray._controlCenterNotifications.filter((item: Native) => item !== notice);
                    this.invalidate();
                });
                if (typeof notice.source?.connect === 'function')
                    entry.scope.connect(notice.source, 'notify', (_source, updated) => {
                        if (updated === notice) this.invalidate();
                    });
            }
            this.invalidate();
        }
        private defaultActions(): Set<Native> {
            const defaults = new Set<Native>();
            for (const data of Object.values(Main.notificationDaemon?._notifications || {}) as Native[])
                if (Array.isArray(data?.actions) && data.actions.includes('default')) defaults.add(data.notification);
            return defaults;
        }
        private canActivate(notice: Native, defaults: Set<Native>): boolean {
            return notice.actor?.reactive !== false && (defaults.has(notice) ||
                Boolean(notice.source?.app && typeof notice.source.open === 'function'));
        }
        get items(): NotificationItem[] {
            const items: NotificationItem[] = [];
            const defaults = this.defaultActions();
            for (const [notice, entry] of this.records) {
                if (notice._destroyed || notice.isTransient) continue;
                try {
                    const text = cleanText;
                    const actions = (notice._actionArea?.get_children() || []).map((button: Native) => ({
                        button, title: cleanLabel(button.label || button.accessible_name),
                        iconName: button.get_child?.()?.icon_name || '', enabled: button.reactive !== false
                    }));
                    items.push({ id: entry.id, source: cleanLabel(notice.source?.title, _('Notification')),
                        title: cleanLabel(notice._titleLabel?.get_text() ?? notice.title),
                        body: text(notice._bodyUrlHighlighter?.actor.get_text() ?? notice.body),
                        time: notificationTime(notice._timestamp),
                        timestamp: Number(notice._timestamp?.getTime()) || 0,
                        urgency: Number(notice.urgency) || 0, pending: entry.pending, activatable: this.canActivate(notice, defaults),
                        gicon: notice._icon?.gicon || null, iconName: notice._icon?.icon_name || 'dialog-information-symbolic', actions });
                } catch (error) { report('optional notification contents', error); }
            }
            for (const record of this.held)
                items.push({ id: record.id, source: record.source, title: record.title, body: record.body,
                    time: notificationTime(record.timestamp), timestamp: record.timestamp.getTime() || 0,
                    urgency: record.urgency, pending: false, activatable: false, gicon: record.gicon,
                    iconName: record.iconName, actions: [] });
            return items.sort((a, b) => b.timestamp - a.timestamp || b.id - a.id);
        }
        get count(): number {
            return [...this.records.keys()].filter(notice => !notice._destroyed && !notice.isTransient).length + this.held.length;
        }
        get important(): boolean {
            return [...this.records.keys()].some(notice => !notice._destroyed && !notice.isTransient && notice.urgency >= this.api.Urgency.HIGH) ||
                this.held.some(record => record.urgency >= this.api.Urgency.HIGH);
        }
        dismiss(id: number): void {
            const index = this.held.findIndex(record => record.id === id);
            if (index >= 0) { if (this.available) { this.held.splice(index, 1); this.invalidate(); } return; }
            this.perform(id);
        }
        clear(): void {
            if (this.available && this.held.length) { this.held.splice(0); this.invalidate(); }
            for (const [notice, entry] of [...this.records]) if (!notice._destroyed && !notice.isTransient) this.dismiss(entry.id);
        }
        activate(id: number, button: Native = null): void { this.perform(id, true, button); }
        private perform(id: number, activate = false, button: Native = null): void {
            const pair = [...this.records].find(([, entry]) => entry.id === id);
            if (!this.available || !pair || pair[0]._destroyed || pair[1].pending) return;
            const [notice, entry] = pair;
            if (activate && !button && !this.canActivate(notice, this.defaultActions())) return;
            entry.pending = true; this.error = ''; this.invalidate();
            let attempts = 0;
            const run = (): void => {
                if (!this.records.has(notice) || notice._destroyed) return;
                // Cinnamon 6.6 cannot destroy a banner during SHOWING/HIDING safely.
                if (this.tray._notification === notice && this.tray._notificationState !== this.api.State.SHOWN) {
                    if (++attempts < 100) { entry.scope.later(50, run); return; }
                    entry.pending = false; this.revision++;
                    this.fail('notification action', new Error('NotificationBusy')); return;
                }
                try {
                    if (!activate) notice.destroy(this.api.NotificationDestroyedReason.DISMISSED);
                    else if (button) {
                        if ((notice._actionArea?.get_children() || []).includes(button) && button.reactive !== false) button.emit('clicked', 1);
                    } else if (notice.actor?.reactive !== false) notice.actor.emit('clicked', 1);
                } catch (error) { this.fail('notification action', error); }
                entry.pending = false; this.invalidate();
            };
            run();
        }
        private stop(): void {
            this.ready = false; this.error = '';
            for (const entry of this.records.values()) entry.scope.destroy();
            this.records.clear();
            if (Array.isArray(this.tray?._controlCenterNotifications))
                this.tray._controlCenterNotifications = this.tray._controlCenterNotifications.filter(
                    (notice: Native) => notice && !notice._destroyed && !notice.isTransient);
            this.integration?.destroy(); this.integration = null;
            // The copies stay in the tray's session memory for the next instance or reload.
            this.held = [];
            this.invalidate();
        }
        destroy(): void {
            this.users.clear(); this.stop();
            super.destroy();
        }
    }
}
