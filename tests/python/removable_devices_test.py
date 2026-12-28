"""Exercise the helper's GIO flow without touching a device or displaying GTK."""
import importlib.util
import io
import json
from pathlib import Path
import types
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('removable_devices', Path(__file__).resolve().parents[2] / 'package/removable-devices.py')
helper = importlib.util.module_from_spec(spec)
try:
    spec.loader.exec_module(helper)
    missing_gi = False
except ImportError:
    missing_gi = True


def root(uri):
    return types.SimpleNamespace(get_uri=lambda: uri)


class Drive:
    def __init__(self, eject=False, removable=True):
        self.eject = eject
        self.removable = removable
        self.calls = []

    def is_removable(self): return self.removable
    def is_media_removable(self): return False
    def can_eject(self): return self.eject
    def can_stop(self): return False

    def eject_with_operation(self, flags, operation, cancellable, callback):
        self.calls.append((flags, operation, cancellable))
        callback(self, None)

    def eject_with_operation_finish(self, result): pass


class Volume:
    def __init__(self, uuid='usb', device='/dev/test', uri='', drive=None):
        self.uuid, self.device, self.uri = uuid, device, uri
        self.drive = drive or Drive()
        self.mount = None
        self.calls = []

    def get_identifier(self, kind): return self.device
    def get_uuid(self): return self.uuid
    def get_activation_root(self): return root(self.uri) if self.uri else None
    def get_drive(self): return self.drive
    def get_mount(self): return self.mount
    def can_mount(self): return True
    def can_eject(self): return False

    def mount_call(self, flags, operation, cancellable, callback):
        self.calls.append((flags, operation, cancellable))
        callback(self, None)

    def mount_finish(self, result): pass


class Mount:
    def __init__(self, uri='file:///media/test', drive=None, shadowed=False):
        self.uri, self.drive, self.shadowed = uri, drive or Drive(), shadowed
        self.calls = []

    def get_root(self): return root(self.uri)
    def get_volume(self): return None
    def get_drive(self): return self.drive
    def is_shadowed(self): return self.shadowed
    def can_unmount(self): return True
    def can_eject(self): return False

    def unmount_with_operation(self, flags, operation, cancellable, callback):
        self.calls.append((flags, operation, cancellable))
        callback(self, None)

    def unmount_with_operation_finish(self, result): pass


class Operation:
    def __init__(self): self.signals = []
    def emit(self, signal): self.signals.append(signal)


