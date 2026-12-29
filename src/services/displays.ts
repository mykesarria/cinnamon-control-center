// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export type DisplayMode = 'builtin' | 'external' | 'extend' | 'mirror';
    export interface DisplayInfo {
        connector: string;
        /** The plug to show: the connector, or VGA when the board converts a digital signal to it. */
        port: string;
        name: string; builtin: boolean; active: boolean; primary: boolean; detail: string;
        sizes: string[];
        /** EDID "vendor:product:serial", the same identity ddcutil reports as "Monitor:". */
        identity: string;
    }
    /** Outputs that cannot carry an analog signal themselves (modesetting, amdgpu and nvidia names). */
    const DIGITAL_PORT = /^(DP|DisplayPort|HDMI)\b/i;
    const displayProperty = (properties: Native, key: string): Native => {
        const value = properties?.[key]; return value?.deep_unpack?.() ?? value;
    };
    /** The identity Muffin gives a screen with this EDID, and whether it receives an analog signal. */
    function readEdid(bytes: Uint8Array): { identity: string; analog: boolean } | null {
        if (!(bytes?.length >= 128) || ![0, 255, 255, 255, 255, 255, 255, 0].every((byte, index) => bytes[index] === byte)) return null;
        const text = (tag: number): string => {
            for (let at = 54; at <= 108; at += 18) {
                if (bytes[at] || bytes[at + 1] || bytes[at + 3] !== tag) continue;
                const codes = [...bytes.slice(at + 5, at + 18)], end = codes.findIndex(code => code === 0x0a || code === 0);
                return String.fromCharCode(...(end < 0 ? codes : codes.slice(0, end)));
            }
            return '';
        };
        const hex = (from: number, count: number): string => '0x' + [...bytes.slice(from, from + count)].reverse()
            .map(byte => byte.toString(16).padStart(2, '0')).join('');
        const vendor = bytes[8] << 8 | bytes[9];
        return { identity: [String.fromCharCode(...[10, 5, 0].map(shift => 64 + (vendor >> shift & 31))),
            text(0xfc) || hex(10, 2), text(0xff) || hex(12, 4)].join(':'), analog: !(bytes[20] & 0x80) };
    }
    /** Physical displays come from Muffin, independently of DDC brightness support. */
    export class DisplaysService extends Service {
        readonly listRefresh = new RefreshStatus(() => this.changed());
        private manager: Native = null;
        private proxy: Native = null;
        private bindings: Native = null;
        private generation = 0;
        private unread = false;
        monitors: DisplayInfo[] = [];
        mode: DisplayMode | null = null;
        /** Screens receiving an analog signal, by identity; kept between reads so that a name does not flash. */
        private analog = new Set<string>();
        constructor() {
            super();
            try {
                this.manager = imports.gi.Meta?.MonitorManager?.get?.();
                if (!this.manager) return;
                this.scope.connect(this.manager, 'monitors-changed', () => this.refresh());
                this.bindings = readSettings('org.cinnamon.desktop.keybindings.wm');
                if (this.bindings) this.scope.connect(this.bindings, 'changed::switch-monitor', () => this.changed());
                Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.DO_NOT_AUTO_START,
                    null, 'org.cinnamon.Muffin.DisplayConfig', '/org/cinnamon/Muffin/DisplayConfig',
                    'org.cinnamon.Muffin.DisplayConfig', this.scope.cancellable, (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); } catch (_error) { return; }
                        if (!this.scope.alive) return;
                        this.proxy = proxy;
                        this.scope.connect(proxy, 'notify::g-name-owner', () => this.refresh());
                        this.refresh();
                    });
            } catch (error) { report('optional display integration', error); }
        }
        get available(): boolean { return Boolean(this.manager) && optionalTool('cinnamon-settings'); }
        /** The name Cinnamon shows for a DDC/CI monitor, matched by EDID identity; '' when unknown. */
        nameFor(identity?: string): string {
            const key = (identity || '').trim();
            return key ? this.monitors.find(monitor => monitor.identity === key)?.name || '' : '';
        }
        get shortcut(): string {
            try {
                if (!hasKey(this.bindings, 'switch-monitor')) return '';
                const key = this.bindings.get_strv('switch-monitor').find((key: Native) =>
                    typeof key === 'string' && key && !key.startsWith('XF86'));
                if (!key) return '';
                const Gtk = imports.gi.Gtk, [code, modifiers] = Gtk.accelerator_parse(key);
                return cleanLabel(code ? Gtk.accelerator_get_label(code, modifiers) : key);
            } catch (_error) { return ''; }
        }
        private value(mode: DisplayMode): Native {
            const values = imports.gi.Meta?.MonitorSwitchConfigType;
            return values?.[{ builtin: 'BUILTIN', mirror: 'ALL_MIRROR', extend: 'ALL_LINEAR', external: 'EXTERNAL' }[mode]];
        }
        get choices(): Array<{ mode: DisplayMode; name: string; detail: string; active: boolean }> {
            if (!this.ready || !proxyOwner(this.proxy) || typeof this.manager?.switch_config !== 'function' ||
                typeof this.manager?.get_switch_config !== 'function' || !this.manager?.can_switch_config?.()) return [];
            const builtin = this.monitors.some(m => m.builtin), external = this.monitors.some(m => !m.builtin);
            const mirror = this.monitors.length > 1 && this.monitors[0].sizes.some(size => this.monitors.every(m => m.sizes.includes(size)));
            return ([
                { mode: 'builtin', name: _('Built-in display only'), detail: _('Use only the notebook screen.'), supported: builtin && external },
                { mode: 'external', name: _('External displays only'), detail: _('Use only the connected external displays.'), supported: builtin && external },
                { mode: 'extend', name: _('Extend'), detail: _('Use all displays as one workspace.'), supported: this.monitors.length > 1 },
                { mode: 'mirror', name: _('Mirror'), detail: _('Show the same content on all displays.'), supported: mirror }
            ] as Array<{ mode: DisplayMode; name: string; detail: string; supported: boolean }>)
                .filter(choice => choice.supported && Number.isInteger(this.value(choice.mode)))
                .map(choice => ({ ...choice, active: choice.mode === this.mode }));
        }
        get summary(): string {
            return this.mode === 'mirror' ? _('Mirror') : this.mode === 'extend' ? _('Extend') :
                this.mode === 'builtin' ? _('Built-in display only') : this.mode === 'external' ? _('External displays only') :
                    this.monitors.length ? plural('%d monitor', '%d monitors', this.monitors.length) : _('Display settings');
        }
        /** Read again only if the last reading failed, for example while the PC was waking up. */
        retry(): void { if (this.unread) this.refresh(); }
        refresh(manual = false): void {
            if (!this.scope.alive || (manual && !this.listRefresh.start())) return;
            const generation = ++this.generation, owner = proxyOwner(this.proxy);
            if (!owner) {
                this.ready = false; this.monitors = []; this.mode = null;
                if (this.listRefresh.phase === 'running') {
                    const error = new Error(); error.name = 'ServiceUnknown'; this.listRefresh.finish(error);
                }
                this.changed(); return;
            }
            dbusCall(Gio.DBus.session, owner, '/org/cinnamon/Muffin/DisplayConfig',
                'org.cinnamon.Muffin.DisplayConfig', 'GetCurrentState', null, this.scope, (state, error) => {
                    if (generation !== this.generation || proxyOwner(this.proxy) !== owner) return;
                    this.ready = false; this.monitors = []; this.mode = null; this.unread = Boolean(error);
                    let failure = error;
                    if (!failure) {
                        try { this.readState(state); this.ready = true; }
                        catch (invalid) { failure = invalid; report('display state', invalid); this.monitors = []; }
                    }
                    if (this.listRefresh.phase === 'running') this.listRefresh.finish(failure);
                    this.namePorts(); this.changed();
                    if (this.ready) this.readPlugs(generation);
                }, 5000);
        }
        private namePorts(): void {
            for (const monitor of this.monitors) monitor.port =
                DIGITAL_PORT.test(monitor.connector) && this.analog.has(monitor.identity) ? 'VGA' : monitor.connector;
        }
        /** Many desktop boards feed their VGA plug from a DisplayPort signal, and the driver only reports the latter. */
        private readPlugs(generation: number): void {
            if (!this.monitors.some(monitor => !monitor.builtin && DIGITAL_PORT.test(monitor.connector))) return;
            const folder = Gio.File.new_for_path('/sys/class/drm'), files: Native[] = [], cancellable = this.scope.cancellable;
            const next = (rows: Native): void => rows.next_files_async(64, GLib.PRIORITY_DEFAULT, cancellable,
                (_rows: Native, result: Native) => {
                    if (!this.scope.alive || generation !== this.generation) return;
                    let found: Native[];
                    try { found = rows.next_files_finish(result); } catch (_error) { return; }
                    for (const row of found)
                        if (/^card\d+-/.test(row.get_name())) files.push(folder.get_child(row.get_name()).get_child('edid'));
                    if (found.length) next(rows); else this.readEdids(files, generation);
                });
            folder.enumerate_children_async('standard::name', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable,
                (_folder: Native, result: Native) => {
                    if (!this.scope.alive) return;
                    // A system without this folder keeps the driver's names.
                    try { next(folder.enumerate_children_finish(result)); } catch (_error) { return; }
                });
        }
        private readEdids(files: Native[], generation: number): void {
            const inputs = new Map<string, boolean[]>();
            let pending = files.length;
            // Not read at once: the kernel can hold these files while it probes the outputs.
            for (const file of files) file.load_contents_async(this.scope.cancellable, (_file: Native, result: Native) => {
                if (!this.scope.alive) return;
                try {
                    const edid = readEdid(file.load_contents_finish(result)[1]);
                    if (edid) inputs.set(edid.identity, [...(inputs.get(edid.identity) || []), edid.analog]);
                } catch (_error) { /* An output without this file keeps the driver's name. */ }
                if (--pending || generation !== this.generation) return;
                this.analog = new Set([...inputs].filter(([, analog]) => analog.every(Boolean)).map(([identity]) => identity));
                const before = this.monitors.map(monitor => monitor.port).join();
                this.namePorts();
                if (this.monitors.map(monitor => monitor.port).join() !== before) this.changed();
            });
        }
        private readState(state: Native): void {
            if (!Array.isArray(state) || !Array.isArray(state[1]) || !Array.isArray(state[2])) throw new Error('InvalidDisplayState');
            const logical: Native[] = state[2];
            for (const monitor of state[1]) {
                const [spec, modes, properties] = monitor;
                if (!Array.isArray(spec) || typeof spec[0] !== 'string' || !Array.isArray(modes)) throw new Error('InvalidDisplayState');
                const group = logical.find(row => Array.isArray(row[5]) && row[5].some((candidate: Native) =>
                    Array.isArray(candidate) && candidate.length === spec.length && candidate.every((part: Native, index: number) => part === spec[index])));
                const current = modes.find((mode: Native) => displayProperty(mode?.[6], 'is-current') === true);
                const dimensions = current && Number.isFinite(current[1]) && Number.isFinite(current[2]) ? current[1] + ' × ' + current[2] : '';
                const rate = current && Number.isFinite(current[3]) ? current[3].toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' Hz' : '';
                const scale = group && Number.isFinite(group[2]) && group[2] > 0 ? _('Scale') + ' ' + Math.round(group[2] * 100) + '%' : '';
                this.monitors.push({ connector: cleanLabel(spec[0]), port: '', name: cleanLabel(displayProperty(properties, 'display-name') || spec[0]),
                    identity: spec.slice(1, 4).every((part: Native) => typeof part === 'string') ? spec.slice(1, 4).join(':') : '',
                    builtin: displayProperty(properties, 'is-builtin') === true, active: Boolean(group),
                    primary: group?.[4] === true && group[5].length === 1,
                    detail: group ? [dimensions, rate, scale].filter(Boolean).join(' · ') : _('Inactive'),
                    sizes: modes.filter((mode: Native) => Array.isArray(mode) && Number.isInteger(mode[1]) && mode[1] > 0 &&
                        Number.isInteger(mode[2]) && mode[2] > 0).map((mode: Native) => mode[1] + 'x' + mode[2]) });
            }
            this.monitors.sort((a, b) => Number(b.primary) - Number(a.primary) || Number(b.active) - Number(a.active) ||
                Number(b.builtin) - Number(a.builtin) || a.connector.localeCompare(b.connector));
            const active = this.monitors.filter(m => m.active);
            const external = this.monitors.filter(m => !m.builtin);
            this.mode = active.length && this.monitors.some(m => m.builtin) && active.length === external.length &&
                active.every(m => !m.builtin) ? 'external' :
                active.length === this.monitors.length && logical.length === 1 && active.length > 1 ? 'mirror' :
                active.length === this.monitors.length && logical.length === active.length && active.length > 1 ? 'extend' :
                active.length === 1 && active[0].builtin ? 'builtin' : null;
        }
        select(mode: DisplayMode): void {
            if (!this.scope.alive || !this.choices.some(choice => choice.mode === mode && !choice.active)) return;
            const value = this.value(mode);
            if (!this.begin('display configuration')) return;
            try {
                // Reuse Cinnamon's temporary projection modes; persistent layouts stay in native settings.
                this.manager.switch_config(value);
                if (this.manager.get_switch_config() !== value) throw new Error('DisplayModeNotApplied');
                this.end('display configuration');
            } catch (error) { this.end('display configuration', error); }
            this.refresh();
        }
    }
}
