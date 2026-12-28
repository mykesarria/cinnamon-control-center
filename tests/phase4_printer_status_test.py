"""CUPS snapshots and errors, entirely offline; no printer operations."""
import importlib.util
import io
import json
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('printer_audit', Path(__file__).resolve().parents[1] / 'package/printer-status.py')
helper = importlib.util.module_from_spec(spec)
spec.loader.exec_module(helper)


class PrinterAuditTests(unittest.TestCase):
    def connection(self, printers=None, jobs=None):
        return types.SimpleNamespace(getPrinters=lambda: {} if printers is None else printers,
                                     getDefault=lambda: None, getJobs=lambda **_kwargs: {} if jobs is None else jobs)

    def test_warning_in_a_job_after_the_display_limit_still_marks_the_snapshot(self):
        jobs = {i: {'job-printer-uri': 'ipp://localhost/printers/Office', 'job-state': 3} for i in range(1, 76)}
        jobs[75]['job-state'] = 6
        data = helper.snapshot(self.connection(jobs=jobs))
        self.assertEqual(data['total'], 75)
        self.assertEqual(len(data['jobs']), 50)
        self.assertTrue(data.get('attention'))

    def test_a_warning_after_the_printer_limit_is_not_lost(self):
        printers = {f'Printer{i:03}': {'printer-state': 3} for i in range(70)}
        printers['Printer069']['printer-state-reasons'] = ['media-jam-error']
        data = helper.snapshot(self.connection(printers))
        self.assertEqual(len(data['printers']), 64)
        self.assertEqual(data['printersTotal'], 70)
        self.assertTrue(data.get('attention'))

    def test_report_and_progress_reasons_do_not_raise_a_warning(self):
        for reason in ('none', '', '   ', 'job-printing', 'job-transforming-report', 'warming-up', 'vendor-state-report'):
            with self.subTest(reason=reason):
                data = helper.snapshot(self.connection({'Office': {'printer-state': 4, 'printer-state-reasons': [reason]}}))
                self.assertIs(data.get('attention'), False)

    def test_integer_accepting_jobs_from_pycups_is_normalized_to_a_boolean(self):
        for value in (0, 1):
            with self.subTest(value=value):
                data = helper.snapshot(self.connection({'Office': {'printer-state': 3, 'printer-is-accepting-jobs': value}}))
                self.assertIs(data['printers'][0]['accepting'], bool(value))
                self.assertIs(data.get('attention'), not bool(value))

    def test_response_size_trimming_keeps_an_attention_flag_after_removing_the_only_warning(self):
        jobs = {i: {'job-printer-uri': 'ipp://localhost/printers/Office', 'job-state': 4 if i == 75 else 3,
                    'job-name': '印' * 160, 'job-state-message': '印' * 256} for i in range(1, 76)}
        printers = {f'Printer{i:03}': {'printer-state': 3, 'printer-state-message': '印' * 256} for i in range(64)}
        data = json.loads(helper.encode_status(helper.snapshot(self.connection(printers, jobs))))
        self.assertLess(len(data['jobs']), 50)
        self.assertTrue(data.get('attention'))

    def test_cli_printer_queries_cannot_silently_hide_a_failed_server_read(self):
        for failed in ('-p', '-a'):
            with self.subTest(failed=failed):
                def run(argv, **_kwargs):
                    if argv[1] == failed:
                        raise helper.subprocess.CalledProcessError(1, argv, stderr='lpstat: Forbidden')
                    return {'-W': '', '-p': 'printer Office is idle.\n', '-d': '', '-a': ''}[argv[1]]
                with patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat'):
                    with self.assertRaises(helper.subprocess.CalledProcessError):
                        helper.cli_snapshot(run)

    def test_cli_no_destinations_is_still_a_successful_empty_inventory(self):
        def run(argv, **_kwargs):
            if argv[1] in ('-p', '-a'):
                raise helper.subprocess.CalledProcessError(1, argv, stderr='lpstat: No destinations added.\n')
            return ''
        with patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat'):
            data = helper.cli_snapshot(run)
        self.assertEqual(data['total'], 0)
        self.assertEqual(data['printersTotal'], 0)

    def test_cli_aggregate_attention_includes_jobs_after_the_display_limit(self):
        lines = '\n'.join(f'Office-{i} user 100 Mon Oct 19' for i in range(1, 76)) + '\n\tAlerts: printer-stopped\n'
        def run(argv, **_kwargs):
            return lines if argv[1] == '-W' else ''
        with patch.object(helper.shutil, 'which', return_value='/usr/bin/lpstat'):
            data = helper.cli_snapshot(run)
        self.assertEqual(data['total'], 75)
        self.assertEqual(len(data['jobs']), 50)
        self.assertTrue(data['attention'])

    def test_http_authorization_failures_are_reported_without_private_server_details(self):
        class IPPError(Exception):
            pass
        class HTTPError(Exception):
            pass
        for status in (401, 403, 500):
            with self.subTest(status=status):
                output = io.BytesIO()
                cups = types.SimpleNamespace(IPPError=IPPError, HTTPError=HTTPError,
                    setPasswordCB=lambda _callback: None,
                    Connection=lambda: (_ for _ in ()).throw(HTTPError(status, 'Private URL')))
                with patch.dict(sys.modules, {'cups': cups}), patch.object(helper.sys, 'argv', ['printer-status.py']), \
                        patch.object(helper.sys, 'stdout', types.SimpleNamespace(buffer=output)):
                    helper.main()
                self.assertEqual(json.loads(output.getvalue()), {'error': 'denied' if status in (401, 403) else 'unavailable'})


if __name__ == '__main__':
    unittest.main()
