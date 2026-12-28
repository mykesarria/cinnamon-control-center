"""Every icon the applet names must exist without Papirus: the mark of the current Wi-Fi network or audio device
used a name only Papirus has, so it was blank with the Linux Mint and Adwaita icons."""
import re
import unittest
from pathlib import Path

try:
    import gi
    gi.require_version('Gtk', '3.0')
    from gi.repository import Gtk
except (ImportError, ValueError):
    Gtk = None
ROOT = Path(__file__).resolve().parents[1]
OWN = {path.stem for path in (ROOT / 'package').rglob('*.svg')}


@unittest.skipIf(Gtk is None, 'GTK 3 is not available')
class IconNames(unittest.TestCase):
    def test_every_icon_exists_in_the_common_themes(self):
        source = '\n'.join(path.read_text() for path in (ROOT / 'src').rglob('*.ts'))
        names = set(re.findall(r"'([a-z0-9]+(?:-[a-z0-9]+)+-symbolic)'", source)) - OWN
        self.assertGreater(len(names), 40)
        for theme in ('Adwaita', 'Mint-Y', 'Mint-L', 'Mint-X'):
            if not Path('/usr/share/icons', theme, 'index.theme').exists():
                continue
            icons = Gtk.IconTheme()
            icons.set_custom_theme(theme)
            with self.subTest(theme=theme):
                self.assertEqual(sorted(name for name in names if not icons.has_icon(name)), [])


if __name__ == '__main__':
    unittest.main()
