"""Offline regressions for the read-only native checker; no D-Bus contact."""
import contextlib
import copy
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch

try:
    from gi.repository import Gio
except ImportError:
    checker = None
else:
    spec = importlib.util.spec_from_file_location('connectivity', Path(__file__).resolve().parents[1] / 'native/connectivity.py')
    checker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checker)


@unittest.skipIf(checker is None, 'Native checker requires the existing Python GI bindings')
class NativeConnectivityTests(unittest.TestCase):
    def setUp(self):
        self.empty = {key: {'owner': None, 'ownerChanged': False} for key in ('network', 'bluetooth', 'blueman')}
        self.model = {'network': {'ready': False, 'owner': None, 'devices': []},
                      'bluetooth': {'ready': False, 'owner': None, 'blueman': False}}

    def verify(self, before, model, after):
        output = io.StringIO()
        with patch.object(checker.Gio, 'bus_get_sync', return_value=object()), \
                patch.object(checker, 'native', side_effect=[before, after]), \
                patch.object(checker, 'call', return_value=(True, json.dumps(model))), \
                contextlib.redirect_stdout(output):
            status = checker.main()
        return status, json.loads(output.getvalue())

    def connected_fixture(self):
        native = copy.deepcopy(self.empty)
        native['network'] = {'owner': ':1.99', 'ownerChanged': False,
                             'properties': {'NetworkingEnabled': True, 'WirelessEnabled': False,
                                            'WirelessHardwareEnabled': True, 'Connectivity': 4},
                             'devices': [('/test/device', {'DeviceType': 1, 'State': 100})],
                             'virtual_connections': {}}
        model = copy.deepcopy(self.model)
        model['network'].update({'ready': True, 'owner': ':1.99', 'networking': True,
                                 'wifi': False, 'hardware': True, 'hasWifi': False,
                                 'hasInterfaces': True, 'connected': True, 'portal': False,
                                 'devices': [['/test/device', 1, 100]],
                                 'wiredKeys': ['/test/device'], 'otherKeys': [], 'virtualKeys': []})
        return native, model

    def test_native_network_matrix_passes_without_exposing_identifiers(self):
        native, model = self.connected_fixture()
        status, result = self.verify(native, model, native)
        self.assertEqual(status, 0)
        self.assertEqual(result['counts']['failed'], 0)
        serialized = json.dumps(result)
        self.assertNotIn('/test/device', serialized)
        self.assertNotIn(':1.99', serialized)

    def test_udev_location_cannot_replace_the_device_object_path(self):
        native, model = self.connected_fixture()
        model['network']['wiredKeys'] = ['udev-hardware-location']
        status, result = self.verify(native, model, native)
        self.assertEqual(status, 1)
        self.assertIn({'check': 'network.wired_row_keys', 'status': 'failed'}, result['checks'])

    def test_active_virtual_interfaces_are_separate_from_wired_and_vpn(self):
        native, model = self.connected_fixture()
        devices = [('/test/bridge', {'DeviceType': 13, 'State': 100, 'ActiveConnection': '/test/active'}),
                   ('/test/tunnel', {'DeviceType': 16, 'State': 100, 'ActiveConnection': '/test/vpn'}),
                   ('/test/vlan', {'DeviceType': 11, 'State': 30})]
        native['network']['devices'] = sorted(native['network']['devices'] + devices)
        native['network']['virtual_connections'] = {'/test/active': {'Type': 'bridge'}, '/test/vpn': {'Vpn': True}}
        model['network']['devices'].extend([[path, props['DeviceType'], props['State']] for path, props in devices])
        model['network']['virtualKeys'] = ['/test/bridge']
        self.assertEqual(self.verify(native, model, native)[0], 0)
        model['network']['virtualKeys'].append('/test/tunnel')
        status, result = self.verify(native, model, native)
        self.assertEqual(status, 1)
        self.assertIn({'check': 'network.virtual_row_keys', 'status': 'failed'}, result['checks'])

    def test_unstable_service_is_skipped_instead_of_reporting_stale_state_as_failure(self):
        after = copy.deepcopy(self.empty)
        after['network']['ownerChanged'] = True
        self.model['network']['ready'] = True
        status, result = self.verify(self.empty, self.model, after)
        self.assertEqual(status, 0)
        self.assertIn({'check': 'network', 'status': 'skipped', 'reason': 'state_changed_during_read'}, result['checks'])

    def test_absent_services_require_matching_model_readiness(self):
        status, result = self.verify(self.empty, self.model, self.empty)
        self.assertEqual(status, 0)
        self.assertEqual(result['counts'], {'passed': 5, 'failed': 0, 'skipped': 3})
        self.model['network']['ready'] = True
        status, result = self.verify(self.empty, self.model, self.empty)
        self.assertEqual(status, 1)
        self.assertIn({'check': 'network.available_service', 'status': 'failed'}, result['checks'])

    def test_blueman_fallback_is_limited_to_missing_method_or_interface(self):
        for error in ('UnknownMethod', 'UnknownInterface', 'AccessDenied'):
            with self.subTest(error=error):
                calls = []

                def owner(_bus, name):
                    return ':1.100' if name == 'org.blueman.Applet' else None

                def call(_bus, _destination, _path, interface, method, _args=None):
                    calls.append((interface, method))
                    if interface == 'org.blueman.Applet':
                        raise Gio.DBusError.new_for_dbus_error('org.freedesktop.DBus.Error.' + error, '')
                    return (False,)

                with patch.object(checker, 'owner', side_effect=owner), patch.object(checker, 'call', side_effect=call):
                    result = checker.native(object(), object())
                if error == 'AccessDenied':
                    self.assertTrue(result['blueman']['unreadable'])
                    self.assertEqual(calls, [('org.blueman.Applet', 'GetBluetoothStatus')])
                else:
                    self.assertIs(result['blueman']['status'], False)
                    self.assertEqual(calls, [('org.blueman.Applet', 'GetBluetoothStatus'),
                                             ('org.blueman.Applet.PowerManager', 'GetBluetoothStatus')])


if __name__ == '__main__':
    unittest.main()
