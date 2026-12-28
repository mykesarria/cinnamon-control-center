#!/bin/sh
# Read-only, no sudo, no network access, no SSIDs, IP addresses or MAC addresses.
set -u
printf '%s\n' 'Control Center - environment report'
for command in cinnamon cjs nmcli pactl; do
    if command -v "$command" >/dev/null 2>&1; then
        "$command" --version 2>&1 | head -n 2
    else
        printf '%s: not found\n' "$command"
    fi
done
printf 'Session: %s\n' "${XDG_SESSION_TYPE:-unknown}"
uname -rm
if [ -r /etc/os-release ]; then
    grep -E '^(PRETTY_NAME|VERSION_ID)=' /etc/os-release
fi
if command -v gsettings >/dev/null 2>&1; then
    printf 'Cinnamon theme: '; gsettings get org.cinnamon.theme name 2>/dev/null || true
    printf 'GTK theme: '; gsettings get org.cinnamon.desktop.interface gtk-theme 2>/dev/null || true
    printf 'Icon theme: '; gsettings get org.cinnamon.desktop.interface icon-theme 2>/dev/null || true
fi
if command -v systemctl >/dev/null 2>&1; then
    for service in NetworkManager bluetooth upower; do
        printf '%s: ' "$service"
        systemctl is-active "$service" 2>/dev/null || true
    done
fi
printf '%s\n' 'No system settings were changed. No personal network identifiers were collected.'
printf '%s\n' 'Optional integrations (availability only; no job names or monitor probes):'
for command in lpstat system-config-printer ddcutil; do
    if command -v "$command" >/dev/null 2>&1; then
        printf '%s: installed\n' "$command"
    else
        printf '%s: unavailable\n' "$command"
    fi
done
