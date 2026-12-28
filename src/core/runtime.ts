// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export const Gio = imports.gi.Gio;
    export const GLib = imports.gi.GLib;
    export const GObject = imports.gi.GObject;
    export const St = imports.gi.St;
    export const Clutter = imports.gi.Clutter;
    export const Pango = imports.gi.Pango;
    export const Atk = imports.gi.Atk;
    export const Main = imports.ui.main;
    export const Mainloop = imports.mainloop;
    export const AppletAPI = imports.ui.applet;
    export const PopupMenu = imports.ui.popupMenu;
    export const Settings = imports.ui.settings;
    export const SliderAPI = imports.ui.slider;
    export const Gettext = imports.gettext;
    export const UUID = 'control-center@cinnamon-dev';
    export const VERSION = '0.1.0-alpha.120';

    const mutedIcons = new Map<string, string>();
    /**
     * Mint-X draws a muted level as faded waves, nearly the picture of sound that is on. There, use the
     * crossed-out icon of Cinnamon's own sound applet; every other theme keeps its own drawing.
     */
    export function mutedIcon(name: string): string {
        try {
            const Gtk = imports.gi.Gtk, key = (Gtk.Settings.get_default()?.gtk_icon_theme_name || '') + '\0' + name;
            let chosen = mutedIcons.get(key);
            if (chosen === undefined) {
                const theme = Gtk.IconTheme.get_default(), file = String(theme.lookup_icon(name, 16, 0)?.get_filename() || '');
                chosen = file.includes('/Mint-X/') && theme.has_icon('xsi-' + name) ? 'xsi-' + name : name;
                mutedIcons.set(key, chosen);
            }
            return chosen;
        } catch (_error) { return name; }
    }
    /** Forget the choices (the icon theme changed). */
    export function clearMutedIcons(): void { mutedIcons.clear(); }

    export function migrateInstancePreferences(instance: number | string): void {
        const id = String(instance);
        if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id))) throw new Error('Invalid applet instance');
        try {
            const path = GLib.get_user_config_dir() + '/cinnamon/spices/' + UUID + '/';
            const legacy = Gio.File.new_for_path(path + UUID + '.json');
            if (!legacy.query_exists(null)) return;
            const marker = Gio.File.new_for_path(path + '.instances-migrated');
            if (marker.query_exists(null)) return;
            const target = Gio.File.new_for_path(path + id + '.json');
            if (!target.query_exists(null)) {
                const [, bytes] = legacy.load_contents(null);
                const data = JSON.parse(imports.byteArray.toString(bytes));
                if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid legacy applet preferences');
                legacy.copy(target, Gio.FileCopyFlags.NONE, null, null);
            }
            // Retain the legacy file for rollback; only the first instance inherits it.
            if (GLib.file_set_contents(marker.get_path(), id + '\n') === false)
                throw new Error('MigrationMarkerWriteFailed');
        } catch (error) {
            // Cinnamon can initialize the per-instance settings even if migration fails.
            report('legacy preferences migration', error);
        }
    }

    /** Small state that must survive Cinnamon restarts and new logins, shared by all instances.
     *  Holds no personal identifiers (no SSIDs, MACs or names), only flags and object paths. */
    export class SessionState {
        private static cache: Record<string, unknown> | null = null;
        static path(): string {
            const dir = typeof GLib.get_user_state_dir === 'function' ? GLib.get_user_state_dir() : GLib.get_user_config_dir();
            return dir + '/' + UUID + '-state.json';
        }
        private static load(): Record<string, unknown> {
            if (SessionState.cache) return SessionState.cache;
            let data: Record<string, unknown> = {};
            try {
                const file = Gio.File.new_for_path(SessionState.path());
                if (file.query_exists(null)) {
                    const [, bytes] = file.load_contents(null), text = imports.byteArray.toString(bytes);
                    const raw = text && text.length <= 65536 ? JSON.parse(text) : null;
                    if (raw && typeof raw === 'object' && !Array.isArray(raw)) data = raw;
                }
            } catch (error) { report('session state read', error); }
            SessionState.cache = data;
            return data;
        }
        static get(key: string): unknown { return SessionState.load()[key]; }
        static set(key: string, value: unknown): void {
            const data = { ...SessionState.load() };
            if (value === null || value === undefined) delete data[key]; else data[key] = value;
            if (JSON.stringify(data) === JSON.stringify(SessionState.cache)) return;
            SessionState.cache = data;
            try {
                const path = SessionState.path();
                if (typeof GLib.mkdir_with_parents === 'function') GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o700);
                if (GLib.file_set_contents(path, JSON.stringify(data)) === false) throw new Error('SessionStateWriteFailed');
            } catch (error) { report('session state write', error); }
        }
    }

    let packagePath = '';
    /** Path of a glyph shipped with the applet, or '' for a theme icon. The folder is not called "icons":
     *  Cinnamon adds that one to the icon search path, which makes the whole desktop reload its icons. */
    export function packagedGlyph(name: string): string {
        return name.startsWith('cinnamon-control-center-') ? packagePath + '/glyphs/' + name + '.svg' : '';
    }
    export function initTranslations(path: string): void {
        packagePath = path;
        // Cinnamon compiles the applet's po/ folder into this one on installation.
        Gettext.bindtextdomain(UUID, GLib.get_home_dir() + '/.local/share/locale');
    }
    export function _(text: string): string { return Gettext.dgettext(UUID, text); }
    export function plural(one: string, many: string, n: number): string {
        return Gettext.dngettext(UUID, one, many, n).replace('%d', String(n));
    }
    export function percent(value: number): string { return Math.round(clamp(value) * 100) + '%'; }
    export function clamp(value: number, low = 0, high = 1): number {
        return Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;
    }
    export function cleanLabel(value: unknown, fallback = ''): string {
        // SSIDs/device names are untrusted display strings, never markup or shell input.
        // Also strip RTL overrides (U+202A-202E, U+2066-2069) and zero-width chars
        // (U+200B-200D, U+FEFF) that can cause visual spoofing in the panel/popup.
        const clean = String(value == null ? fallback : value)
            .replace(/[\x00-\x1f\x7f\u200b-\u200d\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
            .slice(0, 160);
        // Nothing visible (a network named with spaces, say) would leave a row without a name.
        return clean.trim() ? clean : fallback;
    }
    export function report(context: string, error: unknown): void {
        // Avoid logging SSIDs, MACs, object paths or credentials from daemon messages.
        const native = error as Native;
        const code = errorName(error) || (native && (native.code ?? native.name));
        global.logWarning('[Control Center] ' + context + (code ? ' [' + code + ']' : ''));
    }

    export function errorName(error: unknown): string {
        // GJS GErrors carry a numeric domain/code, not a JavaScript Error.name.
        try {
            const remote = Gio.DBusError.get_remote_error(error);
            if (remote) return remote;
        } catch (_error) { /* Plain JavaScript errors have no D-Bus error name. */ }
        return String((error as Native)?.name || (error as Native)?.code || '');
    }
    function ioError(error: unknown, code: number): boolean {
        return code !== undefined && typeof (error as Native)?.matches === 'function' &&
            (error as Native).matches(Gio.io_error_quark(), code);
    }
    /** A user declining a system authentication/password dialog is not a failed action. */
    export function operationCancelled(error: unknown): boolean {
        return ioError(error, Gio.IOErrorEnum?.CANCELLED) ||
            /(?:UserCancel(?:l)?ed|Canceled|Cancelled|UserAborted|OperationAborted)/i.test(errorName(error));
    }

    export function chargeLimitWriteFailed(error: unknown): boolean {
        // shortcut: UPower has no typed driver-write error; replace this when its API adds one.
        return /^org\.freedesktop\.UPower(?:\.Device)?\.GeneralError$/.test(errorName(error)) &&
            String((error as Native)?.message || '').includes('failed on setting charging threshold:');
    }

    export function operationError(context: string, error: unknown): string {
        const code = errorName(error);
        if (context === 'safe device removal' && code === 'Busy')
            return _('The device is busy. Close files or applications using it and try again.');
        if (context === 'refresh' && code === 'RefreshBusy') return _('Wait for the current operation to finish and try again.');
        if (code === 'WifiNetworkNotFound') return _('The Wi-Fi network is no longer available. Refresh the list and try again.');
        if (code === 'NetworkAddressFailed') return _('Could not obtain a network address. Check the router or network settings.');
        if (code === 'VpnServiceFailed') return _('The VPN service could not start. Check that the plugin for this VPN is installed.');
        if (code === 'NetworkLinkLost') return _('The network link was lost. Check the cable or Wi-Fi signal.');
        if (code === 'NetworkRecoveryNeedsOffline') return _('A network operation was interrupted. Turn networking off to recover automatic connections.');
        if (/AuthFailed|AuthenticationFailed|NoSecrets|InvalidSecrets|SecretsRequired|BadSecrets/i.test(code))
            return _('Authentication failed. Check the password and try again.');
        if (ioError(error, Gio.IOErrorEnum?.PERMISSION_DENIED) || /AccessDenied|NotAuthorized|PermissionDenied|NotPermitted/i.test(code))
            return _('Permission denied. Check the system authorization.');
        if (ioError(error, Gio.IOErrorEnum?.TIMED_OUT) || /NoReply|TimedOut|Timeout/i.test(code))
            return _('The operation timed out. Please try again.');
        if (/NoSuchDevice|NotReady|ServiceUnknown|NameHasNoOwner/i.test(code))
            return _('The required service or device is unavailable.');
        if (context === 'charge limit' && chargeLimitWriteFailed(error))
            return _('UPower could not write the battery charge limits. Check driver and firmware support.');
        switch (context) {
            case 'display configuration': return _('Cinnamon could not apply this display mode. Open Display settings.');
            case 'refresh': return _('Could not update the list. Try again.');
            case 'network power': return _('Could not change the network state.');
            case 'network recovery': return _('Could not recover automatic connections. Open network settings and try again.');
            case 'Wi-Fi toggle': return _('Could not change the Wi-Fi state.');
            case 'network connection': return _('Could not connect or disconnect the network.');
            case 'Bluetooth power': return _('Could not change the Bluetooth state. Open Bluetooth Manager.');
            case 'Bluetooth device': return _('Could not connect or disconnect the Bluetooth device.');
            case 'night light setting': return _('Could not update Night Light.');
            case 'notification setting': return _('Could not update Do Not Disturb.');
            case 'notification action': return _('Could not complete the notification action. Try again.');
            case 'audio device selection': return _('Could not select the audio device.');
            case 'audio volume': case 'audio mute': return _('Could not change the audio settings.');
            case 'power mode': return _('Could not change the power mode.');
            case 'brightness change': case 'keyboard backlight': return _('Could not change brightness.');
            case 'charge limit': return _('Could not change the battery charge limit.');
            case 'airplane mode': return _('Bluetooth must be turned off before enabling Airplane mode.');
            case 'external brightness': return _('Could not change external monitor brightness. Check DDC/CI access.');
            case 'printer manager': return _('Printer manager is unavailable. Install system-config-printer.');
            case 'safe device removal': return _('Could not mount or safely remove the device.');
            case 'media seek': return _('Could not change the playback position.');
            default: return _('Action failed. Check the service or permissions.');
        }
    }

    /** Own signals, one-shot timers and cancellables. Dispose is idempotent. */
    export class Scope {
        alive = true;
        readonly cancellable = new Gio.Cancellable();
        private disposers: Array<() => void> = [];
        private timers = new Set<number>();
        add(dispose: () => void): () => void {
            if (!this.alive) { dispose(); return () => {}; }
            this.disposers.push(dispose);
            // A completed one-shot subprocess can detach its disposer instead
            // of accumulating closures until the applet is removed.
            return () => {
                const index = this.disposers.indexOf(dispose);
                if (index >= 0) this.disposers.splice(index, 1);
            };
        }
        connect(object: Native, signal: string, callback: (...args: Native[]) => Native): void {
            const id = object.connect(signal, (...args: Native[]) => {
                return this.alive ? callback(...args) : undefined;
            });
            this.add(() => {
                try {
                    // NM.Device.disconnect is a NETWORK operation, not signal cleanup!
                    if (object instanceof GObject.Object)
                        GObject.Object.prototype.disconnect.call(object, id);
                    else object.disconnect(id);
                } catch (error) { report('signal cleanup', error); }
            });
        }
        later(ms: number, callback: () => void): number {
            if (!this.alive) return 0;
            const id = Mainloop.timeout_add(ms, () => {
                this.timers.delete(id);
                if (this.alive) callback();
                return false;
            });
            this.timers.add(id);
            return id;
        }
        cancel(id: number): void {
            if (this.timers.delete(id)) Mainloop.source_remove(id);
        }
        destroy(): void {
            if (!this.alive) return;
            this.alive = false;
            this.cancellable.cancel();
            for (const id of this.timers) Mainloop.source_remove(id);
            this.timers.clear();
            for (const dispose of this.disposers.splice(0).reverse()) {
                try { dispose(); } catch (error) { report('resource cleanup', error); }
            }
        }
    }

    export class RefreshStatus {
        phase: 'idle' | 'running' | 'done' | 'error' = 'idle';
        message = '';
        constructor(private changed: () => void) {}
        start(): boolean {
            if (this.phase === 'running') return false;
            this.phase = 'running'; this.message = ''; this.changed(); return true;
        }
        finish(error?: unknown, message = ''): void {
            this.phase = error ? (operationCancelled(error) ? 'idle' : 'error') : 'done';
            this.message = error && !operationCancelled(error) ? operationError('refresh', error) : message;
            this.changed();
        }
    }

    /** Failures of background work: the popup shows them while they last, but nobody asked for a result. */
    const BACKGROUND_WORK = /initialization$|^network recovery$|^printer queue$/;

    export abstract class Service {
        readonly scope = new Scope();
        ready = false;
        error = '';
        /** The last error of something the user asked for; it is over once the user has seen it. */
        private actionError = '';
        /** Such an error while nothing has shown it yet. */
        protected unseenError = '';
        protected listeners = new Set<() => void>();
        private updateId = 0;
        private version = 0;
        private operations = new Set<string>();
        get busy(): boolean { return this.operations.size > 0; }
        get changeVersion(): number { return this.version; }
        subscribe(callback: () => void): () => void {
            this.listeners.add(callback);
            return () => this.listeners.delete(callback);
        }
        protected changed(): void {
            if (!this.scope.alive) return;
            this.version++;
            if (this.updateId) return;
            // Coalesce bursts without continuous polling or replacing the whole menu.
            this.updateId = this.scope.later(35, () => {
                this.updateId = 0;
                for (const callback of this.listeners) callback();
            });
        }
        protected fail(context: string, error: unknown): void {
            if (!this.scope.alive) return;
            if (operationCancelled(error)) return;
            report(context, error);
            const message = operationError(context, error);
            if (BACKGROUND_WORK.test(context)) { this.error = message; this.changed(); }
            else this.failAction(message);
        }
        /** Actions often close the popup first, so the applet announces an error the popup could not show. */
        protected failAction(message: string): void {
            if (message !== this.error) this.unseenError = message;
            this.error = this.actionError = message;
            this.changed();
        }
        takeUnseenError(): string {
            const message = this.unseenError; this.unseenError = '';
            return message === this.error ? message : '';
        }
        /** The popup closed: an error it displayed must not come back hours later. */
        forgetSeenError(): void {
            if (this.error && this.error === this.actionError && !this.unseenError) this.clearError();
        }
        clearError(): void { if (!this.error) return; this.error = ''; this.changed(); }
        protected begin(key: string): boolean {
            if (!this.scope.alive || this.operations.has(key)) return false;
            this.error = '';
            this.operations.add(key);
            this.changed();
            return true;
        }
        protected end(key: string, error?: unknown): void {
            this.operations.delete(key);
            if (error) this.fail(key, error);
            this.changed();
        }
        destroy(): void {
            this.scope.destroy();
            this.listeners.clear();
            this.operations.clear();
        }
    }

    export function dbusCall(bus: Native, destination: string, path: string,
        iface: string, method: string, args: Native, scope: Scope,
        callback: (result: Native, error: Native) => void, timeout = 15000): void {
        if (!scope.alive) return;
        try {
            bus.call(destination, path, iface, method, args, null,
                Gio.DBusCallFlags.NONE, timeout, scope.cancellable,
                (connection: Native, result: Native) => {
                    let unpacked: Native = null;
                    let failure: Native = null;
                    try { unpacked = connection.call_finish(result).deep_unpack(); }
                    catch (error) { failure = error; }
                    if (scope.alive) callback(unpacked, failure);
                });
        } catch (error) { if (scope.alive) callback(null, error); }
    }
    export function cached(proxy: Native, key: string, fallback: Native = null): Native {
        const value = proxy?.get_cached_property(key);
        return value ? value.deep_unpack() : fallback;
    }
    export function nmDevicePath(device: Native): string {
        // NM.Device.get_path() shadows NM.Object.get_path() with udev's ID_PATH.
        return imports.gi.NM.Object.prototype.get_path.call(device);
    }
    /** Safely retrieve the D-Bus name owner of a proxy, compatible with all GJS versions. */
    export function proxyOwner(proxy: Native): string {
        return (typeof proxy?.get_name_owner === 'function' ? proxy.get_name_owner() : proxy?.g_name_owner) || '';
    }
    export function readSettings(schemaId: string): Native {
        const schema = Gio.SettingsSchemaSource.get_default().lookup(schemaId, true);
        return schema ? new Gio.Settings({ settings_schema: schema }) : null;
    }
    export function hasKey(settings: Native, key: string): boolean {
        return Boolean(settings?.settings_schema.has_key(key));
    }
    export function launch(argv: string[], onError: (error: unknown) => void): void {
        // No shell, no user text interpolation, and no synchronous child waits.
        try { imports.misc.util.trySpawn(argv); } catch (error) { onError(error); }
    }
    export function commandAsync(argv: string[], scope: Scope,
        done: (output: string | null, error: unknown | null) => void, timeoutMs = 10000): void {
        if (!scope.alive) return;
        let proc: Native;
        try {
            proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        } catch (error) { done(null, error); return; }
        let finished = false;
        let forget: (() => void) | null = null;
        const finish = (output: string | null, error: unknown | null) => {
            if (finished) return;
            finished = true;
            scope.cancel(timer);
            if (forget) forget();
            if (scope.alive) done(output, error);
        };
        const timer = scope.later(timeoutMs, () => {
            try { proc.force_exit(); } catch (_error) { /* best effort */ }
            const error = new Error(); error.name = 'TimedOut';
            finish(null, error);
        });
        forget = scope.add(() => {
            if (!finished) { try { proc.force_exit(); } catch (_error) { /* best effort */ } }
        });
        try {
            proc.communicate_utf8_async(null, scope.cancellable, (child: Native, result: Native) => {
                if (finished || !scope.alive) return;
                try {
                    const data = child.communicate_utf8_finish(result);
                    const output = String(data[1] || '').slice(0, 65536);
                    if (!child.get_successful()) finish(null, new Error('CommandFailed'));
                    else finish(output, null);
                } catch (error) { finish(null, error); }
            });
        } catch (error) { finish(null, error); }
    }
    /** Run a command with the same timeout and removal cleanup as optional tools. */
    export function launchAwait(argv: string[], scope: Scope, onDone: (error: unknown) => void): void {
        commandAsync(argv, scope, (_output, error) => onDone(error));
    }
}
