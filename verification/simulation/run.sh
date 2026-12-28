#!/bin/bash
# Runs the applet's real services against simulated system services: run.sh [scenario ...]
# Everything lives on a private bus with private folders. PATH holds only fake commands, GSettings is in
# memory and PipeWire starts without hardware, so nothing here reaches the real network, sound or screen.
D=$(cd "$(dirname "$0")" && pwd); L=/usr/lib/$(uname -m)-linux-gnu; export D L
one() {
  name=$1 seed=${2:-1}; T=$(mktemp -d "${TMPDIR:-/tmp}/cc-sim.XXXXXX"); mkdir -p "$T"/{home,state,rt,bin} "$T/cfg/wireplumber/wireplumber.conf.d"; chmod 700 "$T/rt"
  for c in rfkill nmcli blueman-manager pkexec systemctl nm-connection-editor; do cp "$D/bin/fake-command" "$T/bin/$c"; done
  cp "$D/fake-ddcutil" "$T/bin/ddcutil"; chmod +x "$T"/bin/*; ln -s /usr/bin/dbus-daemon "$T/bin/dbus-daemon"
  echo 'wireplumber.profiles = { main = { hardware.audio = disabled, hardware.bluetooth = disabled, hardware.video-capture = disabled } }' > "$T/cfg/wireplumber/wireplumber.conf.d/90-sim.conf"
  # WirePlumber 0.4 (Mint 22, Debian 12) reads Lua files instead and ignores the profile above.
  mkdir -p "$T"/cfg/wireplumber/{main,bluetooth}.lua.d
  echo 'alsa_monitor.enabled = false; v4l2_monitor.enabled = false; libcamera_monitor.enabled = false' > "$T/cfg/wireplumber/main.lua.d/51-sim.lua"
  echo 'bluez_monitor.enabled = false; bluez_midi_monitor.enabled = false' > "$T/cfg/wireplumber/bluetooth.lua.d/51-sim.lua"
  env -i HOME="$T/home" XDG_CONFIG_HOME="$T/cfg" XDG_STATE_HOME="$T/state" XDG_RUNTIME_DIR="$T/rt" PIPEWIRE_RUNTIME_DIR="$T/rt" PULSE_RUNTIME_PATH="$T/rt/pulse" PULSE_SERVER="unix:$T/rt/pulse/native" PATH="$T/bin" LANG=C.UTF-8 \
    GSETTINGS_BACKEND=memory GIO_USE_VFS=local GIO_USE_VOLUME_MONITOR=unix PYTHONDONTWRITEBYTECODE=1 CC_SIM=1 CC_SIM_DIR="$D" CC_SIM_STATE="$T" CC_BUILD="$D/../../build" SEED="$seed" LIBS="$L/cinnamon:$L/muffin" \
    /usr/bin/dbus-run-session -- /bin/bash -c 'export DBUS_SYSTEM_BUS_ADDRESS="$DBUS_SESSION_BUS_ADDRESS"
      case "$0" in */audio-*) /usr/bin/pipewire 2>/dev/null & a=$!; /bin/sleep .3; /usr/bin/wireplumber 2>/dev/null & b=$!; /usr/bin/pipewire-pulse 2>/dev/null & export SIM_PULSE_PID=$!
        for i in $(/usr/bin/seq 40); do /usr/bin/pactl info >/dev/null 2>&1 && break; /bin/sleep .1; done; /bin/sleep .3
        if /usr/bin/pactl list short cards | /usr/bin/grep -q . || /usr/bin/pactl list short sinks | /usr/bin/grep -qE "alsa_|bluez_"; then echo "PAROU: o som real apareceu na simulação"; kill $a $b $SIM_PULSE_PID; exit 9; fi;; esac
      GI_TYPELIB_PATH="$LIBS" LD_LIBRARY_PATH="$LIBS" /usr/bin/timeout 58 /usr/bin/cjs "$0"; r=$?; [ -n "$a" ] && kill $a $b $SIM_PULSE_PID 2>/dev/null; exit $r' "$D/$name.js" > "$T/out" 2>&1
  r=$?; if [ $r = 0 ] && [ -z "$VERBOSE" ]; then grep TOTAL "$T/out"; else grep -v '^$' "$T/out"; [ $r = 0 ] || echo "FALHOU: $name ($r)"; fi; rm -r "$T"; return $r
}
export -f one
if [ $# -gt 0 ]; then VERBOSE=1; export VERBOSE; for s; do one "$s" "${SEED:-1}" || f=1; done; exit ${f:-0}; fi
{ printf '%s 1\n' suspend network-connect network-power network-scan network-burst bluetooth airplane power audio-devices audio-restart audio-quick-choice audio-webcam network-two-cables monitors; printf 'network-random %s\n' 1 2 3 4; } | xargs -P 5 -L 1 bash -c 'one "$0" "$1"'
