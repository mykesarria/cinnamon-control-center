"""The archive of a GitHub release: built from a copy in temporary folders and installed in one of them."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools'))
from manage import LANGUAGES, UUID
from release import archive

VERSION = '1.2.3'
FOLDER = 'control-center-' + VERSION


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(); self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.root = self.base / 'project'
        package = self.root / 'dist' / UUID
        package.mkdir(parents=True)
        (package / 'metadata.json').write_text(f'{{"uuid": "{UUID}", "version": "{VERSION}"}}')
        for name in ('applet.js', 'settings-schema.json', 'stylesheet.css'):
            (package / name).write_text(name)
        for language in LANGUAGES:
            catalog = self.root / 'dist/locale' / language / 'LC_MESSAGES' / (UUID + '.mo')
            catalog.parent.mkdir(parents=True); catalog.write_bytes(b'mo')
        (self.root / 'tools').mkdir()
        for name in ('LICENSE', 'install.sh', 'uninstall.sh', 'rollback.sh', 'diagnose.sh', 'tools/manage.py'):
            shutil.copy2(ROOT / name, self.root / name)

    def names(self, path):
        with zipfile.ZipFile(path) as file:
            return set(file.namelist())

    def test_the_archive_is_named_after_the_version_and_has_one_folder(self):
        path = archive(self.root)
        self.assertEqual(path, self.root / 'dist/release' / f'{UUID}-{VERSION}.zip')
        self.assertEqual({name.split('/')[0] for name in self.names(path)}, {FOLDER})

    def test_only_the_applet_its_translations_and_the_installer_are_included(self):
        (self.root / 'notes.txt').write_text('private')
        (self.root / 'dist/spices').mkdir(); (self.root / 'dist/spices/page.txt').write_text('page')
        (self.root / 'dist' / UUID / '__pycache__').mkdir()
        (self.root / 'dist' / UUID / '__pycache__/helper.pyc').write_bytes(b'')
        names = {name[len(FOLDER) + 1:] for name in self.names(archive(self.root))}
        self.assertEqual(names, {'LICENSE', 'install.sh', 'uninstall.sh', 'rollback.sh', 'diagnose.sh', 'tools/manage.py'}
                         | {f'dist/{UUID}/{name}' for name in ('metadata.json', 'applet.js', 'settings-schema.json', 'stylesheet.css')}
                         | {f'dist/locale/{language}/LC_MESSAGES/{UUID}.mo' for language in LANGUAGES})

    def test_the_same_files_always_give_the_same_archive(self):
        first = archive(self.root).read_bytes()
        os.utime(self.root / 'LICENSE', (1_000_000_000, 1_000_000_000))
        self.assertEqual(archive(self.root).read_bytes(), first)

    def test_without_a_complete_build_it_says_so(self):
        (self.root / 'dist/locale/es/LC_MESSAGES' / (UUID + '.mo')).unlink()
        with self.assertRaisesRegex(SystemExit, 'npm run build'):
            archive(self.root)

    def test_the_extracted_archive_installs_without_the_project(self):
        with zipfile.ZipFile(archive(self.root)) as file:
            file.extractall(self.base / 'download')
        home = self.base / 'home'; home.mkdir()
        subprocess.run(['sh', str(self.base / 'download' / FOLDER / 'install.sh')], check=True, capture_output=True,
                       env={'HOME': str(home), 'PATH': os.environ['PATH']})
        self.assertEqual((home / '.local/share/cinnamon/applets' / UUID / 'applet.js').read_text(), 'applet.js')
        self.assertTrue((home / '.local/share/locale/pt_BR/LC_MESSAGES' / (UUID + '.mo')).is_file())


if __name__ == '__main__':
    unittest.main()
