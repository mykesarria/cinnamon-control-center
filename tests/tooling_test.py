"""Standard-library tests: real filesystem operations, no desktop writes."""
import gettext
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from i18n import read_po, compile_mo, extract, template, validate
from manage import Manager, UUID, refuse_loaded_applet


class DistributionTests(unittest.TestCase):
    def test_distribution_excludes_generated_python_bytecode(self):
        files = list((ROOT / 'dist' / UUID).rglob('*'))
        self.assertTrue(any(path.name == 'order-settings.py' for path in files))
        self.assertFalse(any(path.suffix == '.pyc' or path.name == '__pycache__' for path in files))

    def test_symbolic_configure_icon_is_included_in_distribution(self):
        relative = 'glyphs/cinnamon-control-center-configure-symbolic.svg'
        source = ROOT / 'package' / relative
        installed = ROOT / 'dist' / UUID / relative
        self.assertEqual(source.read_bytes(), installed.read_bytes())
        svg = ET.fromstring(installed.read_bytes())
        self.assertEqual(svg.tag, '{http://www.w3.org/2000/svg}svg')
        self.assertEqual(svg.attrib['viewBox'], '0 0 16 16')
        self.assertIn(relative, json.loads((ROOT / 'build/file-hashes.json').read_text()))

    def test_package_follows_the_cinnamon_spices_layout(self):
        package = ROOT / 'dist' / UUID
        # Cinnamon compiles po/ into ~/.local/share/locale on installation and rejects compiled catalogs.
        self.assertEqual([p.name for p in package.rglob('*.mo')], [])
        self.assertEqual({p.name for p in (package / 'po').iterdir()},
                         {UUID + '.pot', 'en.po', 'es.po', 'pt.po', 'pt_BR.po'})
        metadata = json.loads((package / 'metadata.json').read_text())
        self.assertEqual({'icon', 'dangerous', 'last-edited', 'max-instances'} & set(metadata), {'max-instances'})
        data = (package / 'icon.png').read_bytes()
        self.assertEqual(data[:8], b'\x89PNG\r\n\x1a\n')
        width, height = int.from_bytes(data[16:20], 'big'), int.from_bytes(data[20:24], 'big')
        self.assertEqual(width, height)

    def test_every_reader_of_translations_uses_the_folder_cinnamon_fills(self):
        package = ROOT / 'dist' / UUID
        self.assertIn("GLib.get_home_dir() + '/.local/share/locale'", (package / 'applet.js').read_text())
        for name in ('order-settings.py', 'custom-settings.py'):
            self.assertIn("Path.home() / '.local/share/locale'", (package / name).read_text(), name)


class CatalogTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which('msgfmt'), 'gettext is not installed')
    def test_msgfmt_accepts_every_catalog_without_warnings(self):
        # The Cinnamon Spices validator rejects a catalog on any msgfmt message.
        for path in sorted((ROOT / 'dist' / UUID / 'po').iterdir()):
            with self.subTest(catalog=path.name):
                result = subprocess.run(['msgfmt', '-c', str(path), '-o', os.devnull], capture_output=True, text=True)
                self.assertEqual((result.returncode, result.stderr), (0, ''))

    def test_template_lists_exactly_the_current_messages(self):
        self.assertEqual((ROOT / 'po/control-center.pot').read_text(), template(ROOT))

    def test_messages_in_double_quotes_are_extracted(self):
        self.assertIn("Shell syntax is not supported. Use sh -c '…' for that.", extract(ROOT))

    def test_the_development_warning_is_gone_from_preferences_and_catalogs(self):
        for path in [ROOT / 'package/settings-schema.json', *(ROOT / 'po').iterdir()]:
            self.assertNotIn('Development alpha', path.read_text(), path.name)
    def test_preferences_layout_is_translatable_and_covers_every_control_once(self):
        schema = json.loads((ROOT / 'package/settings-schema.json').read_text())
        layout = schema['preferences-layout']
        messages = extract(ROOT)
        keys = []
        for page in layout['pages']:
            self.assertIn(layout[page]['title'], messages)
            for section in layout[page]['sections']:
                self.assertIn(layout[section]['title'], messages)
                keys.extend(layout[section]['keys'])
        self.assertEqual(len(keys), len(set(keys)))
        for key in keys:
            self.assertIn(key, schema)
        shortcuts = schema['shortcut-order']['default']
        covered = set(keys) | {'shortcut-order', 'custom-shortcuts'} | {'show-' + row['id'] for row in shortcuts}
        self.assertEqual(covered, set(schema) - {'preferences-layout'})

    def test_all_translations_are_complete_and_loadable(self):
        for lang in ('en', 'pt_BR', 'es'):
            with self.subTest(language=lang):
                catalog = read_po(ROOT / 'po' / (lang + '.po'))
                validate(ROOT, catalog)
                translated = gettext.GNUTranslations(io.BytesIO(compile_mo(catalog)))
                self.assertTrue(translated.gettext('Quick controls'))
                self.assertEqual(translated.info()['language'], lang)
                for singular, plural in extract(ROOT).items():
                    if plural:
                        self.assertNotIn('%d', translated.ngettext(singular, plural, 2) % 2)

    def test_portuguese_and_spanish_utf8(self):
        for lang, expected in [('pt_BR', 'Controles r\u00e1pidos'), ('es', 'Controles r\u00e1pidos')]:
            tr = gettext.GNUTranslations(io.BytesIO(compile_mo(read_po(ROOT / 'po' / (lang + '.po')))))
            self.assertEqual(tr.gettext('Quick controls'), expected)

    def test_compilation_is_deterministic(self):
        data = read_po(ROOT / 'po/pt_BR.po')
        self.assertEqual(compile_mo(data), compile_mo(dict(reversed(list(data.items())))))

    def test_context_multiline_plural_and_fuzzy_entries(self):
        content = '''msgid ""
msgstr "Content-Type: text/plain; charset=UTF-8\\nPlural-Forms: nplurals=2; plural=(n != 1);\\n"

msgctxt "noun"
msgid "Open"
msgstr "State"

msgid "long "
"text"
msgstr "two "
"parts"

msgid "%d device"
msgid_plural "%d devices"
msgstr[0] "%d one"
msgstr[1] "%d many"

#, fuzzy
msgid "Ignore"
msgstr "Ignored"
'''
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'test.po'; path.write_text(content)
            catalog = read_po(path)
        tr = gettext.GNUTranslations(io.BytesIO(compile_mo(catalog)))
        self.assertEqual(tr.pgettext('noun', 'Open'), 'State')
        self.assertEqual(tr.gettext('long text'), 'two parts')
        self.assertEqual(tr.ngettext('%d device', '%d devices', 2), '%d many')
        self.assertEqual(tr.gettext('Ignore'), 'Ignore')

    def test_placeholder_mismatch_fails(self):
        catalog = read_po(ROOT / 'po/en.po')
        singular, plural = next((s, p) for s, p in extract(ROOT).items() if '%d' in s)
        catalog[singular + ('\x00' + plural if plural else '')] = 'broken'
        with self.assertRaises(ValueError):
            validate(ROOT, catalog)


