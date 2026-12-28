// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    type PowerProfile = 'power-saver' | 'balanced' | 'performance';
    interface ProfileEndpoint {
        name: string; path: string; proxy: Native; owner: string; checked: boolean;
        supported: boolean; blocked: boolean; revision: number; generation: number;
    }

    export class PowerModeService extends Service {
        private endpoints: ProfileEndpoint[] = [
            { name: 'org.freedesktop.UPower.PowerProfiles', path: '/org/freedesktop/UPower/PowerProfiles' },
            { name: 'net.hadess.PowerProfiles', path: '/net/hadess/PowerProfiles' }
        ].map(endpoint => ({ ...endpoint, proxy: null, owner: '', checked: false, supported: false, blocked: false, revision: 0, generation: 0 }));
        private endpoint: ProfileEndpoint | null = null;
        private profiles: PowerProfile[] = [];
        // The quick toggle alternates Balanced with the last other profile, kept across restarts.
        private lastProfile: PowerProfile = SessionState.get('power-mode-last') === 'performance' ? 'performance' : 'power-saver';
        private target: PowerProfile | null = null;
        private writeTimeout = 0;
        private writeSerial = 0;
        private targetOwner = '';
        private write: { scope: Scope; detach: () => void } | null = null;
        constructor() {
            super();
            for (const endpoint of this.endpoints) {
                try {
                    Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM,
                        Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, endpoint.name, endpoint.path,
                        endpoint.name, this.scope.cancellable, (_source: Native, result: Native) => {
                            let proxy: Native;
                            try { proxy = Gio.DBusProxy.new_for_bus_finish(result); }
                            catch (_error) { return; }
                            if (!this.scope.alive) return;
                            endpoint.proxy = proxy;
                            this.scope.connect(proxy, 'g-properties-changed', () => {
                                endpoint.revision++;
                                if (endpoint.blocked || !endpoint.supported) endpoint.owner = '';
                                this.refresh();
                            });
                            this.scope.connect(proxy, 'notify::g-name-owner', () => this.refresh());
                            this.refresh();
                        });
                } catch (_error) { /* The daemon and system bus are optional. */ }
            }
        }
        private refresh(): void {
            const previous = this.endpoint;
            for (const endpoint of this.endpoints) {
                const proxy = endpoint.proxy;
                const owner = proxyOwner(proxy);
                if (owner === endpoint.owner) continue;
                endpoint.owner = owner; endpoint.checked = false; endpoint.supported = false; endpoint.blocked = false;
                const generation = ++endpoint.generation;
                if (!owner) continue;
                const revision = endpoint.revision;
                dbusCall(Gio.DBus.system, owner, endpoint.path, 'org.freedesktop.DBus.Properties', 'GetAll',
                    new GLib.Variant('(s)', [endpoint.name]), this.scope, (result, error) => {
                        if (endpoint.owner !== owner || endpoint.generation !== generation) return;
                        endpoint.checked = true;
                        endpoint.blocked = Boolean(error && !/(?:^|\.)(?:UnknownMethod|UnknownInterface|UnknownObject)$/.test(errorName(error)));
                        const properties = result?.[0], profiles = properties?.Profiles?.deep_unpack?.() ?? properties?.Profiles;
                        endpoint.supported = !error && Array.isArray(profiles);
                        if (!error && revision === endpoint.revision && properties && typeof properties === 'object')
                            for (const key of Object.keys(properties)) if (typeof properties[key]?.deep_unpack === 'function')
                                proxy.set_cached_property(key, properties[key]);
                        this.refresh();
                    }, 5000);
            }
            this.endpoint = null;
            for (const endpoint of this.endpoints) {
                if (!endpoint.owner) continue;
                // A denial or pending read cannot be treated as an absent API.
                if (!endpoint.checked || endpoint.blocked) break;
                const profiles = cached(endpoint.proxy, 'Profiles', []);
                if (endpoint.supported && Array.isArray(profiles) && profiles.some(p =>
                    ['power-saver', 'balanced', 'performance'].includes(p?.Profile?.deep_unpack?.() ?? p?.Profile) &&
                    (p?.Profile?.deep_unpack?.() ?? p?.Profile) === cached(endpoint.proxy, 'ActiveProfile', ''))) {
                    this.endpoint = endpoint; break;
                }
            }
            this.ready = this.endpoint !== null;
            const raw = cached(this.endpoint?.proxy, 'Profiles', []);
            this.profiles = Array.isArray(raw)
                ? (raw as Native[]).map(p => p?.Profile?.deep_unpack?.() ?? p?.Profile)
                    .filter((p: Native): p is PowerProfile => ['power-saver', 'balanced', 'performance'].includes(p))
                : [];
            if (this.active !== 'balanced' && this.profiles.includes(this.active as PowerProfile) && this.lastProfile !== this.active) {
                this.lastProfile = this.active as PowerProfile;
                SessionState.set('power-mode-last', this.lastProfile);
            }
            if (this.target) {
                if (previous !== this.endpoint || this.endpoint?.owner !== this.targetOwner || !this.available || !this.profiles.includes(this.target)) {
                    const error = new Error(); error.name = 'ServiceUnknown'; this.finishProfile(error);
                } else if (this.active === this.target) this.finishProfile();
            }
            this.changed();
        }
        get available(): boolean {
            return this.scope.alive && this.ready && this.profiles.length > 0 && Boolean(this.endpoint?.owner &&
                proxyOwner(this.endpoint.proxy) === this.endpoint.owner);
        }
        get active(): string { return cached(this.endpoint?.proxy, 'ActiveProfile', ''); }
        get isPerformance(): boolean { return this.active === 'performance'; }
        get isSaver(): boolean { return this.active === 'power-saver'; }
        get degradation(): string {
            // Several drivers may report reasons at once, separated by commas.
            const reasons = String(cached(this.endpoint?.proxy, 'PerformanceDegraded', '') || '').split(',').map(r => r.trim()).filter(Boolean);
            if (!reasons.length) return '';
            const reason = reasons.length === 1 ? reasons[0] : '';
            if (reason === 'high-operating-temperature') return _('Performance limited by high temperature');
            if (reason === 'lap-detected') return _('Performance limited while the device is on your lap');
            return _('Performance is temporarily limited');
        }
        get holds(): Array<{ key: string; name: string; detail: string; icon: string }> {
            const raw = cached(this.endpoint?.proxy, 'ActiveProfileHolds', []);
            if (!Array.isArray(raw)) return [];
            return raw.slice(0, 32).map((hold: Native, index: number) => {
                const profile = hold?.Profile?.deep_unpack?.() ?? hold?.Profile;
                const id = cleanLabel(hold?.ApplicationId?.deep_unpack?.() ?? hold?.ApplicationId ?? '').trim();
                const reason = cleanLabel(hold?.Reason?.deep_unpack?.() ?? hold?.Reason ?? '').trim();
                if (!id || !['power-saver', 'performance'].includes(profile)) return null;
                let name = id;
                try { name = cleanLabel(Gio.DesktopAppInfo.new(id.endsWith('.desktop') ? id : id + '.desktop')?.get_display_name() || id); }
                catch (_error) { /* The requesting application may no longer be installed. */ }
                return { key: 'hold-' + index, name,
                    detail: (profile === 'performance' ? _('Performance requested by this application') : _('Power saver requested by this application')) +
                        (reason ? ' · ' + reason : ''), icon: 'application-x-executable-symbolic' };
            }).filter((row): row is { key: string; name: string; detail: string; icon: string } => row !== null);
        }
        get modes(): Array<{ id: PowerProfile; name: string; detail: string; icon: string; active: boolean }> {
            const choices = [
                { id: 'performance' as PowerProfile, name: _('Performance'), detail: _('Higher performance and power consumption'), icon: 'power-profile-performance-symbolic' },
                { id: 'balanced' as PowerProfile, name: _('Balanced'), detail: _('Balance performance and power consumption'), icon: 'power-profile-balanced-symbolic' },
                { id: 'power-saver' as PowerProfile, name: _('Power saver'), detail: _('Reduce power consumption and performance'), icon: 'power-profile-power-saver-symbolic' }
            ];
            return choices.filter(mode => this.profiles.includes(mode.id)).map(mode => ({ ...mode, active: mode.id === this.active }));
        }
        get icon(): string { return this.modes.find(mode => mode.active)?.icon || 'power-profile-balanced-symbolic'; }
        get label(): string { return this.modes.find(mode => mode.active)?.name || _('Service unavailable'); }
        /** The daemon reports degradation whatever the active profile; it limits only Performance. */
        get limited(): boolean { return this.isPerformance && Boolean(this.degradation); }
        get summary(): string { return this.label + (this.limited ? ' · ' + _('Limited') : ''); }
        get canToggle(): boolean {
            return this.available && this.profiles.includes('balanced') && this.profiles.some(profile => profile !== 'balanced');
        }
        /** The profile the tile's main action switches to: balanced, or back to the last other choice. */
        get toggleTarget(): PowerProfile | null {
            if (!this.canToggle) return null;
            const alternate = this.profiles.includes(this.lastProfile) ? this.lastProfile :
                this.profiles.find(profile => profile !== 'balanced')!;
            return this.active === 'balanced' ? alternate : 'balanced';
        }
        get toggleTargetName(): string {
            const target = this.toggleTarget;
            return this.modes.find(mode => mode.id === target)?.name || '';
        }
        toggle(): void {
            const target = this.toggleTarget;
            if (target) this.setProfile(target);
        }
        setProfile(profile: PowerProfile): void {
            if (!this.available || !this.profiles.includes(profile) || this.busy || this.active === profile || !this.endpoint) return;
            if (!this.begin('power mode')) return;
            this.target = profile;
            const serial = ++this.writeSerial;
            const endpoint = this.endpoint;
            this.targetOwner = endpoint.owner;
            const scope = new Scope();
            this.write = { scope, detach: this.scope.add(() => scope.destroy()) };
            this.writeTimeout = this.scope.later(8000, () => {
                const error = new Error(); error.name = 'TimedOut'; this.finishProfile(error);
            });
            dbusCall(Gio.DBus.system, endpoint.owner, endpoint.path, 'org.freedesktop.DBus.Properties', 'Set',
                new GLib.Variant('(ssv)', [endpoint.name, 'ActiveProfile', new GLib.Variant('s', profile)]),
                scope, (_result, error) => {
                    if (serial !== this.writeSerial) return;
                    if (error) this.finishProfile(error);
                    else this.refresh();
                }, 6500);
        }
        private finishProfile(error?: unknown): void {
            this.writeSerial++;
            this.write?.scope.destroy(); this.write?.detach(); this.write = null;
            this.scope.cancel(this.writeTimeout); this.writeTimeout = 0; this.target = null;
            this.end('power mode', error);
        }
        destroy(): void {
            this.write?.scope.destroy(); this.write?.detach(); this.write = null;
            super.destroy(); this.endpoint = null; this.profiles = []; this.target = null;
            for (const endpoint of this.endpoints) endpoint.proxy = null;
        }
    }
}
