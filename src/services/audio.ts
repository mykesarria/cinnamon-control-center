// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    interface AudioTarget { stream: Native; port: string | null; }
    interface AudioSelection { id: number; device: Native; stream: Native; timer: number; }
    export class AudioService extends Service {
        private control: Native = null;
        private cvc: Native = null;
        private sink: Native = null;
        private source: Native = null;
        private outputTarget: AudioTarget | null = null;
        private inputTarget: AudioTarget | null = null;
        private streamScope = new Scope();
        private outputs = new Map<number, Native>();
        private inputs = new Map<number, Native>();
        private fallbackOutputs = new Map<number, Native>();
        private fallbackInputs = new Map<number, Native>();
        private selections = new Map<boolean, AudioSelection>();
        private activeOutput = -1;
        private activeInput = -1;
        private normal = 65536;
        private amplified = 65536;
        private sound: Native = null;
        constructor() {
            super();
            try {
                this.scope.connect(St.TextureCache.get_default(), 'icon-theme-changed', () => { clearMutedIcons(); this.changed(); });
            } catch (_error) { /* Older St: the icons follow at the next change. */ }
            // Ensure streamScope is always cleaned up even if destroy() is bypassed.
            this.scope.add(() => this.streamScope.destroy());
            try {
                this.cvc = imports.gi.Cvc;
                this.control = new this.cvc.MixerControl({ name: 'Control Center' });
                this.normal = this.control.get_vol_max_norm();
                this.amplified = Math.max(this.normal, Number(this.control.get_vol_max_amplified?.()) || this.normal);
                // Cinnamon's sound settings decide whether output may go above 100%.
                this.sound = readSettings('org.cinnamon.desktop.sound');
                if (this.sound && hasKey(this.sound, 'allow-amplified-volume'))
                    this.scope.connect(this.sound, 'changed', (_s: Native, key: string) => {
                        if (key === 'allow-amplified-volume') this.changed();
                    });
                else this.sound = null;
                for (const type of ['output', 'input']) {
                    const devices = type === 'output' ? this.outputs : this.inputs;
                    this.scope.connect(this.control, type + '-added', (_c, id: number) => {
                        const device = this.control['lookup_' + type + '_id'](id);
                        if (device) devices.set(id, device);
                        this.refresh();
                    });
                    this.scope.connect(this.control, type + '-removed', (_c, id: number) => {
                        devices.delete(id); this.refresh();
                    });
                    this.scope.connect(this.control, 'active-' + type + '-update', (_c, id: number) => {
                        const input = type === 'input';
                        // Cvc can announce an ID before it finishes changing the default stream or port.
                        if (this.pendingSelection(input) !== id) {
                            if (input) this.activeInput = id; else this.activeOutput = id;
                        }
                        this.refresh();
                    });
                }
                for (const signal of ['state-changed', 'default-sink-changed', 'default-source-changed',
                    'stream-added', 'stream-removed', 'stream-changed'])
                    this.scope.connect(this.control, signal, () => this.refresh());
                // libcvc exposes PulseAudio's zero-on-success result as false; readiness comes from state-changed.
                this.control.open();
            } catch (error) { this.fail('audio initialization', error); }
        }
        private refresh(): void {
            const wasReady = this.ready;
            this.ready = this.control.get_state() === this.cvc.MixerControlState.READY;
            if (wasReady && !this.ready) {
                this.inputs.clear(); this.outputs.clear();
                this.fallbackInputs.clear(); this.fallbackOutputs.clear();
                this.activeInput = this.activeOutput = -1;
            }
            let sink = this.ready ? this.control.get_default_sink() : null;
            let source = this.ready ? this.control.get_default_source() : null;
            if (!this.usableStream(sink)) sink = null;
            if (!this.usableStream(source, true)) source = null;
            if (sink !== this.sink || source !== this.source) {
                this.streamScope.destroy(); this.streamScope = new Scope();
                if (sink !== this.sink) this.outputTarget = null;
                if (source !== this.source) this.inputTarget = null;
                this.sink = sink; this.source = source;
                for (const stream of [sink, source]) {
                    if (!stream) continue;
                    for (const signal of ['notify::volume', 'notify::is-muted'])
                        this.streamScope.connect(stream, signal, () => this.changed());
                    this.streamScope.connect(stream, 'notify::port', () => this.refresh());
                }
                if (source) {
                    this.reconcileInputMute(source);
                    this.streamScope.connect(source, 'notify::is-muted', () => this.rememberInputMute(source));
                }
            }
            // The mixer can emit device-added *before* READY, and often does not
            // emit them again afterwards. Never discard the discovered devices.
            if (this.ready) this.syncDevices();
            for (const input of this.selections.keys()) this.refreshSelection(input);
            this.changed();
        }
        /** Microphones the user left muted, by node name. WirePlumber does not always restore
         * an input's mute at login (the default can also start on another microphone). */
        private static mutedInputs(): string[] {
            const raw = SessionState.get('muted-inputs');
            return Array.isArray(raw) ? raw.filter((name): name is string => typeof name === 'string' && name.length > 0 && name.length <= 255).slice(0, 32) : [];
        }
        private rememberInputMute(stream: Native): void {
            const name = typeof stream?.name === 'string' ? stream.name : '';
            if (!name) return;
            const names = AudioService.mutedInputs().filter(entry => entry !== name);
            if (stream.is_muted) names.unshift(name);
            SessionState.set('muted-inputs', names.length ? names.slice(0, 32) : null);
        }
        /** Only ever mutes: a microphone is never turned on without the user. */
        private reconcileInputMute(stream: Native): void {
            const name = typeof stream?.name === 'string' ? stream.name : '';
            if (!name) return;
            if (stream.is_muted) { this.rememberInputMute(stream); return; }
            if (!AudioService.mutedInputs().includes(name)) return;
            try { if (stream.change_is_muted(true) === false) throw new Error('Mute update failed'); }
            catch (error) { this.fail('audio mute', error); }
        }
        private usableStream(stream: Native, input = false): boolean {
            // auto_null is the server's dummy fallback, not a usable audio device.
            return Boolean(stream && stream.name !== (input ? 'auto_null.monitor' : 'auto_null'));
        }
        /** Port in use, or null. libcvc logs a critical message when asked for the port of a stream without any. */
        private portOf(stream: Native): string | null {
            if (!stream || stream.get_ports?.()?.length === 0) return null;
            return stream.get_port?.()?.port ?? stream.port ?? null;
        }
        private lookupDevice(stream: Native): Native {
            try {
                // Older Cvc can abort if a hotplug port is absent from the current list.
                const ports: Native[] = stream.get_ports?.() || [];
                if (!ports.length || ports.some(port => port.port === this.portOf(stream)))
                    return this.control.lookup_device_from_stream?.(stream);
            } catch (_error) { /* UI device lookup is optional. */ }
            return null;
        }
        /** Reconcile existing streams with UI device signals. Cvc can report
         * output-added before READY; not all backends replay this signal.
         * Also keep a stream fallback for devices without a MixerUIDevice.
         * A stream fallback uses a negative ID, not a Cvc UI-device ID. */
        private syncDevices(): void {
            for (const input of [false, true]) {
                const devices = input ? this.inputs : this.outputs;
                const fallbacks = input ? this.fallbackInputs : this.fallbackOutputs;
                // Some Cvc backends don't implement the stream-to-UI mapping.
                // Match the associated stream, never its display name: separate
                // devices can legitimately have the same description.
                const representedStreams = new Set<Native>();
                for (const device of devices.values()) {
                    try {
                        const stream = this.control.get_stream_from_device?.(device);
                        if (stream) representedStreams.add(stream);
                    } catch (_error) { /* backend-dependent */ }
                }
                const streams: Native[] = this.control[input ? 'get_sources' : 'get_sinks']?.() || [];
                const nextFallbacks = new Map<number, Native>();
                for (const stream of streams) {
                    if (!this.usableStream(stream, input) || stream.is_virtual) continue;
                    const ui = this.lookupDevice(stream);
                    // Cvc announces only available ports (nothing plugged into HDMI 2 or the headset
                    // jack means no device); this scan must not bring them back.
                    if (ui?.get_id && ui.port_available === false && stream !== (input ? this.source : this.sink)) continue;
                    if (ui?.get_id) {
                        devices.set(ui.get_id(), ui);
                    } else if (!representedStreams.has(stream)) {
                        const id = Number(stream.get_id?.() ?? stream.id);
                        if (Number.isFinite(id)) nextFallbacks.set(-100000 - id, stream);
                    }
                }
                fallbacks.clear();
                for (const [id, stream] of nextFallbacks) fallbacks.set(id, stream);
                // A default stream may be available before any UI device events.
                const current = input ? this.source : this.sink;
                if (!devices.size && !fallbacks.size && current) {
                    const id = Number(current.get_id?.() ?? current.id);
                    if (Number.isFinite(id)) fallbacks.set(-100000 - id, current);
                }
            }
        }
        get hasOutput(): boolean { return Boolean(this.ready && this.sink); }
        get hasInput(): boolean { return Boolean(this.ready && this.source); }
        private target(input = false): AudioTarget | null {
            const stream = input ? this.source : this.sink;
            const port = this.portOf(stream);
            const current = input ? this.inputTarget : this.outputTarget;
            if (current && current.stream === stream && current.port === port) return current;
            const next = stream ? { stream, port } : null;
            if (input) this.inputTarget = next; else this.outputTarget = next;
            return next;
        }
        get volumeTarget(): AudioTarget | null { return this.target(); }
        get inputVolumeTarget(): AudioTarget | null { return this.target(true); }
        /** Largest output level as a multiple of 100%: above 1 only when Cinnamon allows amplification. */
        get outputScale(): number {
            return this.sound?.get_boolean('allow-amplified-volume') ? this.amplified / this.normal : 1;
        }
        /** Output slider position, from 0 to the largest allowed level. */
        get volume(): number { return this.sink ? clamp(this.sink.volume / (this.normal * this.outputScale)) : 0; }
        /** Output level where 1 is 100%: above 1 when amplified, whatever the slider range. */
        get volumeLevel(): number { return this.sink ? Math.max(0, this.sink.volume / this.normal) : 0; }
        get volumeText(): string { return Math.round(this.volumeLevel * 100) + '%'; }
        get inputVolume(): number { return this.source ? clamp(this.source.volume / this.normal) : 0; }
        get muted(): boolean { return Boolean(this.sink?.is_muted); }
        get inputMuted(): boolean { return Boolean(this.source?.is_muted); }
        get inputIcon(): string {
            const value = this.inputVolume;
            const level = this.inputMuted || value === 0 ? 'muted' : value < .33 ? 'low' : value < .67 ? 'medium' : 'high';
            const name = 'microphone-sensitivity-' + level + '-symbolic';
            return level === 'muted' ? mutedIcon(name) : name;
        }
        get outputName(): string {
            // The active Cvc UI device is often named "Speakers", "HDMI" or
            // "Headset", whereas its underlying sink can have a generic name.
            // Query it on first READY, not only after change_output() emits an
            // active-output-update event. This also survives missed add signals.
            const active = this.devices().find(device => device.active);
            if (active) return active.name;
            return cleanLabel(this.sink?.description, _('No output device'));
        }
        get inputName(): string {
            const active = this.devices(true).find(device => device.active);
            return active ? active.name : cleanLabel(this.source?.description, _('No input device'));
        }
        get icon(): string {
            const name = volumeIcon(this.volumeLevel, this.muted);
            return this.muted || this.volumeLevel <= 0 ? mutedIcon(name) : name;
        }
        setVolume(value: number, input = false, target?: AudioTarget | null): void {
            if (!Number.isFinite(value)) return;
            const stream = input ? this.source : this.sink;
            if (!stream || !this.ready || (target !== undefined && target !== this.target(input))) return;
            try {
                const previous = stream.volume;
                stream.volume = Math.round(clamp(value) * this.normal * (input ? 1 : this.outputScale));
                try {
                    if (stream.push_volume() === false) throw new Error('Volume update failed');
                } catch (error) {
                    stream.volume = previous;
                    throw error;
                }
                // Never unmute a microphone implicitly when changing its level.
                if (!input && value > 0 && stream.is_muted && stream.change_is_muted(false) === false)
                    throw new Error('Unmute failed');
                this.clearError();
            } catch (error) { this.fail('audio volume', error); }
        }
        toggleMute(input = false, target?: AudioTarget | null): void {
            const stream = input ? this.source : this.sink;
            if (!stream || !this.ready || (target !== undefined && target !== this.target(input))) return;
            try {
                if (stream.change_is_muted(!stream.is_muted) === false) throw new Error('Mute update failed');
                this.clearError();
            }
            catch (error) { this.fail('audio mute', error); }
        }
        devices(input = false): AudioDevice[] {
            if (!this.ready) return [];
            // syncDevices() is called from refresh() on every real state change;
            // calling it again here on every UI render cycle is redundant and wasteful.
            const devices = input ? this.inputs : this.outputs;
            const active = input ? this.activeInput : this.activeOutput;
            const selected = input ? this.source : this.sink;
            const streams = input ? this.fallbackInputs : this.fallbackOutputs;
            const pending = this.pendingSelection(input);
            // The default stream is authoritative. The active-output-update ID
            // may lag behind a device change, and UI devices and fallback streams
            // can coexist in the same list. Resolve ONE selected key, not a
            // separate active predicate for every entry.
            const list: AudioDevice[] = [];
            let selectedId: number | null = null;
            let mappedSelected = false;
            for (const [id, device] of devices) {
                let stream: Native = null;
                try { stream = this.control.get_stream_from_device?.(device) || null; }
                catch (_error) { /* Some backends only report a UI device ID. */ }
                if (stream && !this.usableStream(stream, input)) continue;
                // An unplugged port stays listed only while it is the one in use.
                if (device.port_available === false && !(selected && stream === selected)) continue;
                list.push({ id, name: cleanLabel(device.description), detail: cleanLabel(device.origin), active: false });
                if (selected && stream === selected) {
                    mappedSelected = true;
                    const port = device.get_port?.() ?? device.port_name;
                    // A sink/source can expose several UI devices, one for each port.
                    if ((!port || port === selected.port || (!selected.port && id !== pending)) &&
                        (selectedId === null || id === active))
                        selectedId = id;
                }
            }
            for (const [id, stream] of streams) {
                list.push({ id, name: cleanLabel(stream.description, _('Audio device')),
                    detail: cleanLabel(stream.name), active: false });
                if (selected && stream === selected && selectedId === null) selectedId = id;
            }
            // Only fall back to the Cvc UI-device signal if the default stream
            // cannot be matched to any item. A transient mismatch never causes
            // two checkmarks to be painted simultaneously.
            if (selectedId === null && !mappedSelected && !selected?.is_virtual && active !== pending && devices.has(active)) selectedId = active;
            if (selectedId === null && !mappedSelected && selected && !selected.is_virtual && list.length === 1 && list[0].id !== pending)
                selectedId = list[0].id;
            for (const device of list) device.active = device.id === selectedId;
            return list;
        }
        pendingSelection(input = false): number | undefined { return this.selections.get(input)?.id; }
        private finishSelection(input: boolean, error?: unknown): void {
            const request = this.selections.get(input);
            if (!request) return;
            this.scope.cancel(request.timer);
            this.selections.delete(input);
            if (error) this.fail('audio device selection', error);
            else if (request.device) {
                if (input) this.activeInput = request.id; else this.activeOutput = request.id;
            }
            this.changed();
        }
        private refreshSelection(input: boolean): void {
            const request = this.selections.get(input);
            if (!request) return;
            const { device, stream, id } = request;
            const selected = input ? this.source : this.sink;
            const devices = input ? this.inputs : this.outputs;
            const fallbacks = input ? this.fallbackInputs : this.fallbackOutputs;
            const present = this.ready && (device ? devices.get(id) === device : fallbacks.get(id) === stream ||
                this.control[input ? 'get_sources' : 'get_sinks']?.()?.includes(stream));
            if (!present) {
                this.finishSelection(input, new Error('Audio device removed during selection')); return;
            }
            if (stream && selected === stream) { this.finishSelection(input); return; }
            if (!device || !selected) return;
            try {
                const port = device.get_port?.() ?? device.port_name;
                if (port && selected.port !== port) return;
                const mapped = this.control.get_stream_from_device?.(device);
                if (mapped === selected || (!mapped && this.lookupDevice(selected) === device)) this.finishSelection(input);
            } catch (_error) { /* Cvc can still be activating the device profile. */ }
        }
        select(id: number, input = false): void {
            if (!this.ready || this.selections.has(input)) return;
            const device = (input ? this.inputs : this.outputs).get(id);
            const stream = (input ? this.fallbackInputs : this.fallbackOutputs).get(id);
            if (!device && !stream) return;
            if (!this.devices(input).some(candidate => candidate.id === id)) return;
            try {
                if (device) {
                    const mapped = this.control.get_stream_from_device?.(device);
                    const ports: Native[] = mapped?.get_ports?.() || [];
                    if (mapped && device.has_ports?.() && !ports.some(port => port.port === mapped.port))
                        throw new Error('Audio port is unavailable');
                }
                const timer = this.scope.later(5000, () => {
                    this.refresh();
                    const error = new Error(); error.name = 'TimedOut';
                    this.finishSelection(input, error);
                });
                this.selections.set(input, { id, device, stream, timer });
                this.clearError();
                if (device) this.control[input ? 'change_input' : 'change_output'](device);
                else if (this.control[input ? 'set_default_source' : 'set_default_sink'](stream) === false)
                    throw new Error('Default audio device update failed');
                this.refresh();
            } catch (error) {
                if (this.selections.has(input)) this.finishSelection(input, error);
                else this.fail('audio device selection', error);
            }
        }
        destroy(): void {
            this.streamScope.destroy();
            super.destroy();
            try { this.control?.close(); } catch (error) { report('audio close', error); }
            this.control = null; this.sink = null; this.source = null; this.sound = null;
            this.outputTarget = this.inputTarget = null;
            this.selections.clear();
            this.inputs.clear(); this.outputs.clear(); this.fallbackInputs.clear(); this.fallbackOutputs.clear();
        }
    }
}
