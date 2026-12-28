// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Optional system tools run without a shell, off the Cinnamon UI thread.
     *  One-shot timeout and cancellable cleanup prevent orphan processes. */
    const TOOL_CACHE_TTL_US = 15000000;
    const toolCache = new Map<string, { present: boolean; checkedAt: number }>();
    let toolFinder: Native = null;
    let toolPath: string | null = null;
    export function optionalTool(program: string): boolean {
        const finder = GLib.find_program_in_path;
        let path: string | null = null;
        try { path = typeof GLib.getenv === 'function' ? GLib.getenv('PATH') ?? null : null; }
        catch (_error) { path = null; }
        const now = typeof GLib.get_monotonic_time === 'function' ? GLib.get_monotonic_time() : Date.now() * 1000;
        if (finder !== toolFinder || path !== toolPath) {
            toolCache.clear();
            toolFinder = finder;
            toolPath = path;
        } else {
            const entry = toolCache.get(program);
            if (entry && now - entry.checkedAt < TOOL_CACHE_TTL_US) return entry.present;
        }
        try {
            const present = Boolean(finder(program));
            toolCache.set(program, { present, checkedAt: now });
            return present;
        } catch (_error) { return false; }
    }
    export interface PrinterJob { key: string; name: string; detail: string; printer: string; state: number; warning: boolean; }
    interface Printer { id: string; name: string; detail: string; warning: boolean; }
    function printerId(value: unknown): value is string {
        return typeof value === 'string' && value.length > 0 && value.length <= 127 && !/[\s\x00-\x1f\x7f/#]/.test(value);
    }
    export function parseCupsJobs(output: string): PrinterJob[] {
        return output.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
            const match = /^(\S+)-(\d+)\s+(\S+)\s+\d+\s*(.*)$/.exec(line);
            if (!match || !printerId(match[1])) return null;
            return { key: match[1] + '-' + match[2], name: _('Print job') + ' #' + match[2], printer: match[1], state: 0, warning: false,
                detail: cleanLabel(match[1]) + ' · #' + match[2] + ' · ' + cleanLabel(match[3]) };
        }).filter((entry): entry is PrinterJob => entry !== null);
    }
    export function printJobState(state: number): string {
        return state === 3 ? _('Queued') : state === 4 ? _('Held') : state === 5 ? _('Printing') :
            state === 6 ? _('Stopped') : _('State unavailable');
    }
    function printReasons(value: unknown): { labels: string[]; warning: boolean } {
        const jobProgress = ['none', 'job-incoming', 'job-data-insufficient', 'job-interpreting', 'job-outgoing',
            'job-printing', 'job-queued', 'job-queued-for-marker', 'job-spooling', 'job-transforming'];
        const reasons = (typeof value === 'string' ? [value] : Array.isArray(value) ? value : [])
            .filter((r: unknown): r is string => typeof r === 'string' && r.trim().length > 0).map(r => r.trim()).slice(0, 16)
            .filter(r => !jobProgress.includes(r.replace(/-report$/, '')));
        const labels: Record<string, string> = { 'media-empty': _('Out of paper'), 'media-jam': _('Paper jam'),
            'offline': _('Printer offline'), 'toner-low': _('Low toner'), 'marker-supply-low': _('Low ink'),
            'cover-open': _('Cover open'), 'door-open': _('Cover open'), 'paused': _('Paused'),
            'printer-stopped': _('Printer stopped'), 'job-hold-until-specified': _('Held'),
            'cups-pki-expired': _('Printer certificate expired'),
            'cups-pki-invalid': _('Printer certificate invalid'), 'cups-pki-changed': _('Printer certificate changed'),
            'connecting-to-device': _('Connecting to printer'), 'warming-up': _('Printer warming up'),
            'cups-waiting-for-job-completed': _('Waiting for printer'),
            // Common IPP/CUPS reasons (RFC 8011, PWG 5100.9) that printers report while idle.
            'media-low': _('Low paper'), 'media-needed': _('Load paper'), 'input-tray-missing': _('Paper tray missing'),
            'output-area-almost-full': _('Output tray full'), 'output-area-full': _('Output tray full'),
            'toner-empty': _('Out of toner'), 'marker-supply-empty': _('Out of ink'),
            'marker-waste-almost-full': _('Waste ink container full'), 'marker-waste-full': _('Waste ink container full'),
            'opc-near-eol': _('Drum nearly worn out'), 'opc-life-over': _('Drum worn out'),
            'interlock-open': _('Cover open'), 'moving-to-paused': _('Paused'), 'shutdown': _('Printer off'),
            'timed-out': _('Printer not responding'), 'spool-area-full': _('Print queue full'),
            'cups-missing-filter': _('Printer driver missing'), 'other': _('Printer warning') };
        const normal = ['connecting-to-device', 'warming-up', 'cups-waiting-for-job-completed'];
        return { labels: [...new Set(reasons.map(r => {
            const reason = r.replace(/-(warning|error|report)$/, '');
            return labels[reason] || _('Printer warning') + ': ' + cleanLabel(reason);
        }))], warning: reasons.some(r => !r.endsWith('-report') &&
            (!normal.includes(r.replace(/-(warning|error|report)$/, '')) || /-(warning|error)$/.test(r))) };
    }
    export class PrintersService extends Service {
        readonly listRefresh = new RefreshStatus(() => this.changed());
        available = optionalTool('lpstat');
        jobs: PrinterJob[] = [];
        printers: Printer[] = [];
        jobCount = 0;
        printerCount = 0;
        private queried = false;
        private refreshedAt = 0;
        private eventTimer = 0;
        private queued = false;
        private capabilityProbe = false;
        private pendingRefresh = false;
        private attention = false;
        private users = new Set<object>();
        private managed = false;
        constructor(private path: string) {
            super();
            if (this.available) this.watchEvents();
            else if (optionalTool('python3')) {
                this.capabilityProbe = true;
                commandAsync(['python3', this.path + '/printer-status.py', '--capabilities'],
                this.scope, (output, error) => {
                    this.capabilityProbe = false;
                    if (!error) try { this.available = JSON.parse(output || '').available === true; }
                    catch (failure) { report('optional printer capabilities', failure); }
                    if (this.available) this.watchEvents();
                    if (this.available && this.pendingRefresh) this.refresh(true);
                    this.pendingRefresh = false;
                    this.changed();
                }, 5000);
            }
        }
        private watchEvents(): void {
            try {
                const id = Gio.DBus.system.signal_subscribe(null, 'org.cups.cupsd.Notifier', null,
                    '/org/cups/cupsd/Notifier', null, Gio.DBusSignalFlags.NONE, () => {
                        // No instance shows printers: read again on the next visible opening instead.
                        if (this.managed && !this.users.size) { this.queried = false; return; }
                        // Job progress arrives in bursts; spawn the helper at most every 2 s.
                        const elapsed = GLib.get_monotonic_time() / 1000 - this.refreshedAt;
                        if (!this.eventTimer) this.eventTimer = this.scope.later(Math.max(300, Math.round(2000 - elapsed)), () => {
                            this.eventTimer = 0;
                            if (this.busy) this.queued = true;
                            else this.refresh(true);
                        });
                    });
                this.scope.add(() => Gio.DBus.system.signal_unsubscribe(id));
            } catch (error) { report('optional printer events', error); }
        }
        /** Instances that show the Printers module; event refreshes stop when none does. */
        setEnabled(enabled: boolean, owner: object): void {
            if (!this.scope.alive) return;
            this.managed = true;
            if (enabled) this.users.add(owner); else this.users.delete(owner);
        }
        get truncated(): boolean { return this.jobCount > this.jobs.length || this.printerCount > this.printers.length; }
        get needsAttention(): boolean { return this.attention || this.printers.some(p => p.warning) || this.jobs.some(j => j.warning); }
        get icon(): string { return this.error || this.needsAttention ? 'printer-error-symbolic' : 'printer-symbolic'; }
        /** The summary without the attention notice, which the home row shows on its own. */
        get jobsSummary(): string {
            if (!this.available || !this.ready) return _('Printing service unavailable');
            return this.jobCount ? plural('%d print job', '%d print jobs', this.jobCount) : this.needsAttention ? '' : _('No pending jobs');
        }
        get summary(): string {
            if (!this.available || !this.ready) return _('Printing service unavailable');
            return [this.jobCount ? plural('%d print job', '%d print jobs', this.jobCount) : '',
                this.needsAttention ? _('Needs attention') : ''].filter(Boolean).join(' · ') || _('No pending jobs');
        }
        private load(raw: Native): void {
            if (!raw || !Array.isArray(raw.jobs) || !Array.isArray(raw.printers) ||
                !Number.isSafeInteger(raw.total) || raw.total < raw.jobs.length ||
                !Number.isSafeInteger(raw.printersTotal) || raw.printersTotal < raw.printers.length ||
                (raw.attention !== undefined && typeof raw.attention !== 'boolean'))
                throw new Error('InvalidPrinterStatus');
            const printers: Printer[] = raw.printers.slice(0, 64).map((p: Native) => {
                if (!printerId(p?.id) || !Number.isInteger(p.state)) throw new Error('InvalidPrinter');
                const status = p.state === 3 ? _('Idle') : p.state === 4 ? _('Printing') : p.state === 5 ? _('Stopped') : _('State unavailable');
                const reasons = printReasons(p.reasons);
                return { id: p.id, name: cleanLabel(p.name, p.id), warning: p.state === 5 || p.accepting === false || reasons.warning,
                    detail: [p.default ? _('Default printer') : '', status, p.accepting === false ? _('Not accepting jobs') : '',
                        ...reasons.labels, cleanLabel(p.message)].filter(Boolean).join(' · ') };
            });
            const jobs: PrinterJob[] = raw.jobs.slice(0, 50).map((j: Native) => {
                if (!Number.isSafeInteger(j?.id) || j.id < 1 || j.id > 2147483647 ||
                    !printerId(j.printer) || !Number.isInteger(j.state)) throw new Error('InvalidPrintJob');
                const reasons = printReasons(j.reasons);
                return { key: j.printer + '-' + j.id, printer: j.printer, name: cleanLabel(j.name) || _('Print job') + ' #' + j.id,
                    state: j.state, warning: j.state === 4 || j.state === 6 || reasons.warning,
                    detail: [cleanLabel(j.printer), '#' + j.id, cleanLabel(j.owner),
                        ...reasons.labels.filter(label => label !== printJobState(j.state)),
                        cleanLabel(j.message)].filter(Boolean).join(' · ') };
            });
            this.printers = printers; this.jobs = jobs;
            this.attention = raw.attention === true;
            this.jobCount = raw.total; this.printerCount = raw.printersTotal; this.ready = true;
        }
        refresh(force = false): void {
            if (!this.available) { if (this.capabilityProbe) this.pendingRefresh = true; return; }
            if (this.busy) { if (force) this.queued = true; return; }
            const now = GLib.get_monotonic_time() / 1000;
            if (!force && this.queried && now - this.refreshedAt < 15000) return;
            this.queried = true; this.refreshedAt = now;
            if (!this.begin('printer queue')) return;
            this.listRefresh.start();
            const helper = optionalTool('python3');
            commandAsync(helper ? ['python3', this.path + '/printer-status.py'] : ['lpstat', '-W', 'not-completed', '-o'],
                this.scope, (output, error) => {
                    if (!error) try {
                        if (helper) {
                            const data = JSON.parse(output || '');
                            if (data.error) { const failure = new Error(); failure.name = data.error === 'denied' ? 'AccessDenied' : 'ServiceUnknown'; throw failure; }
                            this.load(data);
                        } else {
                            const jobs = parseCupsJobs(output || '');
                            this.jobCount = jobs.length; this.jobs = jobs.slice(0, 50); this.ready = true;
                            this.printers = []; this.printerCount = 0; this.attention = false;
                        }
                    } catch (failure) { error = failure; }
                    if (error) this.ready = false;
                    // An unstarted CUPS daemon is reported via listRefresh/summary, not as a global error banner.
                    this.end('printer queue', error && errorName(error) !== 'ServiceUnknown' ? error : undefined);
                    this.listRefresh.finish(error);
                    if (this.queued) { this.queued = false; this.scope.later(300, () => this.refresh(true)); }
                }, 8500);
        }
        openManager(printer?: string): void {
            if (!this.scope.alive || (printer !== undefined && !printerId(printer))) return;
            if (optionalTool('system-config-printer'))
                launch(printer ? ['system-config-printer', '--show-jobs=' + printer] : ['system-config-printer'],
                    error => this.fail('printer manager', error));
            else this.fail('printer manager', new Error('Unavailable'));
        }
    }
    export interface DdcDisplay { key: string; bus: number; name: string; identity?: string; value: number; maximum: number; ready: boolean; }
    export function parseDdcDisplays(output: string): DdcDisplay[] {
        const result: DdcDisplay[] = [];
        const blocks = output.split(/^\s*Display\s+\d+\s*$/m);
        for (const block of blocks.slice(1, 17)) {
            const bus = /I2C bus:\s*\/dev\/i2c-(\d+)/.exec(block);
            if (!bus) continue; // other transports deliberately unsupported
            const n = Number(bus[1]);
            if (!Number.isInteger(n) || n < 0 || n > 65535 || result.some(d => d.bus === n)) continue;
            const model = /Monitor:\s*([^\r\n]+)/.exec(block);
            const name = cleanLabel(model ? model[1].split(':')[1] || model[1] : 'Display ' + (result.length + 1));
            result.push({ key: 'bus-' + n, bus: n, name, identity: model?.[1].trim(), value: 0, maximum: 100, ready: false });
        }
        return result;
    }
    export function parseDdcBrightness(output: string): { value: number; maximum: number } | null {
        const match = /\bVCP\s+10\s+C\s+(\d+)\s+(\d+)\b/.exec(output);
        if (!match) return null;
        const value = Number(match[1]); const maximum = Number(match[2]);
        return maximum > 0 && maximum <= 65535 && value >= 0 && value <= maximum ? { value, maximum } : null;
    }
    /** A connected monitor that did not answer: it may still be waking up. A notebook's own panel never answers. */
    export function ddcMonitorSilent(output: string): boolean {
        return output.split(/^(?=\S)/m).some(block => /^(?:Invalid|Busy) display\b/.test(block) &&
            /DRM.connector:\s*card\d+-(?!eDP|LVDS|DSI)/.test(block));
    }
    /** How long a reading lasts (ms), and how soon and how often openings look again for a monitor that did not answer. */
    const DDC_READING_LASTS = 120000, DDC_LOOK_AGAIN = 10000, DDC_LOOKS = 2;
    export class DdcService extends Service {
        readonly listRefresh = new RefreshStatus(() => this.changed());
        readonly available = optionalTool('ddcutil');
        displays: DdcDisplay[] = [];
        private detectAt = -Infinity;
        private detecting = false;
        private silent = false;
        private looksLeft = DDC_LOOKS;
        private pending = new Map<number, number>();
        private activeWrites = new Set<number>();
        private writeTimers = new Map<number, number>();
        private generation = 0;
        private rediscover = false;
        private invalidateTimer = 0;
        private users = new Set<object>();
        constructor() {
            super();
            if (this.available) this.scope.connect(Main.layoutManager, 'monitors-changed', () => this.invalidate());
        }
        setEnabled(enabled: boolean, owner: object): void {
            if (!this.scope.alive || !this.available) return;
            if (enabled) {
                this.users.add(owner);
                this.detect();
            } else this.users.delete(owner);
        }
        /** A topology change invalidates the target before any queued gesture can be sent. */
        private invalidate(): void {
            this.generation++; this.detectAt = -Infinity; this.rediscover = true;
            this.silent = false; this.looksLeft = DDC_LOOKS;
            for (const timer of this.writeTimers.values()) this.scope.cancel(timer);
            this.writeTimers.clear(); this.pending.clear(); this.displays = []; this.ready = false;
            this.clearError(); this.queueDiscovery();
        }
        private queueDiscovery(): void {
            if (!this.scope.alive || !this.rediscover || !this.users.size || this.invalidateTimer ||
                this.detecting || this.activeWrites.size) return;
            this.invalidateTimer = this.scope.later(0, () => {
                this.invalidateTimer = 0;
                if (this.users.size) this.detect(true);
            });
        }
        /** Discover at startup, display changes or explicit activity; never poll the i2c bus. */
        detect(force = false): void {
            if (!this.scope.alive || !this.available || this.detecting || this.invalidateTimer) return;
            if (this.activeWrites.size || this.pending.size) {
                if (force) {
                    this.listRefresh.start(); const error = new Error(); error.name = 'RefreshBusy';
                    this.listRefresh.finish(error);
                }
                return;
            }
            const now = GLib.get_monotonic_time() / 1000;
            const again = this.looksLeft > 0 && (this.silent || this.displays.some(display => !display.ready));
            if (!force && now - this.detectAt < (again ? DDC_LOOK_AGAIN : DDC_READING_LASTS)) return;
            // A successful discovery stays valid until monitors-changed or a manual refresh.
            // Later openings only re-read brightness (monitor OSD buttons can change it);
            // probing every I2C bus again is slow and keeps the bus busy.
            const known = this.ready && !this.rediscover && !force && !(again && this.silent);
            if (known && !this.displays.length) return;
            if (again) this.looksLeft--;
            this.detectAt = now; this.detecting = true; this.rediscover = false; this.changed();
            const generation = this.generation;
            const finish = (error?: unknown): void => {
                this.detecting = false;
                if (!this.silent && this.displays.every(display => display.ready)) this.looksLeft = DDC_LOOKS;
                if (generation === this.generation) this.listRefresh.finish(error);
                else {
                    const cancelled = new Error(); cancelled.name = 'Cancelled'; this.listRefresh.finish(cancelled);
                }
                this.changed(); this.queueDiscovery();
            };
            this.listRefresh.start();
            const readAll = (): void => {
                let pending = this.displays.length;
                let firstError: unknown;
                const done = (failure?: unknown): void => {
                    if (failure && !firstError) firstError = failure;
                    if (pending > 0 && --pending > 0) return;
                    finish(firstError);
                };
                if (!pending) done();
                else for (const display of this.displays) this.read(display, done, generation);
            };
            if (known) { readAll(); return; }
            commandAsync(['ddcutil', 'detect', '--brief'], this.scope, (output, error) => {
                if (generation !== this.generation) { finish(); return; }
                if (error) { this.ready = false; this.displays = []; finish(error); return; }
                const previous = this.displays;
                this.silent = ddcMonitorSilent(output || '');
                this.displays = parseDdcDisplays(output || '').map(display => {
                    const match = display.identity && previous.find(old => old.bus === display.bus && old.identity === display.identity);
                    return match || display;
                });
                this.ready = true; this.changed();
                readAll();
            }, 15000);
        }
        get scanning(): boolean { return this.detecting || (this.rediscover && this.users.size > 0); }
        private read(display: DdcDisplay, done: (error?: unknown) => void, generation: number): void {
            commandAsync(['ddcutil', '--bus', String(display.bus), 'getvcp', '10', '--terse'], this.scope,
                (output, error) => {
                    if (generation !== this.generation || !this.displays.includes(display)) { done(); return; }
                    if (error) { display.ready = false; done(error); return; }
                    const data = parseDdcBrightness(output || '');
                    if (!data) { display.ready = false; done(new Error('InvalidBrightness')); return; }
                    display.value = data.value; display.maximum = data.maximum; display.ready = true;
                    this.changed(); done();
                }, 8500);
        }
        setBrightness(bus: number, normalized: number, target?: DdcDisplay): void {
            if (!this.scope.alive || this.scanning || !Number.isFinite(normalized)) return;
            const display = this.displays.find(d => d.bus === bus);
            if (!display || (target !== undefined && target !== display) || !this.available || !display.ready || display.maximum <= 0) return;
            // Debounce dragging, queue just the most recent value per monitor.
            const value = Math.round(clamp(normalized) * display.maximum);
            this.pending.set(bus, value);
            const existing = this.writeTimers.get(bus);
            if (existing) this.scope.cancel(existing);
            this.writeTimers.set(bus, this.scope.later(360, () => {
                this.writeTimers.delete(bus); this.flush(display);
            }));
        }
        private flush(display: DdcDisplay): void {
            const bus = display.bus;
            if (!this.displays.includes(display) || this.scanning || this.activeWrites.has(bus) || !this.pending.has(bus)) return;
            const value = this.pending.get(bus)!; this.pending.delete(bus);
            this.activeWrites.add(bus);
            commandAsync(['ddcutil', '--bus', String(bus), 'setvcp', '10', String(value)], this.scope,
                (_output, error) => {
                    this.activeWrites.delete(bus);
                    if (this.displays.includes(display)) {
                        if (error) this.fail('external brightness', error);
                        else { display.value = value; this.clearError(); }
                    }
                    // If the user moved again during the write, schedule one more.
                    if (this.pending.has(bus)) this.flush(display);
                    this.queueDiscovery();
                }, 11000);
        }
        destroy(): void {
            super.destroy(); this.displays = []; this.pending.clear(); this.activeWrites.clear(); this.writeTimers.clear();
            this.users.clear(); this.detecting = this.rediscover = false; this.invalidateTimer = 0;
        }
    }
}