class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.home = Path(self.temp.name) / 'home'; self.home.mkdir()
        self.env = patch.dict(os.environ, {
            'XDG_DATA_HOME': str(self.home / 'data'),
            'XDG_CONFIG_HOME': str(self.home / 'config'),
            'XDG_STATE_HOME': str(self.home / 'state'),
        })
        self.env.start()
        self.manager = Manager(self.home)
        self.source = ROOT / 'dist' / UUID
        self.other = self.home / 'data/cinnamon/applets/other@example/applet.js'
        self.other.parent.mkdir(parents=True); self.other.write_text('other applet')

    def tearDown(self):
        self.env.stop(); self.temp.cleanup()

    def preferences(self):
        config = self.manager.paths['preferences'] / '42.json'
        config.parent.mkdir(parents=True, exist_ok=True); config.write_text('{"custom": true}')
        return config

    def test_loaded_session_refusal_preserves_config_and_requests_session_exit(self):
        from types import SimpleNamespace
        config = self.preferences()
        with patch.dict(os.environ, {'DBUS_SESSION_BUS_ADDRESS': 'test-session'}), \
                patch('manage.shutil.which', return_value='/test/gsettings'), \
                patch('manage.subprocess.run', return_value=SimpleNamespace(returncode=0, stdout=UUID)):
            with self.assertRaisesRegex(ValueError, 'Close the Cinnamon session'):
                refuse_loaded_applet()
        self.assertEqual(config.read_text(), '{"custom": true}')

    def test_fresh_install_and_restore_absence(self):
        config = self.preferences()
        backup = self.manager.install(self.source)
        self.assertEqual((self.manager.paths['applet'] / 'metadata.json').read_bytes(), (self.source / 'metadata.json').read_bytes())
        self.assertEqual(config.read_text(), '{"custom": true}')
        for lang in ('en', 'pt', 'pt_BR', 'es'):
            self.assertTrue(self.manager.paths['locale-' + lang].is_file())
        self.manager.restore(backup)
        self.assertFalse(self.manager.paths['applet'].exists())
        self.assertEqual(config.read_text(), '{"custom": true}')
        self.assertEqual(self.other.read_text(), 'other applet')

    def test_upgrade_restore_original_bytes_and_preferences(self):
        self.manager.install(self.source)
        original = self.manager.paths['applet'] / 'applet.js'
        original.write_text('previous version\n')
        config = self.preferences()
        backup = self.manager.install(self.source)
        self.assertNotEqual(original.read_text(), 'previous version\n')
        config.write_text('changed after install')
        self.manager.restore(backup)
        self.assertEqual(original.read_text(), 'previous version\n')
        self.assertEqual(config.read_text(), '{"custom": true}')
        self.assertEqual(self.other.read_text(), 'other applet')

    def test_uninstall_preserves_preferences_and_is_restorable(self):
        self.manager.install(self.source); config = self.preferences()
        backup = self.manager.uninstall()
        self.assertFalse(self.manager.paths['applet'].exists())
        self.assertTrue(config.exists())
        self.manager.restore(backup)
        self.assertTrue((self.manager.paths['applet'] / 'applet.js').is_file())
        self.assertEqual(config.read_text(), '{"custom": true}')

    def test_corrupted_backup_is_rejected_before_any_change(self):
        self.manager.install(self.source)
        backup = self.manager.snapshot('test')
        (backup / 'payload/applet/applet.js').write_text('tampered')
        before = self.manager.fingerprints(self.manager.paths['applet'])
        with self.assertRaises(ValueError):
            self.manager.restore(backup)
        self.assertEqual(self.manager.fingerprints(self.manager.paths['applet']), before)

    def test_partial_install_failure_restores_all_prior_state(self):
        self.manager.install(self.source)
        original = self.manager.paths['applet'] / 'applet.js'; original.write_text('older applet')
        before = {key: self.manager.fingerprints(value) if value.is_dir() else value.read_bytes() if value.exists() else None
                  for key, value in self.manager.paths.items()}
        replace = self.manager.replace_target
        count = 0
        def fail_once(source, target):
            nonlocal count
            count += 1
            if count == 2:
                raise OSError('simulated disk error')
            return replace(source, target)
        with patch.object(self.manager, 'replace_target', side_effect=fail_once):
            with self.assertRaises(OSError):
                self.manager.install(self.source)
        after = {key: self.manager.fingerprints(value) if value.is_dir() else value.read_bytes() if value.exists() else None
                 for key, value in self.manager.paths.items()}
        self.assertEqual(before, after)
        self.assertEqual(self.other.read_text(), 'other applet')

    def test_symbolic_link_and_unmanaged_target_rejected(self):
        self.manager.paths['applet'].parent.mkdir(parents=True, exist_ok=True)
        self.manager.paths['applet'].symlink_to(self.other.parent, target_is_directory=True)
        with self.assertRaises(ValueError):
            self.manager.install(self.source)
        with self.assertRaises(ValueError):
            self.manager.delete_target(self.other)
        self.assertEqual(self.other.read_text(), 'other applet')

    def test_latest_backup_uses_creation_time_not_random_suffix(self):
        from types import SimpleNamespace
        with patch('manage.uuidlib.uuid4', return_value=SimpleNamespace(hex='ffffffff')):
            first = self.manager.snapshot('first')
        with patch('manage.uuidlib.uuid4', return_value=SimpleNamespace(hex='00000000')):
            second = self.manager.snapshot('second')
        os.utime(first / 'manifest.json', ns=(1000000000, 1000000000))
        os.utime(second / 'manifest.json', ns=(2000000000, 2000000000))
        self.assertEqual(self.manager.latest(), second)

    def test_invalid_uuid_rejected_without_backup_or_changes(self):
        source = self.home / 'invalid'; source.mkdir()
        (source / 'metadata.json').write_text(json.dumps({'uuid': 'someone-else'}))
        with self.assertRaises(ValueError):
            self.manager.install(source)
        self.assertFalse(self.manager.backups.exists())
        self.assertEqual(self.other.read_text(), 'other applet')

    def test_backups_are_private(self):
        backup = self.manager.snapshot('permissions')
        self.assertEqual(backup.stat().st_mode & 0o777, 0o700)
        self.assertEqual((backup / 'payload').stat().st_mode & 0o777, 0o700)

    def test_cli_refuses_root(self):
        if os.geteuid() != 0:
            self.skipTest('Only relevant when runner is root')
        result = subprocess.run([sys.executable, str(ROOT / 'tools/manage.py'), 'install'], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('WITHOUT sudo', result.stderr)


if __name__ == '__main__':
    unittest.main()
