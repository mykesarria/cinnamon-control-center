# Testing

## Automated tests

```sh
npm run check
```

Runs the type check, the build and all tests. The Node tests (`tests/network`, `audio`, `power`, `interface`
and `system`) load the built applet in the simulated environment of `tests/harness.cjs`; the Python tests
(`tests/python`) cover the preference editors, the helpers, the installer and the package. They imitate part of
GI and St, so they prove neither real rendering nor real hardware.

One file at a time, after `npm run build`:

```sh
node --test tests/audio/media-audit.test.cjs
```

## Simulated services

```sh
tests/simulation/run.sh
tests/simulation/run.sh suspend
```

Runs the applet's services with the real system libraries against simulated NetworkManager, BlueZ, UPower,
`ddcutil` and PipeWire, on a private bus. It touches no real network, sound or screen. Without arguments, all
scenarios run in parallel in about 30 seconds; with a name, one scenario prints each step. It needs Cinnamon,
PipeWire, WirePlumber and python3-gi installed.

## Live checks

In a Cinnamon session with the applet in the panel. They compare what the applet shows with what the system
reports and change nothing.

```sh
python3 tests/native/connectivity.py
python3 tests/native/media_audio.py
python3 tests/native/video_power.py
python3 tests/native/system_services.py
```

## Manual round before a release

On each supported Cinnamon version, X11 and Wayland, after a new login. Note the initial state and restore it.

1. The applet loads, and the Log tab of `lg` has no error from it.
2. The popup opens at the right place with the panel on each edge, on each monitor and at 200% scale; on a
   1366×768 screen everything can be reached.
3. Light, dark and high-contrast themes, and a change of theme with the popup open.
4. Keyboard only: open, Tab, arrows, Enter, Escape; focus is always visible and returns to where it was.
5. Wi-Fi: turn off and on, connect to a saved, a new, a hidden and a wrong-password network.
6. Ethernet, VPN, virtual networks (a saved bridge off and on, with its port) and airplane mode, including a new
   login with airplane mode on.
7. Bluetooth: turn off and on, connect and disconnect a paired device.
8. Volume, mute and change of device, with headphones plugged in and out; the microphone stays muted after a login.
9. Brightness of the screen, keyboard and external monitors; projection modes.
10. Media: two players, seeking, a long title, no cover.
11. Notifications: arrival, actions, clearing, and Do not disturb.
12. A USB drive: mount and eject while a file is being copied.
13. Lock (also with another locker and with an away message), log out and shut down, up to the system dialog.
14. Suspend and resume with the popup open and closed.
15. Preferences: every option, two copies of the applet, removing one of them.
