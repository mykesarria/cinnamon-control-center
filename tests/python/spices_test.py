"""The Cinnamon Spices folder: assembled in temporary folders, nothing is sent anywhere."""
import contextlib
import io
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from manage import UUID
from spices import assemble, main


class SpicesTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.package, self.sources, self.output = base / 'package', base / 'spices', base / 'dist/spices'
        (self.package / 'po').mkdir(parents=True); self.sources.mkdir()
        (self.package / 'metadata.json').write_text('{}'); (self.package / 'po/es.po').write_text('')

    def files(self):
        root = self.output / UUID
        return {p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}

    def complete(self):
        (self.sources / 'info.json').write_text('{"author": "someone"}')
        (self.sources / 'screenshot.png').write_bytes(b'png')

    def run_main(self, *arguments):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = main(list(arguments), self.package, self.sources, self.output)
        return code, out.getvalue()

    def test_the_package_goes_under_files_and_the_page_files_beside_it(self):
        self.complete(); (self.sources / 'README.md').write_text('# Control Center')
        self.assertEqual(assemble(self.package, self.sources, self.output), [])
        self.assertEqual(self.files(), {'info.json', 'screenshot.png', 'README.md',
                                        f'files/{UUID}/metadata.json', f'files/{UUID}/po/es.po'})

    def test_other_files_in_the_source_folder_are_not_published(self):
        self.complete(); (self.sources / 'notes.txt').write_text('private')
        assemble(self.package, self.sources, self.output)
        self.assertNotIn('notes.txt', self.files())

    def test_a_new_run_leaves_nothing_of_the_previous_one(self):
        self.complete(); assemble(self.package, self.sources, self.output)
        (self.package / 'po/es.po').unlink(); (self.sources / 'screenshot.png').unlink()
        self.assertEqual(assemble(self.package, self.sources, self.output), ['screenshot.png'])
        self.assertEqual(self.files(), {'info.json', f'files/{UUID}/metadata.json'})

    def test_missing_page_files_are_named_and_the_command_fails(self):
        code, text = self.run_main()
        self.assertEqual(code, 1)
        for name in ('info.json', 'screenshot.png'):
            self.assertIn(name, text)

    def test_without_a_build_it_says_so_and_keeps_the_previous_folder(self):
        self.complete(); assemble(self.package, self.sources, self.output)
        (self.package / 'metadata.json').unlink()
        with self.assertRaisesRegex(SystemExit, 'npm run build'):
            self.run_main()
        self.assertIn('info.json', self.files())

    def test_the_official_validator_runs_beside_the_folder_and_its_answer_counts(self):
        self.complete()
        validator = self.sources / 'validate-spice'
        validator.write_text('import os, sys\nsys.exit(0 if os.path.isdir(sys.argv[1] + "/files") else 3)\n')
        self.assertEqual(self.run_main('--validator', str(validator))[0], 0)
        validator.write_text('import sys\nsys.exit(1)\n')
        self.assertEqual(self.run_main('--validator', str(validator))[0], 1)


if __name__ == '__main__':
    unittest.main()
