# Control Center

One applet for the quick settings of the Cinnamon desktop: network, Bluetooth, sound, brightness,
power, media, notifications and session, in a single popup that follows your theme.

A control appears only when its hardware or service exists. You choose which tiles appear, their order,
the panel style, the accent color and the size, and you can add buttons for your own applications and commands.

## Optional packages

| Package | Used for |
| --- | --- |
| `blueman` | Pairing Bluetooth devices |
| `ddcutil` | Brightness of external monitors; your user needs access to the I2C devices |
| `power-profiles-daemon` | Power mode |
| `python3-cups` or `cups-client` | Print queue |
| `system-config-printer` | Managing printers and print jobs |

## Good to know

- Airplane mode turns off Wi-Fi and Bluetooth and keeps cable connections. It does not control mobile broadband.
- During Do not disturb, Cinnamon discards new notifications. The applet keeps a copy only for applications that
  still have one in the history; the others are lost, urgent ones included.
- The notification history lasts until you log out and is never written to disk.
- New VPNs and company Wi-Fi (802.1X) open the system settings.
- No telemetry. The applet itself loads only one thing from the web: a media cover, when the player gives an
  internet address for it.

## Tested on

| System | Cinnamon |
| --- | --- |
| LMDE 7 | 6.6.9, X11, in daily use on a laptop |
| Linux Mint 22.3 | 6.6.9, X11 |
| Linux Mint 27 | 6.8.7, X11 and Wayland |

Not tested with real equipment yet: WPA3, hidden networks, networks with a sign-in page and VPNs with their own plugins.

## Problems

Press `Alt+F2`, type `lg` and look for `Control Center` in the Log tab. Include those lines, your Cinnamon version
and your distribution when you report a problem.
