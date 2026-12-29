// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Entry point of the popup: navigation, refresh orchestration and teardown. */
    export class ControlCenterView extends ViewBuilder {
        readonly root: Native;
        readonly focusRest: Native;

        constructor(owner: Native, menu: Native, services: Services, visible: (key: string) => boolean) {
            super(owner, menu, services, visible);
            this.scope.add(() => this.mediaArtScope.destroy());
            this.connectNetworkAgent();
            this.root = new St.BoxLayout({ vertical: true, style_class: 'cc-root' });
            this.focusRest = new St.Widget({ reactive: false, can_focus: false, accessible_name: _('Control Center') });
            this.buildHeader();
            this.buildHome();
            this.buildLevels();
            this.buildMedia();
            this.buildSecondaryRows();
            this.buildDetail();
            this.buildNetworkPage();
            this.buildDetailSections();
            this.buildFooter();
            this.connectMenuSignals();
            this.connectInputSignals();
            this.fit();
            this.show('home', false);
            this.refresh();
            this.warmUpLater();
        }
        invalidateTheme(): void { this.themeDirty = true; }
        /** Re-reads the active theme (dim text color, slider accent) and the user's accent choice. */
        applyTheme(): void {
            this.themeDirty = false;
            this.denseSavings.clear();
            this.themeProbedHidden = !(this.menu.isOpen && this.root.mapped !== false);
            this.bodyOverflow = false;
            // Read the theme's slider color without the previous custom override.
            this.output.applyAccent(null);
            this.root.change_style_pseudo_class('slider-fallback', false);
            const palette = probeTheme(this.root, this.output.slider.actor);
            this.root.change_style_pseudo_class('slider-fallback', palette.sliderFallback);
            this.themeForeground = palette.foreground;
            this.theme.setTextColor(palette.text);
            const source = this.owner.option('accent-source') || 'theme';
            // The theme's accent is used only when it has a hue: a white/grey slider cannot tell
            // ON from OFF, so the user's custom color (default blue) takes over in that case.
            const custom = accentFromCss(this.owner.option('accent-color'));
            const themed = palette.accent && palette.accent.chromatic ? palette.accent : null;
            const accent = source === 'none' ? null : source === 'custom' ? custom : themed || custom;
            this.theme.setAccent(accent, palette.foreground);
            this.theme.setDimColor(palette.dim && secondaryText(palette.foreground, accent));
            this.theme.themeOwnsTiles = palette.ownColors;
            // The theme paints sliders with its own accent; ours only replaces a neutral one.
            const owned = accent && accent !== themed ? accent : null;
            this.levelAccent = owned;
            for (const level of [this.output, this.homeInput, this.brightness, this.input, this.detailOutput, this.keyboardLevel,
                ...this.monitorLevels.values(), ...this.homeMonitorLevels.values()]) level.applyAccent(owned);
            // 'mono': the played part in the theme text color, as the tile icons without color.
            const monoTimeline = this.owner.option('media-timeline-style') === 'mono' && palette.text;
            this.mediaTimeline.applyAccent(monoTimeline ? { background: palette.text!, foreground: palette.text!, tint: palette.text!, chromatic: false } : owned);
            this.notificationCenter.applyTheme();
        }
        protected openSettings(module: string): void { this.menu.close(); this.services.desktop.settings(module); }
        protected openAppletPreferences(): void {
            this.menu.close();
            this.owner.configureApplet();
        }
        protected cancelLevelInput(): void {
            for (const level of [this.output, this.homeInput, this.brightness, this.input, this.detailOutput, this.keyboardLevel,
                ...this.monitorLevels.values(), ...this.homeMonitorLevels.values()]) level.cancelInput();
        }
        syncNotificationSetting(): void {
            if (this.current === 'notifications') {
                if (this.visible('notification-center')) this.show('notifications');
                else this.goBack();
            }
            this.notificationCenter.refresh();
        }
        show(view: ViewName, focus = true, origin?: Native): void {
            if (view === 'home') this.history.length = 0;
            else if (view !== this.current && focus && this.menu.isOpen) {
                if (this.history[this.history.length - 1]?.view === view) { this.goBack(); return; }
                this.history.push(this.navigationPosition(origin));
            }
            this.displayPage(view, '', focus);
        }
        protected navigationPosition(origin = global.stage.get_key_focus()): NavigationPosition {
            const detailAction = this.detailActions.get_children().find((button: Native) => button === origin)?.accessible_name;
            const tileKey = origin && this.current === 'home' ? [...this.tiles].find(([, tile]) => tile.actor.contains(origin))?.[0] : undefined;
            return { view: this.current, levelsPage: this.levelsPage, tilePage: this.tilePage, controlsPage: this.controlsPage, tileKey,
                origin: detailAction ? null : origin, detailAction, scroll: this.pendingScroll ??
                    this.scrollAdjustments().map(adjustment => [adjustment, adjustment.get_value()]) };
        }
        protected goBack(): void {
            const position = this.history.pop();
            this.displayPage(position?.view ?? 'home', position?.levelsPage ?? '', true, position);
        }
        refresh(): void {
            const iconStyle = this.owner.option('tile-icon-style');
            const plainIcons = iconStyle !== 'circle';
            // 'mono': bare glyphs in the theme text color (white on dark themes, black on light ones).
            this.theme.colorTileIcons = iconStyle !== 'mono';
            if (plainIcons !== this.theme.plainTileIcons) {
                this.theme.plainTileIcons = plainIcons;
                this.root.change_style_pseudo_class('circle-icons', !plainIcons);
            }
            if (!this.scope.alive) return;
            this.renderedVersions = Object.values(this.services).map(service => service.changeVersion);
            this.wifiRefreshButton.update();
            this.setControlVisible(this.printerRefreshButton.actor, this.current === 'printers' && this.services.printers.available);
            this.printerRefreshButton.update();
            this.syncDisplayRefresh();
            for (const action of this.refreshActions) action.update();
            if (this.current === 'notifications' && !this.notificationCenter.available)
                this.setControlVisible(this.notificationCenter.actor, false);
            this.refreshHeader();
            const s = this.services;
            const keys: string[] = [];
            const updateTile = (key: string, available: boolean, state: TileState) => {
                const tile = this.tiles.get(key)!; tile.update(state);
                if (this.visible(key) && available) keys.push(key);
            };
            const wired = s.network.wiredRows;
            const wiredConnectivity = s.network.connectivityStatusFor('wired');
            const wiredActive = wired.some(row => row.active);
            const wiredConnecting = wired.some(row => row.connecting);
            const wiredCanToggle = wired.some(row => row.enabled);
            updateTile('network', s.network.hasNonWifiHardware, { title: wired.length ? _('Ethernet') : _('Network'),
                subtitle: !wired.length ? s.network.summary : (s.network.networkPowerBusy ? _('Changing...') : wiredConnectivity || wired.find(row => row.active)?.detail ||
                    wired[0]?.detail || (s.network.ready ? _('No wired interfaces detected.') : _('Service unavailable'))),
                icon: !wired.length ? s.network.icon : wiredConnectivity ? 'network-wired-no-route-symbolic' :
                    wiredActive ? 'network-wired-symbolic' : 'network-offline-symbolic',
                active: wiredActive || (!wired.length && s.network.connected),
                checked: wiredActive || wiredConnecting || (!wired.length && s.network.connected),
                busy: wiredConnecting && !wiredActive,
                enabled: wired.length ? s.network.ready && wiredCanToggle : true,
                actionDescription: wired.length ? (wiredActive || wiredConnecting ? _('Disconnect Ethernet') : _('Connect Ethernet')) : undefined });
            updateTile('bluetooth', s.bluetooth.available, { title: _('Bluetooth'),
                subtitle: s.bluetooth.powerBusy ? _('Changing...') : s.bluetooth.summary,
                icon: s.bluetooth.powered ? 'bluetooth-active-symbolic' : 'bluetooth-disabled-symbolic',
                active: s.bluetooth.powered, enabled: s.bluetooth.canTogglePower && !s.bluetooth.powerBusy,
                actionDescription: s.bluetooth.powered ? _('Turn off Bluetooth') : _('Turn on Bluetooth') });
            updateTile('airplane', s.airplane.available, { title: _('Airplane mode'),
                subtitle: s.airplane.status, icon: 'airplane-mode-symbolic',
                active: s.airplane.engaged, checked: s.airplane.active, enabled: s.airplane.canToggle,
                actionDescription: s.airplane.active ? _('Turn off Airplane mode') : _('Turn on Airplane mode') });
            updateTile('notifications', s.desktop.hasNotifications, { title: _('Do not disturb'),
                subtitle: !s.desktop.canToggleNotifications ? _('Managed by system policy') : s.desktop.dnd ? _('On') : _('Off'),
                icon: 'notifications-disabled-symbolic', active: s.desktop.dnd, enabled: s.desktop.canToggleNotifications });
            updateTile('microphone', s.audio.hasInput, { title: _('Microphone'), subtitle: s.audio.inputMuted ? _('Muted') : _('Volume') + ': ' + percent(s.audio.inputVolume),
                icon: s.audio.inputIcon,
                active: !s.audio.inputMuted, enabled: true,
                actionDescription: _('Microphone') + ': ' + (s.audio.inputMuted ? _('Unmute') : _('Mute')) });
            updateTile('nightlight', s.desktop.hasNightLight, { title: _('Night light'),
                subtitle: !s.desktop.canToggleNightLight ? _('Managed by system policy') : s.desktop.nightState,
                icon: 'weather-clear-night-symbolic', active: s.desktop.nightHighlight,
                checked: s.desktop.nightEnabled, enabled: s.desktop.canToggleNightLight });
            this.keyboardTarget = s.power.keyboard.brightnessTarget;
            updateTile('keyboard', s.power.keyboard.brightnessAvailable, { title: _('Keyboard light'),
                subtitle: s.power.keyboard.busy ? _('Changing...') : s.power.keyboard.on ? s.power.keyboard.brightnessLabel : _('Off'),
                icon: 'keyboard-brightness-symbolic', active: s.power.keyboard.on, enabled: !s.power.keyboard.busy,
                actionDescription: _('Keyboard backlight') + ': ' + (s.power.keyboard.on ? _('Turn off') : _('Turn on')) });
            // Wi-Fi tile: shows connected SSID (or status) and toggles wireless radio.
            const wifiConnectivity = s.network.connectivityStatusFor('wifi');
            const wifiSubtitle = s.network.wifiPowerBusy ? _('Changing...') :
                !s.network.networkingEnabled ? _('Networking off') :
                !s.network.hardwareEnabled ? _('Hardware blocked') :
                s.network.wifiEnabled ? ((s.network.activeWifi && wifiConnectivity ? s.network.activeWifi + ' · ' + wifiConnectivity : s.network.activeWifi) || (s.network.wifiConnecting ? _('Connecting...') : _('On'))) : _('Off');
            updateTile('wifi', s.network.ready && s.network.hasWifi, {
                title: _('Wi-Fi'), subtitle: wifiSubtitle,
                icon: s.network.wifiTarget && s.network.networkingEnabled && s.network.hardwareEnabled
                    ? s.network.wifiIcon : 'network-wireless-disabled-symbolic',
                active: s.network.wifiTarget && s.network.networkingEnabled && s.network.hardwareEnabled,
                enabled: s.network.ready && s.network.networkingEnabled && s.network.hardwareEnabled,
                busy: s.network.wifiEnabled && s.network.wifiConnecting,
                actionDescription: s.network.wifiTarget ? _('Turn off Wi-Fi') : _('Turn on Wi-Fi') });
            const virtualRows = s.network.virtualRows, virtualCount = virtualRows.filter(row => row.active).length;
            updateTile('virtual-networks', virtualRows.length > 0, {
                title: _('Virtual networks'),
                subtitle: virtualCount ? plural('%d active interface', '%d active interfaces', virtualCount) : _('Disconnected'),
                icon: 'network-workgroup-symbolic', active: virtualCount > 0, enabled: true });
            // Balanced is the default; the main action restores the last non-default profile.
            updateTile('power-mode', s.powerMode.available, { title: _('Power mode'),
                subtitle: s.powerMode.busy ? _('Changing...') : s.powerMode.summary,
                icon: s.powerMode.icon,
                active: s.powerMode.isPerformance || s.powerMode.isSaver,
                enabled: s.powerMode.canToggle && !s.powerMode.busy,
                actionDescription: [s.powerMode.summary, s.powerMode.limited && s.powerMode.degradation,
                    s.powerMode.toggleTargetName && _('Switch to %s').replace('%s', s.powerMode.toggleTargetName)].filter(Boolean).join('. ') });
            // Active private connections remain visible even without a readable saved profile.
            const vpnRows = s.network.vpnRows;
            const vpnActive = s.network.vpnActive;
            const vpnConnecting = vpnRows.some(row => row.connecting);
            const activeVpn = vpnRows.find(row => row.active || row.connecting);
            updateTile('vpn', s.network.ready && vpnRows.length > 0,
                { title: _('VPN'),
                    subtitle: activeVpn ? (vpnConnecting && !vpnActive ? activeVpn.name + ' · ' + _('Connecting...') : activeVpn.name) : _('Disconnected'),
                    icon: 'network-vpn-symbolic', active: vpnActive, checked: vpnActive || vpnConnecting,
                    busy: vpnConnecting && !vpnActive,
                    enabled: s.network.ready && s.network.networkingEnabled && vpnRows.some(row => row.enabled),
                    actionDescription: vpnActive || vpnConnecting ? _('Disconnect VPN') : _('Connect VPN') });
            updateTile('monitors', s.displays.available, { title: _('Monitors'), subtitle: s.displays.summary,
                icon: 'video-display-symbolic', active: false, enabled: true });
            const custom = customShortcuts(this.owner.option('custom-shortcuts'));
            const customKeys = custom.filter(row => row.enabled).map(row => 'custom:' + row.id);
            for (const [key, tile] of this.tiles) {
                if (!key.startsWith('custom:') || customKeys.includes(key)) continue;
                if (tile.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                tile.actor.destroy(); this.tiles.delete(key);
            }
            for (const row of custom.filter(row => row.enabled)) {
                const key = 'custom:' + row.id;
                let tile = this.tiles.get(key);
                if (!tile) {
                    tile = new Tile(() => this.activateCustom(row.id), null, false, false, this.theme);
                    this.tiles.set(key, tile); this.layoutKey = '';
                }
                const allowed = row.app !== '' || s.desktop.canRunCustomCommand;
                tile.update({ title: row.name, icon: row.icon,
                    subtitle: row.app ? _('Open application') : allowed ? _('Run command') : _('Managed by system policy'),
                    active: false, enabled: allowed });
            }
            // shortcut: custom buttons follow system buttons; extend the shared order editor if interleaving is needed.
            this.refreshHomeLevels();
            if (this.mediaDismissed && s.media.playing &&
                (!this.mediaWasPlaying || s.media.trackKey !== this.mediaDismissedTrack)) this.mediaDismissed = false;
            this.mediaWasPlaying = s.media.playing;
            const showMedia = this.visible('media') && Boolean(s.media.player) && !this.mediaDismissed;
            if (!showMedia && this.menu.isOpen && this.mediaRow.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.mediaRow, 'visible', showMedia);
            this.updateMediaArt(this.mediaRow.visible ? s.media.artUrl : '');
            if (this.mediaTitle.text !== s.media.title) {
                put(this.mediaTitle, 'text', s.media.title); this.fit();
            }
            const mediaActive = this.mediaRow.visible && this.menu.isOpen && this.current === 'home';
            if (this.menu.isOpen && global.stage.get_key_focus() === this.mediaTimeline.slider.actor &&
                (!mediaActive || !s.media.timeline?.canSeek)) this.settingsButton.grab_key_focus();
            this.mediaTimeline.update(mediaActive);
            if (this.mediaRow.visible) {
                const source = s.media.source;
                const sourceName = source?.name || _('Media player');
                if (this.mediaSourceName.text !== sourceName) {
                    put(this.mediaSourceName, 'text', sourceName);
                    // St keeps an ellipsized label's earlier (empty) width after a text change;
                    // re-applying the mode drops that cached layout. Seen with Firefox: 1px name.
                    const text = this.mediaSourceName.clutter_text, mode = text.ellipsize;
                    text.ellipsize = Pango.EllipsizeMode.NONE; text.ellipsize = mode;
                }
                const raisable = s.media.canRaise;
                enable(this.mediaSource, raisable);
                // Enabled or not, the name reads as plain text, never as a greyed-out control.
                put(this.mediaSource, 'opacity', 255);
                put(this.mediaSource, 'accessible_name', raisable ? _('Open %s').replace('%s', this.mediaSourceName.text) : this.mediaSourceName.text);
                if (source?.icon) {
                    this.mediaSourceIcon.gicon = source.icon; this.mediaSourceIcon.icon_type = St.IconType.FULLCOLOR;
                } else {
                    this.mediaSourceIcon.icon_name = 'multimedia-player-symbolic';
                    this.mediaSourceIcon.icon_type = St.IconType.SYMBOLIC;
                }
                const players = s.media.activePlayers, playerIndex = players.indexOf(s.media.player!);
                const switching = players.length > 1 && playerIndex >= 0;
                if (!switching && this.mediaSwitcher.contains(global.stage.get_key_focus())) this.mediaToggle.grab_key_focus();
                put(this.mediaSwitcher, 'visible', switching);
                if (switching) {
                    put(this.mediaPlayerCount, 'text', (playerIndex + 1) + '/' + players.length);
                    put(this.mediaSwitcher, 'accessible_name', _('Player %d of %d').replace('%d', String(playerIndex + 1)).replace('%d', String(players.length)));
                }
                put(this.mediaArtist, 'text', s.media.artist);
                put(this.mediaArtist, 'visible', Boolean(this.mediaArtist.text));
                this.mediaToggleIcon.icon_name = s.media.playing ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
                enable(this.mediaPrev, s.media.canControl('Previous'));
                enable(this.mediaNext, s.media.canControl('Next'));
                enable(this.mediaToggle, s.media.canControl('PlayPause'));
            }
            const batteries = s.power.batteryRows, hasPowerInfo = batteries.length > 0;
            // A PC without a battery of its own shows the wireless device closest to running out.
            const device = s.power.hasBattery ? null : [...batteries].sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101))[0];
            const level = s.power.hasBattery ? (s.power.batteryPercentAvailable ? s.power.batteryPercent : null) : device?.percent ?? null;
            const charge = level !== null ? Math.round(level) + '%' : s.power.hasBattery ? _('Battery') : '';
            const summary = device ? device.name + ': ' + device.detail : s.power.batterySummary;
            if (this.energyAction) {
                if (!hasPowerInfo && this.energyAction.contains(global.stage.get_key_focus())) this.back.grab_key_focus();
                put(this.energyAction, 'visible', hasPowerInfo);
            }
            if (!hasPowerInfo && this.batteryBox.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            for (const actor of [this.batteryBox, this.batteryIcon]) put(actor, 'visible', hasPowerInfo && this.current === 'home');
            put(this.battery, 'visible', Boolean(charge) && hasPowerInfo && this.current === 'home');
            this.batteryIcon.icon_name = device ? device.icon : s.power.icon;
            put(this.battery, 'text', charge);
            put(this.battery, 'accessible_name', summary);
            put(this.batteryBox, 'accessible_name', summary + '. ' + _('Energy'));
            this.batteryTooltip.set_text(this.batteryBox.accessible_name);
            const drivesRows = s.drives.rows;
            const showDrives = this.visible('drives') && drivesRows.length > 0;
            if (!showDrives && this.drivesRow.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.drivesRow, 'visible', showDrives);
            const showPrinters = this.visible('printers') &&
                (s.printers.available || optionalTool('system-config-printer'));
            if (!showPrinters && this.printersRow.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.printersRow, 'visible', showPrinters);
            put(this.printersLabel, 'text', s.printers.jobsSummary);
            put(this.printersLabel, 'visible', Boolean(this.printersLabel.text));
            put(this.printersAttention, 'visible', s.printers.available && s.printers.ready && s.printers.needsAttention);
            put(this.printersRow, 'accessible_name', _('Printers') + ': ' + s.printers.summary);
            this.printersIcon.icon_name = s.printers.icon;
            put(this.secondaryBox, 'visible', this.drivesRow.visible || this.printersRow.visible);
            put(this.drivesDivider, 'visible', this.secondaryBox.visible);
            put(this.footerDivider, 'visible', this.current === 'home' && this.secondaryBox.visible);
            put(this.drivesLabel, 'text', drivesRows.length === 1 ? drivesRows[0].name : String(drivesRows.length));
            put(this.drivesRow, 'accessible_name', _('Removable devices') + ': ' + this.drivesLabel.text);
            enable(this.lockButton, s.desktop.canLock && !s.desktop.busy);
            enable(this.logoutButton, s.desktop.canLogout && !s.desktop.busy);
            enable(this.powerButton, s.desktop.canPowerDialog && !s.desktop.busy);
            const errors = Object.values(s).filter(service => service.error);
            if (!errors.length && this.errorBox.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.errorBox, 'visible', errors.length > 0);
            put(this.errorLabel, 'text', errors.length ? errors.map(svc => svc.error).join(' · ') : '');
            this.reflow([...shortcutOrder(this.owner.option('shortcut-order')).filter(key => keys.includes(key)), ...customKeys]);
            if (this.current !== 'home') this.refreshDetail(drivesRows);
            this.fitBrightnessScroll(); this.fitListScrolls(); this.fitBodyScroll();
            // Theme changes can keep the same allocation, so Cinnamon may not reposition automatically.
            this.reposition();
        }
        destroy(): void {
            this.services.network.setListOpen(false, this);
            this.scope.destroy();
            for (const tile of this.tiles.values()) tile.actor.destroy();
            this.tiles.clear(); this.monitorLevels.clear(); this.homeMonitorLevels.clear();
            this.root.destroy();
        }
    }
}
