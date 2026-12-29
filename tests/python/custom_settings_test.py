"""Native custom-button editor checks; only temporary preferences are modified."""
import faulthandler
import importlib.util
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
TIME_LIMIT = float(os.environ.get('CC_EDITOR_TEST_LIMIT', 60))


def setUpModule():
    # These tests wait for real dialogs. One that never answers must fail and show where, not block the run.
    faulthandler.dump_traceback_later(TIME_LIMIT, exit=True)


def tearDownModule():
    faulthandler.cancel_dump_traceback_later()


def load_editor(test, language='C', home=None):
    native = Path('/usr/share/cinnamon/cinnamon-settings')
    if not native.exists():
        test.skipTest('Cinnamon is not installed')
    try:
        import gi
        gi.require_version('Gtk', '3.0')
        gi.require_version('XApp', '1.0')
    except (ImportError, ValueError):
        test.skipTest('GTK/XApp bindings are unavailable')
    sys.path.insert(0, str(native))
    sys.path.insert(0, str(native / 'bin'))
    spec = importlib.util.spec_from_file_location('custom_settings', ROOT / 'package/custom-settings.py')
    module = importlib.util.module_from_spec(spec)
    # Labels must not depend on the catalogs installed by the person running the tests.
    with patch.dict(os.environ, {'LANGUAGE': language, **({'HOME': str(home)} if home else {})}):
        spec.loader.exec_module(module)
    return module


class TranslationTests(unittest.TestCase):
    def test_editor_reads_the_catalogs_cinnamon_installs_for_the_user(self):
        with tempfile.TemporaryDirectory() as home:
            shutil.copytree(ROOT / 'dist/locale', Path(home) / '.local/share/locale')
            self.assertEqual(load_editor(self, 'es', home)._('Quick controls'), 'Controles rápidos')
        self.assertEqual(load_editor(self)._('Quick controls'), 'Quick controls')


class CommandCheckTests(unittest.TestCase):
    """The editor refuses what the applet would refuse, without running anything."""
    def setUp(self):
        self.module = load_editor(self)
        self.check = self.module.check_command

    def test_shell_syntax_and_terminal_tools_are_refused(self):
        for command in ['notify-send hi && rm x', 'a || b', 'ls | grep x', 'a ; b', 'a; b', 'echo hi > out',
                        'cat < in', 'sleep 1 &', 'echo $(id)', 'echo `id`', 'echo $HOME', 'echo ${HOME}', 'a 2>&1']:
            self.assertEqual(self.check(command), (None, "Shell syntax is not supported. Use sh -c '…' for that."), command)
        for command in ['sudo apt update', 'su -c x', 'doas x', '/usr/bin/sudo x']:
            self.assertEqual(self.check(command), (None, 'sudo needs a terminal. Use pkexec to ask for a password.'), command)
        self.assertEqual(self.check("sh -c 'a && b'")[1], None)
        self.assertEqual(self.check('true https://example.org/a?b=1&c=2')[1], None)

    def test_relative_missing_and_unreadable_commands(self):
        for command in ['bin/tool', './tool', '../tool', '~other/tool']:
            self.assertEqual(self.check(command), (None, 'Use a program name, a full path or a path starting with ~/.'), command)
        self.assertEqual(self.check('surely-not-installed-cc-test'), (None, 'Program not found.'))
        self.assertEqual(self.check('/nonexistent/cc-test'), (None, 'Program not found.'))
        self.assertEqual(self.check('app "unbalanced'), (None, 'The command could not be read.'))
        self.assertEqual(self.check('   '), (None, 'Enter a command.'))

    def test_full_paths_must_be_private_executables_and_home_expands(self):
        with tempfile.TemporaryDirectory() as home:
            os.chmod(home, 0o700)
            script = Path(home) / 'tool.sh'
            script.write_text('#!/bin/sh\n')
            script.chmod(0o644)
            self.assertEqual(self.check('~/tool.sh', home), (None, 'The file is not an executable program.'))
            script.chmod(0o755)
            argv, problem = self.check('~/tool.sh ~/notes ~ a~b', home)
            self.assertIsNone(problem)
            self.assertEqual(argv, [str(script), home + '/notes', home, 'a~b'])
            script.chmod(0o777)
            self.assertEqual(self.check(str(script), home), (None, 'The file can be changed by other users.'))
            script.chmod(0o755)
            os.chmod(home, 0o777)
            self.assertEqual(self.check(str(script), home), (None, 'The file can be changed by other users.'))
            os.chmod(home, 0o1777)
            self.assertIsNone(self.check(str(script), home)[1], 'sticky folders protect the file')
            os.chmod(home, 0o700)
        self.assertEqual(self.check('/usr'), (None, 'The file is not an executable program.'))

    def test_symlink_targets_and_their_folders_are_checked(self):
        with tempfile.TemporaryDirectory() as home, tempfile.TemporaryDirectory() as shared:
            os.chmod(home, 0o700)
            target = Path(shared) / 'tool'
            target.write_text('#!/bin/sh\n'); target.chmod(0o755)
            link = Path(home) / 'tool'
            link.symlink_to(target)
            os.chmod(shared, 0o777)
            self.assertEqual(self.check('~/tool', home), (None, 'The file can be changed by other users.'))
            os.chmod(shared, 0o755)
            self.assertIsNone(self.check('~/tool', home)[1])
            loop = Path(home) / 'loop'
            loop.symlink_to(loop)
            self.assertEqual(self.check('~/loop', home), (None, 'Program not found.'))

    def test_desktop_ids_are_ids_not_paths(self):
        ok = self.module.is_desktop_id
        self.assertTrue(ok('firefox.desktop'))
        self.assertTrue(ok('org.mozilla.firefox.desktop'))
        for value in ['../evil.desktop', '/usr/share/applications/firefox.desktop', 'firefox', 'a/b.desktop', '.desktop', 'x.desktop\n', None]:
            self.assertFalse(ok(value), value)


