// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export interface BluetoothPowerSnapshot { owner: string; adapters: Native[]; }
    interface BluetoothAttempt { scope: Scope; detach: () => void; disconnecting: boolean; }
    const BLUETOOTH_PROPS: Record<string, Set<string>> = {
        'org.bluez.Adapter1': new Set(['Powered', 'Alias', 'PowerState']),
        'org.bluez.Device1': new Set(['Paired', 'Connected', 'Adapter', 'Icon', 'UUIDs', 'Alias', 'Name', 'Blocked']),
        'org.bluez.Battery1': new Set(['Percentage'])
    };
    export class BluetoothService extends Service {
        readonly listRefresh = new RefreshStatus(() => this.changed());
        refreshDevices(): void {
            if (!this.listRefresh.start()) return;
            const owner = this.manager?.get_name_owner();
            if (!owner) { this.listRefresh.finish(new Error('BluetoothUnavailable')); return; }
            dbusCall(Gio.DBus.system, owner, '/', 'org.freedesktop.DBus.ObjectManager',
                'GetManagedObjects', null, this.scope, (_result, error) => {
                    this.refresh(); this.listRefresh.finish(error);
                });
        }
        private manager: Native = null;
        private bluezOwner = '';
        private powerProxy: Native = null;
        private bluemanState: boolean | null = null;
        private powerApiReady = false;
        private powerApiUnsupported = false;
        private powerInterface = 'org.blueman.Applet';
        private powerRead = 0;
        private powerTarget: boolean | null = null;
        private powerFinished: ((error?: unknown) => void) | null = null;
        private powerTimeout = 0;
        private restorePaths: string[] | null = null;
        private restoringOff = false;
        private attempts = new Map<string, BluetoothAttempt>();
        get powerBusy(): boolean { return this.powerTarget !== null; }
        deviceAction(path: string): string { return this.attempts.get(path)?.disconnecting ? 'disconnecting' : this.attempts.has(path) ? 'connecting' : ''; }
        private finishDevice(path: string, attempt: BluetoothAttempt, error?: unknown): void {
            if (this.attempts.get(path) !== attempt) return;
            this.attempts.delete(path); attempt.scope.destroy(); attempt.detach(); this.end(path);
            if (error) this.fail('Bluetooth device', error);
        }
        private adapters: Native[] = [];
        devices: BluetoothDevice[] = [];
        get adapterCount(): number { return this.adapters.length; }
        constructor() {
            super();
            this.connectPowerManager();
            try {
                Gio.DBusObjectManagerClient.new_for_bus(Gio.BusType.SYSTEM,
                    Gio.DBusObjectManagerClientFlags.DO_NOT_AUTO_START, 'org.bluez', '/',
                    null, this.scope.cancellable, (_source: Native, result: Native) => {
                        let manager: Native;
                        try { manager = Gio.DBusObjectManagerClient.new_for_bus_finish(result); }
                        catch (error) { report('optional Bluetooth service', error); return; }
                        if (!this.scope.alive) return;
                        this.manager = manager;
                        for (const signal of ['object-added', 'object-removed', 'interface-added', 'interface-removed',
                            'notify::name-owner'])
                            this.scope.connect(manager, signal, () => this.refresh());
                        this.scope.connect(manager, 'interface-proxy-properties-changed',
                            (_manager: Native, _objectProxy: Native, interfaceProxy: Native, changed: Native, invalidated: string[] = []) => {
                                const iface = interfaceProxy?.g_interface_name || interfaceProxy?.get_interface_name?.();
                                if (iface) {
                                    const watched = BLUETOOTH_PROPS[iface];
                                    if (!watched) return;
                                    const map = changed?.deep_unpack?.();
                                    if (map && typeof map === 'object' &&
                                        !Object.keys(map).some(key => watched.has(key)) &&
                                        !(Array.isArray(invalidated) && invalidated.some(key => watched.has(key)))) return;
                                }
                                this.refresh();
                            });
                        this.refresh();
                    });
            } catch (error) { report('optional Bluetooth service', error); }
        }
        private connectPowerManager(): void {
            try {
                // Older Blueman exports power on Applet; newer versions use Applet.PowerManager.
                Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION,
                    Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                    'org.blueman.Applet', '/org/blueman/Applet',
                    'org.blueman.Applet', this.scope.cancellable,
                    (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); }
                        catch (_error) { return; } // Blueman is optional.
                        if (!this.scope.alive) return;
                        this.powerProxy = proxy;
                        this.scope.connect(proxy, 'g-signal', (_proxy: Native, sender: string,
                            signal: string, parameters: Native) => {
                            if (!sender || sender !== proxyOwner(proxy)) return;
                            if (signal === 'PluginsChanged') { this.readPowerStatus(); return; }
                            if (signal === 'BluetoothStatusChanged' && this.powerInterface === 'org.blueman.Applet')
                                this.powerStatusChanged(parameters);
                        });
                        const subscription = Gio.DBus.session.signal_subscribe('org.blueman.Applet',
                            'org.blueman.Applet.PowerManager', 'BluetoothStatusChanged', '/org/blueman/Applet',
                            null, Gio.DBusSignalFlags.NONE,
                            (_bus: Native, sender: string, _path: string, _iface: string, _signal: string, parameters: Native) => {
                                if (this.scope.alive && sender === proxyOwner(proxy) &&
                                    this.powerInterface === 'org.blueman.Applet.PowerManager') this.powerStatusChanged(parameters);
                            });
                        this.scope.add(() => Gio.DBus.session.signal_unsubscribe(subscription));
                        this.scope.connect(proxy, 'notify::g-name-owner', () => {
                            this.powerRead++;
                            this.powerApiReady = false;
                            this.powerApiUnsupported = false;
                            this.bluemanState = null;
                            this.completePowerChange(new Error('BluetoothUnavailable'));
                            if (!this.bluemanAvailable) {
                                this.changed(); return;
                            }
                            this.readPowerStatus();
                            this.changed();
                        });
                        this.readPowerStatus();
                    });
            } catch (_error) { /* Blueman is optional. */ }
        }
        get bluemanAvailable(): boolean {
            if (!this.powerProxy) return false;
            return Boolean(proxyOwner(this.powerProxy));
        }
        get canTogglePowerDirect(): boolean { return this.available && (!this.bluemanAvailable || this.powerApiUnsupported); }
        get canTogglePower(): boolean { return (this.available && (this.bluemanAvailable && this.powerApiReady)) || this.canTogglePowerDirect; }
        private powerStatusChanged(parameters: Native): void {
            const values = parameters.deep_unpack();
            if (parameters.get_type_string() !== '(b)' || values.length !== 1 || typeof values[0] !== 'boolean') return;
            this.powerRead++; this.powerApiReady = true; this.powerApiUnsupported = false;
            this.bluemanState = values[0]; this.completePowerChange(); this.changed();
        }
        private readPowerStatus(): void {
            if (!this.bluemanAvailable) return;
            this.powerApiReady = false; this.powerApiUnsupported = false;
            const request = ++this.powerRead, owner = proxyOwner(this.powerProxy);
            const failed = (error: unknown): void => {
                this.bluemanState = null; this.powerApiReady = false;
                this.powerApiUnsupported = /(?:^|\.)(?:UnknownMethod|UnknownInterface)$/.test(errorName(error));
            };
            const read = (iface: string): void => {
                const failure = (error: unknown): void => {
                    if (iface === 'org.blueman.Applet' && /(?:^|\.)(?:UnknownMethod|UnknownInterface)$/.test(errorName(error))) {
                        read('org.blueman.Applet.PowerManager'); return;
                    }
                    failed(error); this.completePowerChange(error); this.changed();
                };
                try { this.powerProxy.call(iface === 'org.blueman.Applet' ? 'GetBluetoothStatus' : iface + '.GetBluetoothStatus', null, Gio.DBusCallFlags.NONE,
                5000, this.scope.cancellable, (proxy: Native, result: Native) => {
                    if (!this.scope.alive || request !== this.powerRead || proxyOwner(proxy) !== owner) return;
                    try {
                        const reply = proxy.call_finish(result), values = reply.deep_unpack();
                        if (reply.get_type_string() !== '(b)' || values.length !== 1 || typeof values[0] !== 'boolean')
                            throw new Error('InvalidBluetoothStatus');
                        this.powerInterface = iface; this.bluemanState = values[0];
                        this.powerApiReady = true;
                    } catch (error) { failure(error); return; }
                    this.completePowerChange(); this.changed();
                });
                } catch (error) { failure(error); }
            };
            read('org.blueman.Applet');
        }
        private completePowerChange(error?: unknown): void {
            if (this.powerTarget === null) return;
            if (!error) {
                if (!this.ready || this.owner !== this.bluezOwner) return;
                if (this.adapters.length === 0) {
                    if (this.powerTarget) return;
                } else {
                    if (this.powerTarget && this.restorePaths) {
                        // Blueman turns on all radios; restore the previously-off adapters after its request completes.
                        if (!this.restoringOff && this.bluemanAvailable && this.powerApiReady && this.bluemanState !== true) return;
                        const extra = this.adapters.filter(a => !this.restorePaths!.includes(a.get_object_path()) && cached(a, 'Powered', false));
                        if (extra.length && !this.restoringOff) {
                            this.restoringOff = true; this.setPowerDirect(false, extra); return;
                        }
                    }
                    if (!this.adapters.every(a => Boolean(cached(a, 'Powered', false)) ===
                        (this.powerTarget && (!this.restorePaths || this.restorePaths.includes(a.get_object_path()))))) return;
                }
            }
            if (this.powerTimeout) this.scope.cancel(this.powerTimeout);
            const done = this.powerFinished; this.powerFinished = null;
            this.powerTimeout = 0; this.powerTarget = null; this.restorePaths = null; this.restoringOff = false;
            this.end('Bluetooth power', error);
            done?.(error);
        }
        get poweredAdapterPaths(): string[] {
            return this.available ? this.adapters.filter(a => cached(a, 'Powered', false)).map(a => a.get_object_path()) : [];
        }
        snapshotPower(): BluetoothPowerSnapshot {
            return { owner: this.owner, adapters: this.available ? this.adapters.filter(a => cached(a, 'Powered', false)) : [] };
        }
        /** Rebuilds a power snapshot from saved adapter paths, e.g. after Cinnamon restarted. */
        powerSnapshotFor(paths: string[]): BluetoothPowerSnapshot {
            return { owner: this.owner, adapters: this.available ? this.adapters.filter(a => paths.includes(a.get_object_path())) : [] };
        }
        restorePower(snapshot: BluetoothPowerSnapshot, done: (error?: unknown) => void = () => {}): void {
            if (!snapshot.owner || !snapshot.adapters.length) { done(); return; }
            if (!this.owner) {
                const error = new Error(); error.name = 'ServiceUnknown'; done(error); return;
            }
            if (snapshot.owner !== this.owner) { done(); return; }
            // A suspend can make the kernel detect the same radio again, as a new object; its address tells it from another one.
            const address = (adapter: Native): unknown => cached(adapter, 'Address', null);
            const paths = this.adapters.filter(a => snapshot.adapters.some(saved => saved === a ||
                (saved.get_object_path() === a.get_object_path() && Boolean(address(a)) && address(saved) === address(a))))
                .map(a => a.get_object_path());
            if (paths.length) this.setPower(true, paths, done); else done();
        }
        togglePower(): void { this.setPower(!this.powered); }
        setPower(enabled: boolean, paths?: string[], done?: (error?: unknown) => void): void {
            const selected = paths ? this.adapters.filter(a => paths.includes(a.get_object_path())) : this.adapters;
            const matches = paths ? selected.every(a => Boolean(cached(a, 'Powered', false)) === enabled) : this.powered === enabled;
            if (matches) { done?.(); return; }
            if (!this.canTogglePower || this.powerBusy || !selected.length || !this.begin('Bluetooth power')) {
                const error = new Error(); error.name = 'NotReady'; done?.(error); return;
            }
            if (!enabled) for (const [path, attempt] of this.attempts) this.finishDevice(path, attempt);
            this.powerTarget = enabled; this.powerFinished = done ?? null;
            this.restorePaths = enabled && paths ? paths.slice() : null;
            this.restoringOff = false;
            this.powerTimeout = this.scope.later(11000, () => {
                this.powerTimeout = 0;
                const error = new Error(); error.name = 'TimedOut';
                this.completePowerChange(error);
            });
            const operation = this.powerTimeout;
            if (this.bluemanAvailable && this.powerApiReady && this.bluemanState !== enabled) {
                const owner = proxyOwner(this.powerProxy);
                try { this.powerProxy.call(this.powerInterface === 'org.blueman.Applet' ? 'SetBluetoothStatus' :
                    this.powerInterface + '.SetBluetoothStatus', new GLib.Variant('(b)', [enabled]),
                    Gio.DBusCallFlags.NONE, 7000, this.scope.cancellable,
                    (proxy: Native, result: Native) => {
                        if (!this.scope.alive || this.powerTimeout !== operation || proxyOwner(proxy) !== owner) return;
                        try { proxy.call_finish(result); }
                        catch (error) { this.completePowerChange(error); return; }
                        this.completePowerChange();
                    });
                } catch (error) { this.completePowerChange(error); }
            } else {
                // Fallback: direct BlueZ path with rfkill unblock when enabling.
                this.restoringOff = Boolean(this.restorePaths);
                this.setPowerDirect(enabled, selected);
            }
        }
        private setPowerDirect(enabled: boolean, adapters: Native[]): void {
            const operation = this.powerTimeout, owner = this.manager?.get_name_owner();
            const doSet = () => {
                if (this.powerTimeout !== operation) return;
                if (!owner || owner !== this.manager?.get_name_owner()) {
                    this.completePowerChange(new Error('BluetoothUnavailable')); return;
                }
                let pending = adapters.length;
                if (pending === 0) { this.completePowerChange(); return; }
                let firstError: unknown = undefined;
                for (const adapter of adapters) {
                    const path = adapter.get_object_path ? adapter.get_object_path() :
                        (adapter as any).object_path as string;
                    dbusCall(Gio.DBus.system, owner, path,
                        'org.freedesktop.DBus.Properties', 'Set',
                        new GLib.Variant('(ssv)', ['org.bluez.Adapter1', 'Powered', new GLib.Variant('b', enabled)]),
                        this.scope, (_result: Native, error: unknown) => {
                            if (this.powerTimeout !== operation) return;
                            if (error && firstError === undefined) firstError = error;
                            pending--;
                            if (pending > 0) return;
                            this.refresh();
                            this.completePowerChange(firstError);
                        }, 5000);
                }
            };
            if (enabled) {
                // Missing PowerState on older BlueZ does not mean rfkill is blocking the radio.
                const needsUnblock = !this.restorePaths && adapters.some(a => cached(a, 'PowerState', null) === 'off-blocked');
                if (needsUnblock) {
                    // Remove the soft rfkill block and wait for it to exit before powering on.
                    launchAwait(['rfkill', 'unblock', 'bluetooth'], this.scope, (error) => {
                        if (!this.scope.alive || this.powerTimeout !== operation) return;
                        if (error) { this.completePowerChange(error); return; }
                        doSet();
                    });
                } else {
                    doSet();
                }
            } else {
                doSet();
            }
        }
        private refresh(): void {
            this.adapters = []; this.devices = [];
            const owner = this.owner;
            if (owner !== this.bluezOwner) {
                this.bluezOwner = owner;
                for (const [path, attempt] of this.attempts) this.finishDevice(path, attempt);
                this.completePowerChange(new Error('BluetoothUnavailable'));
            }
            this.ready = Boolean(owner);
            if (!this.ready) {
                for (const [path, attempt] of this.attempts) this.finishDevice(path, attempt);
                this.completePowerChange(new Error('BluetoothUnavailable'));
                this.changed(); return;
            }
            const objects = this.manager.get_objects() || [];
            const parents = new Map<string, Native>();
            for (const object of objects) try {
                const adapter = object.get_interface('org.bluez.Adapter1');
                if (adapter) { this.adapters.push(adapter); parents.set(object.get_object_path(), adapter); }
            } catch (_e) { /* skip malformed object */ }
            for (const object of objects) {
                try {
                    const device = object.get_interface('org.bluez.Device1');
                    if (!device) continue;
                    const paired = Boolean(cached(device, 'Paired', false));
                    const connected = Boolean(cached(device, 'Connected', false));
                    if (!paired && !connected) continue;
                    const path = object.get_object_path();
                    const adapterPath = cached(device, 'Adapter', path.slice(0, path.lastIndexOf('/')));
                    if (typeof adapterPath !== 'string') continue;
                    const parent = parents.get(adapterPath);
                    if (!parent) continue;
                    const adapterId = adapterPath.split('/').pop() || '';
                    const adapterName = cleanLabel(cached(parent, 'Alias', adapterId));
                    const battery = object.get_interface('org.bluez.Battery1');
                    const charge = cached(battery, 'Percentage', null);
                    const rawIcon = cached(device, 'Icon', 'bluetooth');
                    const image = typeof rawIcon === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9-]{0,127}$/.test(rawIcon) ? rawIcon : 'bluetooth';
                    const rawUuids = cached(device, 'UUIDs', []);
                    const uuids: string[] = Array.isArray(rawUuids) ? rawUuids.filter((u: Native) => typeof u === 'string').map((u: string) => u.toLowerCase()) : [];
                    const generic = !uuids.length || uuids.some(u => /^0000(110a|110b|1108|111e|111f|1124|1812)-0000-1000-8000-00805f9b34fb$/.test(u) ||
                        u === '03b80e5a-ede8-4b33-a751-6ce34ec4c700');
                    this.devices.push({ path: object.get_object_path(),
                        name: cleanLabel(cached(device, 'Alias', cached(device, 'Name', _('Bluetooth device')))),
                        paired, connected, blocked: Boolean(cached(device, 'Blocked', false)),
                        adapter: adapterPath, adapterName: adapterName === adapterId ? adapterId : adapterName + ' (' + adapterId + ')',
                        available: Boolean(parent && cached(parent, 'Powered', false)),
                        icon: image.endsWith('-symbolic') ? image : image + '-symbolic',
                        battery: Number.isInteger(charge) && charge >= 0 && charge <= 100 ? charge : null,
                        generic, services: uuids.some(u => /^0000(1101|1103|1105|1106|1115|1116|1117)-0000-1000-8000-00805f9b34fb$/.test(u)) });
                } catch (_e) { /* skip malformed device */ }
            }
            if (!this.adapters.length) {
                this.devices = [];
                if (this.powerTarget === false) this.completePowerChange();
                else if (!this.bluemanAvailable || !this.powerApiReady)
                    this.completePowerChange(new Error('BluetoothUnavailable'));
            }
            for (const [path, attempt] of this.attempts)
                if (!this.devices.some(device => device.path === path && device.available && !device.blocked)) this.finishDevice(path, attempt);
            this.devices.sort((a, b) => Number(b.connected) - Number(a.connected) || a.name.localeCompare(b.name));
            this.completePowerChange();
            this.changed();
        }
        get owner(): string { return this.manager?.get_name_owner() || ''; }
        get available(): boolean { return this.ready && this.owner === this.bluezOwner && this.adapters.length > 0; }
        get powered(): boolean {
            if (!this.available) return false;
            // Blueman's global status is false if ANY adapter is off; another radio can still be on.
            return this.adapters.some(a => {
                try { return Boolean(cached(a, 'Powered', false)); }
                catch (_e) { return false; }
            });
        }
        get connectedCount(): number { return this.devices.filter(d => d.connected).length; }
        get summary(): string {
            if (!this.available) return _('No Bluetooth adapter');
            if (!this.powered) return _('Off');
            if (this.connectedCount) return plural('%d connected', '%d connected', this.connectedCount);
            return _('On');
        }
        // Pairing/removing a pairing remains in the Blueman manager, which owns
        // the interactive BlueZ agent. Connected paired devices work here.
        toggleDevice(device: BluetoothDevice): void {
            const current = this.devices.find(d => d.path === device.path);
            if (!this.available || this.powerBusy || !current?.available || current.blocked || (!current.generic && !current.connected)) return;
            const pending = this.attempts.get(current.path);
            const disconnecting = pending ? !pending.disconnecting : current.connected;
            if (pending) this.finishDevice(current.path, pending);
            if (!this.begin(current.path)) return;
            const scope = new Scope();
            const attempt = { scope, disconnecting, detach: this.scope.add(() => scope.destroy()) };
            this.attempts.set(current.path, attempt);
            dbusCall(Gio.DBus.system, this.manager.get_name_owner(), current.path, 'org.bluez.Device1',
                disconnecting ? 'Disconnect' : 'Connect', null, scope,
                (_result, error) => this.finishDevice(current.path, attempt, error), 45000);
        }
        destroy(): void {
            for (const [path, attempt] of this.attempts) this.finishDevice(path, attempt);
            super.destroy(); this.manager = null; this.powerProxy = null;
            this.adapters = []; this.devices = []; this.powerTarget = null; this.restorePaths = null; this.powerFinished = null;
        }
    }
}
