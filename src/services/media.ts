// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export interface MediaPlayer {
        name: string; proxy: Native; position: number | null; positionAt: number;
        status: string; rate: number; key: string; revision: number; duration: number; root: Native;
        metadata: Native; settleId: number; positionPending: boolean;
        propertiesId: number; propertiesRevision: number;
        /** Monotonic time it last started playing or was controlled; picks the card's player. */
        activeAt: number;
    }
    export interface MediaPosition { key: string; position: number; duration: number; canSeek: boolean; }
    // Position has its own event-based clock; unrelated property reads must not restart it.
    const MEDIA_PROPERTIES: Record<string, string> = { Metadata: 'a{sv}', PlaybackStatus: 's', Rate: 'd',
        CanControl: 'b', CanPlay: 'b', CanPause: 'b', CanGoNext: 'b', CanGoPrevious: 'b', CanSeek: 'b' };
    const MEDIA_PROPERTY_KEYS = Object.keys(MEDIA_PROPERTIES);
    /** MPRIS 2 is optional. Watch the session bus without starting players or polling. */
    export class MediaService extends Service {
        private players = new Map<string, MediaPlayer>();
        private playerScopes = new Map<string, Scope>();
        private pendingNames = new Map<string, Scope>();
        private sourceEntry = '';
        private sourceApp: Native = null;
        private controlling: MediaPlayer | null = null;
        private seeking: MediaPlayer | null = null;
        /** A player the user picked with the switcher; cleared when another one starts playing. */
        private pinned = '';
        constructor() {
            super();
            try {
                const bus = Gio.DBus.session;
                if (typeof bus.signal_subscribe === 'function') {
                    const id = bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus',
                        'NameOwnerChanged', '/org/freedesktop/DBus', null, Gio.DBusSignalFlags.NONE,
                        (_bus: Native, _sender: Native, _path: Native, _iface: Native, _signal: Native, params: Native) => {
                            const [name, _oldOwner, newOwner] = params.deep_unpack();
                            if (!String(name).startsWith('org.mpris.MediaPlayer2.')) return;
                            this.drop(name);
                            if (newOwner) this.add(name);
                        });
                    this.scope.add(() => bus.signal_unsubscribe(id));
                }
                dbusCall(bus, 'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus',
                    'ListNames', null, this.scope, (result, error) => {
                        if (error) return;
                        for (const name of result?.[0] || []) if (String(name).startsWith('org.mpris.MediaPlayer2.'))
                            this.add(String(name));
                    }, 5000);
            } catch (_error) { /* Optional; never block Control Center startup. */ }
        }
        private add(name: string): void {
            if (this.players.has(name) || this.pendingNames.has(name) || !this.scope.alive) return;
            const pending = new Scope();
            const detach = this.scope.add(() => pending.destroy());
            pending.add(detach);
            this.pendingNames.set(name, pending);
            try {
                Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION,
                    Gio.DBusProxyFlags.DO_NOT_AUTO_START | Gio.DBusProxyFlags.GET_INVALIDATED_PROPERTIES,
                    null, name, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player',
                    pending.cancellable, (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); }
                        catch (_error) {
                            if (this.pendingNames.get(name) === pending) { this.pendingNames.delete(name); detach(); }
                            return;
                        }
                        if (!this.scope.alive || this.pendingNames.get(name) !== pending) return;
                        this.pendingNames.delete(name); detach();
                        if (!proxy.g_name_owner) return;
                        const player: MediaPlayer = { name, proxy, position: null, positionAt: 0,
                            status: '', rate: 1, key: '', revision: 0, duration: 0, root: null,
                            metadata: {}, settleId: 0, positionPending: false, propertiesId: 0, propertiesRevision: 0, activeAt: 0 };
                        this.players.set(name, player);
                        const signals = new Scope(); this.playerScopes.set(name, signals);
                        signals.connect(proxy, 'g-properties-changed', (_proxy, properties: Native, invalidated: string[] = []) => {
                            const changed = properties?.deep_unpack?.() ?? {};
                            const relevant = MEDIA_PROPERTY_KEYS.some(key => key in changed || invalidated.includes(key));
                            if (relevant) player.propertiesRevision++;
                            this.syncPosition(player, changed, invalidated);
                            if (relevant) this.refreshProperties(player);
                            if (!properties || relevant || 'Position' in changed || invalidated.includes('Position')) this.changed();
                        });
                        signals.connect(proxy, 'g-signal', (_proxy, _sender, signal: string, params: Native) => {
                            if (signal === 'Seeked') {
                                if (!player.settleId) this.recordPosition(player, params?.deep_unpack?.()?.[0]);
                                this.changed();
                            }
                        });
                        signals.connect(proxy, 'notify::g-name-owner', () => {
                            if (!proxy.g_name_owner) this.drop(name);
                            else this.changed();
                        });
                        this.syncPosition(player);
                        Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.DO_NOT_AUTO_START,
                            null, proxyOwner(proxy), '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2',
                            signals.cancellable, (_source: Native, result: Native) => {
                                let root: Native;
                                try { root = Gio.DBusProxy.new_for_bus_finish(result); } catch (_error) { return; }
                                if (!signals.alive || this.players.get(name) !== player || proxyOwner(root) !== proxyOwner(proxy)) return;
                                player.root = root;
                                signals.connect(root, 'g-properties-changed', () => this.changed());
                                this.changed();
                            });
                        this.changed();
                    });
            } catch (_error) {
                this.pendingNames.delete(name); detach();
                /* Some players do not implement the Player interface. */
            }
        }
        private drop(name: string): void {
            // Cancel any in-flight proxy creation for this bus name and reject late results.
            const pending = this.pendingNames.get(name);
            if (pending) { pending.destroy(); this.pendingNames.delete(name); }
            const signals = this.playerScopes.get(name);
            if (signals) { signals.destroy(); this.playerScopes.delete(name); }
            if (this.controlling?.name === name) {
                this.controlling = null; this.end('media control');
            }
            if (this.seeking?.name === name) {
                this.seeking = null; this.end('media seek');
            }
            if (this.pinned === name) this.pinned = '';
            if (this.players.delete(name)) this.changed();
        }
        /** Players that can be shown (playing or paused), in a stable discovery order. */
        get activePlayers(): MediaPlayer[] {
            return [...this.players.values()].filter(p => p.proxy?.g_name_owner && ['Playing', 'Paused'].includes(p.status));
        }
        /** Show the next or previous player (the card's switcher). */
        selectPlayer(step: number): void {
            const players = this.activePlayers, current = this.player;
            if (players.length < 2 || !current) return;
            const index = players.indexOf(current);
            this.pinned = players[(index + step + players.length) % players.length].name;
            this.changed();
        }
        get player(): MediaPlayer | null {
            const players = this.activePlayers;
            const pinned = this.pinned ? players.find(p => p.name === this.pinned) : null;
            if (pinned) return pinned;
            // The player used last, not the one found first: pausing a video must not hand the
            // Play button to another paused player. Ties keep discovery order.
            const latest = (list: MediaPlayer[]): MediaPlayer | null =>
                list.reduce<MediaPlayer | null>((best, p) => !best || p.activeAt > best.activeAt ? p : best, null);
            return latest(players.filter(p => p.status === 'Playing')) || latest(players);
        }
        get playing(): boolean { return this.player?.status === 'Playing'; }
        get timingPending(): boolean { return Boolean(this.player?.positionPending); }
        refresh(): void { for (const player of this.players.values()) this.refreshProperties(player); }
        private refreshProperties(player: MediaPlayer, retry = true): void {
            const scope = this.playerScopes.get(player.name);
            if (!scope) return;
            scope.cancel(player.propertiesId);
            player.propertiesId = scope.later(150, () => {
                player.propertiesId = 0;
                const owner = proxyOwner(player.proxy), revision = ++player.propertiesRevision;
                if (!owner) return;
                dbusCall(Gio.DBus.session, owner, '/org/mpris/MediaPlayer2', 'org.freedesktop.DBus.Properties',
                    'GetAll', new GLib.Variant('(s)', ['org.mpris.MediaPlayer2.Player']), scope, (result, error) => {
                        if (this.players.get(player.name) !== player || proxyOwner(player.proxy) !== owner ||
                            player.propertiesRevision !== revision) return;
                        if (error) { if (retry) this.refreshProperties(player, false); return; }
                        const changed: Native = {};
                        for (const [key, type] of Object.entries(MEDIA_PROPERTIES)) {
                            const value = result?.[0]?.[key];
                            if (value?.get_type_string?.() !== type) continue;
                            const previous = player.proxy.get_cached_property(key);
                            if (previous && value.equal(previous)) continue;
                            player.proxy.set_cached_property(key, value); changed[key] = value;
                        }
                        if (Object.keys(changed).length) { this.syncPosition(player, changed); this.changed(); }
                    }, 5000);
            });
        }
        private duration(player: MediaPlayer): number {
            return player.duration;
        }
        private announcedDuration(player: MediaPlayer, metadata = player.metadata): number {
            const raw = metadata?.['mpris:length'];
            const value = raw?.deep_unpack?.() ?? raw;
            return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
        }
        private trackId(player: MediaPlayer, metadata = player.metadata): string {
            const raw = metadata?.['mpris:trackid'];
            const value = raw?.deep_unpack?.() ?? raw;
            return typeof value === 'string' && /^\/(?:[A-Za-z0-9_]+(?:\/[A-Za-z0-9_]+)*)?$/.test(value) &&
                value !== '/org/mpris/MediaPlayer2/TrackList/NoTrack' ? value : '';
        }
        private positionOf(player: MediaPlayer): number | null {
            if (player.position === null) return null;
            const elapsed = player.status === 'Playing' ? Math.max(0, GLib.get_monotonic_time() - player.positionAt) * player.rate : 0;
            return clamp(player.position + elapsed, 0, this.duration(player));
        }
        private recordPosition(player: MediaPlayer, raw: Native): boolean {
            const value = raw?.deep_unpack?.() ?? raw;
            // A transient read/seek failure does not revoke a known position for this track.
            if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || !this.duration(player)) return false;
            player.position = Math.min(value, this.duration(player));
            player.positionPending = false;
            player.positionAt = GLib.get_monotonic_time();
            player.revision++;
            return true;
        }
        private syncPosition(player: MediaPlayer, changed: Native = {}, invalidated: string[] = [], settled = false): void {
            const metadata = cached(player.proxy, 'Metadata', {}) || {};
            const status = cached(player.proxy, 'PlaybackStatus', '');
            const scope = this.playerScopes.get(player.name)!;
            const unpack = (key: string): Native => metadata?.[key]?.deep_unpack?.() ?? metadata?.[key];
            const track = this.trackId(player, metadata);
            const identity = track || [unpack('xesam:title'), unpack('xesam:artist')];
            const previousIdentity = this.trackId(player) || ['xesam:title', 'xesam:artist']
                .map(field => player.metadata?.[field]?.deep_unpack?.() ?? player.metadata?.[field]);
            // Some players reuse a track path; the announced resource distinguishes automatic advances.
            const resource = unpack('xesam:url') ?? (JSON.stringify(identity) === JSON.stringify(previousIdentity) ?
                (player.metadata?.['xesam:url']?.deep_unpack?.() ?? player.metadata?.['xesam:url']) : '');
            const key = JSON.stringify([player.name, proxyOwner(player.proxy), identity, resource || '']);
            // Players can briefly stop or clear metadata between tracks; commit a real stop once it settles.
            if (!settled && player.key && (!['Playing', 'Paused'].includes(status) || !Object.keys(metadata).length ||
                (key !== player.key && player.duration > 0 && !this.announcedDuration(player, metadata)))) {
                if (!player.settleId) {
                    player.revision++; player.positionPending = false;
                    player.settleId = scope.later(400, () => {
                        player.settleId = 0; this.syncPosition(player, {}, [], true); this.changed();
                    });
                }
                return;
            }
            const wasSettling = Boolean(player.settleId);
            scope.cancel(player.settleId); player.settleId = 0;
            const previous = player.metadata;
            player.metadata = { ...metadata };
            if (key === player.key) {
                for (const field of ['mpris:artUrl', 'xesam:url'])
                    if (!(field in metadata) && field in previous) player.metadata[field] = previous[field];
            }
            const position = key === player.key ? this.positionOf(player) : null;
            if (key !== player.key) player.duration = 0;
            // Firefox can omit length after seeking; only a new identity discards known timing.
            player.duration = this.announcedDuration(player) || player.duration;
            const rawRate = cached(player.proxy, 'Rate', 1);
            const nextRate = typeof rawRate === 'number' && Number.isFinite(rawRate) && rawRate !== 0 ? rawRate : 1;
            const resync = wasSettling || key !== player.key || status !== player.status || nextRate !== player.rate ||
                ['Metadata', 'Position'].some(p => p in changed || invalidated.includes(p));
            player.position = position; player.positionAt = GLib.get_monotonic_time();
            if (status === 'Playing' && player.status !== 'Playing') {
                player.activeAt = GLib.get_monotonic_time();
                // Something else started playing: follow it instead of the player picked earlier.
                if (this.pinned && this.pinned !== player.name) this.pinned = '';
            }
            player.key = key; player.status = status;
            player.rate = nextRate;
            if ('Position' in changed) this.recordPosition(player, changed.Position);
            else if (resync) this.refreshPosition(player);
        }
        refreshPosition(player = this.player, retry = true): void {
            if (!player) return;
            const scope = this.playerScopes.get(player.name), owner = proxyOwner(player.proxy);
            const revision = ++player.revision;
            player.positionPending = false;
            if (player.settleId) return;
            if (!scope || !owner || !this.duration(player)) { player.position = null; return; }
            if (!this.announcedDuration(player) && player.position !== null) return;
            player.positionPending = true;
            // Position has no periodic PropertiesChanged signal; rebase on events and visibility.
            dbusCall(Gio.DBus.session, owner, '/org/mpris/MediaPlayer2', 'org.freedesktop.DBus.Properties',
                'Get', new GLib.Variant('(ss)', ['org.mpris.MediaPlayer2.Player', 'Position']), scope,
                (result, error) => {
                    if (this.players.get(player.name) !== player || proxyOwner(player.proxy) !== owner ||
                        player.revision !== revision) return;
                    const valid = this.recordPosition(player, error ? null : result?.[0]);
                    if (valid || !retry) player.positionPending = false;
                    if (!valid && retry) scope.later(250, () => {
                        if (this.players.get(player.name) === player && player.revision === revision)
                            this.refreshPosition(player, false);
                    });
                    this.changed();
                }, 5000);
        }
        get timeline(): MediaPosition | null {
            const player = this.player;
            if (!player) return null;
            const duration = this.duration(player), position = this.positionOf(player);
            return duration && position !== null ? { key: player.key, duration, position,
                canSeek: !player.settleId && Boolean(this.trackId(player)) && cached(player.proxy, 'CanControl', false) === true &&
                    cached(player.proxy, 'CanSeek', false) === true } : null;
        }
        seek(value: number, key: string): void {
            const player = this.player, timeline = this.timeline;
            if (!player || !timeline?.canSeek || this.busy || timeline.key !== key || !Number.isFinite(value) || value < 0 || value > 1) return;
            const owner = proxyOwner(player.proxy), track = this.trackId(player);
            const scope = this.playerScopes.get(player.name);
            if (!owner || !track || !scope || !this.begin('media seek')) return;
            this.seeking = player;
            dbusCall(Gio.DBus.session, owner, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2.Player',
                'SetPosition', new GLib.Variant('(ox)', [track, Math.round(value * timeline.duration)]), scope,
                (_result, error) => {
                    if (this.seeking !== player) return;
                    this.seeking = null;
                    const current = this.players.get(player.name) === player && proxyOwner(player.proxy) === owner && player.key === key;
                    this.end('media seek', current ? error : undefined);
                    if (current) this.refreshPosition(player);
                }, 6000);
        }
        get title(): string {
            const metadata = this.player?.metadata;
            const raw = metadata?.['xesam:title'];
            return cleanLabel(raw?.deep_unpack?.() ?? raw) || this.fileTitle(metadata?.['xesam:url']) || _('Media player');
        }
        /** "file:///…/Minhas%20f%C3%A9rias.mp4" → "Minhas férias": players without tags still name the file. */
        private fileTitle(raw: Native): string {
            const value = raw?.deep_unpack?.() ?? raw;
            if (typeof value !== 'string' || value.length > 8192 || !/^(?:file|smb|sftp|nfs):\/\//i.test(value)) return '';
            let name = value.replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop() || '';
            try { name = decodeURIComponent(name); } catch (_error) { return ''; }
            return cleanLabel(name.replace(/\.[A-Za-z0-9]{1,5}$/, ''));
        }
        get source(): { name: string; icon: Native } | null {
            const root = this.player?.root;
            if (!root || !proxyOwner(root)) return null;
            const raw = cached(root, 'DesktopEntry', '');
            const entry = typeof raw === 'string' && raw.length <= 255 && /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(raw) ? raw : '';
            if (entry !== this.sourceEntry) {
                this.sourceEntry = entry; this.sourceApp = null;
                try { if (entry) this.sourceApp = Gio.DesktopAppInfo.new(entry + '.desktop'); } catch (_error) { /* Optional app icon. */ }
            }
            // The menu's own (translated) app name first: players' Identity can be off ("Mozilla firefox").
            let appName = '';
            try { appName = this.sourceApp?.get_display_name?.() || ''; } catch (_error) { /* Fall back to Identity. */ }
            const name = cleanLabel(appName || cached(root, 'Identity', ''));
            return name ? { name, icon: this.sourceApp?.get_icon?.() || null } : null;
        }
        /** The player application can bring its window forward (MPRIS CanRaise). */
        get canRaise(): boolean {
            const root = this.player?.root;
            return Boolean(root && proxyOwner(root) && cached(root, 'CanRaise', false) === true);
        }
        raise(): void {
            const player = this.player, root = player?.root, owner = proxyOwner(root);
            const scope = player ? this.playerScopes.get(player.name) : null;
            if (!this.canRaise || !owner || !scope) return;
            dbusCall(Gio.DBus.session, owner, '/org/mpris/MediaPlayer2', 'org.mpris.MediaPlayer2', 'Raise', null, scope,
                (_result, error) => { if (error) this.fail('media control', error); }, 5000);
        }
        get artist(): string {
            const metadata = this.player?.metadata;
            const raw = metadata?.['xesam:artist'];
            const list = raw?.deep_unpack?.() ?? raw ?? [];
            return cleanLabel(Array.isArray(list) ? list.join(', ') : list);
        }
        get artUrl(): string {
            const raw = this.player?.metadata?.['mpris:artUrl'];
            const value = raw?.deep_unpack?.() ?? raw;
            return typeof value === 'string' && value.length <= 8192 &&
                !/[\x00-\x1f\x7f]/.test(value) && /^(?:file:\/\/\/|https?:\/\/)/i.test(value) ? value : '';
        }
        get trackKey(): string {
            return this.player?.key || '';
        }
        canControl(method: 'PlayPause' | 'Previous' | 'Next'): boolean {
            const active = this.player;
            if (!active || cached(active.proxy, 'CanControl', false) !== true || this.busy) return false;
            const property = method === 'Next' ? 'CanGoNext' : method === 'Previous' ? 'CanGoPrevious' :
                this.playing ? 'CanPause' : 'CanPlay';
            return cached(active.proxy, property, false) === true;
        }
        control(method: 'PlayPause' | 'Previous' | 'Next'): void {
            if (!this.canControl(method)) return;
            const active = this.player!, owner = proxyOwner(active.proxy);
            const scope = this.playerScopes.get(active.name);
            if (!owner || !scope) return;
            if (!this.begin('media control')) return;
            this.controlling = active; active.activeAt = GLib.get_monotonic_time();
            const action = method === 'PlayPause' ? (this.playing ? 'Pause' : 'Play') : method;
            dbusCall(Gio.DBus.session, owner, '/org/mpris/MediaPlayer2',
                'org.mpris.MediaPlayer2.Player', action, null, scope, (_result, error) => {
                    if (this.controlling !== active) return;
                    this.controlling = null;
                    const current = this.players.get(active.name) === active && proxyOwner(active.proxy) === owner;
                    this.end('media control', current ? error : undefined);
                    if (current) this.refreshProperties(active);
                }, 6000);
        }
        destroy(): void {
            super.destroy();
            for (const signals of this.playerScopes.values()) signals.destroy();
            for (const pending of this.pendingNames.values()) pending.destroy();
            this.playerScopes.clear(); this.players.clear(); this.pendingNames.clear();
        }
    }
}
