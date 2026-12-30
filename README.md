# Control Center

One panel applet for the quick settings of the Cinnamon desktop: network, Bluetooth, sound,
brightness, power, media, notifications and session, in a single popup that follows your theme.

![Control Center in light and dark themes, with its Wi-Fi, notifications, Bluetooth, power mode and sound pages](spices/screenshot.png)

Version 1.0.0, after 120 alpha versions, daily use and tests on three computers with Cinnamon 6.6 and 6.8.
See [how it was developed and tested](docs/DEVELOPMENT.md).

## Features

- **Panel:** the indicators that matter now in one clickable area, or a single icon.
- **Tiles:** Ethernet, Wi-Fi, VPN, virtual networks, Bluetooth, airplane mode, power mode, night light,
  do not disturb, microphone, keyboard backlight and monitors. Choose which ones appear, their order
  and how many fit on a page.
- **Your own buttons:** open an installed application or run a command.
- **Sound:** volume, microphone and choice of device.
- **Brightness:** the built-in screen and, through DDC/CI, external monitors.
- **Media:** cover, timeline and buttons for any MPRIS player (music apps, browsers, video players).
- **Notifications:** history of the session, with each notification's actions.
- **Devices:** safe removal of USB drives, the print queue, batteries and their charge limit.
- **Session:** lock, system settings, log out and shut down.

![The same popup with four Cinnamon themes](docs/images/themes.png)

The colors come from your Cinnamon theme. The pictures use sample data.

A control appears only when its hardware or service exists. The interface is in English,
Brazilian Portuguese and Spanish.

## Requirements

Cinnamon 6.6 or 6.8. Older versions refuse to load the applet.

| System | Cinnamon | Tested |
| --- | --- | --- |
| LMDE 7 / Debian 13 | 6.6.9, X11 | Daily use on a laptop |
| Linux Mint 22.3 | 6.6.9, X11 | On a desktop PC without battery, Bluetooth, microphone or DDC/CI monitor |
| Linux Mint 27 | 6.8.7, X11 and Wayland | On an all-in-one without battery, Bluetooth or DDC/CI monitor, and in X11 on the same desktop PC |

Everything below is optional. Without it, only the related control is missing or reduced.

| Package | Used for |
| --- | --- |
| `blueman` | Pairing Bluetooth devices |
| `ddcutil` | Brightness of external monitors; your user needs access to the I2C devices |
| `power-profiles-daemon` | Power mode |
| `python3-cups` or `cups-client` | Print queue |
| `nm-connection-editor` or `network-manager-gnome` | Editing and deleting virtual networks |
| `system-config-printer` | Managing printers and print jobs |

## Install

Control Center is [in review for Cinnamon Spices](https://github.com/linuxmint/cinnamon-spices-applets/pull/9599).
Until it is there, install it from the [latest release](https://github.com/mykesarria/cinnamon-control-center/releases/latest):

1. Download `control-center@mykesarria-1.0.0.zip` and open a terminal in the folder where it was saved.
2. Run these commands as your own user, **without `sudo`**:

   ```sh
   unzip control-center@mykesarria-1.0.0.zip
   sh control-center-1.0.0/install.sh
   ```

It needs only Python 3.10+, which these systems already have. To build it from the source instead, with Node.js 18+ and npm:

```sh
npm ci
npm run build
./install.sh
```

Then open **System Settings → Applets**, find **Control Center** and add it to the panel.
The installer changes no other applet and installs no packages.

These commands are in the extracted folder and in the source:

| Command | Effect |
| --- | --- |
| `./install.sh` | Install or update, keeping your preferences |
| `./uninstall.sh` | Remove the files, keeping your preferences |
| `./rollback.sh` | Restore the latest backup, or a chosen one with `--backup ID` |
| `python3 tools/manage.py backups` | List the backups |
| `./diagnose.sh` | Print versions and available services, without network names, addresses or passwords |

Every change is preceded by a backup in `~/.local/state/control-center/backups/`. While the applet
is running, the installer refuses to replace its files: log out and run it from a text console.
Do not remove the applet from the panel to update it, because Cinnamon then deletes its preferences.

## Preferences

Right-click the applet and choose **Configure**, or use the button at the top right of the popup.
There you set the panel style, the keyboard shortcut (none by default), scrolling on the panel to
change the volume (off by default), the accent color, the tiles, your own buttons and the popup size.
Each copy of the applet has its own preferences.

## Good to know

- **Airplane mode** turns off Wi-Fi and Bluetooth and keeps cable connections. Leaving it turns back
  on only what was on. It does not control mobile broadband.
- **Do not disturb:** Cinnamon discards the notifications that arrive meanwhile. The applet keeps a
  copy only for applications that still have one in the history; the others are lost, urgent ones included.
- **Notification history** lasts until you log out and is never written to disk.
- **Virtual networks** saved in NetworkManager can be connected and disconnected, and a bridge comes back
  with its automatic ports. Those created by other programs, such as libvirt or Docker, are only listed.
- **New VPNs and company Wi-Fi (802.1X)** open the system settings.
- **Charge limit** appears only when UPower says the laptop supports it.
- **Not tested with real equipment yet:** WPA3, hidden networks, networks with a sign-in page and VPNs with their own plugins.
- **Privacy:** no telemetry. Wi-Fi passwords stay with Cinnamon's network agent. The applet itself loads
  only one thing from the web: the cover, when a player gives an internet address for it.

If something fails, press `Alt+F2`, type `lg` and look for `Control Center` in the Log tab.

## Development

```sh
npm ci
npm run check
```

`check` runs the type check, the build and the tests; `npm run typecheck`, `npm run build` and `npm test`
run them one by one. Never edit `build/` or `dist/`, which are generated.

| Folder | Content |
| --- | --- |
| `src/` | TypeScript: `applet.ts` (entry), `core/`, `services/` (one per area) and `ui/` |
| `types/` | Minimal declarations of the Cinnamon and GI APIs |
| `package/` | Metadata, preferences, stylesheet, icons and Python helpers |
| `po/` | Translations |
| `tests/` | Automated tests, simulated services and read-only live checks |
| `tools/` | Build, translations, installer and Cinnamon Spices package |
| `spices/` | Files of the Cinnamon Spices page |
| `docs/` | [Architecture, development, testing and changelog](docs/README.md) |

### Cinnamon Spices package

```sh
npm run spices -- --validator PATH/validate-spice
```

This assembles the folder for the pull request in `dist/spices/` and runs the official validator, which
comes from `linuxmint/cinnamon-spices-applets`. It sends nothing. `spices/` must have `screenshot.png` and
`info.json`, which names the author: `{"author": "github-username"}`.

### Release archive

```sh
npm run release
```

This makes the archive of a GitHub release in `dist/release/`: the built applet, its translations and the installer.

## Contact

Open an [issue](https://github.com/mykesarria/cinnamon-control-center/issues) or write to <mykesarria@gmail.com>. Bug reports, corrections and tips are welcome.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
