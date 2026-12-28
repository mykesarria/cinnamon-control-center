"""Exercise the native preferences widget with a temporary settings file."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
CINNAMON_BIN = Path('/usr/share/cinnamon/cinnamon-settings/bin')


class ShortcutOrderTests(unittest.TestCase):
    @unittest.skipUnless(CINNAMON_BIN.is_dir(), 'Cinnamon preferences are not installed')
    def test_native_reorder_persists_and_reset_only_restores_order(self):
        try:
            import gi
            gi.require_version('Gtk', '3.0')
            from gi.repository import Gtk
        except (ImportError, ValueError):
            self.skipTest('GTK 3 bindings are not available')
        if not Gtk.init_check()[0]:
            self.skipTest('A graphical display is required for the native widget')
        sys.path.insert(0, str(CINNAMON_BIN))
        sys.path.insert(0, str(CINNAMON_BIN.parent))
        from JsonSettingsWidgets import JSONSettingsHandler
        spec = importlib.util.spec_from_file_location('order_settings', ROOT / 'package/order-settings.py')
        module = importlib.util.module_from_spec(spec)
        with patch.dict(os.environ, {'LANGUAGE': 'C'}):  # independent of the catalogs installed here
            spec.loader.exec_module(module)
        schema = json.loads((ROOT / 'package/settings-schema.json').read_text())
        defaults = schema['shortcut-order']['default']
        data = {key: {**value, 'value': value['default']} for key, value in schema.items() if 'default' in value}
        data['show-wifi']['value'] = False
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'settings.json'
            path.write_text(json.dumps(data))
            settings = JSONSettingsHandler(str(path))
            widget = module.ShortcutOrder(schema['shortcut-order-editor'], 'shortcut-order-editor', settings)
            try:
                self.assertEqual([row.shortcut_id for row in widget.listbox.get_children()],
                                 [row['id'] for row in defaults])
                self.assertFalse(widget.rows['network']['up'].get_sensitive())
                self.assertFalse(widget.rows[defaults[-1]['id']]['down'].get_sensitive())
                self.assertFalse(widget.reset.get_sensitive())
                widget.rows['wifi']['up'].emit('clicked')
                expected = [defaults[1], defaults[0], *defaults[2:]]
                self.assertEqual(settings.get_value('shortcut-order'), expected)
                self.assertEqual(json.loads(path.read_text())['shortcut-order']['value'], expected)
                self.assertEqual(widget.listbox.get_row_at_index(0).shortcut_id, 'wifi')
                self.assertEqual(widget.rows['wifi']['position'].get_text(), '1')
                self.assertFalse(widget.rows['wifi']['up'].get_sensitive())
                self.assertEqual(widget.rows['wifi']['up'].get_accessible().get_name(), 'Move Wi-Fi up')
                widget.rows['wifi']['down'].emit('clicked')
                self.assertEqual(settings.get_value('shortcut-order'), defaults)
                widget.rows['wifi']['up'].emit('clicked')
                widget.reset.emit('clicked')
                self.assertEqual(settings.get_value('shortcut-order'), defaults)
                self.assertFalse(json.loads(path.read_text())['show-wifi']['value'])
                widget.rows['wifi']['visible'].set_active(True)
                self.assertTrue(settings.get_value('show-wifi'))
                settings.set_value('show-wifi', False)
                self.assertFalse(widget.rows['wifi']['visible'].get_active())
                self.assertEqual(settings.get_value('shortcut-order'), defaults)
                for invalid in [None, 'wifi', [{'id': 'vpn'}, {'id': 'vpn'}, {'id': []}, None, {'id': 'unknown'}]]:
                    settings.set_value('shortcut-order', invalid)
                    self.assertEqual(len(widget.order), len(defaults))
                    self.assertEqual(set(widget.order), {row['id'] for row in defaults})
                widget.reset.emit('clicked')
                self.assertEqual(settings.get_value('shortcut-order'), defaults)
            finally:
                widget.destroy()
                settings.pause_monitor()
                settings.file_monitor.cancel()