class CustomSettingsTests(unittest.TestCase):
    def test_native_editor_add_edit_visibility_order_and_removal(self):
        module = load_editor(self)
        from gi.repository import Gtk, GLib
        if not Gtk.init_check()[0]:
            self.skipTest('A graphical display is required')
        from JsonSettingsWidgets import JSONSettingsHandler

        def children(widget):
            yield widget
            if isinstance(widget, Gtk.Container):
                for child in widget.get_children():
                    yield from children(child)

        def fill_dialog(name, command):
            def respond():
                dialog = next(w for w in Gtk.Window.list_toplevels() if isinstance(w, Gtk.Dialog))
                for widget in children(dialog):
                    if isinstance(widget, Gtk.Entry):
                        field = widget.get_accessible().get_name()
                        if field == 'Name': widget.set_text(name)
                        if field == 'Command': widget.set_text(command)
                dialog.response(Gtk.ResponseType.OK)
                return False
            GLib.idle_add(respond)

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'settings.json'
            path.write_text(json.dumps({'custom-shortcuts': {'type': 'generic', 'default': [], 'value': []}}))
            settings = JSONSettingsHandler(str(path))
            widget = module.CustomShortcuts({}, 'custom-shortcuts-editor', settings)
            window = Gtk.Window(); window.add(widget); window.show_all()
            try:
                fill_dialog('My button', '/usr/bin/true')
                widget.edit()
                first = widget.values()[0]
                self.assertEqual(first['name'], 'My button')
                self.assertEqual(first['command'], '/usr/bin/true')
                fill_dialog('Another button', 'true "two words"')
                widget.edit()
                second = widget.values()[1]
                self.assertNotEqual(first['id'], second['id'])
                widget.controls[first['id']][0].set_active(False)
                self.assertFalse(json.loads(path.read_text())['custom-shortcuts']['value'][0]['enabled'])
                widget.move(1, -1)
                self.assertEqual(widget.values()[0]['id'], second['id'])
                fill_dialog('Renamed', '/usr/bin/false')
                widget.edit(widget.values()[0])
                self.assertEqual(widget.values()[0]['id'], second['id'])
                self.assertEqual(widget.values()[0]['name'], 'Renamed')
                widget.remove(second['id'])
                self.assertEqual(len(widget.values()), 1)
                widget.remove(first['id'])
                self.assertEqual(settings.get_value('custom-shortcuts'), [])
            finally:
                window.destroy()
                settings.pause_monitor()
                settings.file_monitor.cancel()

    def test_editor_refuses_shell_syntax_and_saves_applications_by_id(self):
        module = load_editor(self)
        from gi.repository import Gtk, GLib, Gio
        if not Gtk.init_check()[0]:
            self.skipTest('A graphical display is required')
        from JsonSettingsWidgets import JSONSettingsHandler
        apps = [a for a in Gio.AppInfo.get_all() if isinstance(a, Gio.DesktopAppInfo) and a.should_show()
                and module.is_desktop_id(a.get_id())]
        if not apps:
            self.skipTest('No installed applications')
        chosen = apps[0]

        def children(widget):
            yield widget
            if isinstance(widget, Gtk.Container):
                for child in widget.get_children():
                    yield from children(child)

        seen = {}

        def respond(steps):
            def run():
                dialog = next(w for w in Gtk.Window.list_toplevels() if isinstance(w, Gtk.Dialog) and w.get_visible())
                widgets = {w.get_accessible().get_name(): w for w in children(dialog)
                           if isinstance(w, (Gtk.Entry, Gtk.Button)) or (isinstance(w, Gtk.Label) and w.get_accessible().get_name() == 'Error')}
                for action, field, value in steps:
                    if action == 'text': widgets[field].set_text(value)
                    if action == 'click': widgets[field].clicked()
                    if action == 'ok': dialog.response(Gtk.ResponseType.OK)
                    if action == 'read': seen[field] = widgets[field].get_text()
                    if action == 'cancel': dialog.response(Gtk.ResponseType.CANCEL)
                return False
            GLib.idle_add(run)

        def refused(deadline):
            # The message comes after the dialog handled OK, which a busy machine can delay.
            def poll():
                shown = [w.get_text() for d in Gtk.Window.list_toplevels() if isinstance(d, Gtk.Dialog) and d.get_visible()
                         for w in children(d) if isinstance(w, Gtk.Label) and w.get_accessible().get_name() == 'Error']
                if not any(shown) and time.monotonic() < deadline:
                    return True
                respond([('read', 'Error', None), ('cancel', None, None)])
                return False
            GLib.timeout_add(20, poll)

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'settings.json'
            path.write_text(json.dumps({'custom-shortcuts': {'type': 'generic', 'default': [], 'value': []}}))
            settings = JSONSettingsHandler(str(path))
            widget = module.CustomShortcuts({}, 'custom-shortcuts-editor', settings)
            window = Gtk.Window(); window.add(widget); window.show_all()
            original = module.pick_application
            try:
                respond([('text', 'Name', 'Bad'), ('text', 'Command', 'notify-send hi && rm -rf x'), ('ok', None, None)])
                refused(time.monotonic() + 10)
                widget.edit()
                self.assertEqual(seen['Error'], "Shell syntax is not supported. Use sh -c '…' for that.")
                self.assertEqual(widget.values(), [], 'a refused command is not saved')

                module.pick_application = lambda parent: chosen
                respond([('click', 'Choose application…', None), ('ok', None, None)])
                widget.edit()
                row = widget.values()[0]
                self.assertEqual(row['app'], chosen.get_id())
                self.assertEqual(row['command'], '')
                self.assertEqual(row['name'], chosen.get_display_name())
                self.assertEqual(row['icon'], module.icon_string(chosen.get_icon()))

                respond([('click', 'Use a command instead', None), ('text', 'Command', '/usr/bin/true'), ('ok', None, None)])
                widget.edit(row)
                row = widget.values()[0]
                self.assertEqual((row['app'], row['command']), ('', '/usr/bin/true'))
            finally:
                module.pick_application = original
                window.destroy()
                settings.pause_monitor()
                settings.file_monitor.cancel()


