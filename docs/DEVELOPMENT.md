# Development and testing

How the applet reached version 1.0.0, how it was tested, and what comes next.

## Stages

The earliest dated records are from October 2026. Before the first public version there were 120
numbered alpha versions, each with its notes in the [alpha changelog](history/CHANGELOG-alpha.md) (in Portuguese).

| Alpha | Main work |
| --- | --- |
| 1–10 | First layout, corrected version by version from screenshots of a real session |
| 11–24 | Quick actions, airplane mode, separate Ethernet and Wi-Fi pages, order of the tiles, custom buttons |
| 25–50 | Media cover, panel indicators, battery states, several copies of the applet, position of the popup |
| 51–71 | Connection and Wi-Fi cases, fast clicks, Bluetooth attempts, keyboard backlight, charge limit |
| 72–100 | Monitors and projection, media timeline, microphone level, external brightness, printers |
| 101–107 | Small screens, visual audit, removable drives |
| 108–114 | Notification history and its panel indicator |
| 115–120 | Faster opening, virtual networks, return to the page and focus of origin |
| After 120 | Audits of the interface, services and keyboard use; simulated services; tests on two more computers; removal of old code; package for Cinnamon Spices |

The [audit reports](history/audits/) record the problems found and how they were corrected.

## Testing

The applet is tested at three levels, described in [TESTING.md](TESTING.md):

1. **Automated:** 974 Node tests and 101 Python tests at version 1.0.0.
2. **Simulated services:** the real code of the applet against simulated NetworkManager, BlueZ, UPower and
   `ddcutil`, and PipeWire without hardware, including lost services, late answers and suspend.
3. **Real computers:** the applet in the panel of a normal session, compared with what the system reports.

Last round on real computers, on 29 December 2026, with the exact files sent to Cinnamon Spices on the laptop, on
Linux Mint 22.3 and on the all-in-one in X11. Wayland and the desktop PC with Linux Mint 27 ran the build just before,
which reached the session, the screen brightness, the monitor list and the header icon in another way:

| Computer | System | Session |
| --- | --- | --- |
| Laptop, also in daily use | LMDE 7, Cinnamon 6.6.9 | X11 |
| Desktop PC, AMD graphics | Linux Mint 22.3, Cinnamon 6.6.9 | X11 |
| Same desktop PC | Linux Mint 27, Cinnamon 6.8.7 | X11 |
| All-in-one | Linux Mint 27, Cinnamon 6.8.7 | X11 and Wayland |

On all of them: the 16 pages without cut text, volume, power mode, night light, do not disturb with
notifications, a media player, eight appearance options, the preferences window, and mouse and keyboard use. The
simulated services also ran on each system. Wi-Fi off and on, Bluetooth, airplane mode, keyboard backlight and
external monitor brightness were checked on the laptop, the only one with all that hardware. Each round restored
the state it found.

With earlier builds, the maintainer checked by hand lock and unlock, log out, shut down, suspend, a USB drive, a
Bluetooth device and the return of the applet after a new login.

## Speed and memory

Measured in the same round, on a session that had just started:

| | All-in-one, Cinnamon 6.8.7 | Desktop PC, Cinnamon 6.6.9 |
| --- | --- | --- |
| Opening the popup, until its first picture | 70 ms | 65 to 81 ms |
| The same for Cinnamon's calendar | 69 to 94 ms | 141 to 160 ms |
| Opening a page, until its first picture | 36 ms | 47 to 50 ms |
| Processor use while closed | too small to measure | about 1 to 2.5 points, mostly the NetworkManager client |

The first visit to a page takes longer, up to about 130 ms. The closed applet uses about 20 MB. Fifty openings with a
page each left memory unchanged, and no interface elements were added after the first visits.

Cinnamon 6.6 keeps every style it has computed and searches all of them for each new element, so a session slows down
when styles keep changing, as in a stress test. Normal use stops adding styles after the first visit to each page.
Cinnamon 6.8 corrected that search.

## Known limits

Not tested with real equipment yet: WPA3, hidden networks, signing in to a network that asks for it, and VPNs
with their own plugins. The automated tests cover their logic, not the equipment.

In the simulation, when several sound devices appear together on a busy computer, Cinnamon's sound library (libcvc)
can list them and still answer that there is no default. The applet then marks none until one is chosen.

## Next

- Test the items above as equipment becomes available.
- Correct what users report, with a test for each correction.
- Follow new Cinnamon versions before declaring them supported.
