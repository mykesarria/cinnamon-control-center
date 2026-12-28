// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** A password dialog waits this long (ms). A removal waits for the system to finish writing: minutes on a slow stick. */
    const MOUNT_WAIT = 300000, REMOVAL_WAIT = 3600000;
    interface DriveOperation { row: DriveRow; drive: Native; scope: Scope; notice: Native; noticeDestroy: number; completed: boolean; safe: boolean; }
    export class DrivesService extends Service {
        private monitor: Native = null;
        private operation: DriveOperation | null = null;
        private volumeKeys = new WeakMap<Native, string>();
        private nextVolume = 0;
        constructor(private path: string) {
            super();
            try {
                this.monitor = Gio.VolumeMonitor.get();
                for (const signal of ['mount-added', 'mount-removed', 'mount-changed', 'volume-added', 'volume-removed',
                    'volume-changed', 'drive-connected', 'drive-disconnected', 'drive-changed'])
                    this.scope.connect(this.monitor, signal, (_monitor: Native, removed: Native) => {
                        const operation = this.operation;
                        // Unmount/eject normally remove mounts before their completion callback.
                        if (operation && !operation.row.mounted && removed && ((signal === 'volume-removed' && removed === operation.row.volume) ||
                            (signal === 'drive-disconnected' && removed === operation.drive))) this.finishOperation(operation);
                        this.changed();
                    });
                this.ready = true;
            } catch (error) { this.fail('removable devices initialization', error); }
        }
        private removable(volume: Native): boolean {
            const drive = volume?.get_drive?.();
            const uri = volume?.get_mount?.()?.get_root?.()?.get_uri?.() ||
                volume?.get_activation_root?.()?.get_uri?.() || '';
            if (uri === 'file:///') return false;
            // Some USB sticks report is_removable() while others expose eject.
            // Never expose internal disks or nonremovable root partitions.
            return /^(?:mtp|gphoto2|afc):\/\//i.test(uri) ||
                Boolean(drive && (drive.is_removable?.() || drive.is_media_removable?.() || drive.can_eject?.()));
        }
        private target(volume: Native, mount: Native): Native {
            const device = volume?.get_identifier?.('unix-device') || '';
            const uuid = volume?.get_uuid?.() || '';
            const uri = volume?.get_activation_root?.()?.get_uri?.() || '';
            if (volume && (device || uuid || uri)) return { kind: 'volume', device, uuid, uri };
            const root = mount?.get_root?.()?.get_uri?.();
            return root ? { kind: 'mount', uri: root } : null;
        }
        private canStop(drive: Native): boolean {
            return Boolean(drive?.can_stop?.() && drive.get_start_stop_type?.() === Gio.DriveStartStopType.SHUTDOWN);
        }
        get rows(): DriveRow[] {
            const result: DriveRow[] = [];
            const seen = new Set<string>();
            const volumes: Native[] = this.monitor?.get_volumes?.() || [];
            const mounts: Native[] = this.monitor?.get_mounts?.() || [];
            const rootDrives = new Set(mounts.filter(mount => mount.get_root?.()?.get_uri?.() === 'file:///')
                .map(mount => mount.get_drive?.()).filter(Boolean));
            for (const volume of volumes) {
                if (!this.removable(volume)) continue;
                const mount = volume.get_mount?.();
                let key = String(volume.get_identifier?.('unix-device') || volume.get_uuid?.() ||
                    mount?.get_root?.()?.get_uri?.() || volume.get_activation_root?.()?.get_uri?.() || '');
                if (!key) {
                    key = this.volumeKeys.get(volume) || 'volume-' + ++this.nextVolume;
                    this.volumeKeys.set(volume, key);
                }
                if (!key || seen.has(key)) continue;
                seen.add(key);
                if (mount?.is_shadowed?.()) continue;
                const mounted = Boolean(mount);
                const drive = volume.get_drive?.();
                const eject = !rootDrives.has(drive) && Boolean(this.canStop(drive) || drive?.can_eject?.() || volume.can_eject?.() || mount?.can_eject?.());
                result.push({ key, name: cleanLabel(volume.get_name()), volume,
                    mount, mounted, eject,
                    enabled: Boolean(this.target(volume, mount)) && (mounted ? Boolean(eject || mount?.can_unmount?.()) : Boolean(volume.can_mount?.())) });
            }
            // Include removable mounts without a GVolume (some automounters).
            for (const mount of mounts) {
                if (mount.is_shadowed?.() || mount.get_volume?.()) continue;
                const drive = mount.get_drive?.();
                const uri = String(mount.get_root?.()?.get_uri?.() || '');
                if (uri === 'file:///') continue;
                const portable = /^(?:mtp|gphoto2|afc):\/\//i.test(uri);
                if (!portable && (!drive || !(drive.is_removable?.() || drive.is_media_removable?.() || drive.can_eject?.()))) continue;
                const key = uri;
                if (!key || seen.has(key)) continue;
                seen.add(key);
                const eject = !rootDrives.has(drive) && Boolean(this.canStop(drive) || drive?.can_eject?.() || mount.can_eject?.());
                result.push({ key, name: cleanLabel(mount.get_name()), mount, mounted: true,
                    eject, enabled: Boolean(eject || mount.can_unmount?.()) });
            }
            // Several volumes on one stick or card: name the device, since Eject removes all of them.
            const drives = new Map<Native, DriveRow[]>();
            for (const row of result) {
                const drive = row.volume?.get_drive?.() || row.mount?.get_drive?.();
                if (drive) drives.set(drive, [...(drives.get(drive) || []), row]);
            }
            for (const [drive, rows] of drives) {
                const name = rows.length > 1 ? cleanLabel(drive.get_name?.()) : '';
                if (name) for (const row of rows) row.device = name;
            }
            return result.sort((a, b) => Number(b.mounted) - Number(a.mounted) || a.name.localeCompare(b.name));
        }
        operate(row: DriveRow): void {
            const current = this.rows.find(candidate => candidate.key === row.key);
            if (!current || current.mount !== row.mount || current.volume !== row.volume) return;
            row = current;
            if (!row.enabled || !this.begin('safe device removal')) return;
            const drive = row.mount?.get_drive?.() || row.volume?.get_drive?.();
            const operation: DriveOperation = { row, drive, scope: new Scope(), notice: null, noticeDestroy: 0, completed: false, safe: false };
            this.operation = operation;
            if (row.mounted) this.notifyRemoval(operation, 'pending');
            // GTK password/busy dialogs must never run inside the compositor process.
            const request = { action: !row.mounted ? 'mount' : row.eject ? 'eject' : 'unmount',
                target: this.target(row.volume, row.mount) };
            commandAsync(['python3', this.path + '/removable-devices.py', JSON.stringify(request)], operation.scope,
                (output, error) => {
                    if (!error) try {
                        const result = JSON.parse(output || '');
                        operation.completed = result.status === 'ok'; operation.safe = operation.row.eject && result.safeToRemove === true;
                        if (result.status === 'cancelled') { error = new Error(); (error as Native).name = 'Cancelled'; }
                        else if (result.status !== 'ok') {
                            error = new Error(); (error as Native).name =
                                ['PermissionDenied', 'TimedOut', 'NoSuchDevice', 'Busy', 'NotSupported'].includes(result.error) ? result.error : 'DeviceOperationFailed';
                        }
                    } catch (_error) { error = new Error('InvalidDeviceResult'); }
                    this.finishOperation(operation, error);
                }, row.mounted ? REMOVAL_WAIT : MOUNT_WAIT);
        }
        private finishOperation(operation: DriveOperation, error?: unknown): void {
            if (this.operation !== operation) return;
            this.operation = null; operation.scope.destroy();
            this.end('safe device removal', error);
            // A removal has its own notification; a failed mount is announced like any other action.
            if (operation.row.mounted) this.unseenError = '';
            if (operation.row.mounted) this.notifyRemoval(operation, error ? operationCancelled(error) ? 'cancelled' : 'failed' :
                operation.completed ? 'done' : 'interrupted', error ? operationError('safe device removal', error) : '');
        }
        private notifyRemoval(operation: DriveOperation, state: 'pending' | 'done' | 'failed' | 'cancelled' | 'interrupted', detail = ''): void {
            const title = state === 'pending' ? _('Removing device...') : state === 'failed' ? _('Could not remove device') :
                state === 'cancelled' ? _('Device removal cancelled') : state === 'interrupted' ? _('Device removal interrupted') :
                operation.safe ? _('Device can be safely removed') : operation.row.eject ? _('Media ejected') : _('Volume unmounted');
            const message = state === 'pending' ? _('Do not disconnect the device until removal is confirmed.') :
                state === 'done' ? operation.safe ? '' : _('Other volumes on this device may still be in use.') :
                state === 'interrupted' ? _('Safe removal was not confirmed.') : _('Keep the device connected and try again.');
            const body = [operation.row.name, detail, message].filter(Boolean).join('\n');
            try {
                const tray = imports.ui.messageTray;
                if (!operation.notice) {
                    const source = new tray.SystemNotificationSource(); Main.messageTray.add(source);
                    operation.notice = new tray.Notification(source, title, body);
                    operation.noticeDestroy = operation.notice.connect('destroy', () => { operation.notice = null; });
                } else operation.notice.update(title, body);
                operation.notice.setResident(state === 'pending'); operation.notice.setTransient(false);
                operation.notice.setUrgency(state === 'failed' || state === 'interrupted' ? tray.Urgency.HIGH : tray.Urgency.NORMAL);
                if (state !== 'pending') { operation.notice.disconnect(operation.noticeDestroy); operation.noticeDestroy = 0; }
                operation.notice.source.notify(operation.notice);
            } catch (error) { report('device removal notification', error); }
        }
        // Keep old API for callers that still invoke remove().
        remove(row: DriveRow): void { this.operate(row); }
        destroy(): void {
            if (this.operation) this.finishOperation(this.operation);
            super.destroy(); this.monitor = null;
        }
    }
}
