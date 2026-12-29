// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export function customProblemText(problem: CustomProblem): string {
        switch (problem) {
        case 'shell': return _("Shell syntax is not supported. Use sh -c '…' for that.");
        case 'terminal': return _('sudo needs a terminal. Use pkexec to ask for a password.');
        case 'relative': return _('Use a program name, a full path or a path starting with ~/.');
        case 'missing': return _('Program not found.');
        case 'not-executable': return _('The file is not an executable program.');
        case 'unsafe': return _('The file can be changed by other users.');
        case 'app-missing': return _('Application not installed.');
        case 'failed': return _('Could not start.');
        default: return _('The command could not be read.');
        }
    }
    export class DesktopService extends Service {
        private notifications: Native = null;
        private color: Native = null;
        private colorProxy: Native = null;
        private lockdown: Native = null;
        private screensaver: Native = null;
        private sessionProxy: Native = null;
        private screenSaverProxy: Native = null;
        private screenSaverActivatable = false;
        private activationGeneration = 0;
        constructor() {
            super();
            try {
                this.notifications = readSettings('org.cinnamon.desktop.notifications');
                this.color = readSettings('org.cinnamon.settings-daemon.plugins.color');
                this.lockdown = readSettings('org.cinnamon.desktop.lockdown');
                this.screensaver = readSettings('org.cinnamon.desktop.screensaver');
                for (const settings of [this.notifications, this.color, this.lockdown, this.screensaver])
                    if (settings) for (const signal of ['changed', 'writable-changed'])
                        this.scope.connect(settings, signal, () => this.changed());
                this.ready = true;
                this.connectColorDaemon();
            } catch (error) { this.fail('desktop settings initialization', error); }
            this.connectSessionServices();
        }
        private connectSessionServices(): void {
            try {
                Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                    'org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager',
                    this.scope.cancellable, (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); } catch (_error) { return; }
                        if (!this.scope.alive) return;
                        this.sessionProxy = proxy;
                        this.scope.connect(proxy, 'notify::g-name-owner', () => this.changed());
                        this.changed();
                    });
            } catch (_error) { /* Session services can be unavailable. */ }
            if (!this.lockController) this.connectScreenSaver();
        }
        /** Before Cinnamon 6.8 the lock screen is a separate service, reached through Cinnamon's own proxy. */
        private connectScreenSaver(): void {
            try {
                this.screenSaverProxy = imports.misc.screenSaver.ScreenSaverProxy();
                this.scope.connect(this.screenSaverProxy, 'notify::g-name-owner', () => this.changed());
            } catch (_error) { this.screenSaverProxy = null; return; }
            try {
                const id = Gio.DBus.session.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus',
                    'ActivatableServicesChanged', '/org/freedesktop/DBus', null, Gio.DBusSignalFlags.NONE,
                    () => this.readActivatableServices());
                this.scope.add(() => Gio.DBus.session.signal_unsubscribe(id));
            } catch (_error) { /* Older buses do not announce activation changes. */ }
            this.readActivatableServices();
        }
        private readActivatableServices(): void {
            const generation = ++this.activationGeneration;
            dbusCall(Gio.DBus.session, 'org.freedesktop.DBus', '/org/freedesktop/DBus',
                'org.freedesktop.DBus', 'ListActivatableNames', null, this.scope, (result, error) => {
                    if (generation !== this.activationGeneration) return;
                    this.screenSaverActivatable = !error && Array.isArray(result?.[0]) &&
                        result[0].includes(this.screenSaverProxy.g_name);
                    this.changed();
                }, 5000);
        }
        private connectColorDaemon(): void {
            try {
                Gio.DBusProxy.new_for_bus(Gio.BusType.SESSION,
                    Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                    'org.cinnamon.SettingsDaemon.Color', '/org/cinnamon/SettingsDaemon/Color',
                    'org.cinnamon.SettingsDaemon.Color', this.scope.cancellable,
                    (_source: Native, result: Native) => {
                        let proxy: Native;
                        try { proxy = Gio.DBusProxy.new_for_bus_finish(result); }
                        catch (_error) { return; }
                        if (!this.scope.alive) return;
                        this.colorProxy = proxy;
                        this.scope.connect(proxy, 'g-properties-changed', () => this.changed());
                        this.scope.connect(proxy, 'notify::g-name-owner', () => this.changed());
                        this.changed();
                    });
            } catch (_error) { /* Older systems can lack the optional Color daemon. */ }
        }
        private colorState(key: string): boolean | null {
            if (!this.colorProxy) return null;
            const owner = proxyOwner(this.colorProxy);
            if (!owner) return null;
            const value = cached(this.colorProxy, key, null);
            return typeof value === 'boolean' ? value : null;
        }
        get nightActive(): boolean | null { return this.colorState('NightLightActive'); }
        get nightState(): string {
            if (!this.nightEnabled) return _('Off');
            if (this.colorState('DisabledUntilTomorrow') === true) return _('Paused until tomorrow');
            const active = this.nightActive;
            // Name the next change from Cinnamon's schedule: "Starts at 20:00", "On until sunrise".
            const mode = hasKey(this.color, 'night-light-schedule-mode') ? this.color.get_string('night-light-schedule-mode') : '';
            if (active === true) {
                if (mode === 'auto') return _('On until sunrise');
                const until = mode === 'manual' ? this.nightTime('night-light-schedule-to') : '';
                return until ? _('On until %s').replace('%s', until) : _('Active now');
            }
            if (active === false) {
                if (mode === 'auto') return _('Starts at sunset');
                const from = mode === 'manual' ? this.nightTime('night-light-schedule-from') : '';
                return from ? _('Starts at %s').replace('%s', from) : _('Scheduled');
            }
            return _('On');
        }
        /** A schedule hour such as 20.5, as the local clock shows it ("20:30" or "8:30 PM"). */
        private nightTime(key: string): string {
            if (!hasKey(this.color, key) || typeof this.color.get_double !== 'function') return '';
            const hours = this.color.get_double(key);
            if (!Number.isFinite(hours) || hours < 0 || hours >= 24) return '';
            const minutes = Math.round(hours * 60) % 1440;
            return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        get nightHighlight(): boolean { return this.nightEnabled && this.nightActive !== false &&
            this.colorState('DisabledUntilTomorrow') !== true; }
        get hasNotifications(): boolean { return hasKey(this.notifications, 'display-notifications'); }
        get dnd(): boolean { return this.hasNotifications && !this.notifications.get_boolean('display-notifications'); }
        get hasNightLight(): boolean { return hasKey(this.color, 'night-light-enabled'); }
        get canToggleNotifications(): boolean { return this.scope.alive && this.hasNotifications && this.notifications.is_writable('display-notifications'); }
        get canToggleNightLight(): boolean { return this.scope.alive && this.hasNightLight && this.color.is_writable('night-light-enabled'); }
        get nightEnabled(): boolean { return this.hasNightLight && this.color.get_boolean('night-light-enabled'); }
        private restricted(key: string): boolean { return hasKey(this.lockdown, key) && this.lockdown.get_boolean(key); }
        private get asksAwayMessage(): boolean {
            return hasKey(this.screensaver, 'ask-for-away-message') && this.screensaver.get_boolean('ask-for-away-message');
        }
        /** The locker chosen in Cinnamon's settings: null without one, empty when it cannot be read. */
        private get customLocker(): string[] | null {
            const command = hasKey(this.screensaver, 'custom-screensaver-command') ?
                this.screensaver.get_string('custom-screensaver-command').trim() : '';
            if (!command) return null;
            try {
                const [ok, argv] = GLib.shell_parse_argv(command);
                return ok ? argv.map(String) : [];
            } catch (_error) { return []; }
        }
        /** Cinnamon 6.8+ locks by itself, on Wayland too, and applies the away message and the custom locker. */
        private get lockController(): Native {
            const controller = Main.screensaverController;
            return typeof controller?.lockScreen === 'function' ? controller : null;
        }
        get canLock(): boolean {
            if (!this.scope.alive || this.restricted('disable-lock-screen')) return false;
            if (this.lockController) return true;
            const away = this.asksAwayMessage, custom = this.customLocker, owner = proxyOwner(this.screenSaverProxy);
            // Cinnamon's helper/activation wrapper rejects Wayland; an existing compatible service can still work.
            if (GLib.getenv('XDG_SESSION_TYPE') === 'wayland' && (away || custom || !owner)) return false;
            if (custom && !away) return custom.length > 0;
            return Boolean(owner || this.screenSaverActivatable) && (!away || Boolean(optionalTool('cinnamon-screensaver-lock-dialog')));
        }
        get canLogout(): boolean { return this.scope.alive && !this.restricted('disable-log-out') && Boolean(proxyOwner(this.sessionProxy)); }
        get canPowerDialog(): boolean { return this.scope.alive && Boolean(proxyOwner(this.sessionProxy)); }
        get canRunCustomCommand(): boolean { return this.scope.alive && !this.restricted('disable-command-line'); }
        get canOpenUri(): boolean { return this.scope.alive && !this.restricted('disable-application-handlers'); }
        toggleDnd(): void {
            if (!this.scope.alive || !this.canToggleNotifications) return;
            this.clearError();
            try {
                if (!this.notifications.set_boolean('display-notifications', this.dnd)) throw new Error('Not writable');
            } catch (error) { this.fail('notification setting', error); }
        }
        toggleNightLight(): void {
            if (!this.scope.alive || !this.canToggleNightLight) return;
            this.clearError();
            try {
                if (!this.color.set_boolean('night-light-enabled', !this.nightEnabled)) throw new Error('Not writable');
            } catch (error) { this.fail('night light setting', error); }
        }
        lock(): void {
            if (this.busy || !this.canLock || !this.begin('screen lock')) return;
            const controller = this.lockController, helper = this.asksAwayMessage ? ['cinnamon-screensaver-lock-dialog'] : this.customLocker;
            if (controller) {
                let failure: unknown = null;
                try { controller.lockScreen(true); } catch (error) { failure = error; }
                this.end('screen lock', failure); return;
            }
            if (helper) {
                let failure: unknown = null;
                launch(helper, error => { failure = error; });
                this.end('screen lock', failure); return;
            }
            // The proxy's own LockRemote() refuses to start a service that is not running yet; a call by name starts it.
            const proxy = this.screenSaverProxy;
            dbusCall(Gio.DBus.session, proxyOwner(proxy) || proxy.g_name, proxy.g_object_path, proxy.g_interface_name, 'Lock', new GLib.Variant('(s)', ['']), this.scope,
                (_result, error) => this.end('screen lock', error));
        }
        logout(): void {
            if (this.busy || !this.canLogout || !this.begin('session logout')) return;
            // Cinnamon 6.6 uses the GNOME bus name. Mode 0 retains confirmation.
            dbusCall(Gio.DBus.session, proxyOwner(this.sessionProxy), '/org/gnome/SessionManager',
                'org.gnome.SessionManager', 'Logout', new GLib.Variant('(u)', [0]), this.scope,
                (_result, error) => this.end('session logout', error));
        }
        powerDialog(): void {
            if (this.busy || !this.canPowerDialog || !this.begin('power dialog')) return;
            dbusCall(Gio.DBus.session, proxyOwner(this.sessionProxy), '/org/gnome/SessionManager',
                'org.gnome.SessionManager', 'Shutdown', null, this.scope,
                (_result, error) => this.end('power dialog', error));
        }
        settings(module?: string): void {
            if (!this.scope.alive) return;
            this.clearError();
            launch(module ? ['cinnamon-settings', module] : ['cinnamon-settings'], error => this.fail('open settings', error));
        }
        runCustom(row: CustomShortcut): void {
            if (!this.scope.alive) return;
            // Errors name the button and a fixed reason; the command text never reaches logs or the UI.
            const fail = (problem: CustomProblem, error?: unknown): void => {
                if (!this.scope.alive) return;
                if (error !== undefined) report('custom shortcut', error);
                this.failAction(row.name + ': ' + customProblemText(problem));
            };
            if (row.app) {
                let info: Native = null;
                try { if (isDesktopId(row.app)) info = Gio.DesktopAppInfo.new(row.app); } catch (_error) { info = null; }
                if (!info) { fail('app-missing'); return; }
                this.clearError();
                try { if (!info.launch([], global.create_app_launch_context?.() || null)) fail('failed'); }
                catch (error) { fail('failed', error); }
                return;
            }
            if (!this.canRunCustomCommand) return;
            let argv: string[];
            try {
                if (typeof row.command !== 'string' || row.command.length > 4096 || row.command.includes('\0')) throw new Error('Invalid command');
                const [ok, parsed] = GLib.shell_parse_argv(row.command);
                if (!ok || !parsed.length) throw new Error('Invalid command');
                argv = parsed;
            } catch (error) { fail('invalid', error); return; }
            const home = GLib.get_home_dir();
            const checked = checkCustomArgv(argv, home);
            if ('problem' in checked) { fail(checked.problem); return; }
            const program = this.resolveProgram(checked.argv[0]);
            if (typeof program !== 'string') { fail(program.problem); return; }
            this.clearError();
            try {
                // FILE_AND_ARGV_ZERO: run exactly the file that was checked; argv[0] keeps the typed name.
                GLib.spawn_async(home, [program, ...checked.argv], null, GLib.SpawnFlags.FILE_AND_ARGV_ZERO |
                    GLib.SpawnFlags.STDOUT_TO_DEV_NULL | GLib.SpawnFlags.STDERR_TO_DEV_NULL, null);
            } catch (error) { fail('failed', error); }
        }
        private resolveProgram(program: string): string | { problem: CustomProblem } {
            if (!program.startsWith('/')) {
                // Same lookup a terminal does; PATH belongs to the user's session.
                const found = GLib.find_program_in_path(program);
                return typeof found === 'string' && found.startsWith('/') ? found : { problem: 'missing' };
            }
            // A full path the user typed: it must be an executable file that only this user or
            // root can replace, in a folder that others cannot write to (unless sticky, like /tmp).
            const me = Gio.Credentials.new().get_unix_user();
            const safe = (info: Native, folder: boolean): boolean => {
                const mode = info.get_attribute_uint32('unix::mode'), uid = info.get_attribute_uint32('unix::uid');
                if (uid !== me && uid !== 0) return false;
                return (mode & 0o022) === 0 || (folder && (mode & 0o1000) !== 0);
            };
            // Follow symlinks by hand (at most 8 hops) so the folder of every hop is checked too,
            // not only the folder of the name the user typed.
            const folders: Native[] = [];
            let path = program, info: Native;
            try {
                for (let hop = 0; ; hop++) {
                    if (hop > 8) return { problem: 'missing' };
                    const file = Gio.File.new_for_path(path);
                    const link = file.query_info('standard::is-symlink,standard::symlink-target', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
                    folders.push(file.get_parent());
                    if (!link.get_is_symlink()) break;
                    const target: string = link.get_symlink_target();
                    path = target.startsWith('/') ? target : file.get_parent().get_path() + '/' + target;
                }
                info = Gio.File.new_for_path(path).query_info('standard::type,unix::mode,unix::uid,access::can-execute',
                    Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
            } catch (_error) { return { problem: 'missing' }; }
            if (info.get_file_type() !== Gio.FileType.REGULAR || !info.get_attribute_boolean('access::can-execute'))
                return { problem: 'not-executable' };
            try {
                if (!safe(info, false)) return { problem: 'unsafe' };
                for (const folder of folders)
                    if (!safe(folder.query_info('unix::mode,unix::uid', Gio.FileQueryInfoFlags.NONE, null), true)) return { problem: 'unsafe' };
            } catch (_error) { return { problem: 'unsafe' }; }
            return program;
        }
        advancedNetwork(device: Native, ap: Native): void {
            if (!this.scope.alive || !device) return;
            if (ap && optionalTool('cinnamon-control-center')) {
                this.clearError();
                try {
                    launch(['cinnamon-control-center', 'network', 'connect-8021x-wifi', nmDevicePath(device), ap.get_path()],
                        error => this.fail('advanced network configuration', error));
                } catch (error) { this.fail('advanced network configuration', error); }
            } else {
                // No AP object (or missing cinnamon-control-center): open general network settings.
                this.settings('network');
            }
        }
        bluetoothManager(): void {
            if (!this.scope.alive) return;
            this.clearError();
            if (GLib.find_program_in_path('blueman-manager'))
                launch(['blueman-manager'], error => this.fail('Bluetooth pairing manager', error));
            else this.settings('bluetooth');
        }
        /** The editor lists, changes and deletes every saved connection; Cinnamon's network settings do not. */
        connectionEditor(): void {
            if (!this.scope.alive) return;
            if (!optionalTool('nm-connection-editor')) { this.settings('network'); return; }
            this.clearError();
            launch(['nm-connection-editor'], error => this.fail('open settings', error));
        }
        networkLogin(uri: string): void {
            if (!this.canOpenUri) return;
            if (!/^https?:\/\/[^\s\x00-\x1f]+$/i.test(uri)) { this.settings('network'); return; }
            this.clearError();
            try { Gio.AppInfo.launch_default_for_uri(uri, global.create_app_launch_context?.() || null); }
            catch (error) { this.fail('open settings', error); }
        }
    }
}
