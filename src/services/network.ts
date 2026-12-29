// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    const SCAN_BURST = 250;
    const AP_SHOWN = new Set(['strength', 'ssid', 'flags', 'wpa-flags', 'rsn-flags']);
    /** NetworkManager client lifecycle, device refresh, Wi-Fi scans and activation. */
    export class NetworkService extends NetworkRows {
        constructor() {
            super();
            try {
                this.nm = imports.gi.NM;
                this.nm.Client.new_async(this.scope.cancellable, (_obj: Native, result: Native) => {
                    let client: Native;
                    try { client = this.nm.Client.new_finish(result); }
                    catch (error) { this.fail('NetworkManager initialization', error); return; }
                    if (!this.scope.alive) return;
                    this.client = client;
                    for (const signal of ['notify', 'device-added', 'device-removed', 'connection-added', 'connection-removed'])
                        this.scope.connect(client, signal, () => this.refresh());
                    this.scope.connect(client, 'notify::wireless-enabled', () => this.scan());
                    this.refresh();
                });
            } catch (error) { this.fail('NetworkManager initialization', error); }
        }
        protected allDevices(): Native[] { return this.client?.get_devices() || []; }
        protected wifiDevices(): Native[] {
            return this.allDevices().filter(d => d.get_device_type() === this.nm.DeviceType.WIFI);
        }
        private burst = 0;
        /** A scan reports each network around with several signals of its own: answer them together. */
        private refreshSoon(): void {
            if (!this.burst) this.burst = this.scope.later(SCAN_BURST, () => this.refresh());
        }
        protected refresh(): void {
            this.scope.cancel(this.burst); this.burst = 0;
            this.ready = Boolean(this.client?.get_nm_running());
            if (this.powerRequest && (!this.ready || this.client.get_dbus_name_owner?.() !== this.powerRequest.owner)) {
                const action = this.powerAction;
                this.powerRequest.scope.destroy(); this.powerRequest.detach(); this.powerRequest = null;
                this.powerAction = null; this.pendingPower.clear(); this.pendingActivations.clear();
                if (action) this.end(action === 'wifi' ? 'Wi-Fi toggle' : 'network power');
            }
            for (const [path, scan] of [...this.scans]) {
                if (!this.ready || !this.networkingEnabled || !this.wifiEnabled || !this.hardwareEnabled ||
                    !this.wifiDevices().some(d => nmDevicePath(d) === path)) {
                    const error = new Error(); error.name = 'Cancelled'; scan.finish(error);
                }
            }
            for (const attempt of [...this.attempts.values()]) {
                if (!this.ready || this.client.get_dbus_name_owner?.() !== attempt.owner || !this.networkingEnabled ||
                    (attempt.row.kind === 'wifi' && (!this.wifiEnabled || !this.hardwareEnabled)) ||
                    (attempt.row.device && !this.allDevices().includes(attempt.row.device)))
                    this.cancelAttempt(attempt);
            }
            const allDevices = this.ready ? this.allDevices() : [];
            for (const device of allDevices) {
                if (device.get_device_type() !== this.nm.DeviceType.ETHERNET || device.state !== this.nm.DeviceState.ACTIVATED) continue;
                const uuid = device.get_active_connection?.()?.get_uuid?.();
                if (uuid) this.lastWired.set(nmDevicePath(device), uuid);
            }
            const deviceSet = new Set(allDevices);
            for (const [key, request] of this.pendingActivations)
                if (!this.ready || (request.row.device && !deviceSet.has(request.row.device)))
                    this.pendingActivations.delete(key);
            const profiles = this.ready ? this.profiles() : [];
            const profileSet = new Set(profiles);
            const members: Native[] = this.ready ? [...allDevices, ...this.client.get_active_connections(), ...profiles] : [];
            const accessPoints = new Set<Native>();
            // Observe only the active access points in the panel. Observe scan results while open.
            if (this.ready) for (const device of this.wifiDevices()) {
                const active = device.get_active_access_point();
                if (active) accessPoints.add(active);
                if (this.scanOpen) for (const ap of device.get_access_points()) accessPoints.add(ap);
            }
            const current = new Set([...members, ...accessPoints]);
            for (const [object, scope] of this.members) {
                if (!current.has(object)) { scope.destroy(); this.members.delete(object); }
            }
            for (const object of current) {
                if (this.members.has(object) || typeof object.connect !== 'function') continue;
                const scope = new Scope(); this.members.set(object, scope);
                if (accessPoints.has(object)) {
                    // Not 'last-seen' or the bit rate: nothing on screen shows them.
                    scope.connect(object, 'notify', (_ap: Native, property: Native) => {
                        if (!property || AP_SHOWN.has(property.name)) this.refreshSoon();
                    });
                    continue;
                }
                scope.connect(object, 'notify', (_object: Native, property: Native) => {
                    if (property?.name === 'access-points') this.refreshSoon(); else this.refresh();
                });
                if (object instanceof this.nm.Device) scope.connect(object, 'state-changed',
                    (_device: Native, state: number, oldState: number, reason: number) => {
                        const key = 'device:' + nmDevicePath(object);
                        if (state === this.nm.DeviceState.ACTIVATED) this.automaticSuccess(key);
                        if (state !== oldState && state === this.nm.DeviceState.FAILED) {
                            const attempt = this.attempts.get(key);
                            const error = this.activationError(0, object, reason);
                            if (attempt) {
                                if (!attempt.disconnecting) this.finishAttempt(attempt, error);
                            } else this.automaticFailure(key, error, object);
                        }
                        this.refresh();
                    });
                if (profileSet.has(object)) scope.connect(object, 'changed', () => this.refresh());
                if (object instanceof this.nm.DeviceWifi) {
                    scope.connect(object, 'access-point-added', () => this.refreshSoon());
                    scope.connect(object, 'access-point-removed', () => this.refreshSoon());
                }
            }
            this.changed();
            this.runActivations();
        }

        get wifiAdapters(): Array<{ name: string; detail: string }> {
            if (!this.ready) return [];
            return this.wifiDevices().map(device => {
                const ap = device.get_active_access_point();
                let connection = '';
                if (ap) {
                    try {
                        const ssid = ap.get_ssid();
                        if (ssid && ssid.get_size())
                            connection = cleanLabel(this.nm.utils_ssid_to_utf8(ssid.get_data()));
                    } catch (error) { report('Wi-Fi adapter status', error); }
                }
                const detail = (device.state === this.nm.DeviceState.ACTIVATED && connection) || this.deviceStatus(device);
                return { name: cleanLabel(device.get_iface(), _('Wi-Fi interface')), detail };
            });
        }
        get hasWifi(): boolean { return this.ready && this.wifiDevices().length > 0; }
        get hasNonWifiHardware(): boolean {
            if (!this.ready) return false;
            const { WIFI, WIFI_P2P, LOOPBACK } = this.nm.DeviceType;
            return this.allDevices().some(device =>
                ![WIFI, WIFI_P2P, LOOPBACK].includes(device.get_device_type()) && !device.is_software?.());
        }
        get hasInterfaces(): boolean {
            return this.ready && this.allDevices().some(device => device.get_device_type() !== this.nm.DeviceType.LOOPBACK);
        }
        scan(force = false): void {
            if (!this.ready || !this.networkingEnabled || !this.wifiEnabled || !this.hardwareEnabled || !this.scanOpen) return;
            const now = this.nm.utils_get_timestamp_msec?.() ?? GLib.get_monotonic_time() / 1000;
            const devices = this.wifiDevices().filter(device => {
                const path = nmDevicePath(device);
                const completed = this.nm.utils_get_timestamp_msec ? Number(device.get_last_scan?.() ?? -Infinity) : -Infinity;
                return this.deviceAvailable(device) && !this.scans.has(path) &&
                    (force || (!this.deviceConnecting(device) && now - Math.max(completed,
                        this.lastScan.get(path) ?? -Infinity) >= 20000));
            });
            if (!devices.length) {
                if (force && !this.scans.size) {
                    this.wifiRefresh.start(); const error = new Error(); error.name = 'NotReady';
                    this.wifiRefresh.finish(error);
                }
                return;
            }
            if (!this.scans.size) { this.scanError = null; this.scanRequestOnly = false; this.wifiRefresh.start(); }
            let issuing = true;
            const settled = (): void => {
                if (!issuing && !this.scans.size) this.wifiRefresh.finish(this.scanError,
                    this.scanRequestOnly ? _('Scan requested') : '');
            };
            for (const device of devices) {
                const path = nmDevicePath(device);
                const scope = new Scope(), detach = this.scope.add(() => scope.destroy());
                this.lastScan.set(path, now);
                const tracked = typeof device.get_last_scan === 'function' || typeof device.last_scan === 'number';
                if (!tracked) this.scanRequestOnly = true;
                const lastScan = (): number => Number(device.get_last_scan?.() ?? device.last_scan);
                const previous = tracked ? lastScan() : -1;
                let accepted = false;
                const finish = (error?: unknown): void => {
                    if (this.scans.get(path)?.scope !== scope) return;
                    this.scans.delete(path); scope.destroy(); detach();
                    if (error) {
                        const native = error as Native;
                        const notAllowed = this.nm.DeviceError?.NOT_ALLOWED ?? this.nm.DeviceError?.NOTALLOWED;
                        if (notAllowed !== undefined && typeof this.nm.device_error_quark === 'function' &&
                            native.matches?.(this.nm.device_error_quark(), notAllowed)) {
                            error = new Error(); (error as Error).name = 'RefreshBusy';
                        }
                        this.scanError = error;
                        if (this.scope.alive && !operationCancelled(error)) report('Wi-Fi scan', error);
                    }
                    settled();
                    if (this.scope.alive) this.refresh();
                };
                this.scans.set(path, { scope, finish });
                const check = (): void => { if (accepted && lastScan() > previous) finish(); };
                if (tracked) scope.connect(device, 'notify::last-scan', check);
                scope.later(25000, () => { const error = new Error(); error.name = 'TimedOut'; finish(error); });
                try {
                    device.request_scan_async(scope.cancellable, (d: Native, result: Native) => {
                        try { if (d.request_scan_finish(result) === false) throw new Error('ScanFailed'); }
                        catch (error) { finish(error); return; }
                        if (!scope.alive) return;
                        accepted = true;
                        if (tracked) check(); else finish();
                    });
                } catch (error) { finish(error); }
            }
            issuing = false; settled();
        }
        activate(row: NetworkRow, advanced: (device: Native, ap: Native) => void,
            completion?: { scope: Scope; done: (error?: unknown) => void }): void {
            if (!this.ready || !this.networkingEnabled || !row.enabled) {
                completion?.done(new Error('NetworkActivationFailed')); return;
            }
            const current = this.currentRow(row);
            if (!current?.enabled || current.active !== row.active || Boolean(current.connecting) !== Boolean(row.connecting)) {
                completion?.done(new Error('NetworkActivationFailed')); return;
            }
            row = current;
            // Started from the saved profile alone: NetworkManager creates and removes the interface.
            const software = row.kind === 'vpn' || row.kind === 'virtual';
            const pending = this.attempts.get(this.attemptKey(row));
            if (pending && !pending.active && !pending.disconnecting &&
                (software || ((row.active || row.connecting) &&
                    (!row.device || (!this.deviceConnecting(row.device) && row.device.state !== this.nm.DeviceState.ACTIVATED))))) {
                pending.cancelRequested = Boolean(row.connecting); this.changed(); completion?.done(); return;
            }
            if (this.networkPowerBusy || (row.kind === 'wifi' && this.wifiPowerBusy)) {
                this.pendingActivations.set(this.attemptKey(row), { row, advanced });
                if (row.kind === 'wifi' && !row.active && !row.connecting && !this.wifiTarget)
                    this.setWifiEnabled(true);
                completion?.done(); return;
            }
            let profile = row.profile;
            if (row.kind === 'wifi') {
                try { profile = row.profile || this.profilesFor(row)[0]; }
                catch (error) { this.fail('network connection', error); completion?.done(error); return; }
                const flags = this.nm['80211ApSecurityFlags'];
                const enterprise = flags.KEY_MGMT_802_1X | flags.KEY_MGMT_EAP_SUITE_B_192;
                if (!profile && !row.active && !row.connecting && ((row.accessPoint.wpa_flags | row.accessPoint.rsn_flags) & enterprise)) {
                    advanced(row.device, row.accessPoint); completion?.done(); return;
                }
                row = { ...row, profile };
            }
            const softwareActive = software ? row.activeConnection || this.activeFor(row.key) || this.attempts.get(this.attemptKey(row))?.active : null;
            const disconnecting = Boolean(row.active || row.connecting);
            const attempt = this.startAttempt(row, disconnecting, completion?.done);
            if (!attempt) { completion?.done(new Error('NetworkActivationFailed')); return; }
            if (row.kind === 'wired' && disconnecting) {
                const others = this.wiredRows.filter(other => other.key !== row.key && (other.active || other.connecting));
                this.wiredInUse = new Set((others.length ? others : [row]).map(other => other.key));
            }
            if (completion) {
                const detach = completion.scope.add(() => this.cancelAttempt(attempt));
                attempt.scope.add(detach);
            }
            const done = (object: Native, result: Native, method: string): void => {
                try {
                    const active = object[method](result);
                    if (!attempt.scope.alive) return;
                    if (disconnecting) this.finishAttempt(attempt);
                    else if (attempt.cancelRequested) {
                        if (!active) throw new Error('NetworkActivationFailed');
                        attempt.active = active; attempt.disconnecting = true;
                        attempt.armTimeout();
                        this.client.deactivate_connection_async(active, attempt.scope.cancellable, (c: Native, r: Native) => {
                            try { c.deactivate_connection_finish(r); this.finishAttempt(attempt); }
                            catch (error) { this.finishAttempt(attempt, error); }
                            if (this.scope.alive) this.refresh();
                        });
                    } else {
                        if (row.kind === 'virtual') this.connectPorts(profile);
                        this.watchActivation(attempt, active);
                    }
                } catch (error) { if (attempt.scope.alive) this.finishAttempt(attempt, error); }
                if (this.scope.alive) this.refresh();
            };
            const cancel = attempt.scope.cancellable;
            try {
                if (software) {
                    const active = softwareActive;
                    if (disconnecting && active) this.client.deactivate_connection_async(active, cancel,
                        (c: Native, r: Native) => done(c, r, 'deactivate_connection_finish'));
                    else if (row.profile) this.client.activate_connection_async(row.profile, null, null, cancel,
                        (c: Native, r: Native) => done(c, r, 'activate_connection_finish'));
                    else { const error = new Error(); error.name = 'NoSuchDevice'; this.finishAttempt(attempt, error); }
                    return;
                }
                if (disconnecting) {
                    row.device.disconnect_async(cancel, (d: Native, r: Native) => done(d, r, 'disconnect_finish'));
                    return;
                }
                const path = row.accessPoint?.get_path() || null;
                if (profile) {
                    this.client.activate_connection_async(profile, row.device, path, cancel,
                        (c: Native, r: Native) => done(c, r, 'activate_connection_finish'));
                } else {
                    const connection = new this.nm.SimpleConnection();
                    const setting = new this.nm.SettingConnection({ id: row.name,
                        uuid: GLib.uuid_string_random(), type: row.kind === 'wifi' ? '802-11-wireless' : '802-3-ethernet',
                        autoconnect: true });
                    setting.add_permission('user', GLib.get_user_name(), null);
                    connection.add_setting(setting);
                    if (row.kind === 'wifi') {
                        connection.add_setting(new this.nm.SettingWireless({ ssid: row.accessPoint.get_ssid() }));
                        if (row.secure) {
                            const flags = this.nm['80211ApSecurityFlags'], security = row.accessPoint.wpa_flags | row.accessPoint.rsn_flags;
                            // NM completes key management from the AP and adapter; we only assign secret ownership.
                            const options: Record<string, Native> = {};
                            if (security & (flags.KEY_MGMT_PSK | flags.KEY_MGMT_SAE)) options.psk_flags = this.nm.SettingSecretFlags.AGENT_OWNED;
                            else if (!security) options.wep_key_flags = this.nm.SettingSecretFlags.AGENT_OWNED;
                            connection.add_setting(new this.nm.SettingWirelessSecurity(options));
                        }
                    } else connection.add_setting(new this.nm.SettingWired());
                    this.client.add_and_activate_connection_async(connection, row.device, path, cancel,
                        (c: Native, r: Native) => done(c, r, 'add_and_activate_connection_finish'));
                }
            } catch (error) { this.finishAttempt(attempt, error); }
        }
        /** After its user turned a bridge off, NetworkManager brings it back without its ports: "connected" to nothing.
         *  They start with it, not after it, because a bridge that asks for an address needs them. */
        private connectPorts(network: Native): void {
            for (const { profile, device } of this.idlePorts(network))
                this.client.activate_connection_async(profile, device, null, this.scope.cancellable, (client: Native, result: Native) => {
                    try { client.activate_connection_finish(result); } catch (error) { this.fail('network connection', error); }
                });
        }
        protected watchActivation(attempt: NetworkAttempt, active: Native): void {
            if (!active || typeof active.connect !== 'function' || typeof active.get_state !== 'function')
                throw new Error('NetworkActivationFailed');
            attempt.active = active;
            if (attempt.row.kind === 'vpn' && (typeof active.get_vpn_state === 'function' || active.vpn_state != null)) {
                attempt.scope.connect(active, 'vpn-state-changed', () => { attempt.armTimeout(); this.changed(); });
                attempt.armTimeout();
            }
            const check = (state: number, reason = 0): void => {
                if (state === this.nm.ActiveConnectionState.ACTIVATED) { this.finishAttempt(attempt); return; }
                // DEACTIVATING can precede a final, more specific reason. Wait for NM's terminal state.
                if (state !== this.nm.ActiveConnectionState.DEACTIVATED) return;
                this.finishAttempt(attempt, this.activationError(reason, attempt.row.device));
            };
            attempt.scope.connect(active, 'state-changed', (_active: Native, state: number, reason: number) => check(state, reason));
            check(active.get_state());
        }
        protected activationError(reason: number, device: Native, deviceReason = device?.get_state_reason?.() ?? device?.state_reason): Error {
            const reasons = this.nm.ActiveConnectionStateReason, deviceReasons = this.nm.DeviceStateReason;
            const error = new Error();
            error.name = reason === reasons.NO_SECRETS || reason === reasons.LOGIN_FAILED ||
                (deviceReasons && deviceReason === deviceReasons.NO_SECRETS) ? 'NoSecrets' :
                reason === reasons.CONNECT_TIMEOUT || reason === reasons.SERVICE_START_TIMEOUT ? 'TimedOut' :
                reason === reasons.USER_DISCONNECTED || (deviceReasons && deviceReason === deviceReasons.USER_REQUESTED) ? 'Cancelled' :
                // The VPN plugin is missing, crashed or refused to start: name the VPN service, not the network.
                reason === reasons.SERVICE_START_FAILED || reason === reasons.SERVICE_STOPPED ? 'VpnServiceFailed' : 'NetworkActivationFailed';
            if (error.name === 'NetworkActivationFailed') {
                if (deviceReasons && deviceReason != null) {
                    if (deviceReason === deviceReasons.SSID_NOT_FOUND) error.name = 'WifiNetworkNotFound';
                    else if ([deviceReasons.IP_CONFIG_UNAVAILABLE, deviceReasons.IP_CONFIG_EXPIRED,
                        deviceReasons.DHCP_START_FAILED, deviceReasons.DHCP_ERROR, deviceReasons.DHCP_FAILED].includes(deviceReason))
                        error.name = 'NetworkAddressFailed';
                    else if (deviceReason === deviceReasons.CARRIER) error.name = 'NetworkLinkLost';
                }
                if (reason === reasons.IP_CONFIG_INVALID) error.name = 'NetworkAddressFailed';
            }
            return error;
        }
        destroy(): void {
            this.cancelAttempts(); this.powerAction = null; this.pendingPower.clear();
            super.destroy();
            this.powerRequest = null;
            for (const scope of this.members.values()) scope.destroy();
            this.members.clear(); this.scans.clear(); this.lastScan.clear(); this.lastWired.clear(); this.wiredInUse.clear(); this.scanViews.clear(); this.scanOpen = false; this.client = null;
        }
    }
}