@unittest.skipIf(missing_gi, 'GIO/GTK introspection is unavailable')
class RemovableTests(unittest.TestCase):
    def setUp(self):
        self.volume = Volume()
        self.monitor = types.SimpleNamespace(get_volumes=lambda: [self.volume], get_mounts=lambda: [])
        self.operation = Operation()
        self.patch = patch.object(helper.Gtk, 'MountOperation', return_value=self.operation)
        self.patch.start()
        self.addCleanup(self.patch.stop)

    def request(self, action='mount'):
        return {'action': action, 'target': helper.volume_identity(self.volume)}

    def test_identity_is_not_a_label_and_must_be_unique_and_removable(self):
        request = self.request()
        helper.validate(request)
        self.assertEqual(helper.resolve(self.monitor, request['target'])[0], self.volume)
        self.monitor.get_volumes = lambda: [self.volume, Volume()]
        with self.assertRaises(LookupError): helper.resolve(self.monitor, request['target'])
        self.monitor.get_volumes = lambda: [Volume(uuid='replacement')]
        with self.assertRaises(LookupError): helper.resolve(self.monitor, request['target'])
        self.volume.drive.removable = False
        self.monitor.get_volumes = lambda: [self.volume]
        with self.assertRaises(LookupError): helper.resolve(self.monitor, request['target'])

    def test_invalid_requests_never_initiate_a_device_operation(self):
        for target in ({'kind': 'volume', 'device': '', 'uuid': '', 'uri': ''},
                       {'kind': 'mount', 'uri': 'file:///a\0b'},
                       {'kind': 'mount', 'uri': 12}, {'kind': 'mount', 'uri': 'a' * 4097},
                       {'kind': 'label', 'name': 'USB'}):
            with self.assertRaises(ValueError): helper.validate({'action': 'mount', 'target': target})
        for request in ([], {}, {'action': 'force', 'target': {'kind': 'mount', 'uri': 'file:///a'}}):
            with self.assertRaises(ValueError): helper.validate(request)

    def test_mount_uses_native_gtk_operation_none_flags_and_closes_on_success(self):
        # A plain Python fake exposes the same async GVolume entry point.
        request = self.request()
        self.volume.mount = self.volume.mount_call
        self.volume.get_mount = lambda: None
        self.assertEqual(helper.perform(self.monitor, request), {'status': 'ok'})
        flags, operation, cancellable = self.volume.calls[0]
        self.assertEqual(flags, helper.Gio.MountMountFlags.NONE)
        self.assertIs(operation, self.operation)
        self.assertTrue(cancellable.is_cancelled())
        self.assertEqual(operation.signals, ['aborted'])

    def test_native_cancel_is_quiet_and_never_prints_password_or_device_messages(self):
        request = self.request()
        self.volume.mount = self.volume.mount_call
        self.volume.get_mount = lambda: None
        def finish(_result):
            raise helper.GLib.Error('secret passphrase /dev/private', helper.Gio.io_error_quark(), helper.Gio.IOErrorEnum.CANCELLED)
        self.volume.mount_finish = finish
        self.assertEqual(helper.perform(self.monitor, request), {'status': 'cancelled'})
        self.assertEqual(self.operation.signals, ['aborted'])
        error = helper.GLib.Error('secret passphrase', helper.Gio.io_error_quark(), helper.Gio.IOErrorEnum.PERMISSION_DENIED)
        self.assertEqual(helper.failure(error), {'status': 'error', 'error': 'PermissionDenied'})

    def test_unmount_and_eject_use_none_flags_and_the_announced_target(self):
        drive = Drive(eject=True)
        mount = Mount(drive=drive)
        self.volume.mount, self.volume.drive = mount, drive
        self.monitor.get_mounts = lambda: [mount]
        self.assertEqual(helper.perform(self.monitor, self.request('unmount')), {'status': 'ok', 'safeToRemove': False})
        self.assertEqual(mount.calls[0][0], helper.Gio.MountUnmountFlags.NONE)
        self.assertEqual(helper.perform(self.monitor, self.request('eject')), {'status': 'ok', 'safeToRemove': True})
        self.assertEqual(drive.calls[0][0], helper.Gio.MountUnmountFlags.NONE)

    def test_shutdown_capability_uses_native_stop_and_only_then_certifies_safe_removal(self):
        drive=Drive(eject=True)
        drive.can_stop=lambda: True
        drive.get_start_stop_type=lambda: helper.Gio.DriveStartStopType.SHUTDOWN
        drive.stop=drive.eject_with_operation
        drive.stop_finish=lambda result: True
        self.volume.drive,self.volume.mount=drive,Mount(drive=drive)
        self.assertEqual(helper.perform(self.monitor,self.request('eject')),{'status':'ok','safeToRemove':True})
        self.assertEqual(len(drive.calls),1)

    def test_explicit_native_finish_failure_never_reports_safe_removal(self):
        drive=Drive(eject=True);drive.eject_with_operation_finish=lambda result:False
        self.volume.drive,self.volume.mount=drive,Mount(drive=drive)
        self.assertEqual(helper.perform(self.monitor,self.request('eject')),{'status':'error','error':'DeviceOperationFailed'})

    def test_stale_capabilities_shadowed_mounts_and_root_filesystems_are_rejected(self):
        self.volume.mount = Mount(shadowed=True)
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request('unmount'))
        self.volume.mount = Mount(uri='file:///')
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request('unmount'))
        self.volume.mount = None
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request('eject'))
        self.volume.mount = Mount()
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request())

    def test_a_drive_containing_root_is_never_ejected_through_another_partition(self):
        drive = Drive(eject=True)
        self.volume.drive, self.volume.mount = drive, Mount(drive=drive)
        self.monitor.get_mounts = lambda: [self.volume.mount, Mount(uri='file:///', drive=drive)]
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request('eject'))
        self.assertEqual(drive.calls, [])
        drive.eject = False
        self.volume.can_eject = lambda: True
        with self.assertRaises(LookupError): helper.perform(self.monitor, self.request('eject'))

    def test_portable_standalone_mount_keeps_native_unmount_without_volume(self):
        mount = Mount(uri='mtp://phone/')
        mount.drive = None
        self.monitor.get_mounts = lambda: [mount]
        request = {'action': 'unmount', 'target': {'kind': 'mount', 'uri': 'mtp://phone/'}}
        helper.validate(request)
        self.assertEqual(helper.perform(self.monitor, request), {'status': 'ok', 'safeToRemove': False})
        self.assertEqual(len(mount.calls), 1)

    def test_main_rejects_untrusted_input_without_enumerating_devices(self):
        out = io.StringIO()
        with patch.object(helper.sys, 'argv', ['removable-devices.py', '{"password":"private"}']), \
             patch.object(helper.sys, 'stdout', out), patch.object(helper.Gio.VolumeMonitor, 'get', side_effect=AssertionError):
            helper.main()
        self.assertEqual(json.loads(out.getvalue()), {'status': 'error', 'error': 'DeviceOperationFailed'})
