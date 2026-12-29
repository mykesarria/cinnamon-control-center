// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Read models for the UI: status, icons, interface/VPN/Wi-Fi rows and simple toggles. */
    export abstract class NetworkRows extends NetworkState {
        get wifiEnabled(): boolean { return Boolean(this.client?.wireless_enabled); }
        // Global networking toggle, independent of Wi-Fi radio and of whichever
        // connection NetworkManager chooses as primary. Never change priorities.
        get networkingEnabled(): boolean {
            if (!this.ready) return false;
            if (typeof this.client.get_networking_enabled === 'function')
                return Boolean(this.client.get_networking_enabled());
            return Boolean(this.client.networking_enabled);
        }
        setNetworkingEnabled(enabled: boolean): void {
            if (!this.ready || (!this.powerBusy && this.networkingEnabled === enabled)) return;
            if (!enabled) this.cancelAttempts();
            // NetworkingEnabled is read-only; queue Enable(b), preserving the latest choice.
            this.pendingPower.set('network', enabled); this.runPower(); this.changed();
        }
        get hardwareEnabled(): boolean { return Boolean(this.client?.wireless_hardware_enabled); }
        protected linkDevices(): Native[] {
            // veth pairs (one per Docker/LXC container or VM) and dummy links are plumbing: never a
            // network the user picks, and always "connected", so they would fake connectivity.
            const { LOOPBACK, WIFI_P2P, VETH, DUMMY } = this.nm.DeviceType;
            return this.allDevices().filter(d => {
                const type = d.get_device_type();
                return type !== LOOPBACK && (VETH === undefined || type !== VETH) && (DUMMY === undefined || type !== DUMMY) &&
                    (type !== WIFI_P2P || d.state === this.nm.DeviceState.ACTIVATED);
            });
        }
        protected virtualType(device: Native): string {
            const { BRIDGE, OVS_BRIDGE, VLAN, TUN, IP_TUNNEL, VXLAN } = this.nm.DeviceType;
            switch (device.get_device_type()) {
                case BRIDGE: case OVS_BRIDGE: return _('Bridge');
                case VLAN: return _('VLAN');
                case TUN: case IP_TUNNEL: case VXLAN: return _('Tunnel');
                default: return '';
            }
        }
        /** Kind of virtual network a saved profile creates; empty for any other profile. */
        private virtualProfileType(profile: Native): string {
            switch (profile.get_connection_type?.()) {
                case 'bridge': case 'ovs-bridge': return _('Bridge');
                case 'vlan': return _('VLAN');
                case 'tun': case 'ip-tunnel': case 'vxlan': return _('Tunnel');
                default: return '';
            }
        }
        /** NetworkManager only mirrors networks made by libvirt or Docker: turning one off here breaks what uses it. */
        private createdElsewhere(profile: Native, active: Native): boolean {
            const flags = this.nm.SettingsConnectionFlags, external = this.nm.ActivationStateFlags?.EXTERNAL ?? 0;
            const mirrored = flags ? flags.NM_GENERATED | flags.VOLATILE | flags.EXTERNAL : 0;
            return Boolean((profile?.get_flags?.() ?? 0) & mirrored || (active?.get_state_flags?.() ?? 0) & external);
        }
        /** Saved virtual networks, on or off, and the active ones that other programs created. */
        get virtualRows(): NetworkRow[] {
            if (!this.ready) return [];
            const rows: NetworkRow[] = [], saved = new Set<string>();
            for (const profile of this.profiles()) {
                const type = this.virtualProfileType(profile), key: string = profile.get_uuid();
                const current = this.activeFor(key);
                if (!type || this.createdElsewhere(profile, current)) continue;
                saved.add(key);
                const states = this.nm.ActiveConnectionState, state = current?.get_state?.() ?? current?.state;
                const pending = this.attempts.get('virtual:' + key), stopping = Boolean(pending?.disconnecting || pending?.cancelRequested);
                const usable = this.networkingEnabled && !stopping;
                const active = usable && state === states.ACTIVATED;
                const connecting = usable && !active && (state === states.ACTIVATING || Boolean(pending));
                const name = cleanLabel(profile.get_id(), _('Network')), iface = cleanLabel(profile.get_interface_name?.() || '');
                rows.push({ key, name, detail: [type, iface !== name && iface, !this.networkingEnabled ? _('Networking off') :
                    stopping || state === states.DEACTIVATING ? _('Disconnecting...') : active ? _('Connected') :
                    connecting ? _('Connecting...') : _('Disconnected')].filter(Boolean).join(' · '),
                    icon: 'network-workgroup-symbolic', active, connecting, enabled: this.networkingEnabled,
                    kind: 'virtual', profile, activeConnection: current || pending?.active });
            }
            for (const device of this.allDevices()) {
                if (device.state !== this.nm.DeviceState.ACTIVATED) continue;
                const type = this.virtualType(device);
                if (!type) continue;
                const connection = device.get_active_connection?.();
                if (connection?.get_vpn?.() || ['vpn', 'wireguard'].includes(connection?.get_connection_type?.()) ||
                    saved.has(connection?.get_uuid?.())) continue;
                rows.push({ key: nmDevicePath(device), name: cleanLabel(device.get_iface(), _('Network')),
                    detail: type + (this.createdElsewhere(connection?.get_connection?.(), connection) ? ' · ' + _('Created by another program') : ''),
                    icon: 'network-workgroup-symbolic', active: true, enabled: false, kind: 'virtual' });
            }
            return rows.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
        }
        get otherInterfaces(): InterfaceRow[] {
            if (!this.ready) return [];
            const { WIFI, ETHERNET, WIREGUARD } = this.nm.DeviceType;
            return this.linkDevices().filter(d => ![WIFI, ETHERNET, WIREGUARD].includes(d.get_device_type()) && !this.virtualType(d))
                .map(d => ({ key: nmDevicePath(d), name: cleanLabel(d.get_iface(), _('Network')),
                    detail: this.deviceStatus(d), icon: d.get_device_type() === this.nm.DeviceType.MODEM ?
                        'network-cellular-symbolic' : 'network-wired-symbolic', active: d.state === this.nm.DeviceState.ACTIVATED }));
        }
        get connectivityStatus(): string {
            if (!this.connected || this.client?.connectivity_check_enabled === false) return '';
            const state = this.client?.get_connectivity?.() ?? this.client?.connectivity;
            return state === 1 ? _('No internet access') : state === 2 ? _('Sign in to network') :
                state === 3 ? _('Limited connectivity') : '';
        }
        protected primaryDevices(primary: Native): Native[] {
            const devices: Native[] = primary?.get_devices?.() || [];
            const wg = this.nm?.DeviceType?.WIREGUARD;
            const tun = this.nm?.DeviceType?.TUN;
            if (devices.some(d => d.get_device_type() !== wg && d.get_device_type() !== tun)) return devices;
            const specific = primary?.get_specific_object?.();
            const underlying = typeof specific === 'string' && specific ? this.client?.get_active_connections?.()
                .find((a: Native) => a.get_path?.() === specific)?.get_devices?.() : null;
            return underlying?.length ? underlying : devices;
        }
        connectivityStatusFor(kind: 'wired' | 'wifi'): string {
            const type = kind === 'wifi' ? this.nm?.DeviceType.WIFI : this.nm?.DeviceType.ETHERNET;
            return this.primaryDevices(this.client?.get_primary_connection()).some((device: Native) =>
                device.get_device_type() === type && device.state === this.nm.DeviceState.ACTIVATED) ? this.connectivityStatus : '';
        }
        get portal(): boolean { return this.connected && this.client?.connectivity_check_enabled !== false &&
            (this.client?.get_connectivity?.() ?? this.client?.connectivity) === 2; }
        get portalUri(): string {
            const uri = this.client?.get_connectivity_check_uri?.() ?? this.client?.connectivity_check_uri;
            return this.portal && typeof uri === 'string' && /^https?:\/\/[^\s\x00-\x1f]+$/i.test(uri) ? uri : '';
        }
        /** Devices that can make the host "connected". A bridge, VLAN or tunnel counts only while it
         *  carries the primary connection: libvirt's virbr0 or Docker's bridge stay "connected
         *  (externally)" with no route out, and must not read as connectivity. */
        protected uplinkDevices(): Native[] {
            const primary = this.primaryDevices(this.client?.get_primary_connection?.());
            return this.linkDevices().filter(d => !this.virtualType(d) || primary.includes(d));
        }
        get connected(): boolean {
            return this.networkingEnabled && this.uplinkDevices().some(d => d.state === this.nm.DeviceState.ACTIVATED);
        }
        get connecting(): boolean {
            return this.networkingEnabled && this.uplinkDevices().some(d =>
                d.state > this.nm.DeviceState.DISCONNECTED && d.state < this.nm.DeviceState.ACTIVATED);
        }
        get icon(): string {
            if (!this.connected && !this.connecting) return 'network-offline-symbolic';
            const primary = this.client?.get_primary_connection();
            const wg = this.nm?.DeviceType?.WIREGUARD, tun = this.nm?.DeviceType?.TUN;
            const device = this.primaryDevices(primary).find(d => d.get_device_type() !== wg && d.get_device_type() !== tun) ||
                this.uplinkDevices().find(d => (this.connected ? d.state === this.nm.DeviceState.ACTIVATED : this.deviceConnecting(d)));
            if (this.connected && this.connectivityStatus) return device?.get_device_type() === this.nm.DeviceType.WIFI ?
                'network-wireless-no-route-symbolic' : 'network-wired-no-route-symbolic';
            if (device?.get_device_type() === this.nm.DeviceType.MODEM)
                return this.connected ? 'network-cellular-symbolic' : 'network-cellular-acquiring-symbolic';
            if (!this.connected && device) return device.get_device_type() === this.nm.DeviceType.WIFI
                ? 'network-wireless-acquiring-symbolic' : 'network-wired-acquiring-symbolic';
            if (device?.get_device_type() === this.nm?.DeviceType.WIFI) {
                const ap = device.get_active_access_point();
                return ap ? wifiIcon(ap.strength) : 'network-wireless-symbolic';
            }
            return this.connected ? 'network-wired-symbolic' : 'network-offline-symbolic';
        }
        get summary(): string {
            if (!this.ready) return _('Service unavailable');
            if (!this.networkingEnabled) return _('Off');
            if (this.connecting) return _('Connecting...');
            const primary = this.client.get_primary_connection();
            if (this.connected) return (primary ? cleanLabel(primary.get_id(), _('Connected')) : _('Connected')) +
                (this.connectivityStatus ? ' · ' + this.connectivityStatus : '');
            if (this.hasWifi && !this.hardwareEnabled) return _('Blocked by hardware');
            if (this.hasWifi && !this.wifiEnabled) return _('Wi-Fi off');
            return _('Disconnected');
        }
        protected profiles(): Native[] { return this.client?.get_connections() || []; }
        protected profilesFor(row: { kind: string; device?: Native; accessPoint?: Native }): Native[] {
            const profiles: Native[] = row.device?.get_available_connections() || [];
            const timestamp = (profile: Native): number => Number(profile.get_setting_connection?.()?.timestamp || 0);
            // Off and on again must return to the same wired profile. Timestamps cannot tell: libnm keeps
            // the one read when the profile appeared. A cable used by a bridge often keeps its old plain
            // profile with the same address, which conflicts with the bridge that is still up.
            const last = row.kind === 'wired' ? this.lastWired.get(nmDevicePath(row.device)) : undefined;
            const preference = (profile: Native): number => row.kind !== 'wired' ? 0 :
                last !== undefined && profile.get_uuid?.() === last ? 2 : this.controllerActive(profile) ? 1 : 0;
            return profiles.filter(profile => row.kind !== 'wifi' || row.accessPoint.connection_valid(profile))
                .sort((a, b) => preference(b) - preference(a) || timestamp(b) - timestamp(a) || cleanLabel(a.get_id?.()).localeCompare(cleanLabel(b.get_id?.())));
        }
        private controllerOf(profile: Native): string {
            const setting = profile.get_setting_connection?.();
            return (setting?.get_controller?.() ?? setting?.get_master?.()) || '';
        }
        /** Automatic port profiles of a virtual network whose device is idle: nothing in use is replaced.
         *  A device the user disconnected has autoconnect off, one that went down with its bridge does not. */
        protected idlePorts(network: Native): Array<{ profile: Native; device: Native }> {
            const names = [network.get_uuid(), network.get_interface_name?.()].filter(Boolean);
            const ports: Array<{ profile: Native; device: Native }> = [];
            for (const device of this.allDevices()) {
                if (device.state !== this.nm.DeviceState.DISCONNECTED || device.get_autoconnect?.() === false) continue;
                const profile = this.profilesFor({ kind: 'virtual', device }).find(port => names.includes(this.controllerOf(port)) &&
                    port.get_setting_connection?.()?.get_autoconnect?.() !== false);
                if (profile) ports.push({ profile, device });
            }
            return ports;
        }
        /** Whether a port profile's bridge or bond (named by interface or UUID) is already up. */
        private controllerActive(profile: Native): boolean {
            const controller = this.controllerOf(profile);
            return Boolean(controller) && this.allDevices().some(device => device.state === this.nm.DeviceState.ACTIVATED &&
                (device.get_iface() === controller || device.get_active_connection?.()?.get_uuid?.() === controller));
        }
        profileRows(row: NetworkRow): NetworkRow[] {
            const profiles = this.profilesFor(row);
            if (profiles.length < 2) return [row];
            const activeId = row.device.get_active_connection?.()?.get_uuid();
            const pending = this.attempts.get(this.attemptKey(row));
            const pendingId = pending?.row.profile?.get_uuid() || activeId;
            const rows = profiles.map(profile => {
                const active = row.active && profile.get_uuid() === activeId;
                const connecting = !pending?.disconnecting && row.connecting && profile.get_uuid() === pendingId;
                const detail = active ? this.deviceStatus(row.device) : connecting ?
                    (row.device.state === this.nm.DeviceState.NEED_AUTH ? _('Authentication required') : _('Connecting...')) :
                    pending?.disconnecting && profile.get_uuid() === activeId ? _('Disconnecting...') :
                    row.active || row.connecting ? _('Disconnected') : row.secure ? _('Secured') : _('Open network');
                const text = cleanLabel(profile.get_id()) + ' · ' + detail;
                return { ...row, key: row.key + ':profile:' + profile.get_uuid(), baseKey: row.key,
                    profile, active, connecting: Boolean(connecting), detail: text,
                    accessibleDetail: row.accessibleDetail ? row.accessibleDetail.split(' · ')[0] + ' · ' + text : undefined };
            }).sort((a, b) => Number(b.active) - Number(a.active) || Number(b.connecting) - Number(a.connecting));
            // An active private profile may be inaccessible, but its disconnect action must remain available.
            if (row.active && !rows.some(choice => choice.active)) return [row, ...rows];
            return rows;
        }
        protected currentRow(row: NetworkRow): NetworkRow | undefined {
            const current = (row.kind === 'vpn' ? this.vpnRows : row.kind === 'virtual' ? this.virtualRows : this.rows).find(candidate => candidate.key === (row.baseKey || row.key));
            return row.baseKey && current ? this.profileRows(current).find(candidate => candidate.key === row.key) : current;
        }
        protected activeFor(uuid: string): Native {
            return this.client?.get_active_connections().find((a: Native) => a.get_uuid() === uuid);
        }
        get vpnRows(): NetworkRow[] {
            if (!this.ready) return [];
            const profiles = new Map<string, Native>(this.profiles().filter(p => ['vpn', 'wireguard'].includes(p.get_connection_type()))
                .map(p => [p.get_uuid(), p] as [string, Native]));
            const actives = new Map<string, Native>();
            for (const active of this.client.get_active_connections())
                if ((active.get_vpn?.() || ['vpn', 'wireguard'].includes(active.get_connection_type?.())) &&
                    (active.get_state?.() ?? active.state) !== this.nm.ActiveConnectionState.DEACTIVATED) actives.set(active.get_uuid(), active);
            return [...new Set([...profiles.keys(), ...actives.keys()])].map(key => {
                const profile = profiles.get(key), pending = this.attempts.get('vpn:' + key);
                const active = actives.get(key) || this.activeFor(key) || pending?.active;
                return { key, name: cleanLabel(profile?.get_id() || active?.get_id(), _('VPN')),
                    detail: !this.networkingEnabled ? _('Disconnected') : pending?.disconnecting || pending?.cancelRequested ? _('Disconnecting...') :
                        active?.state === this.nm.ActiveConnectionState.ACTIVATED ? _('Connected') :
                        this.vpnNeedsAuth(active) ? _('Authentication required') :
                        active?.state === this.nm.ActiveConnectionState.ACTIVATING || pending ? _('Connecting...') : _('Disconnected'),
                    icon: 'network-vpn-symbolic', active: this.networkingEnabled && !pending?.disconnecting && !pending?.cancelRequested &&
                        active?.state === this.nm.ActiveConnectionState.ACTIVATED,
                    connecting: this.networkingEnabled && !pending?.disconnecting && !pending?.cancelRequested &&
                        (active?.state === this.nm.ActiveConnectionState.ACTIVATING || Boolean(pending)),
                    enabled: this.networkingEnabled && Boolean(profile || active),
                    kind: 'vpn' as const, profile, activeConnection: active };
            });
        }
        get vpnActive(): boolean { return this.vpnRows.some(r => r.active); }
        get wiredRows(): NetworkRow[] {
            if (!this.ready) return [];
            return this.allDevices().filter(device => device.get_device_type() === this.nm.DeviceType.ETHERNET &&
                !device.is_software?.()).map(device => {
                const pending = this.attempts.get('device:' + nmDevicePath(device));
                const connected = this.networkingEnabled && !pending?.disconnecting && device.state === this.nm.DeviceState.ACTIVATED;
                const connecting = this.networkingEnabled && !pending?.disconnecting && (this.deviceConnecting(device) || Boolean(pending && !pending.disconnecting));
                return { key: nmDevicePath(device), name: _('Ethernet') + ' · ' + cleanLabel(device.get_iface()),
                    detail: !this.networkingEnabled ? _('Networking off') : pending?.disconnecting ? _('Disconnecting...') :
                        connecting && device.state !== this.nm.DeviceState.NEED_AUTH ? _('Connecting...') : this.deviceStatus(device),
                    icon: 'network-wired-symbolic', active: connected, connecting,
                    enabled: this.networkingEnabled &&
                        this.deviceAvailable(device) && Boolean(this.wiredCarrier(device) || connected || connecting),
                    kind: 'wired' as const, device, profile: this.profilesFor({ kind: 'wired', device })[0] };
            });
        }
        toggleWired(): void {
            if (!this.scope.alive || !this.ready || !this.networkingEnabled) return;
            const rows = this.wiredRows;
            const active = rows.filter(row => row.enabled && (row.active || row.connecting));
            if (active.length) {
                for (const row of active) this.activate(row, () => {});
                this.wiredInUse = new Set(active.map(row => row.key));
                return;
            }
            const usable = rows.filter(row => row.enabled), before = usable.filter(row => this.wiredInUse.has(row.key));
            const first = usable.find(row => this.lastWired.has(row.key)) || usable.find(row => row.profile) || usable[0];
            for (const row of before.length ? before : first ? [first] : []) this.activate(row, () => {});
        }
        toggleVpn(): void {
            if (!this.scope.alive || !this.ready || !this.networkingEnabled) return;
            const rows = this.vpnRows;
            const active = rows.filter(row => row.enabled && (row.active || row.connecting));
            if (active.length) {
                for (const row of active) this.activate(row, () => {});
                return;
            }
            const timestamp = (row: NetworkRow): number => Number(row.profile?.get_setting_connection?.()?.timestamp || 0);
            const target = rows.filter(row => row.enabled && row.profile)
                .sort((a, b) => timestamp(b) - timestamp(a) || a.name.localeCompare(b.name))[0];
            if (target) this.activate(target, () => {});
        }
        get wifiIcon(): string {
            const device = this.wifiDevices().find(d => d.get_active_access_point());
            return device ? wifiIcon(device.get_active_access_point().strength) : 'network-wireless-symbolic';
        }
        get rows(): NetworkRow[] {
            if (!this.ready || !this.networkingEnabled) return [];
            const rows: NetworkRow[] = this.wiredRows;
            for (const device of this.allDevices()) {
                if (device.get_device_type() !== this.nm.DeviceType.WIFI || !this.wifiEnabled) continue;
                const active = device.get_active_access_point();
                const accessPoints: Native[] = [...device.get_access_points()];
                if (active && !accessPoints.some(ap => ap.get_path() === active.get_path())) accessPoints.push(active);
                const pending = this.attempts.get('device:' + nmDevicePath(device));
                for (const ap of accessPoints) {
                    const ssid = ap.get_ssid();
                    if (!ssid || !ssid.get_size()) continue;
                    const name = cleanLabel(this.nm.utils_ssid_to_utf8(ssid.get_data()), _('Hidden network'));
                    // Raw SSID bytes, security flags and adapter distinguish unlike networks.
                    const security = String(ap.flags) + ':' + String(ap.wpa_flags) + ':' + String(ap.rsn_flags);
                    const key = nmDevicePath(device) + ':' + Array.from(ssid.get_data()).join('.') + ':' + security;
                    const selected = Boolean(active && active.get_path() === ap.get_path());
                    const connected = selected && !pending?.disconnecting && device.state === this.nm.DeviceState.ACTIVATED;
                    const connecting = !pending?.disconnecting && ((pending && (pending.row.baseKey || pending.row.key) === key) ||
                        (selected && this.deviceConnecting(device)));
                    const secure = Boolean(ap.flags & this.nm['80211ApFlags'].PRIVACY || ap.wpa_flags || ap.rsn_flags);
                    // Same test the connect action uses: a saved profile valid for this access point.
                    const saved = this.profilesFor({ kind: 'wifi', device, accessPoint: ap }).length > 0;
                    const idle = (saved ? _('Saved') + ' · ' : '') + (secure ? _('Secured') : _('Open network'));
                    const detail = connected ? _('Connected') : pending?.disconnecting && selected ? _('Disconnecting...') : connecting ?
                        (device.state === this.nm.DeviceState.NEED_AUTH ? _('Authentication required') : _('Connecting...')) : idle;
                    // The bars icon shows the strength; screen readers get the number.
                    rows.push({ key, name, detail, accessibleDetail: _('Signal') + ' ' + Math.round(clamp(ap.strength, 0, 100)) + '%' + ' · ' + detail,
                        icon: wifiIcon(ap.strength), active: connected, connecting,
                        enabled: this.hardwareEnabled && this.deviceAvailable(device),
                        secure, saved, strength: clamp(ap.strength, 0, 100), kind: 'wifi', device, accessPoint: ap });
                }
            }
            return deduplicateNetworks(rows);
        }
        setWifiEnabled(enabled: boolean, ignoreHardware = false): void {
            if (!this.hasWifi || !this.networkingTarget || (!this.hardwareEnabled && !ignoreHardware) ||
                (this.powerBusy ? !this.networkPowerBusy && this.wifiTarget === enabled : this.wifiEnabled === enabled)) return;
            if (!enabled) this.cancelAttempts('wifi');
            this.pendingPower.set('wifi', enabled); this.runPower(); this.changed();
        }
        /**
         * Leaving Airplane mode records "Wi-Fi on" even under a hardware block: NM keeps the soft
         * state and the radio returns with the switch, instead of staying off with nothing said.
         */
        restoreWifi(): void { this.setWifiEnabled(true, true); }
        /** Name of the active Wi-Fi connection, or empty string if none connected. */
        get activeWifi(): string {
            if (!this.ready || !this.wifiEnabled) return '';
            for (const device of this.wifiDevices()) {
                const ap = device.get_active_access_point();
                if (!ap || device.state !== this.nm.DeviceState.ACTIVATED || this.attempts.get('device:' + nmDevicePath(device))?.disconnecting) continue;
                try {
                    const ssid = ap.get_ssid();
                    if (ssid && ssid.get_size())
                        return cleanLabel(this.nm.utils_ssid_to_utf8(ssid.get_data()));
                } catch (_e) { /* skip */ }
            }
            return '';
        }
        refreshInterfaces(): void {
            if (!this.wiredRefresh.start()) return;
            const owner = this.ready ? this.client?.get_dbus_name_owner?.() : '';
            if (!owner) {
                const error = new Error(); error.name = 'ServiceUnknown';
                this.wiredRefresh.finish(error); return;
            }
            dbusCall(Gio.DBus.system, owner, '/org/freedesktop/NetworkManager',
                'org.freedesktop.NetworkManager', 'GetDevices', null, this.scope, (_result, error) => {
                    this.refresh(); this.wiredRefresh.finish(error);
                });
        }
        setListOpen(open: boolean, owner: object = this): void {
            if (open) this.scanViews.add(owner); else this.scanViews.delete(owner);
            const scanning = this.scanViews.size > 0;
            if (this.scanOpen !== scanning) {
                this.scanOpen = scanning;
                this.refresh();
            }
            if (open) this.scan();
        }
    }
}
