// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    interface BacklightTarget { proxy: Native; owner: string; }
    class BacklightService extends Service {
        private screen: Native = null;
        private screenScope = new Scope();
        private endpoint: BacklightTarget | null = null;
        private desiredTarget: BacklightTarget | null = null;
        brightnessAvailable = false;
        brightness = 0;
        private desired: number | null = null;
        private steps = 0;
        private writeId = 0;
        private writing = false;
        private readSerial = 0;
        private writeSerial = 0;
        /** The last percentage this applet set, while the hardware still holds it. */
        private written = -1;
        constructor(private iface = 'org.cinnamon.SettingsDaemon.Power.Screen', private minimum = 1) {
            super();
            this.scope.add(() => this.screenScope.destroy());
            try {
                imports.misc.interfaces.getDBusProxyAsync(iface, (proxy: Native, error: Native) => {
                    if (!this.scope.alive) return;
                    if (error) { report('optional power service', error); return; }
                    this.ready = true;
                    this.screen = proxy;
                    this.scope.connect(proxy, 'g-signal', (_p, _sender, signal: string) => {
                        if (signal === 'Changed' && !this.writing && this.desired === null && !this.steps) this.readBrightness();
                    });
                    this.scope.connect(proxy, 'notify::g-name-owner', () => {
                        this.screenScope.destroy(); this.screenScope = new Scope();
                        this.endpoint = null; this.desiredTarget = null;
                        this.writeSerial++; this.writing = false; this.desired = null; this.steps = 0;
                        this.scope.cancel(this.writeId); this.writeId = 0; this.readBrightness();
                    });
                    this.readBrightness();
                });
            } catch (error) { report('optional power service', error); }
        }
        get brightnessTarget(): BacklightTarget | null {
            const owner = proxyOwner(this.screen);
            if (!owner) return this.endpoint = null;
            if (!this.endpoint || this.endpoint.proxy !== this.screen || this.endpoint.owner !== owner)
                this.endpoint = { proxy: this.screen, owner };
            return this.endpoint;
        }
        protected createProxy(bus: Native, name: string, path: string, iface: string,
            ready: (proxy: Native) => void, scope = this.scope): void {
            try {
                Gio.DBusProxy.new_for_bus(bus, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, name, path, iface,
                    scope.cancellable, (_obj: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); }
                        catch (error) { if (scope.alive) report('optional power service', error); return; }
                        if (scope.alive) { this.ready = true; ready(proxy); }
                    });
            } catch (error) { report('optional power service', error); }
        }
        readBrightness(notifyOnlyOnChange = false): void {
            const serial = ++this.readSerial;
            if (!this.screen?.g_name_owner) {
                const available = this.brightnessAvailable;
                this.brightnessAvailable = false;
                if (!notifyOnlyOnChange || available) this.changed();
                return;
            }
            this.call('GetPercentage', null, (result, error) => {
                if (serial !== this.readSerial) return;
                const available = this.brightnessAvailable, brightness = this.brightness;
                // No backlight is a normal condition on desktops, not an alert.
                this.brightnessAvailable = !error && Number.isFinite(result?.[0]) && result[0] >= 0 && result[0] <= 100;
                if (this.brightnessAvailable && !this.writing && this.desired === null && !this.steps) {
                    // The daemon rounds down when reading: most values come back one lower than they were set.
                    if (result[0] !== this.written && result[0] !== this.written - 1) this.written = -1;
                    this.brightness = (this.written >= 0 ? this.written : result[0]) / 100;
                }
                if (!notifyOnlyOnChange || available !== this.brightnessAvailable || brightness !== this.brightness) this.changed();
            });
        }
        private call(method: string, args: Native, callback: (result: Native, error: Native) => void): void {
            const target = this.brightnessTarget;
            if (!target) { const error = new Error(); error.name = 'ServiceUnknown'; callback(null, error); return; }
            dbusCall(Gio.DBus.session, target.owner, '/org/cinnamon/SettingsDaemon/Power',
                this.iface, method, args, this.screenScope, (result, error) => {
                    if (target === this.brightnessTarget) callback(result, error);
                }, 5000);
        }
        setBrightness(value: number, target?: BacklightTarget | null): void {
            if (!this.brightnessAvailable || !Number.isFinite(value) ||
                (target !== undefined && target !== this.brightnessTarget)) return;
            this.readSerial++;
            this.desiredTarget = this.brightnessTarget;
            this.desired = Math.round(clamp(value, this.minimum / 100, 1) * 100); this.steps = 0;
            this.scheduleWrite();
        }
        stepBrightness(up: boolean, target?: BacklightTarget | null): void {
            if (!this.brightnessAvailable || (target !== undefined && target !== this.brightnessTarget)) return;
            this.readSerial++; this.desired = null;
            this.desiredTarget = this.brightnessTarget;
            this.steps = clamp(this.steps + (up ? 1 : -1), -100, 100); this.scheduleWrite();
        }
        private scheduleWrite(): void {
            if (!this.writeId && !this.writing)
                this.writeId = this.scope.later(90, () => { this.writeId = 0; this.flushBrightness(); });
        }
        private flushBrightness(): void {
            if (this.writing || (this.desired === null && !this.steps)) return;
            if (!this.brightnessAvailable || !this.screen?.g_name_owner || this.desiredTarget !== this.brightnessTarget) {
                this.desired = null; this.steps = 0; return;
            }
            const value = this.desired;
            const method = value !== null ? 'SetPercentage' : this.steps > 0 ? 'StepUp' : 'StepDown';
            if (value === null) this.steps -= this.steps > 0 ? 1 : -1;
            this.desired = null; this.writing = true; this.error = '';
            const serial = ++this.writeSerial;
            this.call(method, value === null ? null : new GLib.Variant('(u)', [value]), (result, error) => {
                if (serial !== this.writeSerial) return;
                this.writing = false;
                if (error) { this.desired = null; this.steps = 0; this.fail('brightness change', error); }
                else if (Number.isFinite(result?.[0])) this.brightness = clamp(result[0] / 100);
                if (!error) this.written = value !== null && result?.[0] === value ? value : -1;
                this.changed();
                if (this.desired !== null || this.steps) this.flushBrightness();
                // Reconcile hardware keys and other clients whose Changed signal arrived during the write.
                else this.readBrightness();
            });
        }
        destroy(): void { super.destroy(); this.screen = null; }
    }

    export class KeyboardBacklightService extends Service {
        /** Up to six choices (0..5) read well as a list; finer hardware gets a slider. */
        static readonly levelListMaximum = 5;
        private proxy: Native = null;
        private endpoint: BacklightTarget | null = null;
        private desiredTarget: BacklightTarget | null = null;
        private maximum = 0;
        level = 0;
        private readSerial = 0;
        private writeSerial = 0;
        private writing = false;
        private target: number | null = null;
        private root: Native = null;
        private path = '/org/freedesktop/UPower/KbdBacklight';
        private paths: string[] = [];
        private discoverySerial = 0;
        private deviceScope = new Scope();
        private remembered = new Map<string, number>();
        private desired: number | null = null;
        private writeId = 0;
        private confirmId = 0;
        private confirmations = 0;
        constructor() {
            super();
            try {
                Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                    'org.freedesktop.UPower', '/org/freedesktop/UPower', 'org.freedesktop.UPower',
                    this.scope.cancellable, (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); } catch (_error) { return; }
                        if (!this.scope.alive) return;
                        this.root = proxy;
                        this.scope.connect(proxy, 'notify::g-name-owner', () => {
                            this.remembered.clear(); this.reset(); this.refreshDevices();
                        });
                        this.scope.connect(proxy, 'g-signal', (_p, _sender, signal: string, args: Native) => {
                            if (signal === 'DeviceRemoved') {
                                const path = args?.deep_unpack?.()?.[0];
                                this.remembered.delete(path); this.paths = this.paths.filter(p => p !== path);
                                if (path === this.path) this.reset();
                            }
                            if (signal === 'DeviceAdded' || signal === 'DeviceRemoved') this.refreshDevices();
                        });
                        this.refreshDevices();
                    });
            } catch (_error) { /* Keyboard backlight is optional. */ }
        }
        private reset(): void {
            this.readSerial++; this.writeSerial++;
            this.deviceScope.destroy(); this.deviceScope = new Scope();
            this.scope.cancel(this.writeId); this.writeId = 0; this.desired = null;
            this.scope.cancel(this.confirmId); this.confirmId = 0;
            this.writing = false; this.maximum = 0; this.ready = false; this.proxy = null;
            this.endpoint = null; this.desiredTarget = null;
            if (this.target !== null) { const error = new Error(); error.name = 'ServiceUnknown'; this.finish(error); }
            this.changed();
        }
        refreshDevices(): void {
            const serial = ++this.discoverySerial, owner = this.root?.g_name_owner;
            if (!owner) { this.paths = []; this.reset(); return; }
            dbusCall(Gio.DBus.system, owner, '/org/freedesktop/UPower', 'org.freedesktop.UPower',
                'EnumerateKbdBacklights', null, this.scope, (result, error) => {
                    if (serial !== this.discoverySerial) return;
                    if (error && !/(?:^|\.)(?:UnknownMethod|UnknownInterface)$/.test(errorName(error))) return;
                    const raw = error ? ['/org/freedesktop/UPower/KbdBacklight'] : result?.[0];
                    if (!Array.isArray(raw)) return;
                    const paths = [...new Set(raw.filter((p: Native): p is string => typeof p === 'string' &&
                        /^\/org\/freedesktop\/UPower\/KbdBacklight(?:\/[A-Za-z0-9_]+)?$/.test(p)))].sort().slice(0, 64) as string[];
                    let pending = paths.length;
                    const supported = new Set<string>();
                    const done = (): void => {
                        if (serial !== this.discoverySerial) return;
                        this.paths = paths.filter(p => supported.has(p));
                        for (const p of this.remembered.keys()) if (!this.paths.includes(p)) this.remembered.delete(p);
                        if (!this.paths.length) { this.reset(); return; }
                        if (!this.proxy || !this.paths.includes(this.path)) this.selectDevice(this.paths[0]);
                        else this.readBrightness();
                        this.changed();
                    };
                    if (!pending) { done(); return; }
                    for (const path of paths)
                        dbusCall(Gio.DBus.system, owner, path, 'org.freedesktop.UPower.KbdBacklight', 'GetMaxBrightness',
                            null, this.scope, (value, failure) => {
                                if (serial !== this.discoverySerial) return;
                                if (!failure && Number.isInteger(value?.[0]) && value[0] > 0 && value[0] <= 2147483647) supported.add(path);
                                if (--pending === 0) done();
                            }, 5000);
                }, 5000);
        }
        get devices(): Array<{ path: string; name: string; active: boolean }> {
            return this.paths.map((path, i) => ({ path, name: _('Keyboard backlight') + ' ' + (i + 1), active: path === this.path }));
        }
        selectDevice(path: string): void {
            if (!this.paths.includes(path) || (this.proxy && path === this.path)) return;
            this.reset(); this.path = path;
            const scope = this.deviceScope;
            try {
                Gio.DBusProxy.new_for_bus(Gio.BusType.SYSTEM, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                    'org.freedesktop.UPower', path, 'org.freedesktop.UPower.KbdBacklight', scope.cancellable,
                    (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); } catch (_error) { return; }
                        if (!this.scope.alive || !scope.alive) return;
                        this.proxy = proxy;
                        scope.connect(proxy, 'g-signal', (_p, _sender, signal: string) => {
                            if (signal === 'BrightnessChanged' || signal === 'BrightnessChangedWithSource') this.readBrightness();
                        });
                        scope.connect(proxy, 'notify::g-name-owner', () => {
                            this.reset(); this.refreshDevices();
                        });
                        this.readBrightness();
                    });
            } catch (_error) { /* A device can disappear during enumeration. */ }
        }
        get brightnessAvailable(): boolean { return this.maximum > 0; }
        get brightnessTarget(): BacklightTarget | null {
            const owner = proxyOwner(this.proxy);
            if (!owner) return this.endpoint = null;
            if (!this.endpoint || this.endpoint.proxy !== this.proxy || this.endpoint.owner !== owner)
                this.endpoint = { proxy: this.proxy, owner };
            return this.endpoint;
        }
        get maxLevel(): number { return this.maximum; }
        get brightness(): number { return this.maximum ? this.level / this.maximum : 0; }
        get on(): boolean { return this.brightnessAvailable && this.level > 0; }
        get levels(): Array<{ value: number; name: string; active: boolean }> {
            if (!this.brightnessAvailable || this.maximum > KeyboardBacklightService.levelListMaximum) return [];
            return Array.from({ length: this.maximum + 1 }, (_v, value) => {
                return { value, name: Math.round(value / this.maximum * 100) + '%', active: value === this.level };
            });
        }
        private call(method: string, args: Native, callback: (result: Native, error: Native) => void): void {
            const target = this.brightnessTarget;
            if (!target) { const error = new Error(); error.name = 'ServiceUnknown'; callback(null, error); return; }
            dbusCall(Gio.DBus.system, target.owner, this.path,
                'org.freedesktop.UPower.KbdBacklight', method, args, this.deviceScope, (result, error) => {
                    if (target === this.brightnessTarget) callback(result, error);
                }, 5000);
        }
        readBrightness(): void {
            if (this.writing) return;
            const serial = ++this.readSerial;
            if (!this.proxy?.g_name_owner) { this.maximum = 0; this.changed(); return; }
            const fail = (error: Native): void => {
                this.maximum = 0; this.ready = false;
                if (this.target !== null) this.finish(error || new Error('InvalidBrightness'));
                this.changed();
            };
            this.call('GetMaxBrightness', null, (result, error) => {
                if (serial !== this.readSerial) return;
                const maximum = result?.[0];
                if (error || !Number.isInteger(maximum) || maximum <= 0 || maximum > 2147483647) { fail(error); return; }
                this.call('GetBrightness', null, (current, failure) => {
                    if (serial !== this.readSerial) return;
                    const level = current?.[0];
                    if (failure || !Number.isInteger(level) || level < 0 || level > maximum) { fail(failure); return; }
                    this.maximum = maximum; this.level = level; this.ready = true;
                    if (level > 0) this.remembered.set(this.path, level);
                    if (this.target !== null) {
                        if (level === this.target) this.finish();
                        else if (this.confirmations >= 4) this.finish(new Error('BrightnessNotApplied'));
                        else if (!this.confirmId) this.confirmId = this.scope.later(150, () => {
                            this.confirmId = 0; this.confirmations++; this.readBrightness();
                        });
                    }
                    this.changed();
                });
            });
        }
        toggle(target?: BacklightTarget | null): void { this.setLevel(this.on ? 0 : Math.min(this.maximum, this.remembered.get(this.path) || 1), target); }
        setLevel(level: number, target?: BacklightTarget | null): void {
            if (!this.brightnessAvailable || !this.proxy?.g_name_owner || !Number.isInteger(level) ||
                level < 0 || level > this.maximum || level === this.level ||
                (target !== undefined && target !== this.brightnessTarget) || !this.begin('keyboard backlight')) return;
            this.readSerial++; this.target = level; this.writing = true; this.confirmations = 0;
            const serial = ++this.writeSerial;
            const done = (_result: Native, error: Native): void => {
                if (serial !== this.writeSerial) return;
                this.writing = false;
                if (error) this.finish(error);
                else this.readBrightness();
            };
            this.call('SetBrightness', new GLib.Variant('(i)', [level]), done);
        }
        get brightnessLabel(): string { return this.on && this.brightness < .005 ? _('<1%') : percent(this.brightness); }
        setBrightness(value: number, target?: BacklightTarget | null): void {
            if (!this.brightnessAvailable || !Number.isFinite(value) ||
                (target !== undefined && target !== this.brightnessTarget)) return;
            this.desired = Math.round(clamp(value) * this.maximum);
            this.desiredTarget = this.brightnessTarget;
            this.scope.cancel(this.writeId);
            this.writeId = this.scope.later(90, () => { this.writeId = 0; this.flushDesired(); });
        }
        private flushDesired(): void {
            if (this.busy || this.desired === null) return;
            const level = this.desired; this.desired = null; this.setLevel(level, this.desiredTarget);
        }
        private finish(error?: unknown): void {
            this.scope.cancel(this.confirmId); this.confirmId = 0;
            this.target = null; this.end('keyboard backlight', error);
            if (error) this.desired = null;
            else if (!this.writeId) this.flushDesired();
        }
        destroy(): void { this.discoverySerial++; this.deviceScope.destroy(); super.destroy(); this.proxy = this.root = null; }

    }

    export class PowerService extends BacklightService {
        readonly keyboard = new KeyboardBacklightService();
        private battery: Native = null;
        private upower: Native = null;
        private devices = new Map<string, { proxy: Native; scope: Scope; revision: number; thresholdRevision: number; limitUnavailable: boolean }>();
        private deviceSerial = 0;
        private enumerating = false;
        private removedDuringLoad = new Set<string>();
        private changingLimit = new Set<string>();
        private errorRevision = 0;
        protected fail(context: string, error: unknown): void {
            this.errorRevision++; super.fail(context, error);
        }
        constructor() {
            super();
            let keyboardError = '', keyboardRevision = -1;
            this.scope.add(this.keyboard.subscribe(() => {
                const newError = this.keyboard.error;
                if (newError && newError !== keyboardError) {
                    // Keyboard backlight raised a new error; surface it on the parent service.
                    this.failAction(newError); keyboardRevision = this.errorRevision;
                } else if (!newError && keyboardRevision >= 0 && keyboardRevision === this.errorRevision) {
                    // Keyboard error was cleared and no other error has replaced it since.
                    this.error = ''; keyboardRevision = -1;
                }
                keyboardError = newError;
                this.changed();
            }));
            this.createProxy(Gio.BusType.SYSTEM, 'org.freedesktop.UPower',
                '/org/freedesktop/UPower/devices/DisplayDevice', 'org.freedesktop.UPower.Device', proxy => {
                    this.battery = proxy;
                    this.scope.connect(proxy, 'g-properties-changed', () => this.changed());
                    this.scope.connect(proxy, 'notify::g-name-owner', () => this.changed()); this.changed();
                });
            this.createProxy(Gio.BusType.SYSTEM, 'org.freedesktop.UPower', '/org/freedesktop/UPower',
                'org.freedesktop.UPower', proxy => {
                    this.upower = proxy;
                    this.scope.connect(proxy, 'notify::g-name-owner', () => this.loadDevices());
                    this.scope.connect(proxy, 'g-signal', (_p, _sender, signal: string, args: Native) => {
                        const path = args?.deep_unpack?.()?.[0];
                        if (signal === 'DeviceAdded') { this.removedDuringLoad.delete(path); this.addDevice(path); }
                        else if (signal === 'DeviceRemoved') {
                            if (this.enumerating) this.removedDuringLoad.add(path);
                            this.removeDevice(path);
                        }
                    });
                    this.loadDevices();
                });
        }
        private loadDevices(): void {
            const serial = ++this.deviceSerial;
            for (const path of this.devices.keys()) this.removeDevice(path);
            this.enumerating = false; this.removedDuringLoad.clear();
            if (!this.upower?.g_name_owner) return;
            this.enumerating = true;
            dbusCall(Gio.DBus.system, this.upower.g_name_owner, '/org/freedesktop/UPower',
                'org.freedesktop.UPower', 'EnumerateDevices', null, this.scope, (result, error) => {
                    if (serial !== this.deviceSerial) return;
                    this.enumerating = false;
                    if (!error && Array.isArray(result?.[0]))
                        for (const path of result[0]) if (!this.removedDuringLoad.has(path)) this.addDevice(path);
                    this.removedDuringLoad.clear();
                });
        }
        private addDevice(path: string): void {
            if (typeof path !== 'string' || !/^\/org\/freedesktop\/UPower\/devices\/[A-Za-z0-9_]+$/.test(path) ||
                path.endsWith('/DisplayDevice') || this.devices.has(path) || !this.upower?.g_name_owner) return;
            const device = { proxy: null as Native, scope: new Scope(), revision: 0, thresholdRevision: 0, limitUnavailable: false }; this.devices.set(path, device);
            this.createProxy(Gio.BusType.SYSTEM, 'org.freedesktop.UPower', path, 'org.freedesktop.UPower.Device', proxy => {
                device.proxy = proxy;
                device.scope.connect(proxy, 'g-properties-changed', (_p, changed: Native, invalidated: string[]) => {
                    device.revision++;
                    const values = changed?.deep_unpack?.() || {};
                    const has = (name: string): boolean => Object.prototype.hasOwnProperty.call(values, name) || Boolean(invalidated?.includes(name));
                    if ((!changed && !invalidated) || ['ChargeThresholdEnabled', 'ChargeThresholdSupported', 'ChargeThresholdSettingsSupported'].some(has))
                        device.thresholdRevision++;
                    if (['ChargeThresholdSupported', 'ChargeThresholdSettingsSupported'].some(has))
                        device.limitUnavailable = false;
                    this.changed();
                });
                device.scope.connect(proxy, 'notify::g-name-owner', () => this.changed()); this.changed();
            }, device.scope);
        }
        private removeDevice(path: string): void {
            this.devices.get(path)?.scope.destroy(); this.devices.delete(path);
            if (this.changingLimit.delete(path)) this.end('charge limit');
            this.changed();
        }
        get hasBattery(): boolean {
            return Boolean(this.battery?.g_name_owner && cached(this.battery, 'IsPresent', false) &&
                [2, 3].includes(cached(this.battery, 'Type', 0)));
        }
        private percentage(proxy: Native): number | null {
            const value = cached(proxy, 'Percentage', null);
            return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
        }
        get batteryPercent(): number { return this.percentage(this.battery) ?? 0; }
        get batteryPercentAvailable(): boolean {
            return cached(this.battery, 'BatteryLevel', 1) === 1 && this.percentage(this.battery) !== null;
        }
        get charging(): boolean { return cached(this.battery, 'State', 0) === 1; }
        private chargeLimited(proxy: Native): boolean {
            const reached = (p: Native): boolean => {
                const percentage = this.percentage(p), end = cached(p, 'ChargeEndThreshold', null);
                return Boolean(p?.g_name_owner && cached(p, 'IsPresent', false) && cached(p, 'State', 0) === 5 &&
                    cached(p, 'ChargeThresholdEnabled', false) === true && percentage !== null &&
                    Number.isInteger(end) && end > 0 && end <= 100 && percentage >= end);
            };
            if (cached(proxy, 'State', 0) !== 5) return false;
            if (reached(proxy)) return true;
            if (proxy !== this.battery) return false;
            const supplies = [...this.devices.values()].map(device => device.proxy).filter(p =>
                p?.g_name_owner && cached(p, 'IsPresent', false) && cached(p, 'PowerSupply', false) &&
                [2, 3].includes(cached(p, 'Type', 0)));
            return supplies.length > 0 && supplies.every(reached);
        }
        private deviceIcon(proxy: Native): string {
            const level = cached(proxy, 'BatteryLevel', 1);
            if (level !== 1) {
                const icons: Record<number, string> = { 3: 'battery-low-symbolic', 4: 'battery-caution-symbolic',
                    6: 'battery-good-symbolic', 7: 'battery-full-symbolic', 8: 'battery-full-symbolic' };
                return icons[level] || 'battery-missing-symbolic';
            }
            const percentage = this.percentage(proxy);
            return percentage === null ? 'battery-missing-symbolic' :
                batteryIcon(percentage, cached(proxy, 'State', 0), this.chargeLimited(proxy));
        }
        get icon(): string { return this.deviceIcon(this.battery); }
        private summary(proxy: Native): string {
            const state = cached(proxy, 'State', 0), level = cached(proxy, 'BatteryLevel', 1);
            const states: Record<number, string> = { 1: _('Charging'), 2: _('On battery'),
                3: _('Fully discharged'), 4: _('Fully charged'), 5: _('Not charging'), 6: _('Waiting to discharge') };
            const levels: Record<number, string> = { 3: _('Low battery'), 4: _('Critically low battery'),
                6: _('Battery good'), 7: _('Battery almost full'), 8: _('Battery full') };
            const percentage = this.percentage(proxy);
            const amount = level !== 1 ? (levels[level] || _('Battery level unavailable')) :
                percentage !== null ? Math.round(percentage) + '%' : _('Battery level unavailable');
            const parts = [amount, this.chargeLimited(proxy) ? _('Plugged in · charge limit reached') :
                (states[state] || _('Battery status unavailable'))];
            const seconds = cached(proxy, state === 1 ? 'TimeToFull' : 'TimeToEmpty', 0);
            if ([1, 2].includes(state) && Number.isFinite(seconds) && seconds >= 60) {
                const minutes = Math.round(seconds / 60), hours = Math.floor(minutes / 60);
                const time = hours ? (minutes % 60 ? _('%d h %d min').replace('%d', String(hours)).replace('%d', String(minutes % 60)) :
                    plural('%d hour', '%d hours', hours)) : plural('%d minute', '%d minutes', minutes);
                parts.push((state === 1 ? _('%s until fully charged') : _('%s remaining')).replace('%s', time));
            }
            const warning = cached(proxy, 'WarningLevel', 0);
            if (warning >= 4) parts.push(_('Critically low battery'));
            else if (warning === 3) parts.push(_('Low battery'));
            return parts.join(' · ');
        }
        get batterySummary(): string { return this.hasBattery ? this.summary(this.battery) : ''; }
        get batteryRows(): Array<{ key: string; name: string; detail: string; icon: string; percent: number | null; limited: boolean; canLimit: boolean; busy: boolean }> {
            const rows = [];
            const systemBatteries: Array<{ name: string; detail: string }> = [];
            if (this.hasBattery) rows.push({ key: 'summary', name: cached(this.battery, 'Type', 0) === 3 ? _('UPS') : _('System battery'), detail: this.batterySummary,
                icon: this.icon, percent: this.batteryPercentAvailable ? this.batteryPercent : null, limited: false, canLimit: false, busy: false });
            for (const [path, device] of this.devices) {
                const p = device.proxy, kind = cached(p, 'Type', 0);
                if (!p?.g_name_owner || !cached(p, 'IsPresent', false) || kind <= 1) continue;
                const kinds: Record<number, string> = { 2: _('Battery'), 3: _('UPS'), 5: _('Mouse'), 6: _('Keyboard'),
                    8: _('Phone'), 10: _('Tablet'), 12: _('Game controller'), 17: _('Headset'), 19: _('Headphones') };
                const icons: Record<number, string> = { 5: 'input-mouse-symbolic', 6: 'input-keyboard-symbolic',
                    8: 'phone-symbolic', 10: 'input-tablet-symbolic', 12: 'input-gaming-symbolic',
                    17: 'audio-headset-symbolic', 19: 'audio-headphones-symbolic' };
                // Require advertised threshold/mode capabilities before offering a hardware write.
                const settings = cached(p, 'ChargeThresholdSettingsSupported', 0);
                const supported = kind === 2 && cached(p, 'PowerSupply', false) && cached(p, 'ChargeThresholdSupported', false) === true &&
                    Number.isInteger(settings) && settings > 0 && settings <= 0xffffffff && (settings & 7) !== 0;
                const canLimit = supported && !device.limitUnavailable;
                const limited = cached(p, 'ChargeThresholdEnabled', false) === true;
                let detail = this.summary(p);
                if (supported || limited) detail += ' · ' + (limited ? _('Charge limit enabled') : _('Charge limit disabled'));
                const end = cached(p, 'ChargeEndThreshold', 0);
                if (limited && Number.isFinite(end) && end > 0 && end <= 100) detail += ' (' + Math.round(end) + '%)';
                if (device.limitUnavailable) detail += ' · ' + _('Charge limit unavailable');
                rows.push({ key: path, name: cleanLabel(cached(p, 'Model', '')).trim() || kinds[kind] || _('Device battery'),
                    detail, icon: icons[kind] || this.deviceIcon(p),
                    percent: cached(p, 'BatteryLevel', 1) === 1 ? this.percentage(p) : null,
                    limited, canLimit, busy: this.changingLimit.has(path) });
                if (kind === 2 && cached(p, 'PowerSupply', false)) systemBatteries.push(rows[rows.length - 1]);
            }
            // UPower's composite DisplayDevice repeats a single laptop battery: show that battery once,
            // under the system name, keeping its own row for the charge-limit control.
            const summary = rows.findIndex(row => row.key === 'summary');
            if (summary >= 0 && systemBatteries.length === 1) {
                const battery = systemBatteries[0];
                if (battery.name !== _('Battery')) battery.detail = battery.name + ' · ' + battery.detail;
                battery.name = rows[summary].name;
                rows.splice(summary, 1);
            }
            return rows.sort((a, b) => Number(b.key === 'summary') - Number(a.key === 'summary') || a.key.localeCompare(b.key));
        }
        setChargeLimit(path: string, enabled: boolean): void {
            const device = this.devices.get(path);
            const row = this.batteryRows.find(r => r.key === path);
            if (!device || !row?.canLimit || row.limited === enabled || this.changingLimit.has(path)) return;
            const key = 'charge limit';
            if (!this.begin(key)) return;
            this.changingLimit.add(path);
            const owner = device.proxy.g_name_owner;
            const finish = (error?: unknown): void => { this.changingLimit.delete(path); this.end(key, error); };
            dbusCall(Gio.DBus.system, owner, path, 'org.freedesktop.UPower.Device',
                'EnableChargeThreshold', new GLib.Variant('(b)', [enabled]), device.scope, (_result, error) => {
                    if (error) {
                        // Recheck after the device or daemon is replaced, without probing hardware writes.
                        if (chargeLimitWriteFailed(error) || /(?:\.NotSupported|\.UnknownMethod)$/.test(errorName(error)))
                            device.limitUnavailable = true;
                        finish(error); return;
                    }
                    const thresholdRevision = device.thresholdRevision;
                    dbusCall(Gio.DBus.system, owner, path, 'org.freedesktop.DBus.Properties',
                        'Get', new GLib.Variant('(ss)', ['org.freedesktop.UPower.Device', 'ChargeThresholdEnabled']), device.scope,
                        (result, failure) => {
                            if (failure) { finish(failure); return; }
                            const value = result?.[0]?.deep_unpack?.() ?? result?.[0];
                            if (this.devices.get(path) !== device || device.proxy?.g_name_owner !== owner) {
                                const unavailable = new Error(); unavailable.name = 'NoSuchDevice'; finish(unavailable); return;
                            }
                            if (value !== enabled || (thresholdRevision !== device.thresholdRevision && cached(device.proxy, 'ChargeThresholdEnabled', false) !== enabled)) {
                                finish(new Error('ChargeLimitNotApplied')); return;
                            }
                            if (thresholdRevision === device.thresholdRevision)
                                device.proxy.set_cached_property('ChargeThresholdEnabled', new GLib.Variant('b', value));
                            finish();
                        }, 5000);
                }, 8000);
        }
        clearError(): void { this.keyboard.clearError(); super.clearError(); }
        destroy(): void {
            for (const device of this.devices.values()) device.scope.destroy();
            this.devices.clear(); this.changingLimit.clear(); this.keyboard.destroy(); super.destroy(); this.battery = null; this.upower = null;
        }
    }
}
