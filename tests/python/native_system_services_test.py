"""Offline regressions for the read-only system-services verifier."""
import copy
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
import unittest

try:
    from gi.repository import Gio
except ImportError:
    checker = None
else:
    spec = importlib.util.spec_from_file_location('system_services', Path(__file__).resolve().parents[1] / 'native/system_services.py')
    checker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checker)


@unittest.skipIf(checker is None, 'Native checker requires existing Python GI bindings')
class NativeSystemServicesTests(unittest.TestCase):
    def setUp(self):
        self.native = {
            'desktop': {
                'notifications': {'present': True, 'value': True, 'writable': True},
                'nightlight': {'present': True, 'value': True, 'writable': False},
                'color': {'owner': ':private-color-owner', 'NightLightActive': False, 'DisabledUntilTomorrow': True},
                'lockdown': {'disable-lock-screen': True, 'disable-log-out': True, 'disable-command-line': True,
                             'disable-application-handlers': True}},
            'drives': {'rows': [[False, False, True], [True, True, True]]},
            'printers': {'available': True, 'jobCount': 75, 'printerCount': 2, 'attention': True}}
        self.model = {
            'desktop': {'hasNotifications': True, 'dnd': False, 'canToggleNotifications': True,
                        'hasNightLight': True, 'nightEnabled': True, 'canToggleNightLight': False,
                        'nightActive': False, 'nightHighlight': False, 'canLock': False,
                        'canLogout': False, 'canRunCustomCommand': False, 'canOpenUri': False},
            'drives': {'ready': True, 'pending': False, 'rows': [[True, True, True], [False, False, True]]},
            'printers': {'available': True, 'ready': True, 'pending': False, 'jobCount': 75,
                         'printerCount': 2, 'attention': True}}

    def result(self, native=None, model=None):
        native = self.native if native is None else native
        return checker.verify(native, self.model if model is None else model, native)

    def test_announced_state_matches_without_disclosing_endpoints_or_identifiers(self):
        result = self.result()
        self.assertEqual(result['status'], 'passed')
        self.assertEqual(result['counts']['failed'], 0)
        self.assertNotIn(':private-', json.dumps(result))
        state, model = copy.deepcopy(self.native), copy.deepcopy(self.model)
        state['desktop']['lockdown'].update({'disable-command-line': False, 'disable-application-handlers': False})
        model['desktop'].update(canRunCustomCommand=True, canOpenUri=True)
        self.assertEqual(self.result(state, model)['status'], 'passed')
        model['desktop']['canRunCustomCommand'] = False
        self.assertIn({'check': 'lockdown.canRunCustomCommand', 'status': 'failed'}, self.result(state, model)['checks'])

    def test_settings_permissions_and_lockdown_cannot_be_presented_as_writable(self):
        for key, check in (('canToggleNightLight', 'nightlight.writable'),
                           ('canLock', 'lockdown.canLock'), ('canLogout', 'lockdown.canLogout'),
                           ('canRunCustomCommand', 'lockdown.canRunCustomCommand'), ('canOpenUri', 'lockdown.canOpenUri')):
            with self.subTest(key=key):
                model = copy.deepcopy(self.model)
                model['desktop'][key] = True
                self.assertIn({'check': check, 'status': 'failed'}, self.result(model=model)['checks'])

    def test_absent_schema_and_color_service_do_not_invent_capabilities_or_runtime_state(self):
        state, model = copy.deepcopy(self.native), copy.deepcopy(self.model)
        absent = {'present': False, 'value': False, 'writable': False}
        state['desktop'].update(notifications=absent, nightlight=absent, color={'owner': None})
        model['desktop'].update(hasNotifications=False, dnd=False, canToggleNotifications=False,
                                hasNightLight=False, nightEnabled=False, canToggleNightLight=False,
                                nightActive=None, nightHighlight=False)
        self.assertEqual(self.result(state, model)['status'], 'passed')
        model['desktop']['nightActive'] = False
        self.assertIn({'check': 'nightlight.active', 'status': 'failed'}, self.result(state, model)['checks'])

    def test_changing_native_state_and_pending_actions_are_explicitly_skipped(self):
        class Context:
            def __init__(self, remaining):
                self.remaining = remaining

            def pending(self):
                return self.remaining > 0

            def iteration(self, blocking):
                self.remaining -= 1
                self.assert_nonblocking = not blocking
        context = Context(3)
        self.assertTrue(checker.dispatch_pending(context))
        self.assertEqual(context.remaining, 0)
        self.assertTrue(context.assert_nonblocking)
        self.assertFalse(checker.dispatch_pending(Context(101)))
        changed, model = copy.deepcopy(self.native), copy.deepcopy(self.model)
        changed['desktop']['color']['owner'] = ':replacement'
        model['drives']['pending'] = True
        model['printers']['pending'] = True
        result = checker.verify(self.native, model, changed)
        self.assertEqual(result['status'], 'passed')
        self.assertEqual(result['counts']['skipped'], 3)
        model['printers'].update(pending=False, ready=False)
        self.assertIn({'check': 'printers', 'status': 'skipped', 'reason': 'cache_not_ready_no_query_requested'},
                      self.result(model=model)['checks'])

    def test_wrong_volume_controls_and_truncated_printer_totals_are_detected(self):
        model = copy.deepcopy(self.model)
        model['drives']['rows'][0][1] = False
        model['printers'].update(jobCount=50, attention=False)
        result = self.result(model=model)
        for key in ('drives.announced_controls', 'printers.jobCount', 'printers.attention'):
            self.assertIn({'check': key, 'status': 'failed'}, result['checks'])
        root = lambda uri: SimpleNamespace(get_uri=lambda: uri)
        def volume(uri):
            return SimpleNamespace(get_mount=lambda: None, get_drive=lambda: None,
                                   get_activation_root=lambda: root(uri), get_identifier=lambda _key: None,
                                   get_uuid=lambda: None, can_eject=lambda: False, can_mount=lambda: True)
        mounted = SimpleNamespace(get_volume=lambda: None, is_shadowed=lambda: False,
                                  get_drive=lambda: None, get_root=lambda: root('mtp://mounted-device/'),
                                  can_eject=lambda: False, can_unmount=lambda: True)
        monitor = SimpleNamespace(get_volumes=lambda: [volume('mtp://unmounted-device/'), volume('smb://host/path')],
                                  get_mounts=lambda: [mounted])
        self.assertEqual(checker.drives(monitor), {'rows': [[False, False, True], [True, False, True]]})

    def test_cups_query_keeps_job_id_and_distinguishes_progress_from_attention_without_helper(self):
        class Connection:
            def getPrinters(self):
                return {'private-printer': {'printer-state': 3, 'printer-type': 0x80000},
                        'another-private-printer': {'printer-state': 3, 'printer-state-reasons': 'warming-up'}}

            def getJobs(self, **kwargs):
                self.kwargs = kwargs
                return {n: {'job-state': 3, 'job-state-reasons': 'job-printing'} for n in range(1, 76)}
        connection = Connection()
        result = checker.printer_snapshot(connection)
        self.assertEqual(result, self.native['printers'])
        self.assertIn('job-id', connection.kwargs['requested_attributes'])
        self.assertEqual(connection.kwargs['which_jobs'], 'not-completed')
        self.assertFalse(connection.kwargs['my_jobs'])
        for value in (None, 'none', ['job-spooling', 'warming-up'], ['offline-report']):
            self.assertFalse(checker.warning(value), value)
        for value in ('offline', ['warming-up-error'], 'cups-pki-expired', ['job-held-for-authentication']):
            self.assertTrue(checker.warning(value), value)
        self.assertNotIn('private-printer', json.dumps(result))


if __name__ == '__main__':
    unittest.main()
