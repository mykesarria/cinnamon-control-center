// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /**
     * What Airplane mode must restore, saved so a Cinnamon restart or new login keeps the mode.
     * `networking` exists only in records of versions that also turned networking off.
     */
    interface SavedAirplane { wifi: boolean; bluetooth: string[]; networking?: boolean; }
    function savedAirplane(): SavedAirplane | null {
        const raw = SessionState.get('airplane') as Native;
        if (!raw || typeof raw.wifi !== 'boolean' || (raw.networking !== undefined && typeof raw.networking !== 'boolean') ||
            !Array.isArray(raw.bluetooth) || raw.bluetooth.length > 16 ||
            raw.bluetooth.some((path: unknown) => typeof path !== 'string' || !/^\/[A-Za-z0-9_/]{1,255}$/.test(path)))
            return null;
        return { wifi: raw.wifi, bluetooth: raw.bluetooth, networking: raw.networking };
    }
    /**
     * Airplane mode turns the radios off (Wi-Fi and Bluetooth) and leaves wired links alone,
     * as GNOME and Windows do: a cable emits nothing. Leaving it turns back on only the radios
     * that were on, without editing saved connection profiles.
     */
    export class AirplaneService extends Service {
        active = false;
        private priorWifi = false;
        private priorBluetooth: BluetoothPowerSnapshot | null = null;
        private priorBluetoothPaths: string[] = [];
        private wifiRestored = false;
        private bluetoothRestored = false;
        private resuming: Scope | null = null;
        private detachResume: (() => void) | null = null;
        private saved: SavedAirplane | null = savedAirplane();
        constructor(private network: NetworkService, private bluetooth: BluetoothService) {
            super(); this.ready = true;
            this.scope.add(network.subscribe(() => { this.restoreSaved(); this.changed(); }));
            this.scope.add(bluetooth.subscribe(() => { this.releaseHeldBluetooth(); this.changed(); }));
            this.restoreSaved();
        }
        /** Resume a mode left on before Cinnamon restarted, if the system is still in that state. */
        private restoreSaved(): void {
            const saved = this.saved;
            if (!saved || !this.network.ready) return;
            this.saved = null;
            // Earlier versions also turned networking off. The mode no longer holds the cable,
            // so that part comes back now; the radios stay off until the mode is left.
            if (saved.networking && !this.network.networkingEnabled && !this.active) this.network.setNetworkingEnabled(true);
            const wifiOff = saved.wifi && this.network.hasWifi && !this.network.wifiTarget;
            if (this.active || this.resuming || (!wifiOff && !saved.bluetooth.length)) {
                if (!this.active) SessionState.set('airplane', null);
                return;
            }
            this.priorWifi = saved.wifi;
            this.priorBluetooth = null; this.priorBluetoothPaths = saved.bluetooth;
            // Wi-Fi is back (a selective exit, or another tool): the mode still holds Bluetooth
            // off, and ends on its own once Bluetooth is on again (BlueZ powers it on at boot).
            this.wifiRestored = !wifiOff; this.bluetoothRestored = false;
            this.active = true;
            this.save();
            this.releaseHeldBluetooth();
        }
        /** True while a selective exit restored Wi-Fi and the mode still holds Bluetooth off. */
        private get holdsBluetoothOnly(): boolean {
            return this.active && this.wifiRestored && !this.bluetoothRestored && !this.resuming;
        }
        /** Bluetooth turned on by other means leaves nothing to restore: the mode ends. */
        private releaseHeldBluetooth(): void {
            if (!this.holdsBluetoothOnly || !this.bluetooth.available || !this.bluetooth.powered || this.bluetooth.powerBusy) return;
            this.active = false; this.forget(); this.save();
        }
        private forget(): void {
            this.priorWifi = false; this.priorBluetooth = null; this.priorBluetoothPaths = [];
        }
        private save(): void {
            SessionState.set('airplane', this.active ? { wifi: this.priorWifi,
                bluetooth: this.priorBluetooth ? this.priorBluetooth.adapters.map(a => a.get_object_path()) : this.priorBluetoothPaths } : null);
        }
        get available(): boolean {
            return this.active || Boolean(this.resuming) || (this.network.ready && this.network.hasWifi) || this.bluetooth.available;
        }
        /** True while the mode holds Wi-Fi off: turning Wi-Fi on is then a selective exit. */
        get holdsWifi(): boolean { return (this.active || Boolean(this.resuming)) && !this.wifiRestored; }
        get canToggle(): boolean {
            return this.scope.alive && this.available && !this.bluetooth.powerBusy &&
                (this.active || !this.bluetooth.powered || this.bluetooth.canTogglePower);
        }
        get engaged(): boolean {
            return this.active && !this.wifiRestored && (!this.network.hasWifi || !this.network.wifiEnabled) &&
                (!this.bluetooth.available || !this.bluetooth.powered);
        }
        get status(): string {
            if (!this.available) return _('Network unavailable');
            if (this.resuming || (this.active && (this.network.wifiPowerBusy || this.bluetooth.powerBusy))) return _('Changing...');
            if (!this.active) return _('Off');
            if (this.holdsBluetoothOnly) return _('Bluetooth off');
            return this.engaged ? _('On') : _('Partially disabled');
        }
        private cancelResume(): void {
            this.resuming?.destroy(); this.resuming = null;
            this.detachResume?.(); this.detachResume = null;
        }
        /** Turning Wi-Fi on during the mode restores only Wi-Fi; the mode keeps Bluetooth off, as phones do. */
        enableWifi(): boolean {
            if (!this.scope.alive || !this.holdsWifi) return false;
            if (this.resuming) return true;
            this.leave(true); return true;
        }
        private leave(wifiOnly: boolean): void {
            this.cancelResume(); this.clearError();
            // A mode restored after a restart knows only adapter paths; resolve them against current BlueZ objects.
            if (!this.priorBluetooth && this.priorBluetoothPaths.length)
                this.priorBluetooth = this.bluetooth.powerSnapshotFor(this.priorBluetoothPaths);
            if (!this.wifiRestored && (wifiOnly || this.priorWifi)) this.network.restoreWifi();
            this.wifiRestored = true;
            const restoreBluetooth = !this.bluetoothRestored && this.priorBluetooth?.adapters.length ? this.priorBluetooth : null;
            if (wifiOnly || !restoreBluetooth) {
                this.active = wifiOnly && Boolean(restoreBluetooth || (!this.bluetoothRestored && this.priorBluetoothPaths.length));
                if (!this.active) this.forget();
                this.save(); this.changed(); return;
            }
            this.active = false;
            const scope = new Scope(); this.resuming = scope;
            this.detachResume = this.scope.add(() => scope.destroy());
            this.bluetooth.restorePower(restoreBluetooth, error => {
                if (!scope.alive) return;
                this.cancelResume();
                // A failed restore keeps the mode for Bluetooth, so turning it off again retries.
                if (error) { this.fail('Bluetooth power', error); this.active = true; }
                else { this.bluetoothRestored = true; this.forget(); }
                this.save(); this.changed();
            });
            this.changed();
        }
        toggle(): void {
            if (!this.canToggle) return;
            if (this.active) { this.leave(false); return; }
            // Re-entering while Bluetooth is still being restored keeps the original restore state.
            if (!this.resuming) {
                this.priorWifi = this.network.ready && this.network.hasWifi && this.network.wifiTarget;
                this.priorBluetooth = this.bluetooth.snapshotPower();
                this.priorBluetoothPaths = [];
            }
            this.wifiRestored = false; this.bluetoothRestored = false;
            this.cancelResume(); this.clearError(); this.active = true;
            this.save();
            if (this.network.ready && this.network.hasWifi && this.network.wifiTarget) this.network.setWifiEnabled(false);
            if (this.bluetooth.powered) this.bluetooth.setPower(false);
            this.changed();
        }
        destroy(): void {
            super.destroy();
            this.priorBluetooth = null;
            this.resuming = null; this.detachResume = null;
        }
    }
}
