// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /**
     * Runtime autoconnect changes. Versions whose Airplane mode turned networking off journaled
     * these flags; the journal is still recovered once at startup (see NetworkState).
     */
    export abstract class NetworkLinks extends NetworkState {
        /** Autoconnect is a runtime device property; saved profiles are never edited. */
        protected setAutoconnect(devices: AutoconnectEntry[], scope: Scope,
            done: (error?: unknown, applied?: AutoconnectEntry[]) => void): void {
            const current = this.allDevices(), targets = devices.filter(entry => current.includes(entry.device));
            const owner = this.client?.get_dbus_name_owner?.();
            let remaining = targets.length, failure: unknown;
            const applied: AutoconnectEntry[] = [];
            if (!remaining) { done(); return; }
            if (!owner || (this.recovery && this.recovery.owner !== owner)) {
                const error = new Error(); error.name = 'ServiceUnknown'; done(error); return;
            }
            for (const entry of targets) {
                const previous = { device: entry.device, autoconnect: entry.device.get_autoconnect() };
                dbusCall(Gio.DBus.system, owner, nmDevicePath(entry.device),
                    'org.freedesktop.DBus.Properties', 'Set', new GLib.Variant('(ssv)', [
                        'org.freedesktop.NetworkManager.Device', 'Autoconnect', new GLib.Variant('b', entry.autoconnect)
                    ]), scope, (_result, error) => {
                        if (error && !failure) failure = error;
                        if (!error) applied.push(previous);
                        if (!--remaining) done(failure, applied);
                    });
            }
        }
        abstract get hasWifi(): boolean;
    }
}
