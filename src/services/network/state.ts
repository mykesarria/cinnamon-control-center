// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** How long a connection NetworkManager started may take to recover before its failure is announced. */
    const AUTOMATIC_FAILURE_WAIT = 10000;
    export interface AutoconnectEntry { device: Native; autoconnect: boolean; }
    export interface NetworkAttempt {
        key: string; row: NetworkRow; owner: string; scope: Scope; detach: () => void;
        disconnecting: boolean; active: Native; timer: number; armTimeout: () => void; cancelRequested?: boolean;
        finished?: (error?: unknown) => void;
    }
    export interface NetworkRecovery { owner: string; devices: Array<{ path: string; autoconnect: boolean }>; }
    export interface InterfaceRow { key: string; name: string; detail: string; icon: string; active: boolean; }
    /** NetworkService fields, recovery journal, power requests and connection attempts. */
    export abstract class NetworkState extends Service {
        // Implemented by upper layers.
        protected abstract refresh(): void;
        abstract activate(row: NetworkRow, advanced: (device: Native, ap: Native) => void,
            completion?: { scope: Scope; done: (error?: unknown) => void }): void;
        abstract get hardwareEnabled(): boolean;
        abstract get networkingEnabled(): boolean;
        abstract get wifiEnabled(): boolean;
        abstract scan(force?: boolean): void;
        protected abstract allDevices(): Native[];
        protected abstract currentRow(row: NetworkRow): NetworkRow | undefined;
        protected abstract setAutoconnect(devices: AutoconnectEntry[], scope: Scope,
            done: (error?: unknown, applied?: AutoconnectEntry[]) => void): void;
        protected abstract wifiDevices(): Native[];

        protected nm: Native = null;
        protected client: Native = null;
        protected members = new Map<Native, Scope>();
        protected lastScan = new Map<string, number>();
        protected scans = new Map<string, { scope: Scope; finish: (error?: unknown) => void }>();
        readonly wifiRefresh = new RefreshStatus(() => this.changed());
        readonly wiredRefresh = new RefreshStatus(() => this.changed());
        protected scanError: unknown;
        protected scanRequestOnly = false;
        protected scanOpen = false;
        protected powerAction: 'network' | 'wifi' | null = null;
        protected powerRequest: { scope: Scope; owner: string; detach: () => void } | null = null;
        protected powerValue = false;
        protected pendingPower = new Map<'network' | 'wifi', boolean>();
        protected attempts = new Map<string, NetworkAttempt>();
        protected pendingActivations = new Map<string, { row: NetworkRow; advanced: (device: Native, ap: Native) => void }>();
        protected recoveryPath = GLib.get_user_runtime_dir() + '/' + UUID + '-network-recovery.json';
        protected recovery: NetworkRecovery | null = null;
        protected recoveryInvalid = false;
        protected recoveryAttempted = false;
        recovering = false;
        protected scanViews = new Set<object>();
        /** Profile last seen in use on each wired device (path -> UUID), while Cinnamon runs. */
        protected lastWired = new Map<string, string>();
        /**
         * Wired devices (paths) the Ethernet tile turns back on. Noted when they are turned off here: NetworkManager
         * answers before it updates the state, one adapter at a time, so the states alone would lose the first.
         */
        protected wiredInUse = new Set<string>();
        get recoveryPending(): boolean { return this.recovery !== null || this.recoveryInvalid; }
        protected saveRecovery(record: NetworkRecovery | null): void {
            if (GLib.file_set_contents(this.recoveryPath, record ? JSON.stringify(record) : '') === false)
                throw new Error('NetworkRecoveryWriteFailed');
            this.recovery = record;
        }
        protected loadRecovery(): void {
            try {
                const file = Gio.File.new_for_path(this.recoveryPath);
                if (!file.query_exists(null)) return;
                const [, bytes] = file.load_contents(null), text = imports.byteArray.toString(bytes);
                if (!text) return;
                if (text.length > 131072) throw new Error('InvalidNetworkRecovery');
                const raw = JSON.parse(text);
                if (typeof raw?.owner !== 'string' || !/^:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/.test(raw.owner) ||
                    !Array.isArray(raw.devices) || raw.devices.length > 1024 || raw.devices.some((entry: Native) =>
                        typeof entry?.path !== 'string' || entry.path.length > 512 ||
                        !/^\/(?:[A-Za-z0-9_]+\/)*[A-Za-z0-9_]+$/.test(entry.path) || typeof entry.autoconnect !== 'boolean') ||
                    new Set(raw.devices.map((entry: Native) => entry.path)).size !== raw.devices.length)
                    throw new Error('InvalidNetworkRecovery');
                this.recovery = raw;
            } catch (error) { this.recoveryInvalid = true; this.fail('network recovery', error); }
        }
        protected recoverAutoconnect(done: (error?: unknown) => void = () => {}): void {
            const record = this.recovery;
            if (!record) { done(); return; }
            if (this.recovering || !this.ready) { done(); return; }
            this.recoveryAttempted = true; this.recovering = true; this.changed();
            const finish = (error?: unknown): void => {
                if (!error) try { if (this.recovery === record) this.saveRecovery(null); }
                catch (failure) { error = failure; }
                this.recovering = false;
                if (error) this.fail('network recovery', error); else this.clearError();
                this.changed(); done(error);
            };
            dbusCall(Gio.DBus.system, record.owner, '/org/freedesktop/NetworkManager',
                'org.freedesktop.DBus.Properties', 'Get', new GLib.Variant('(ss)', [
                    'org.freedesktop.NetworkManager', 'NetworkingEnabled']), this.scope, (result, error) => {
                    if (error) { finish(error); return; }
                    const enabled = result?.[0]?.deep_unpack?.() ?? result?.[0];
                    if (enabled !== false) {
                        const blocked = new Error(); blocked.name = 'NetworkRecoveryNeedsOffline'; finish(blocked); return;
                    }
                    if (this.client?.get_dbus_name_owner?.() !== record.owner) { finish(new Error('NetworkOwnerChanged')); return; }
                    const targets: AutoconnectEntry[] = [];
                    for (const entry of record.devices) {
                        const device = this.allDevices().find(d => nmDevicePath(d) === entry.path);
                        if (device && entry.autoconnect && !device.get_autoconnect()) targets.push({ device, autoconnect: true });
                    }
                    this.setAutoconnect(targets, this.scope, error => finish(error));
                });
        }
        get powerBusy(): boolean { return this.powerAction !== null; }
        get networkPowerBusy(): boolean { return this.powerAction === 'network'; }
        get wifiPowerBusy(): boolean { return this.powerAction === 'wifi'; }
        get wifiTarget(): boolean { return this.pendingPower.get('wifi') ??
            (this.powerAction === 'wifi' ? this.powerValue : this.wifiEnabled); }
        get networkingTarget(): boolean { return this.pendingPower.get('network') ??
            (this.powerAction === 'network' ? this.powerValue : this.networkingEnabled); }
        protected runPower(): void {
            if (!this.scope.alive || !this.ready || this.powerBusy || !this.pendingPower.size) return;
            const entry = this.pendingPower.entries().next().value;
            if (!entry) return;
            const [action, enabled] = entry;
            this.pendingPower.delete(action);
            const context = action === 'wifi' ? 'Wi-Fi toggle' : 'network power';
            if (!this.begin(context)) return;
            const owner = this.client.get_dbus_name_owner?.();
            if (!owner) {
                const error = new Error(); error.name = 'ServiceUnknown';
                this.end(context, error); return;
            }
            const scope = new Scope(), detach = this.scope.add(() => scope.destroy());
            this.powerRequest = { scope, owner, detach };
            this.powerAction = action; this.powerValue = enabled;
            dbusCall(Gio.DBus.system, owner, '/org/freedesktop/NetworkManager',
                action === 'wifi' ? 'org.freedesktop.DBus.Properties' : 'org.freedesktop.NetworkManager',
                action === 'wifi' ? 'Set' : 'Enable', action === 'wifi' ?
                    new GLib.Variant('(ssv)', ['org.freedesktop.NetworkManager', 'WirelessEnabled', new GLib.Variant('b', enabled)]) :
                    new GLib.Variant('(b)', [enabled]), scope, (_result, error) => {
                    scope.destroy(); detach(); this.powerRequest = null;
                    this.powerAction = null; this.end(context, error);
                    if (!error && this.pendingPower.get(action) === enabled) this.pendingPower.delete(action);
                    if (error && action === 'network' && enabled && this.pendingPower.get('wifi') === true)
                        this.pendingPower.delete('wifi');
                    if (error || !enabled) for (const [key, request] of this.pendingActivations)
                        if (action === 'network' || request.row.kind === 'wifi') this.pendingActivations.delete(key);
                    this.refresh();
                    this.runPower(); this.runActivations();
                    if (!error && action === 'wifi' && enabled) this.scan();
                });
        }
        protected runActivations(): void {
            for (const [key, request] of this.pendingActivations) {
                if (this.networkPowerBusy || !this.networkingEnabled ||
                    (request.row.kind === 'wifi' && (this.wifiPowerBusy || !this.wifiEnabled))) continue;
                this.pendingActivations.delete(key);
                const current = this.currentRow(request.row);
                const wantedConnection = !request.row.active && !request.row.connecting;
                if (current?.enabled && wantedConnection === !Boolean(current.active || current.connecting))
                    this.activate(current, request.advanced);
            }
        }
        get wifiConnecting(): boolean {
            return this.wifiDevices().some(d => this.deviceConnecting(d)) ||
                [...this.attempts.values()].some(a => a.row.kind === 'wifi' && !a.disconnecting);
        }
        protected deviceConnecting(device: Native): boolean {
            return device.state > this.nm.DeviceState.DISCONNECTED && device.state < this.nm.DeviceState.ACTIVATED;
        }
        protected vpnNeedsAuth(active: Native): boolean {
            const state = active?.get_vpn_state?.() ?? active?.vpn_state;
            return state != null && state === this.nm.VpnConnectionState?.NEED_AUTH;
        }
        protected deviceAvailable(device: Native): boolean {
            return device.get_managed?.() !== false && !device.firmware_missing &&
                ![this.nm.DeviceState.UNMANAGED, this.nm.DeviceState.UNAVAILABLE].includes(device.state);
        }
        protected wiredCarrier(device: Native): boolean {
            const capabilities = device.get_capabilities?.() ?? device.capabilities;
            const detection = this.nm.DeviceCapabilities?.CARRIER_DETECT;
            return (typeof capabilities === 'number' && detection !== undefined && !(capabilities & detection)) || Boolean(device.carrier);
        }
        protected deviceStatus(device: Native): string {
            if (!this.networkingEnabled) return _('Networking off');
            if (device.get_managed?.() === false || device.state === this.nm.DeviceState.UNMANAGED) return _('Unmanaged');
            if (device.firmware_missing) return _('Firmware missing');
            const wifi = device.get_device_type() === this.nm.DeviceType.WIFI;
            if (wifi && !this.hardwareEnabled) return _('Hardware blocked');
            if (wifi && !this.wifiEnabled) return _('Off');
            if (device.state === this.nm.DeviceState.NEED_AUTH) return _('Authentication required');
            if (this.deviceConnecting(device)) return _('Connecting...');
            // NM keeps a bridge port activated after its cable is pulled.
            const unplugged = device.get_device_type() === this.nm.DeviceType.ETHERNET && !this.wiredCarrier(device);
            if (device.state === this.nm.DeviceState.ACTIVATED) return unplugged ? _('Cable unplugged') : _('Connected');
            if (device.state === this.nm.DeviceState.DEACTIVATING) return _('Disconnecting...');
            if (device.state === this.nm.DeviceState.FAILED) return _('Connection failed');
            if (unplugged) return _('Cable unplugged');
            return device.state === this.nm.DeviceState.UNAVAILABLE ? _('Unavailable') : _('Disconnected');
        }
        protected fail(context: string, error: unknown): void {
            if (!this.scope.alive || operationCancelled(error)) return;
            super.fail(context, error);
            if (context === 'network connection') { this.unseenError = ''; Main.notifyError(_('Network'), this.error); }
        }
        /** Failures of connections NetworkManager started, by device, until that device connects. It retries
         *  on its own, so each one is announced once; a success makes its message obsolete. */
        private automaticFailures = new Map<string, string>();
        private waitingFailures = new Map<string, { timer: number; error: unknown }>();
        /** The first tries after waking up or changing place often fail seconds before one connects: wait for that. */
        protected automaticFailure(key: string, error: unknown, device: Native): void {
            const waiting = this.waitingFailures.get(key);
            if (waiting) { waiting.error = error; return; }
            const entry = { error, timer: 0 };
            const announce = (): void => {
                const usable = this.ready && this.networkingEnabled && this.allDevices().includes(device) && this.deviceAvailable(device);
                // Another try is running: its outcome decides.
                if (usable && this.deviceConnecting(device)) { entry.timer = this.scope.later(AUTOMATIC_FAILURE_WAIT, announce); return; }
                this.waitingFailures.delete(key);
                const message = operationError('network connection', entry.error);
                if (!usable || this.automaticFailures.get(key) === message) return;
                this.automaticFailures.set(key, message); this.fail('network connection', entry.error);
            };
            entry.timer = this.scope.later(AUTOMATIC_FAILURE_WAIT, announce);
            this.waitingFailures.set(key, entry);
        }
        private dropWaitingFailure(key: string): void {
            const waiting = this.waitingFailures.get(key);
            if (waiting) { this.scope.cancel(waiting.timer); this.waitingFailures.delete(key); }
        }
        protected automaticSuccess(key: string): void {
            this.dropWaitingFailure(key);
            const message = this.automaticFailures.get(key);
            this.automaticFailures.delete(key);
            if (message && this.error === message) this.clearError();
        }
        protected attemptKey(row: NetworkRow): string {
            return row.kind === 'vpn' ? 'vpn:' + row.key : row.device ? 'device:' + nmDevicePath(row.device) : 'profile:' + row.profile.get_uuid();
        }
        protected finishAttempt(attempt: NetworkAttempt, error?: unknown): void {
            if (this.attempts.get(attempt.key) !== attempt) return;
            this.attempts.delete(attempt.key); attempt.scope.destroy(); attempt.detach();
            this.end(attempt.key);
            if (error) this.fail('network connection', error);
            attempt.finished?.(error);
        }
        protected cancelAttempt(attempt: NetworkAttempt): void {
            const error = new Error(); error.name = 'Cancelled';
            this.finishAttempt(attempt, error);
        }
        protected cancelAttempts(kind?: 'wifi'): void {
            for (const [key, request] of this.pendingActivations)
                if (!kind || request.row.kind === kind) this.pendingActivations.delete(key);
            for (const attempt of [...this.attempts.values()])
                if (!kind || attempt.row.kind === kind) this.cancelAttempt(attempt);
        }
        protected startAttempt(row: NetworkRow, disconnecting: boolean,
            finished?: (error?: unknown) => void): NetworkAttempt | null {
            const key = this.attemptKey(row), previous = this.attempts.get(key);
            if (previous) this.cancelAttempt(previous);
            const owner = this.client?.get_dbus_name_owner?.();
            if (!owner) return null;
            if (!this.begin(key)) return null;
            this.automaticFailures.delete(key); this.dropWaitingFailure(key);
            const scope = new Scope();
            const attempt: NetworkAttempt = { key, row, owner, scope, disconnecting, active: null, timer: 0, armTimeout: () => {},
                detach: this.scope.add(() => scope.destroy()), finished };
            this.attempts.set(key, attempt);
            const armTimeout = (): void => {
                scope.cancel(attempt.timer); attempt.timer = 0;
                // Authentication belongs to NM's agent and may involve several password prompts.
                if (!attempt.disconnecting && (row.device?.state === this.nm.DeviceState.NEED_AUTH ||
                    this.vpnNeedsAuth(attempt.active))) return;
                attempt.timer = scope.later(attempt.disconnecting ? 15000 : 90000, () => {
                    const error = new Error(); error.name = 'TimedOut'; this.finishAttempt(attempt, error);
                });
            };
            attempt.armTimeout = armTimeout;
            if (row.device?.connect) scope.connect(row.device, 'state-changed', armTimeout);
            armTimeout(); return attempt;
        }
    }
}