class KeyboardTests(unittest.TestCase):
    """Enter confirms, as in every other dialog, and never picks something that is not visible."""
    def setUp(self):
        self.module = load_editor(self)
        from gi.repository import Gtk, GLib, Gio
        if not Gtk.init_check()[0]:
            self.skipTest('A graphical display is required')
        self.Gtk, self.GLib, self.Gio = Gtk, GLib, Gio

    def children(self, widget):
        yield widget
        if isinstance(widget, self.Gtk.Container):
            for child in widget.get_children():
                yield from self.children(child)

    def in_dialog(self, action):
        """Runs action(dialog) once the modal dialog is open, then cancels it unless action closed it."""
        failures = []

        def run():
            dialog = next(w for w in self.Gtk.Window.list_toplevels() if isinstance(w, self.Gtk.Dialog) and w.get_visible())
            try:
                action(dialog)
            except Exception as error:
                failures.append(error)
            # GTK shows the default button pressed for a moment before it answers.
            fallback = self.GLib.timeout_add(1500, lambda: dialog.response(self.Gtk.ResponseType.CANCEL) and False)
            dialog.connect('response', lambda *_: self.GLib.MainContext.default().find_source_by_id(fallback)
                           and self.GLib.source_remove(fallback))
            return False
        self.GLib.idle_add(run)
        return failures

    def test_enter_in_a_field_saves_the_button(self):
        from JsonSettingsWidgets import JSONSettingsHandler
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'settings.json'
            path.write_text(json.dumps({'custom-shortcuts': {'type': 'generic', 'default': [], 'value': []}}))
            settings = JSONSettingsHandler(str(path))
            widget = self.module.CustomShortcuts({}, 'custom-shortcuts-editor', settings)
            window = self.Gtk.Window()
            window.add(widget)
            window.show_all()

            def fill(dialog):
                fields = {w.get_accessible().get_name(): w for w in self.children(dialog) if isinstance(w, self.Gtk.Entry)}
                fields['Name'].set_text('Test')
                fields['Command'].set_text('/usr/bin/true')
                fields['Command'].activate()
            try:
                failures = self.in_dialog(fill)
                widget.edit()
                self.assertEqual(failures, [])
                self.assertEqual([row['name'] for row in widget.values()], ['Test'])
            finally:
                window.destroy()
                settings.pause_monitor()
                settings.file_monitor.cancel()

    def test_enter_in_the_search_picks_the_first_visible_application(self):
        apps = sorted((a for a in self.Gio.AppInfo.get_all() if isinstance(a, self.Gio.DesktopAppInfo) and a.should_show()
                       and self.module.is_desktop_id(a.get_id())), key=lambda a: a.get_display_name().casefold())
        if len(apps) < 2:
            self.skipTest('Not enough installed applications')
        wanted = apps[-1]
        parent = self.Gtk.Window()
        seen = {}

        def search(dialog):
            widgets = list(self.children(dialog))
            entry = next(w for w in widgets if isinstance(w, self.Gtk.SearchEntry))
            listbox = next(w for w in widgets if isinstance(w, self.Gtk.ListBox))
            select = dialog.get_widget_for_response(self.Gtk.ResponseType.OK)
            seen['nothing chosen'] = select.get_sensitive()
            listbox.select_row(listbox.get_row_at_index(0))
            seen['chosen'] = select.get_sensitive()
            entry.set_text('no such application, surely')
            entry.emit('search-changed')
            seen['choice hidden by the search'] = select.get_sensitive()
            entry.set_text((wanted.get_display_name() + ' ' + wanted.get_id()).casefold())
            entry.emit('search-changed')
            entry.activate()
        failures = self.in_dialog(search)
        chosen = self.module.pick_application(parent)
        parent.destroy()
        self.assertEqual(failures, [])
        self.assertEqual(seen, {'nothing chosen': False, 'chosen': True, 'choice hidden by the search': False})
        self.assertIsNotNone(chosen)
        self.assertEqual(chosen.get_id(), wanted.get_id())
