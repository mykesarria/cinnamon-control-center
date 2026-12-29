"""Offline regressions for the video/power verifier; no D-Bus or I2C access."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

try:
    from gi.repository import Gio
except ImportError:
    checker = None
else:
    spec = importlib.util.spec_from_file_location('video_power', Path(__file__).resolve().parents[1] / 'native/video_power.py')
    checker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checker)


@unittest.skipIf(checker is None, 'Native checker requires existing Python GI bindings')
class NativeVideoPowerTests(unittest.TestCase):
    def setUp(self):
        battery = {'IsPresent': True, 'Type': 2, 'PowerSupply': True, 'Percentage': 86,
                   'BatteryLevel': 1, 'State': 2, 'ChargeThresholdSupported': True,
                   'ChargeThresholdSettingsSupported': 7, 'ChargeThresholdEnabled': False}
        modern = {'owner': ':private-profile-owner', 'changed': False, 'properties': {
            'ActiveProfile': 'balanced', 'Profiles': [{'Profile': p} for p in ('power-saver', 'balanced', 'performance')]}}
        self.native = {
            'screen': {'owner': ':private-screen-owner', 'changed': False, 'percentage': 35},
            'power': {'owner': ':private-upower-owner', 'changed': False, 'display': battery,
                      'devices': {'/private/BAT0': battery.copy()}},
            'keyboard': {'owner': ':private-upower-owner', 'changed': False,
                         'values': {'/private/keyboard': [2147483647, 1]}},
            'profiles': [modern, {'owner': None, 'changed': False}],
            'displays': {'owner': ':private-compositor-owner', 'changed': False, 'mirroring': False,
                         'monitors': [{'connector': 'private-display', 'active': True, 'builtin': True,
                                       'primary': True, 'scale': 125}]},
            'ddc': {'available': True}}
        self.model = {
            'screen': {'available': True, 'value': .35, 'pending': False},
            'power': {'available': True, 'percentageAvailable': True, 'percentage': 86, 'charging': False,
                      'pending': False, 'rows': [{'key': '/private/BAT0', 'limited': False, 'canLimit': True, 'blocked': False}]},
            'keyboard': {'available': True, 'max': 2147483647, 'level': 1, 'path': '/private/keyboard',
                         'paths': ['/private/keyboard'], 'pending': False},
            'profiles': {'available': True, 'active': 'balanced', 'owner': ':private-profile-owner',
                         'modes': ['balanced', 'performance', 'power-saver'], 'pending': False},
            'displays': {'ready': True, 'monitors': [{'connector': 'private-display', 'active': True,
                          'builtin': True, 'primary': True, 'detail': '1920 × 1080 · Scale 125%'}],
                         'choices': [], 'switchable': False},
            'ddc': {'available': True, 'values': [[45, 100]]}}

    def result(self, native=None, model=None):
        state = self.native if native is None else native
        return checker.verify(state, self.model if model is None else model, state)

    def test_announced_native_state_passes_without_exposing_identifiers(self):
        result = self.result()
        self.assertEqual(result['status'], 'passed')
        self.assertEqual(result['counts']['failed'], 0)
        self.assertIn({'check': 'ddc.physical_brightness', 'status': 'skipped',
                       'reason': 'not_queried_no_i2c_access'}, result['checks'])
        for secret in (':private-', '/private/', 'private-display', '1920'):
            self.assertNotIn(secret, json.dumps(result))

    def test_computer_without_battery_is_not_asked_for_a_percentage(self):
        # UPower still answers 0% for the missing battery of a desktop computer.
        self.native['power'].update(display={'IsPresent': False, 'Type': 0, 'Percentage': 0.0, 'State': 0}, devices={})
        self.model['power'].update(available=False, percentageAvailable=True, percentage=0, rows=[])
        self.assertEqual(self.result()['status'], 'passed')
        self.model['power']['available'] = True
        self.assertIn({'check': 'battery.available', 'status': 'failed'}, self.result()['checks'])

    def test_external_state_change_or_pending_write_is_skipped(self):
        changed = copy.deepcopy(self.native)
        changed['screen']['percentage'] = 30
        model = copy.deepcopy(self.model)
        model['profiles']['pending'] = True
        result = checker.verify(self.native, model, changed)
        self.assertEqual(result['status'], 'passed')
        for name in ('screen', 'profiles'):
            self.assertIn({'check': name, 'status': 'skipped', 'reason': 'state_changed_or_operation_pending'}, result['checks'])

    def test_closed_menu_brightness_cache_does_not_claim_a_hardware_mismatch(self):
        model = copy.deepcopy(self.model)
        model['screen'].update(value=.3, visible=False)
        result = self.result(model=model)
        self.assertEqual(result['status'], 'passed')
        self.assertIn({'check': 'screen.percentage', 'status': 'skipped',
                       'reason': 'menu_closed_cache_not_refreshed'}, result['checks'])
        model['screen']['visible'] = True
        self.assertIn({'check': 'screen.percentage', 'status': 'failed'}, self.result(model=model)['checks'])

    def test_invalid_or_coarse_battery_percentage_is_not_invented(self):
        for value, level in ((101, 1), (-1, 1), (None, 1), (86, 0)):
            with self.subTest(value=value, level=level):
                state = copy.deepcopy(self.native)
                state['power']['display'].update(Percentage=value, BatteryLevel=level)
                model = copy.deepcopy(self.model)
                result = self.result(state, model)
                self.assertIn({'check': 'battery.percentage_available', 'status': 'failed'}, result['checks'])
                model['power']['percentageAvailable'] = False
                self.assertEqual(self.result(state, model)['status'], 'passed')

    def test_charge_limit_requires_announced_bits_and_confirmed_ddc_values_need_valid_ranges(self):
        state = copy.deepcopy(self.native)
        state['power']['devices']['/private/BAT0']['ChargeThresholdSettingsSupported'] = 8
        result = self.result(state)
        self.assertIn({'check': 'battery.charge_limit_capability', 'status': 'failed'}, result['checks'])
        model = copy.deepcopy(self.model)
        model['power']['rows'][0]['canLimit'] = False
        model['ddc']['values'] = [[45, 0]]
        result = self.result(state, model)
        self.assertIn({'check': 'ddc.confirmed_cache_ranges', 'status': 'failed'}, result['checks'])
        model['ddc']['values'] = []
        self.assertEqual(self.result(state, model)['status'], 'passed')

    def test_legacy_profiles_are_used_only_when_modern_contract_is_absent(self):
        for error in ('AccessDenied', 'UnknownInterface'):
            with self.subTest(error=error):
                state = copy.deepcopy(self.native)
                state['profiles'] = [{'owner': ':modern', 'changed': False, 'error': error},
                                     {**state['profiles'][0], 'owner': ':legacy'}]
                model = copy.deepcopy(self.model)
                model['profiles']['owner'] = ':legacy'
                result = self.result(state, model)
                if error == 'AccessDenied':
                    self.assertIn({'check': 'profiles.available', 'status': 'failed'}, result['checks'])
                    model['profiles']['available'] = False
                    self.assertEqual(self.result(state, model)['status'], 'passed')
                else:
                    self.assertEqual(result['status'], 'passed')


if __name__ == '__main__':
    unittest.main()
