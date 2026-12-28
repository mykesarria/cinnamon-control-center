// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Quiet time after loading or a theme change, longest hold of the shell (µs) and rest between holds. */
    const WARM_UP_DELAY = 3000, WARM_UP_SLICE = 6000, WARM_UP_PAUSE = 25;
    /** Builds the actor tree once and connects menu, theme and input signals. */
    export abstract class ViewBuilder extends ViewDetail {
        private stopStageInput: (() => void) | null = null;
        private preparedOnce = false;
        // Implemented by upper layers.
        abstract applyTheme(): void;
        abstract invalidateTheme(): void;
        protected abstract openAppletPreferences(): void;

        protected connectNetworkAgent(): void {
            // Yield the popup grab to Cinnamon's native agent, including repeated password requests.
            try {
                const agent = Main.networkAgent;
                if (agent?._native) this.scope.connect(agent._native, 'new-request', (_native: Native, id: string) => {
                    if (!this.menu.isOpen) return;
                    this.menu.close(false);
                    this.scope.later(0, () => {
                        try {
                            const dialog = agent._dialogs?.[id], closed = imports.ui.modalDialog?.State?.CLOSED;
                            if (closed !== undefined && dialog?.state === closed && typeof dialog.open === 'function')
                                dialog.open(global.get_current_time());
                        } catch (error) { report('optional network dialog', error); }
                    });
                });
            } catch (error) { report('optional network agent', error); }
        }
        protected buildHeader(): void {
            const s = this.services;
            const menu = this.menu;
            this.header = new St.BoxLayout({ style_class: 'cc-header', x_align: Clutter.ActorAlign.START });
            this.back = iconButton('go-previous-symbolic', _('Back'), () => this.goBack());
            this.header.add_actor(this.back);
            this.homeIcon = icon('start-here-symbolic', 24);
            this.homeIcon.add_style_class_name('cc-home-icon');
            this.homeIcon.accessible_name = _('Control Center');
            this.homeIcon.accessible_role = Atk.Role.IMAGE;
            this.header.add_actor(this.homeIcon);
            this.title = this.theme.label('', 'cc-heading'); this.header.add_actor(this.title);
            // Keep the header actions ordered: notifications, optional battery, applet options.
            this.batteryBox = new St.Button({ style_class: 'cc-battery-indicator', can_focus: true, track_hover: true,
                y_align: St.Align.MIDDLE, y_fill: false, accessible_role: Atk.Role.PUSH_BUTTON });
            const batteryContent = new St.BoxLayout({ style_class: 'cc-battery-content',
                y_align: Clutter.ActorAlign.CENTER });
            this.batteryIcon = icon('battery-good-symbolic', 16);
            batteryContent.add_actor(this.batteryIcon);
            this.battery = this.theme.label('', 'cc-battery-text'); this.battery.x_expand = false;
            this.battery.set_style('padding: 0; font-size: 0.9em;');
            batteryContent.add_actor(this.battery);
            this.batteryBox.set_child(batteryContent);
            this.batteryBox.connect('clicked', () => this.show('power', true, this.batteryBox));
            this.batteryTooltip = new BatteryTooltip(this.batteryBox, '');
            this.scope.add(() => this.batteryTooltip.destroy());
            this.notificationCenter = new NotificationCenter(menu, s.notifications, s.desktop, this.theme, () => {
                if (this.current === 'notifications') this.goBack();
                else this.show('notifications', true, this.notificationCenter.button);
            }, () => this.refresh(), () => this.visible('notification-center'));
            this.header.add_actor(this.notificationCenter.button);
            this.header.add_actor(this.batteryBox);
            this.scope.add(() => this.notificationCenter.destroy());
            // Sliders mean customizing this applet; the footer gear retains the
            // distinct meaning of opening system Settings (cinnamon-settings).
            this.settingsButton = iconButton('cinnamon-control-center-configure-symbolic', _('Configure Control Center'), () =>
                this.openAppletPreferences());
            this.settingsButton.add_style_class_name('cc-config-button');
            this.header.add_actor(this.settingsButton);
            this.root.add_actor(this.header);
            this.errorBox = new St.BoxLayout({ style_class: 'cc-error', reactive: false, x_align: Clutter.ActorAlign.START });
            this.errorBox.add_actor(icon('dialog-warning-symbolic', 16));
            this.errorLabel = this.theme.label('', 'cc-subtitle'); this.errorLabel.clutter_text.line_wrap = true;
            this.errorLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this.errorBox.add_actor(this.errorLabel);
            this.errorBox.add_actor(iconButton('window-close-symbolic', _('Dismiss'), () => {
                for (const service of Object.values(s)) service.clearError();
            }));
            this.root.add_actor(this.errorBox);
        }
        protected buildHome(): void {
            const s = this.services;
            this.body = new St.ScrollView({ style_class: 'cc-body', y_expand: false, overlay_scrollbars: false,
                enable_mouse_scrolling: true, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.NEVER });
            this.scope.connect(this.body.get_vscroll_bar(), 'scroll-start', () => { this.menu.passEvents = true; });
            this.scope.connect(this.body.get_vscroll_bar(), 'scroll-stop', () => { this.menu.passEvents = false; });
            const adjustment = this.body.get_vscroll_bar().get_adjustment();
            // The bar also reports from inside an allocation, where restyling the arrows would ask for another one.
            let hintUpdate = 0;
            const updateHint = (): void => {
                if (!hintUpdate) hintUpdate = this.scope.later(0, () => { hintUpdate = 0; this.syncScrollHint(); });
            };
            this.scope.connect(adjustment, 'notify::value', updateHint);
            this.scope.connect(adjustment, 'changed', updateHint);
            // START keeps the cards at their width when a scrolling body extends into the margin for its bar.
            this.pages = new St.BoxLayout({ vertical: true, style_class: 'cc-pages', x_align: Clutter.ActorAlign.START });
            this.home = new St.BoxLayout({ vertical: true, style_class: 'cc-home',
                y_expand: false, y_align: Clutter.ActorAlign.START });
            this.grid = new St.Table({ homogeneous: true, style_class: 'cc-grid', y_expand: false });
            this.home.add_actor(this.grid);
            this.tilePager = new St.BoxLayout({ style_class: 'cc-inline cc-pager' });
            this.tilePrevious = iconButton('go-previous-symbolic', _('Previous controls'), () => this.changeTilePage(-1));
            this.tilePageDots = new St.BoxLayout({ style_class: 'cc-page-dots', x_expand: true,
                x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
            this.tileNext = iconButton('go-next-symbolic', _('Next controls'), () => this.changeTilePage(1));
            this.trackPagerFocus(this.tilePrevious);
            this.trackPagerFocus(this.tileNext);
            for (const arrow of [this.tilePrevious, this.tileNext]) arrow.add_style_class_name('cc-pager-arrow');
            this.tilePager.add_actor(this.tilePrevious);
            this.tilePager.add_actor(this.tilePageDots);
            this.tilePager.add_actor(this.tileNext);
            this.home.add_actor(this.tilePager);
            // Empty state: shown when the user has hidden every tile via preferences.
            this.gridEmpty = new St.BoxLayout({ style_class: 'cc-grid-empty', vertical: true,
                x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
            this.gridEmpty.add_actor(icon('preferences-system-symbolic', 32));
            this.gridEmpty.add_actor(this.theme.label(_('All modules are hidden. Configure in applet preferences.'),
                'cc-subtitle', true));
            this.home.add_actor(this.gridEmpty);
            this.tiles.set('network', new Tile(button => {
                if (s.network.wiredRows.length) {
                    s.network.toggleWired();
                } else {
                    this.show('network', true, button);
                }
            }, button => this.show('network', true, button), true, true, this.theme));
            this.tiles.set('bluetooth', new Tile(() => s.bluetooth.togglePower(),
                button => this.show('bluetooth', true, button), true, true, this.theme));
            this.tiles.set('airplane', new Tile(() => s.airplane.toggle(), null, true, true, this.theme));
            this.tiles.set('notifications', new Tile(() => s.desktop.toggleDnd(),
                button => this.show('notifications', true, button), true, true, this.theme));
            // The Wi-Fi page contains only wireless controls and scan results.
            this.tiles.set('wifi', new Tile(() => {
                if (!s.airplane.enableWifi()) s.network.setWifiEnabled(!s.network.wifiTarget);
            }, button => this.show('wifi', true, button), true, true, this.theme));
            this.tiles.set('virtual-networks', new Tile(button => this.show('virtual-networks', true, button), null, false, true, this.theme));
            this.tiles.set('vpn', new Tile(() => s.network.toggleVpn(),
                button => this.show('vpn', true, button), true, true, this.theme));
            this.tiles.set('microphone', new Tile(() => s.audio.toggleMute(true),
                button => this.show('input', true, button), true, true, this.theme));
            this.tiles.set('nightlight', new Tile(() => s.desktop.toggleNightLight(),
                button => this.show('nightlight', true, button), true, true, this.theme));
            this.tiles.set('keyboard', new Tile(() => s.power.keyboard.toggle(this.keyboardTarget),
                button => this.show('keyboard', true, button), true, true, this.theme));
            this.tiles.set('power-mode', new Tile(() => s.powerMode.toggle(),
                button => this.show('power-mode', true, button), true, true, this.theme));
            this.tiles.set('monitors', new Tile(button => this.show('displays', true, button), null, false, true, this.theme));
        }
        protected buildLevels(): void {
            const s = this.services;
            const menu = this.menu;
            this.levelsDivider = new St.BoxLayout({ style_class: 'cc-separator' });
            this.home.add_actor(this.levelsDivider);
            this.levelsPanel = new St.BoxLayout({ vertical: true, style_class: 'cc-levels-panel' });
            this.home.add_actor(this.levelsPanel);
            this.levelsHeader = new St.BoxLayout({ style_class: 'cc-levels-header' });
            this.levelsBack = iconButton('go-previous-symbolic', _('Back'), () => this.showLevelPage(''));
            this.levelsTitle = this.theme.label('', 'cc-heading');
            this.levelsHeader.add_actor(this.levelsBack); this.levelsHeader.add_actor(this.levelsTitle);
            this.levelsPanel.add_actor(this.levelsHeader);
            this.levelsBox = new St.BoxLayout({ style_class: 'cc-home-levels' });
            this.levelsPanel.add_actor(this.levelsBox);
            this.audioCard = new St.BoxLayout({ style_class: 'cc-level-card' });
            this.brightnessCard = new St.BoxLayout({ vertical: true, style_class: 'cc-level-card' });
            this.levelsBox.add_actor(this.audioCard); this.levelsBox.add_actor(this.brightnessCard);
            this.output = new LevelControl(_('Volume'), (value, target) => s.audio.setVolume(value, false, target),
                target => s.audio.toggleMute(false, target), () => this.showLevelPage('output'), menu, undefined, this.theme, null, true);
            this.homeInput = new LevelControl(_('Microphone'), (value, target) => s.audio.setVolume(value, true, target),
                target => s.audio.toggleMute(true, target), () => this.showLevelPage('input'), menu, 'audio-input-microphone-symbolic', this.theme, null, true);
            this.audioCard.add_actor(this.output.actor); this.audioCard.add_actor(this.homeInput.actor);
            this.brightnessControls = new St.BoxLayout({ style_class: 'cc-brightness-controls' });
            this.brightnessScroll = new St.ScrollView({ hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.NEVER, overlay_scrollbars: false, enable_mouse_scrolling: true });
            this.brightnessScroll.add_actor(this.brightnessControls); this.brightnessCard.add_actor(this.brightnessScroll);
            const brightnessBar = this.brightnessScroll.get_vscroll_bar();
            this.scope.connect(brightnessBar, 'scroll-start', () => { this.menu.passEvents = true; });
            this.scope.connect(brightnessBar, 'scroll-stop', () => { this.menu.passEvents = false; });
            this.brightness = new LevelControl(_('Brightness'), (value, target) => s.power.setBrightness(value, target),
                null, () => this.showLevelPage('brightness'), menu, 'display-brightness-symbolic', this.theme, (up, target) => s.power.stepBrightness(up, target), true);
            this.brightnessControls.add_actor(this.brightness.actor);
            this.brightness.slider.connect('drag-end', () => s.power.readBrightness());
            this.controlsPager = new St.BoxLayout({ style_class: 'cc-inline cc-pager' });
            this.controlsPrevious = iconButton('go-previous-symbolic', _('Previous controls'), () => this.selectControlsPage(this.controlsPage - 1));
            this.controlsNext = iconButton('go-next-symbolic', _('Next controls'), () => this.selectControlsPage(this.controlsPage + 1));
            for (const arrow of [this.controlsPrevious, this.controlsNext]) arrow.add_style_class_name('cc-pager-arrow');
            this.controlsDots = new St.BoxLayout({ style_class: 'cc-page-dots', x_expand: true,
                x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER });
            this.controlsPager.add_actor(this.controlsPrevious); this.controlsPager.add_actor(this.controlsDots);
            this.controlsPager.add_actor(this.controlsNext); this.levelsPanel.add_actor(this.controlsPager);
            for (const button of [this.output.selector, this.homeInput.selector, this.brightness.selector, this.controlsPrevious, this.controlsNext])
                this.trackPagerFocus(button);
            this.outputPicker.actor.add_style_class_name('cc-output-picker');
            this.outputScroll = this.scrollList(this.outputPicker.actor, width => this.outputPicker.resize(width));
            this.levelsPanel.add_actor(this.outputScroll);
        }
        protected buildMedia(): void {
            const s = this.services;
            const menu = this.menu;
            this.mediaRow = new St.Widget({ style_class: 'cc-media-row', layout_manager: new Clutter.BinLayout() });
            const mediaStack = new St.BoxLayout({ vertical: true, style_class: 'cc-media-stack', x_expand: true });
            const mediaHeader = new St.BoxLayout({ style_class: 'cc-media-header', x_expand: true });
            this.mediaSourceIcon = icon('multimedia-player-symbolic', 16);
            this.mediaSourceIcon.accessible_role = Atk.Role.REDUNDANT_OBJECT;
            this.mediaSourceName = this.theme.label('', 'cc-meta-text', true);
            // The app name opens the player, as GNOME and Windows do; plain text when it cannot.
            const sourceBox = new St.BoxLayout({ style_class: 'cc-media-source-box' });
            sourceBox.add_actor(this.mediaSourceIcon); sourceBox.add_actor(this.mediaSourceName);
            this.mediaSource = new St.Button({ style_class: 'cc-media-source', child: sourceBox, can_focus: true,
                track_hover: true, x_expand: false, accessible_role: Atk.Role.PUSH_BUTTON });
            this.mediaSource.connect('clicked', () => { if (!s.media.canRaise) return; menu.close(false); s.media.raise(); });
            const sourceSpacer = new St.Widget({ x_expand: true });
            mediaHeader.add_actor(this.mediaSource); mediaHeader.add_actor(sourceSpacer);
            mediaStack.add_actor(mediaHeader);
            this.mediaBody = new St.BoxLayout({ style_class: 'cc-media-body', x_expand: true, y_expand: true });
            this.mediaBody.set_style('padding: 0; spacing: 12px;');
            const mediaInfo = new St.BoxLayout({ vertical: true, style_class: 'cc-media-info', x_expand: true,
                y_align: Clutter.ActorAlign.CENTER });
            mediaInfo.set_style('spacing: 4px;');
            this.mediaTitle = this.theme.label('', 'cc-list-name');
            this.mediaTitle.clutter_text.line_wrap = true;
            this.mediaTitle.clutter_text.single_line_mode = false;
            this.mediaTitle.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
            this.mediaArtist = this.theme.label('', 'cc-meta-text', true);
            mediaInfo.add_actor(this.mediaTitle); mediaInfo.add_actor(this.mediaArtist);
            this.mediaArt = new St.Bin({ style_class: '', width: 88, height: 64, visible: false,
                x_align: St.Align.MIDDLE, y_align: St.Align.MIDDLE, x_fill: false, y_fill: false });
            this.mediaArt.set_clip_to_allocation(true);
            this.mediaBody.add_actor(this.mediaArt);
            this.mediaBody.add_actor(mediaInfo);
            mediaStack.add_actor(this.mediaBody); this.mediaRow.add_actor(mediaStack);
            this.mediaPrev = iconButton('media-skip-backward-symbolic', _('Previous track'), () => s.media.control('Previous'));
            this.mediaToggle = iconButton('media-playback-start-symbolic', _('Play or pause'), () => s.media.control('PlayPause'));
            this.mediaToggleIcon = this.mediaToggle.get_child?.() || this.mediaToggle.get_children?.()[0];
            this.mediaNext = iconButton('media-skip-forward-symbolic', _('Next track'), () => s.media.control('Next'));
            const mediaControls = new St.BoxLayout({ style_class: 'cc-media-controls',
                x_align: Clutter.ActorAlign.CENTER });
            this.mediaToggle.add_style_class_name('cc-media-toggle');
            this.mediaToggleIcon.icon_size = 20;
            mediaControls.add_actor(this.mediaPrev); mediaControls.add_actor(this.mediaToggle); mediaControls.add_actor(this.mediaNext);
            this.mediaTimeline = new MediaTimeline(s.media, menu, this.theme);
            mediaStack.add_actor(this.mediaTimeline.actor);
            mediaStack.add_actor(mediaControls);
            this.mediaClose = iconButton('window-close-symbolic', _('Hide media player'), () => {
                this.mediaDismissed = true;
                this.mediaDismissedTrack = s.media.trackKey;
                this.mediaWasPlaying = s.media.playing;
                this.settingsButton.grab_key_focus();
                this.refresh();
            });
            this.mediaClose.style_class = 'cc-media-close';
            this.mediaClose.set_style('background-color: transparent;');
            const closeImage = this.mediaClose.get_children()[0];
            closeImage.icon_size = 12;
            const highlightClose = (): void => {
                closeImage.opacity = this.mediaClose.hover || global.stage.get_key_focus() === this.mediaClose ? 255 : DIM_OPACITY;
            };
            for (const signal of ['notify::hover', 'key-focus-in', 'key-focus-out']) this.mediaClose.connect(signal, highlightClose);
            highlightClose();
            // Several players: "‹ 1/2 ›" switches the card between them (hidden with one player).
            this.mediaSwitcher = new St.BoxLayout({ style_class: 'cc-media-switcher', visible: false,
                y_align: Clutter.ActorAlign.CENTER });
            this.mediaPreviousPlayer = iconButton('go-previous-symbolic', _('Previous player'), () => s.media.selectPlayer(-1));
            this.mediaNextPlayer = iconButton('go-next-symbolic', _('Next player'), () => s.media.selectPlayer(1));
            this.mediaPlayerCount = this.theme.label('', 'cc-meta-text', true);
            this.mediaPlayerCount.y_align = Clutter.ActorAlign.CENTER;
            for (const arrow of [this.mediaPreviousPlayer, this.mediaNextPlayer]) {
                arrow.add_style_class_name('cc-media-switch'); arrow.get_children()[0].icon_size = 12;
            }
            this.mediaSwitcher.add_actor(this.mediaPreviousPlayer); this.mediaSwitcher.add_actor(this.mediaPlayerCount);
            this.mediaSwitcher.add_actor(this.mediaNextPlayer);
            mediaHeader.add_actor(this.mediaSwitcher);
            mediaHeader.add_actor(this.mediaClose);
            this.home.insert_child_at_index(this.mediaRow, this.home.get_children().indexOf(this.levelsPanel));
        }
        protected buildSecondaryRows(): void {
            this.drivesDivider = new St.BoxLayout({ style_class: 'cc-separator' });
            this.secondaryBox = new St.BoxLayout({ vertical: true, style_class: 'cc-secondary-group' });
            this.drivesRow = new St.Button({ style_class: 'cc-drive-summary', can_focus: true, x_fill: true,
                accessible_role: Atk.Role.PUSH_BUTTON });
            const drives = new St.BoxLayout({ style_class: 'cc-inline' });
            drives.add_actor(icon('drive-removable-media-symbolic', 16));
            drives.add_actor(this.theme.label(_('Removable devices')));
            this.drivesLabel = this.theme.label('', 'cc-subtitle', true); this.drivesLabel.x_expand = false;
            const driveChevron = icon('go-next-symbolic', 13); driveChevron.opacity = DIM_OPACITY;
            drives.add_actor(this.drivesLabel); drives.add_actor(driveChevron);
            this.drivesRow.set_child(drives); this.drivesRow.connect('clicked', () => this.show('drives', true, this.drivesRow));
            this.secondaryBox.add_actor(this.drivesRow);
            // Secondary tools stay below the level controls, not in the main grid.
            // Their rows are genuine buttons; descriptions are not clickable.
            this.printersRow = new St.Button({ style_class: 'cc-drive-summary', can_focus: true, x_fill: true,
                accessible_role: Atk.Role.PUSH_BUTTON });
            const printersContent = new St.BoxLayout({ style_class: 'cc-inline' });
            this.printersIcon = icon('printer-symbolic', 16);
            printersContent.add_actor(this.printersIcon);
            printersContent.add_actor(this.theme.label(_('Printers')));
            this.printersLabel = this.theme.label('', 'cc-subtitle', true); this.printersLabel.x_expand = false;
            printersContent.add_actor(this.printersLabel);
            // Not a dimmed label: a problem must not read as secondary text.
            this.printersAttention = this.theme.label(_('Needs attention'), 'cc-subtitle cc-attention');
            this.printersAttention.x_expand = false; this.printersAttention.visible = false;
            printersContent.add_actor(this.printersAttention);
            const printersChevron = icon('go-next-symbolic', 13); printersChevron.opacity = DIM_OPACITY;
            printersContent.add_actor(printersChevron);
            this.printersRow.set_child(printersContent);
            this.printersRow.connect('clicked', () => this.show('printers', true, this.printersRow));
            this.secondaryBox.add_actor(this.printersRow);
        }
        protected buildDetail(): void {
            const s = this.services;
            this.detail = new St.BoxLayout({ vertical: true, style_class: 'cc-detail',
                y_expand: false, y_align: Clutter.ActorAlign.START });
            this.detailStatus = new St.BoxLayout({ style_class: 'cc-status-card', reactive: false });
            this.detailStatusIcon = icon('dialog-information-symbolic', 21);
            this.detailStatus.add_actor(this.detailStatusIcon);
            const statusText = new St.BoxLayout({ vertical: true, style_class: 'cc-status-text', x_expand: true });
            this.detailStatusTitle = this.theme.label('', 'cc-status-title');
            this.detailStatusInfo = this.theme.label('', 'cc-status-info', true);
            this.detailStatusInfo.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            statusText.add_actor(this.detailStatusTitle);
            statusText.add_actor(this.detailStatusInfo);
            this.detailStatus.add_actor(statusText);
            this.detail.add_actor(this.detailStatus);

            // Status text is not clickable: only the native Cinnamon switch
            // toggles the setting, and its visual state follows GSettings.
            this.detailSwitch = new ToggleRow(() => {
                if (this.current === 'nightlight') s.desktop.toggleNightLight();
                else if (this.current === 'notifications') s.desktop.toggleDnd();
            }, this.theme);
            this.quickToggle = this.detailSwitch.actor;
            this.detail.add_actor(this.quickToggle);
            this.detail.add_actor(this.notificationCenter.actor);
            this.bluetoothSwitch = new ToggleRow(() => s.bluetooth.togglePower(), this.theme);
            this.detail.add_actor(this.bluetoothSwitch.actor);
        }
        protected buildNetworkPage(): void {
            const s = this.services;
            // Global network power is separate from interface-specific Wi-Fi.
            this.networkPage = new St.BoxLayout({ vertical: true, style_class: 'cc-network-page' });
            this.networkPowerSwitch = new ToggleRow(() => s.network.setNetworkingEnabled(!s.network.networkingTarget), this.theme);
            this.networkPage.add_actor(this.networkPowerSwitch.actor);
            // The interface refresh sits in this heading row, like the Wi-Fi and printer refresh buttons.
            this.wiredHeader = new St.BoxLayout({ style_class: 'cc-section-row' });
            this.wiredHeading = this.theme.label(_('Interfaces'), 'cc-section-heading', true);
            this.wiredHeader.add_actor(this.wiredHeading);
            this.networkPage.add_actor(this.wiredHeader);
            this.wiredScroll = this.scrollList(this.wiredList.actor, width => this.wiredList.resize(width));
            this.networkPage.add_actor(this.wiredScroll);
            this.wifiSwitch = new ToggleRow(() => { if (!s.airplane.enableWifi()) s.network.setWifiEnabled(!s.network.wifiTarget); }, this.theme);
            this.wifiToggle = this.wifiSwitch.actor;
            this.networkPage.add_actor(this.wifiToggle);
            this.wifiAdapterLabel = this.theme.label('', 'cc-help', true);
            this.wrapText(this.wifiAdapterLabel);
            this.networkPage.add_actor(this.wifiAdapterLabel);

            this.wifiNetworksHeader = new St.BoxLayout({ style_class: 'cc-section-row' });
            this.wifiNetworksHeading = this.theme.label(_('Available networks'), 'cc-section-heading', true);
            this.wifiNetworksHeader.add_actor(this.wifiNetworksHeading);
            this.wifiRefreshButton = new RefreshButton(_('Refresh Wi-Fi networks'), s.network.wifiRefresh,
                () => { this.wifiList.resetOrder(); s.network.scan(true); });
            this.refreshNetworksAction = this.wifiRefreshButton.actor;
            this.refreshNetworksAction.add_style_class_name('cc-section-refresh');
            this.wifiNetworksHeader.add_actor(this.refreshNetworksAction);
            this.networkPage.add_actor(this.wifiNetworksHeader);
            this.wifiScroll = this.scrollList(this.wifiList.actor, width => this.wifiList.resize(width));
            this.networkPage.add_actor(this.wifiScroll);
            this.wifiEmpty = new St.BoxLayout({ style_class: 'cc-empty-card', reactive: false });
            this.wifiEmpty.add_actor(icon('network-wireless-symbolic', 19));
            const wifiEmptyText = new St.BoxLayout({ vertical: true, style_class: 'cc-empty-text', x_expand: true });
            this.wifiEmptyTitle = this.theme.label(_('No nearby networks'), 'cc-empty-title');
            this.wifiEmptyInfo = this.theme.label(_('Try refreshing the network list.'), 'cc-subtitle', true);
            this.wrapText(this.wifiEmptyInfo);
            wifiEmptyText.add_actor(this.wifiEmptyTitle); wifiEmptyText.add_actor(this.wifiEmptyInfo);
            this.wifiEmpty.add_actor(wifiEmptyText);
            this.networkPage.add_actor(this.wifiEmpty);
            this.detail.add_actor(this.networkPage);
        }
        /** Explanations are read in full, on as many lines as they need. */
        private wrapText(label: Native): void {
            label.clutter_text.line_wrap = true; label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        }
        protected buildDetailSections(): void {
            const s = this.services;
            const menu = this.menu;
            this.detailHelp = this.theme.label('', 'cc-help', true); this.wrapText(this.detailHelp);
            this.detail.add_actor(this.detailHelp);
            this.detailEmpty = new St.BoxLayout({ style_class: 'cc-empty-card', reactive: false });
            this.detailEmptyIcon = icon('dialog-information-symbolic', 19);
            this.detailEmpty.add_actor(this.detailEmptyIcon);
            const emptyText = new St.BoxLayout({ vertical: true, style_class: 'cc-empty-text', x_expand: true });
            this.detailEmptyTitle = this.theme.label('', 'cc-empty-title');
            this.detailEmptyInfo = this.theme.label('', 'cc-subtitle', true);
            this.wrapText(this.detailEmptyInfo);
            emptyText.add_actor(this.detailEmptyTitle); emptyText.add_actor(this.detailEmptyInfo);
            this.detailEmpty.add_actor(emptyText);
            this.detailSectionTitle = this.theme.label('', 'cc-section-heading', true);
            this.input = new LevelControl(_('Microphone'), (value, target) => s.audio.setVolume(value, true, target),
                target => s.audio.toggleMute(true, target), null, menu, undefined, this.theme);
            this.detail.add_actor(this.input.actor);
            this.detailOutput = new LevelControl(_('Volume'), (value, target) => s.audio.setVolume(value, false, target),
                target => s.audio.toggleMute(false, target), null, menu, undefined, this.theme);
            this.detail.add_actor(this.detailOutput.actor);
            this.keyboardLevel = new LevelControl(_('Keyboard backlight'), (value, target) => s.power.keyboard.setBrightness(value, target),
                null, null, menu, undefined, this.theme);
            this.detail.add_actor(this.keyboardLevel.actor);
            this.displayModesHeader = new St.BoxLayout({ style_class: 'cc-section-row' });
            this.displayModesHeader.add_actor(this.theme.label(_('Display mode'), 'cc-section-heading', true));
            this.displayShortcut = this.theme.label('', 'cc-key-hint', true);
            this.displayShortcut.x_expand = false;
            this.displayModesHeader.add_actor(this.displayShortcut);
            this.detail.add_actor(this.displayModesHeader);
            this.detailSectionHeader = new St.BoxLayout({ style_class: 'cc-section-row' });
            this.detailSectionHeader.add_actor(this.detailSectionTitle);
            this.printerRefreshButton = new RefreshButton(_('Refresh print queue'), s.printers.listRefresh,
                () => s.printers.refresh(true));
            this.printerRefreshButton.actor.add_style_class_name('cc-section-refresh');
            this.detailSectionHeader.add_actor(this.printerRefreshButton.actor);
            this.detail.add_actor(this.detailSectionHeader);
            this.detailScroll = this.scrollList(this.list.actor, width => this.list.resize(width));
            this.detail.add_actor(this.detailScroll);
            this.monitorsBox = new St.BoxLayout({ vertical: true, style_class: 'cc-monitors' });
            this.connectedDisplaysHeader = new St.BoxLayout({ style_class: 'cc-section-row' });
            this.connectedDisplaysHeading = this.theme.label(_('Connected displays'), 'cc-section-heading', true);
            this.connectedDisplaysHeader.add_actor(this.connectedDisplaysHeading);
            this.displayRefreshButton = new RefreshButton(_('Refresh monitors'), this.displayRefreshStatus, () => {
                if (s.displays.available) s.displays.refresh(true);
                if (s.ddc.available) s.ddc.detect(true);
                this.syncDisplayRefresh();
            });
            this.displayRefreshButton.actor.add_style_class_name('cc-section-refresh');
            this.connectedDisplaysHeader.add_actor(this.displayRefreshButton.actor);
            this.monitorsBox.add_actor(this.connectedDisplaysHeader);
            this.monitorsBox.add_actor(this.connectedDisplays.actor);
            this.monitorBrightnessHeading = this.theme.label(_('Brightness'), 'cc-section-heading', true);
            this.monitorsBox.add_actor(this.monitorBrightnessHeading);
            this.monitorsScroll = this.scrollList(this.monitorsBox, width => {
                this.monitorsBox.set_style('width: ' + width + 'px;');
                this.connectedDisplays.resize(width);
                for (const control of this.monitorLevels.values()) control.fit(width);
            });
            this.detail.add_actor(this.monitorsScroll);
            this.detail.add_actor(this.detailEmpty);
            this.detailActions = new St.BoxLayout({ vertical: true, style_class: 'cc-detail-actions' });
            this.detail.add_actor(this.detailActions);
            this.pages.add_actor(this.home); this.pages.add_actor(this.detail);
            this.body.add_actor(this.pages);
            [this.scrollHintTop, this.scrollHintTopButton, this.scrollHintTopIcon] = this.moreHint('pan-up-symbolic', -1);
            this.root.add_actor(this.scrollHintTop);
            this.root.add_actor(this.body);
        }
        /** A row reserved beside a scrolling body whose arrow says more content lies that way, and pages to it. */
        private moreHint(iconName: string, direction: number): [Native, Native, Native] {
            const row = new St.BoxLayout({ style_class: 'cc-more-hint-row', visible: false, x_align: Clutter.ActorAlign.START });
            const button = new St.Button({ style_class: 'cc-more-hint', can_focus: false, track_hover: true,
                reactive: true, x_expand: true, accessible_role: Atk.Role.PUSH_BUTTON });
            // St.Button's own x_align positions its child (St.Align); center the button itself.
            button.set_x_align(Clutter.ActorAlign.CENTER);
            const glyph = icon(iconName, 16); glyph.opacity = DIM_OPACITY;
            button.set_child(glyph);
            button.connect('clicked', () => this.scrollByHint(direction));
            row.add_actor(button);
            return [row, button, glyph];
        }
        protected buildFooter(): void {
            const s = this.services;
            const menu = this.menu;
            this.footer = new St.Table({ homogeneous: true, style_class: 'cc-footer' });
            this.lockButton = this.footerButton('system-lock-screen-symbolic', _('Lock'), () => s.desktop.lock());
            this.footer.add(this.lockButton, { row: 0, col: 0, x_fill: false, x_align: St.Align.MIDDLE, y_fill: true });
            this.footer.add(this.footerButton('preferences-system-symbolic', _('Settings'), () => s.desktop.settings()),
                { row: 0, col: 1, x_fill: false, x_align: St.Align.MIDDLE, y_fill: true });
            this.logoutButton = this.footerButton('system-log-out-symbolic', _('Log out'), () => s.desktop.logout());
            this.footer.add(this.logoutButton, { row: 0, col: 2, x_fill: false, x_align: St.Align.MIDDLE, y_fill: true });
            this.powerButton = this.footerButton('system-shutdown-symbolic', _('Shut Down'), () => s.desktop.powerDialog());
            this.powerButton.add_style_class_name('cc-session-power');
            this.footer.add(this.powerButton, { row: 0, col: 3, x_fill: false, x_align: St.Align.MIDDLE, y_fill: true });
            this.sizeSessionIcons();
            try {
                this.scope.connect(St.TextureCache.get_default(), 'icon-theme-changed', () => {
                    clearOpticalIconSizes(); this.sizeSessionIcons();
                });
            } catch (_error) { /* Older St: the size measured at startup stays. */ }
            this.footerDivider = new St.BoxLayout({ style_class: 'cc-separator' });
            [this.scrollHint, this.scrollHintButton, this.scrollHintIcon] = this.moreHint('pan-down-symbolic', 1);
            this.root.add_actor(this.scrollHint);
            this.footerGroup = new St.BoxLayout({ vertical: true, style_class: 'cc-footer-group', y_expand: false,
                x_align: Clutter.ActorAlign.START });
            this.footerGroup.add_actor(this.drivesDivider);
            this.footerGroup.add_actor(this.secondaryBox);
            this.footerGroup.add_actor(this.footerDivider);
            this.footerGroup.add_actor(this.footer);
            this.root.add_actor(this.footerGroup);
            menu.addActor(this.focusRest);
            menu.addActor(this.root);
        }
        protected connectMenuSignals(): void {
            const s = this.services;
            const menu = this.menu;
            this.scope.connect(menu, 'prepare-open', () => {
                const atHome = this.current === 'home' && !this.levelsPage;
                const firstPage = this.tilePage === 0 && this.controlsPage === 0;
                this.keyboardNavigation = false;
                this.resetScrollPositions(!atHome);
                this.tilePage = 0; this.controlsPage = 0;
                if (atHome) this.prepareHome(firstPage);
                else {
                    if (this.themeDirty) this.applyTheme();
                    this.show('home', false);
                }
                this.constrainPopupAnchor();
            });
            this.scope.connect(menu, 'open-state-changed', (_menu, open: boolean) => {
                this.listenToStage(open);
                if (open) {
                    this.scope.cancel(this.warmUpTimer); this.warmUpTimer = 0;
                    this.scope.later(0, () => this.clearPointerFocus());
                    this.reposition();
                    this.mediaTimeline.update(this.mediaRow.visible && this.current === 'home');
                    this.readAfterPaint = true;
                }
                else {
                    this.readAfterPaint = false; this.scope.cancel(this.openRead); this.openRead = 0;
                    this.history.length = 0; this.cancelScrollRestore();
                    this.notificationCenter.setOpen(false);
                    this.batteryTooltip.hide();
                    this.cancelLevelInput();
                    menu.passEvents = false;
                    s.network.setListOpen(false, this);
                    this.mediaTimeline.update(false);
                    for (const service of Object.values(s)) service.forgetSeenError();
                }
            });
            this.scope.connect(menu.actor, 'paint', () => {
                if (this.pendingScroll && !this.scrollRestoreTimer)
                    this.scrollRestoreTimer = this.scope.later(0, () => {
                        const positions = this.pendingScroll;
                        this.scrollRestoreTimer = 0; this.pendingScroll = null;
                        if (!positions || !this.menu.isOpen) return;
                        this.applyScrollPositions(positions);
                    });
                if (!this.readAfterPaint) return;
                this.readAfterPaint = false;
                // Helpers may block during process creation; let the popup paint first.
                this.openRead = this.scope.later(0, () => {
                    this.openRead = 0;
                    if (!menu.isOpen) return;
                    s.power.readBrightness(true); s.power.keyboard.refreshDevices();
                    if (this.visible('media')) s.media.refresh();
                    s.displays.retry();
                    this.openRead = this.scope.later(AFTER_FADE, () => {
                        this.openRead = 0;
                        if (!menu.isOpen) return;
                        if (this.visible('printers')) s.printers.refresh();
                        if (this.visible('displays')) s.ddc.detect();
                    });
                });
            });
            let themeUpdate = 0;
            const refreshTheme = (): void => {
                this.invalidateTheme();
                if (!menu.isOpen) { this.warmUpLater(); return; }
                if (themeUpdate) this.scope.cancel(themeUpdate);
                themeUpdate = this.scope.later(0, () => {
                    themeUpdate = 0;
                    if (!menu.isOpen || !this.themeDirty) return;
                    this.applyTheme(); this.fit(); this.refresh();
                });
            };
            // Mapping the menu changes its actor style even when the theme is unchanged.
            const themeContext = St.ThemeContext?.get_for_stage?.(global.stage);
            this.scope.connect(themeContext ?? menu.actor, themeContext ? 'changed' : 'style-changed', refreshTheme);
            if (Main.themeManager) this.scope.connect(Main.themeManager, 'theme-set', refreshTheme);
            // Both signals above arrive before widgets restyle, so a probe then can read the previous
            // theme. The root's own restyle is the first moment its colors are current; re-apply only
            // when the foreground really changed (mapping and pseudo-classes also restyle the root).
            this.scope.connect(this.root, 'style-changed', () => {
                if (!menu.isOpen) return;
                // Read before mapping (on opening): themes sharing a text color differ only in accent,
                // so read again now that the styles are current.
                if (this.themeDirty || this.themeProbedHidden) { refreshTheme(); return; }
                try {
                    const color = this.root.get_theme_node().get_foreground_color();
                    if ([color.red, color.green, color.blue, color.alpha].join(',') !== this.themeForeground) refreshTheme();
                } catch (_error) { /* The next opening re-reads the theme. */ }
            });
        }
        /** What the home needs before it is shown; `firstPage`: it was left on its first tiles and levels. */
        private prepareHome(firstPage: boolean): void {
            this.preparedOnce = true;
            const themeChanged = this.themeDirty;
            if (themeChanged) this.applyTheme();
            const fitted = this.fit(!themeChanged);
            if (fitted || !firstPage) this.refresh();
            else this.refreshPendingContent();
        }
        /**
         * St works out a widget's style when it is first shown, about a millisecond each: 0.6 s for the first opening
         * after a login on a slow PC. Done beforehand in slices too short to notice, for what the home shows.
         */
        protected warmUpLater(): void {
            this.scope.cancel(this.warmUpTimer);
            this.warmUpTimer = this.scope.later(WARM_UP_DELAY, () => {
                // Right after loading, most tiles still wait for what their services have found since.
                this.refreshPendingContent();
                // Sizes are right only with the styles, and fitting a short screen changes some of them again.
                this.styleHome(() => {
                    if (this.preparedOnce) return;
                    this.prepareHome(true); this.styleHome();
                });
            });
        }
        private styleHome(done?: () => void): void {
            const styled = new WeakSet<object>();
            const slice = (): void => {
                this.warmUpTimer = 0;
                const end = GLib.get_monotonic_time() + WARM_UP_SLICE;
                // Rows can be replaced between slices, so each one walks the tree again and keeps no actor.
                const visit = (actor: Native): boolean => {
                    if (!styled.has(actor)) {
                        if (GLib.get_monotonic_time() >= end) return false;
                        styled.add(actor); actor.ensure_style?.();
                    }
                    return actor.get_children().every((child: Native) => !child.visible || visit(child));
                };
                if (!visit(this.menu.actor)) this.warmUpTimer = this.scope.later(WARM_UP_PAUSE, slice);
                else if (done) this.warmUpTimer = this.scope.later(WARM_UP_PAUSE, () => { this.warmUpTimer = 0; done(); });
            };
            slice();
        }
        /** The stage delivers every pointer move and key of the desktop, so it is heard only while open. */
        private listenToStage(listen: boolean): void {
            this.stopStageInput?.(); this.stopStageInput = null;
            if (!listen) return;
            const stage = new Scope(), detach = this.scope.add(() => stage.destroy());
            this.stopStageInput = () => { detach(); stage.destroy(); };
            stage.connect(global.stage, 'notify::key-focus', () => this.revealListFocus());
            // Clutter captures input on the stage, before buttons consume it.
            stage.connect(global.stage, 'captured-event', (_actor: Native, event: Native) => {
                const type = event.type();
                if (type === Clutter.EventType.BUTTON_RELEASE || type === Clutter.EventType.TOUCH_END) {
                    this.scope.later(0, () => this.clearPointerFocus());
                    return Clutter.EVENT_PROPAGATE;
                }
                if (![Clutter.EventType.KEY_PRESS, Clutter.EventType.BUTTON_PRESS, Clutter.EventType.TOUCH_BEGIN].includes(type)) return Clutter.EVENT_PROPAGATE;
                const source = event.get_source();
                if (!source || !this.menu.actor.contains(source)) return Clutter.EVENT_PROPAGATE;
                this.keyboardNavigation = type === Clutter.EventType.KEY_PRESS;
                this.clearPointerFocus();
                if (this.keyboardNavigation && this.current === 'notifications' &&
                    [Clutter.KEY_Tab, Clutter.KEY_ISO_Left_Tab].includes(event.get_key_symbol())) {
                    const back = event.get_key_symbol() === Clutter.KEY_ISO_Left_Tab || Boolean(event.get_state() & Clutter.ModifierType.SHIFT_MASK);
                    const focus = global.stage.get_key_focus();
                    this.root.navigate_focus(this.root.contains(focus) ? focus : null,
                        imports.gi.Gtk.DirectionType[back ? 'TAB_BACKWARD' : 'TAB_FORWARD'], true);
                    return Clutter.EVENT_STOP;
                }
                [this.tilePrevious, this.tileNext, ...this.tilePageDots.get_children(), this.output.selector, this.homeInput.selector,
                    this.brightness.selector, this.controlsPrevious, this.controlsNext, ...this.controlsDots.get_children()]
                    .find((button: Native) => button === global.stage.get_key_focus())
                    ?.highlightFocus(this.keyboardNavigation);
                return Clutter.EVENT_PROPAGATE;
            });
        }
        protected connectInputSignals(): void {
            for (const actor of [this.root, this.focusRest]) actor.connect('key-press-event', (_actor: Native, event: Native) => {
                if (event.get_key_symbol() === Clutter.KEY_Escape && (this.levelsPage || this.current !== 'home')) {
                    this.goBack(); return Clutter.EVENT_STOP;
                }
                // Leave Tab traversal to Cinnamon's native focus manager.
                return Clutter.EVENT_PROPAGATE;
            });
        }
        /** Session buttons: a 40px circle whose symbol is drawn at ~16px, the same weight as
         *  the tile and level icons, whatever size the icon theme needs for that. */
        protected sizeSessionIcons(): void {
            const size = opticalIconSize(this.sessionIcons.map(actor => actor.icon_name), 16, 24);
            const padding = Math.max(4, Math.round((40 - size) / 2));
            const radius = Math.ceil((size + 2 * padding) / 2);
            for (const actor of this.sessionIcons) {
                actor.icon_size = size; actor.set_style('padding: ' + padding + 'px; border-radius: ' + radius + 'px;');
            }
        }
        protected footerButton(image: string, title: string, callback: () => void): Native {
            // Sized to its circle and label (centered in the column): the click area is what is drawn.
            const button = new St.Button({ style_class: 'cc-session-button', can_focus: true, x_fill: true,
                x_expand: false, accessible_name: title });
            const box = new St.BoxLayout({ vertical: true, style_class: 'cc-session-content',
                y_align: Clutter.ActorAlign.CENTER });
            const imageActor = icon(image, 24); imageActor.x_align = Clutter.ActorAlign.CENTER;
            imageActor.add_style_class_name('cc-session-icon');
            this.sessionIcons.push(imageActor);
            const text = this.theme.label(title, 'cc-footer-label', true); text.x_align = Clutter.ActorAlign.CENTER;
            text.x_expand = false;
            box.add_actor(imageActor); box.add_actor(text); button.set_child(box);
            button.connect('clicked', () => { this.menu.close(); callback(); });
            return button;
        }
    }
}
