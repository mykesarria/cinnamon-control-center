"""Read-only CUPS helper: protocol fixtures, no desktop or printer writes."""
import importlib.util
import json
import io
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('printer_status', Path(__file__).resolve().parents[1] / 'package/printer-status.py')
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class PrinterStatusTests(unittest.TestCase):
    def test_python_client_capability_does_not_require_lpstat_or_contact_the_server(self):
        output = io.BytesIO()
        cups = types.SimpleNamespace(Connection=lambda: self.fail('capability checks must not contact CUPS'))
        with patch.dict(sys.modules, {'cups': cups}), patch.object(helper.sys, 'argv', ['printer-status.py', '--capabilities']), \
                patch.object(helper.sys, 'stdout', types.SimpleNamespace(buffer=output)), \
                patch.object(helper.shutil, 'which', return_value=None):
            helper.main()
        self.assertEqual(json.loads(output.getvalue()), {'available': True})

    def test_missing_python_client_capability_checks_the_existing_cli_only(self):
        for available in (False, True):
            output = io.BytesIO()
            with patch.dict(sys.modules, {'cups': None}), patch.object(helper.sys, 'argv', ['printer-status.py', '--capabilities']), \
                    patch.object(helper.sys, 'stdout', types.SimpleNamespace(buffer=output)), \
                    patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat' if available else None):
                helper.main()
            self.assertEqual(json.loads(output.getvalue()), {'available': available})

    def test_native_snapshot_preserves_counts_states_and_escaped_destination(self):
        class Connection:
            def getPrinters(self):
                return {'Office': {'printer-info': 'Office printer', 'printer-state': 5,
                                   'printer-state-reasons': ['media-empty-error']}}
            def getDefault(self):
                return 'Office'
            def getJobs(self, **kwargs):
                assert kwargs['which_jobs'] == 'not-completed' and kwargs['my_jobs'] is False
                assert 'job-id' in kwargs['requested_attributes'], 'pycups drops jobs when job-id is not requested'
                return {i: {'job-name': 'Document', 'job-printer-uri': 'ipp://localhost/printers/Office',
                            'job-state': 4} for i in range(1, 76)}
        data = helper.snapshot(Connection())
        self.assertEqual(data['total'], 75)
        self.assertEqual(len(data['jobs']), 50)
        self.assertEqual(data['jobs'][0]['state'], 4)
        self.assertEqual(data['jobs'][0]['printer'], 'Office')
        self.assertTrue(data['printers'][0]['default'])
        self.assertEqual(data['printers'][0]['reasons'], ['media-empty-error'])

    def test_cups_messages_single_job_reason_and_rejecting_flag_are_preserved(self):
        class Connection:
            def getPrinters(self):
                return {'Office': {'printer-type': 0x80000, 'printer-state': 5,
                                   'printer-state-message': 'Certificate verification failed',
                                   'printer-state-reasons': ['cups-pki-expired', 'paused']}}
            def getDefault(self):
                return None
            def getJobs(self, **kwargs):
                return {1: {'job-printer-uri': 'ipp://localhost/printers/Office', 'job-state': 3,
                            'job-state-reasons': 'printer-stopped', 'job-state-message': 'Waiting'}}
        data = helper.snapshot(Connection())
        self.assertEqual(data['total'], 1)
        self.assertFalse(data['printers'][0]['accepting'])
        self.assertEqual(data['printers'][0]['message'], 'Certificate verification failed')
        self.assertEqual(data['jobs'][0]['reasons'], ['printer-stopped'])
        self.assertEqual(data['jobs'][0]['message'], 'Waiting')
        self.assertEqual(helper.reasons(None), [])

    def test_cli_fallback_reads_with_a_stable_locale_and_no_shell(self):
        calls = []
        def run(argv, **kwargs):
            calls.append(argv)
            self.assertEqual(kwargs['env']['LC_ALL'], 'C')
            self.assertNotIn('shell', kwargs)
            return {'-W': 'Office-1 user 100 Mon Oct 19\n\tStatus: Waiting\n\tAlerts: printer-stopped\n',
                    '-p': 'printer Office disabled since today\n\tPaper jam\n',
                    '-d': 'system default destination: Office\n',
                    '-a': 'Office not accepting requests since today\n'}[argv[1]]
        with patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat'):
            data = helper.cli_snapshot(run)
        self.assertEqual(data['total'], 1)
        self.assertEqual(data['jobs'][0]['state'], 0)
        self.assertTrue(data['printers'][0]['default'])
        self.assertEqual(data['jobs'][0]['reasons'], ['printer-stopped'])
        self.assertEqual(data['jobs'][0]['message'], 'Waiting')
        self.assertEqual(data['printers'][0]['state'], 5)
        self.assertFalse(data['printers'][0]['accepting'])
        self.assertEqual(data['printers'][0]['message'], 'Paper jam')
        self.assertEqual(len(calls), 4)

    def test_cli_reads_accepting_state_even_without_a_default_printer(self):
        def run(argv, **kwargs):
            if argv[1] == '-d':
                raise helper.subprocess.CalledProcessError(1, argv)
            return {'-W': '', '-p': 'printer Office is idle. enabled since today\n',
                    '-a': 'Office accepting requests since today\n'}[argv[1]]
        with patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat'):
            data = helper.cli_snapshot(run)
        self.assertEqual(data['total'], 0)
        self.assertFalse(data['printers'][0]['default'])
        self.assertTrue(data['printers'][0]['accepting'])

    def test_missing_client_is_distinct_from_an_empty_queue(self):
        with patch.object(helper.shutil, 'which', return_value=None):
            self.assertEqual(helper.cli_snapshot(), {'error': 'client-missing'})

    def test_large_unicode_response_is_bounded_without_losing_the_real_count(self):
        data = {'total': 75, 'printersTotal': 64, 'printers': [{'name': '印' * 160} for _ in range(64)],
                'jobs': [{'name': '\\"印' * 160} for _ in range(50)]}
        encoded = helper.encode_status(data)
        self.assertLessEqual(len(encoded), 60001)
        decoded = json.loads(encoded)
        self.assertEqual(decoded['total'], 75)
        self.assertEqual(decoded['printersTotal'], 64)
        self.assertLess(len(decoded['jobs']), 50)
