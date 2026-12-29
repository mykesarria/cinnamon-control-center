// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export interface Indicator { id: string; icon: string; text: string; }
    export interface NetworkRow {
        key: string; name: string; detail: string; icon: string;
        active: boolean; enabled: boolean; kind: 'wifi' | 'wired' | 'vpn' | 'virtual';
        connecting?: boolean; baseKey?: string;
        device?: Native; accessPoint?: Native; profile?: Native; activeConnection?: Native;
        strength?: number;
        /** Saved from NM access-point security flags, not inferred from the SSID. */
        secure?: boolean;
        /** A saved NetworkManager profile can connect to this access point (no password prompt). */
        saved?: boolean;
        /** Detail for assistive technologies; the visible detail stays short. */
        accessibleDetail?: string;
    }
    export interface AudioDevice { id: number; name: string; detail: string; active: boolean; }
    export interface BluetoothDevice {
        path: string; name: string; connected: boolean; paired: boolean; blocked: boolean;
        adapter: string; adapterName: string; available: boolean; icon: string; battery: number | null;
        generic: boolean; services: boolean;
    }
    export interface DriveRow { key: string; name: string; mount?: Native; volume?: Native; mounted: boolean; eject: boolean; enabled: boolean;
        /** The device name when it holds several listed volumes: ejecting one removes them all. */
        device?: string; }
    export interface TileState {
        title: string; subtitle: string; icon: string; active: boolean; enabled: boolean;
        actionDescription?: string; checked?: boolean;
        /** Something is in progress (e.g. connecting): the icon pulses. */
        busy?: boolean;
    }
    export type ViewName = 'home' | 'network' | 'wifi' | 'virtual-networks' | 'power-mode' | 'power' | 'keyboard' | 'bluetooth' | 'vpn' | 'output' | 'input' | 'drives' | 'nightlight' | 'notifications' | 'printers' | 'displays';
    export type PanelMode = 'grouped' | 'compact';
    export interface CustomShortcut {
        // app: a desktop file ID ("firefox.desktop") launched as an installed application; '' for a command.
        id: string; name: string; icon: string; command: string; app: string; enabled: boolean;
    }
    export function isDesktopId(value: unknown): value is string {
        // An ID, never a path: Gio resolves it in the XDG application folders.
        return typeof value === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_.+-]{0,250}\.desktop$/.test(value);
    }
    export function customShortcuts(value: unknown): CustomShortcut[] {
        if (!Array.isArray(value)) return [];
        const ids = new Set<string>();
        return value.filter(row => {
            if (!row || typeof row.id !== 'string' || !/^[\w-]{1,80}$/.test(row.id) || ids.has(row.id) ||
                typeof row.name !== 'string' || !cleanLabel(row.name).trim()) return false;
            if (row.app !== undefined && row.app !== '' && !isDesktopId(row.app)) return false;
            const app = isDesktopId(row.app);
            if (!app && (typeof row.command !== 'string' || !row.command.trim())) return false;
            if (typeof row.command === 'string' && (row.command.length > 4096 || row.command.includes('\0'))) return false;
            ids.add(row.id); return true;
        }).map(row => ({ id: row.id, name: cleanLabel(row.name).trim(),
            icon: typeof row.icon === 'string' && row.icon && row.icon.length <= 4096 && !/[\x00-\x1f]/.test(row.icon)
                ? row.icon : 'system-run-symbolic',
            command: isDesktopId(row.app) ? '' : row.command, app: isDesktopId(row.app) ? row.app : '', enabled: row.enabled !== false }));
    }
    export type CustomProblem = 'invalid' | 'shell' | 'terminal' | 'relative' | 'missing' | 'not-executable' | 'unsafe' | 'app-missing' | 'failed';
    // Words a shell would treat as syntax. Commands run without a shell, so these would reach the
    // program as literal arguments; refuse them instead. Words with spaces were quoted on purpose.
    const SHELL_WORD = /^(?:\d*[<>]{1,2}(?:&\d*-?)?|&&|\|\|?|;;?|&)$|;$|\$[({A-Za-z_]|`/;
    const TERMINAL_ONLY = ['sudo', 'sudoedit', 'su', 'doas'];
    export function checkCustomArgv(argv: string[], home: string): { argv: string[] } | { problem: CustomProblem } {
        if (!argv.length || !argv[0]) return { problem: 'invalid' };
        if (argv.some(word => !/\s/.test(word) && SHELL_WORD.test(word))) return { problem: 'shell' };
        const expanded = argv.map(word => word === '~' ? home : word.startsWith('~/') ? home + word.slice(1) : word);
        const program = expanded[0];
        if (TERMINAL_ONLY.includes(program.slice(program.lastIndexOf('/') + 1))) return { problem: 'terminal' };
        if (program.startsWith('~') || (program.includes('/') && !program.startsWith('/'))) return { problem: 'relative' };
        return { argv: expanded };
    }
    export const DEFAULT_SHORTCUT_ORDER = ['network', 'wifi', 'virtual-networks', 'bluetooth', 'vpn', 'airplane', 'power-mode',
        'microphone', 'notifications', 'nightlight', 'keyboard', 'monitors'];
    export function shortcutOrder(value: unknown): string[] {
        const requested = Array.isArray(value) ? value.map(row => row?.id)
            .filter((id): id is string => typeof id === 'string' && DEFAULT_SHORTCUT_ORDER.includes(id)) : [];
        return [...new Set([...requested, ...DEFAULT_SHORTCUT_ORDER])];
    }
    export function volumeIcon(value: number, muted: boolean): string {
        if (muted || value <= 0) return 'audio-volume-muted-symbolic';
        return 'audio-volume-' + (value < 0.34 ? 'low' : value < 0.67 ? 'medium' : 'high') + '-symbolic';
    }
    /** The same bars as Cinnamon's network applet and GNOME Shell, so both show one signal alike. */
    export function wifiIcon(strength: number): string {
        return 'network-wireless-signal-' +
            (strength > 80 ? 'excellent' : strength > 55 ? 'good' : strength > 30 ? 'ok' : strength > 5 ? 'weak' : 'none') + '-symbolic';
    }
    /** UPower's coarse IconName can say full at 75%; use its percentage and state. */
    export function batteryIcon(percentage: number, state: number, chargeLimited = false): string {
        const level = Math.round(clamp(percentage, 0, 100) / 10) * 10;
        // Mint themes have an AC icon but do not yet ship GNOME's plugged-in battery variants.
        if (state === 5 && chargeLimited) return 'ac-adapter-symbolic';
        // The numeric charging icons end at 90; full while charging uses the legacy name.
        if (state === 1) return level === 100 ? 'battery-full-charging-symbolic' : 'battery-level-' + level + '-charging-symbolic';
        if (state === 4) return 'battery-level-100-charged-symbolic';
        return 'battery-level-' + level + '-symbolic';
    }
    export function selectIndicators(mode: PanelMode, indicators: Indicator[]): Indicator[] {
        if (mode === 'compact' || !indicators.length)
            return [{ id: 'center', icon: 'preferences-system-symbolic', text: _('Control Center') }];
        // Stable order supplied by the caller, no duplicate state icons.
        const ids = new Set<string>();
        return indicators.filter(item => !ids.has(item.id) && Boolean(ids.add(item.id)));
    }
    export function deduplicateNetworks(rows: NetworkRow[]): NetworkRow[] {
        const unique = new Map<string, NetworkRow>();
        for (const row of rows) {
            const previous = unique.get(row.key);
            if (!previous || (row.active && !previous.active) || (row.active === previous.active &&
                (row.strength || 0) > (previous.strength || 0))) unique.set(row.key, row);
        }
        return [...unique.values()].sort((a, b) =>
            Number(b.active) - Number(a.active) || Number(Boolean(b.connecting)) - Number(Boolean(a.connecting)) ||
            (a.kind === b.kind ? 0 : a.kind.localeCompare(b.kind)) ||
            Number(Boolean(b.saved)) - Number(Boolean(a.saved)) ||
            (a.kind === 'wifi' && b.kind === 'wifi' ? (b.strength || 0) - (a.strength || 0) : 0) ||
            a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
    }
}
