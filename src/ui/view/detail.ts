// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Network rows per step, and milliseconds between steps. */
    const WIFI_STEP = 3, WIFI_TICK = 30;
    /** Detail pages: actions, network, monitors and per-module content. */
    export abstract class ViewDetail extends ViewHome {
        // Implemented by upper layers.
        abstract show(view: ViewName, focus?: boolean, origin?: Native): void;
        protected abstract cancelLevelInput(): void;
        protected abstract openSettings(module: string): void;

        /** Completes a long network list a few rows at a time, once the page has finished sliding in. */
        private growWifiList(wait = AFTER_PAGE): void {
            if (this.wifiGrowth || !this.wifiList.incomplete) return;
            this.wifiGrowth = this.scope.later(wait, () => {
                this.wifiGrowth = 0;
                if (this.current !== 'wifi' || !this.menu.isOpen) return;
                this.wifiList.grow(WIFI_STEP);
                if (this.wifiList.incomplete) this.growWifiList(WIFI_TICK); else this.fitListScrolls();
            });
        }
        protected displayPage(view: ViewName, levelsPage: LevelsPage, focus: boolean, position?: NavigationPosition): void {
            const changed = this.current !== view;
            const transition = changed || this.levelsPage !== levelsPage;
            if (transition) { this.cancelLevelInput(); this.resetScrollPositions(); }
            // Keep keyboard focus within the popup before hiding the current page.
            // Cinnamon's PopupMenuManager closes menus when the focused actor
            // disappears or focus leaves the active menu (not only on outside clicks).
            if (transition && focus && this.menu.isOpen) this.settingsButton.grab_key_focus();
            this.current = view; this.levelsPage = levelsPage;
            if (changed) {
                this.scope.cancel(this.wifiGrowth); this.wifiGrowth = 0;
                if (view === 'wifi') {
                    // Enough to fill the page: a row takes about 50 px and the rest of the page about 180.
                    this.wifiList.startWith(Math.max(8, Math.ceil((this.availableHeight - 180) / 50)));
                }
            }
            if (transition) this.controlsPage = position?.controlsPage ?? 0;
            if (position) this.tilePage = position.tilePage;
            this.notificationCenter.setOpen(view === 'notifications');
            if (view !== 'home') this.batteryTooltip.hide();
            // Update back-button visibility BEFORE grab_key_focus so the actor
            // is visible when focus is requested (Cinnamon ignores focus on hidden actors).
            this.back.visible = view !== 'home';
            this.home.visible = view === 'home'; this.detail.visible = view !== 'home';
            this.footer.visible = view === 'home'; this.footerGroup.visible = view === 'home';
            this.networkPage.visible = view === 'network' || view === 'wifi';
            this.detailHelp.visible = view === 'nightlight' || view === 'notifications';
            this.bluetoothSwitch.actor.visible = view === 'bluetooth';
            this.detailScroll.visible = this.list.actor.visible = !['home', 'network', 'wifi', 'nightlight', 'notifications'].includes(view);
            this.monitorsScroll.visible = this.monitorsBox.visible = view === 'displays';
            this.displayModesHeader.visible = view === 'displays';
            this.detailSectionHeader.visible = this.detailSectionTitle.visible = view === 'vpn' || view === 'bluetooth' || view === 'virtual-networks' ||
                view === 'output' || view === 'input' || view === 'drives' || view === 'printers';
            this.quickToggle.visible = view === 'nightlight' || view === 'notifications';
            // Bluetooth-off is a real informational notice. VPN connectivity
            // is already represented by its saved-connection rows; showing a
            // second status card would repeat the same information.
            this.detailStatus.visible = view === 'bluetooth' &&
                (!this.services.bluetooth.available || !this.services.bluetooth.canTogglePower);
            this.detailEmpty.visible = false;
            this.wifiEmpty.visible = false;
            this.detailOutput.actor.visible = view === 'output' && this.services.audio.hasOutput;
            this.keyboardLevel.actor.visible = view === 'keyboard' && this.services.power.keyboard.maxLevel > KeyboardBacklightService.levelListMaximum;
            this.input.actor.visible = view === 'input' && this.services.audio.hasInput;
            const names: Record<ViewName, string> = { home: '', network: this.services.network.otherInterfaces.length ? _('Network') : _('Ethernet'), wifi: _('Wi-Fi'), 'power-mode': _('Power mode'), power: _('Energy'), bluetooth: _('Bluetooth'),
                vpn: _('VPN'), 'virtual-networks': _('Virtual networks'), output: _('Output devices'), input: _('Input devices'), drives: _('Removable devices'),
                nightlight: _('Night light'), keyboard: _('Keyboard backlight'), notifications:
                    this.visible('notification-center') ? _('Notifications') : _('Do not disturb'),
                printers: _('Print queue'), displays: _('Monitors') };
            this.title.text = names[view];
            // Focus lands on Back: a screen reader then also says which page this is.
            describe(this.back, names[view]);
            // The empty home label still balances the battery and settings on the right.
            this.title.visible = true;
            if (changed) {
                this.list.update([]);
                this.buildDetailActions();
                this.scope.cancel(this.pageRead);
                this.pageRead = view !== 'printers' ? 0 : this.scope.later(AFTER_PAGE, () => {
                    this.pageRead = 0;
                    if (this.menu.isOpen && !this.services.printers.busy) this.services.printers.refresh(true);
                });
            }
            if (transition) this.fit();
            // Back (or home) slides in from the leading side, a deeper page from the trailing side.
            if (transition && this.menu.isOpen)
                enterPage(view === 'home' ? this.home : this.detail, position || (view === 'home' && !levelsPage) ? -1 : 1);
            this.services.network.setListOpen(view === 'wifi' && this.menu.isOpen, this);
            this.refresh();
            if (focus && this.menu.isOpen) {
                const restored = this.levelsPage === levelsPage ? position : undefined;
                const tile = restored?.tileKey ? this.tileKeys.indexOf(restored.tileKey) : -1;
                if (tile >= 0 && view === 'home') {
                    const page = Math.floor(tile / this.pageSize());
                    if (page !== this.tilePage) { this.tilePage = page; this.reflow(this.tileKeys); }
                }
                if (restored) {
                    // Adjustments can still have the bounds from the previous allocation.
                    this.restoreScrollPositions(restored.scroll);
                }
                const origin = restored?.detailAction ? this.detailActions.get_children().find((button: Native) =>
                    button.accessible_name === restored.detailAction) : restored?.origin;
                const target = origin && !origin.is_finalized?.() && origin.can_focus && origin.visible &&
                    origin.mapped !== false && this.root.contains(origin) ? origin :
                    this.levelsPage ? this.levelsBack : view === 'home' ? this.settingsButton : this.back;
                (this.keyboardNavigation ? target : this.focusRest).grab_key_focus();
                if (target === origin) {
                    target.set_hover?.(false);
                    target.highlightFocus?.(this.keyboardNavigation);
                }
            }
        }
        protected addDetailAction(title: string, callback: (button: Native) => void, image = 'preferences-system-symbolic'): Native {
            const button = new St.Button({ style_class: 'cc-advanced-action', can_focus: true, x_fill: true,
                accessible_name: title });
            const content = new St.BoxLayout({ style_class: 'cc-advanced-content', x_expand: true });
            content.add_actor(icon(image, 15));
            content.add_actor(this.theme.label(title, 'cc-action-name'));
            content.add_actor(icon('go-next-symbolic', 12));
            button.set_child(content);
            button.set_style('width: ' + Math.max(80, this.inner - horizontalInset(button, 24)) + 'px;');
            button.connect('clicked', callback); this.detailActions.add_actor(button);
            return button;
        }
        /** A list refresh belongs to its section heading, not to the settings links at the bottom. */
        protected addRefreshAction(title: string, status: RefreshStatus, callback: () => void, header: Native): void {
            const action = new RefreshButton(title, status, callback);
            action.actor.add_style_class_name('cc-section-refresh');
            this.refreshActions.push(action); header.add_actor(action.actor);
        }
        protected buildDetailActions(): void {
            this.detailActions.destroy_all_children();
            for (const action of this.refreshActions) action.actor.destroy();
            this.refreshActions = []; this.networkLoginAction = null; this.energyAction = null;
            this.detailActions.add_actor(new St.BoxLayout({ style_class: 'cc-separator' }));
            const s = this.services;
            switch (this.current) {
                case 'network':
                    this.addRefreshAction(_('Refresh interfaces'), s.network.wiredRefresh, () => s.network.refreshInterfaces(), this.wiredHeader);
                    // falls through: the network view inherits the wifi login and settings actions
                case 'wifi':
                    this.networkLoginAction = this.addDetailAction(_('Sign in to network'), () => {
                        this.menu.close(); s.desktop.networkLogin(s.network.portalUri);
                    }, 'network-workgroup-symbolic');
                    this.networkLoginAction.visible = s.network.portal;
                    this.addDetailAction(_('Network settings'), () => this.openSettings('network')); break;
                case 'bluetooth':
                    this.addRefreshAction(_('Refresh paired devices'), s.bluetooth.listRefresh, () => s.bluetooth.refreshDevices(), this.detailSectionHeader);
                    this.addDetailAction(_('Pair or remove Bluetooth devices'), () => {
                        this.menu.close(); s.desktop.bluetoothManager();
                    }, 'bluetooth-active-symbolic'); break;
                case 'virtual-networks':
                    this.addDetailAction(_('Manage virtual networks'), () => { this.menu.close(); s.desktop.connectionEditor(); }); break;
                case 'vpn': this.addDetailAction(_('Manage VPN connections'), () => this.openSettings('network')); break;
                case 'printers':
                    if (optionalTool('system-config-printer'))
                        this.addDetailAction(_('Manage printers'), () => { this.menu.close(); s.printers.openManager(); }, 'printer-symbolic');
                    break;
                case 'displays':
                    this.addDetailAction(_('Display settings'), () => this.openSettings('display'), 'video-display-symbolic');
                    break;
                case 'power-mode':
                    this.energyAction = this.addDetailAction(_('Energy'), button => this.show('power', true, button), 'battery-symbolic');
                    this.energyAction.visible = s.power.batteryRows.length > 0;
                    this.addDetailAction(_('Power settings'), () => this.openSettings('power')); break;
                case 'power':
                    if (s.powerMode.available) this.addDetailAction(_('Power mode'), button => this.show('power-mode', true, button), s.powerMode.icon);
                    this.addDetailAction(_('Power settings'), () => this.openSettings('power')); break;
                case 'keyboard':
                    this.addDetailAction(_('Power settings'), () => this.openSettings('power')); break;
                case 'nightlight':
                    this.addDetailAction(_('Night light settings'), () => this.openSettings('nightlight')); break;
                case 'notifications':
                    this.addDetailAction(_('Notification settings'), () => this.openSettings('notifications')); break;
                case 'drives':
                    this.addDetailAction(_('Removable device settings'), () => this.openSettings('default')); break;
                case 'output': case 'input': this.addDetailAction(_('Sound settings'), () => this.openSettings('sound')); break;
            }
        }
        protected syncDisplayRefresh(): void {
            const states = [...(this.services.displays.available ? [this.services.displays.listRefresh] : []),
                ...(this.services.ddc.available ? [this.services.ddc.listRefresh] : [])];
            this.displayRefreshStatus.phase = states.some(status => status.phase === 'running') ? 'running' :
                states.some(status => status.phase === 'error') ? 'error' : states.some(status => status.phase === 'done') ? 'done' : 'idle';
            this.displayRefreshStatus.message = states.filter(status => status.phase === 'error').map(status => status.message).filter(Boolean).join('\n');
            this.displayRefreshButton.update();
        }
        protected refreshMonitors(): void {
            const ddc = this.services.ddc;
            const displays = this.services.displays, choices = displays.choices;
            const brightnessDisplays = ddc.displays.filter(display => display.ready && display.maximum > 0);
            this.list.update(choices.map(choice => ({ key: 'mode:' + choice.mode, name: choice.name, detail: choice.detail,
                    icon: 'video-display-symbolic', active: choice.active, rowAction: true, enabled: !choice.active && !displays.busy,
                    actionLabel: choice.active ? _('Selected') : _('Select'),
                    action: () => { this.menu.close(false); displays.select(choice.mode); } })));
            this.setControlVisible(this.detailScroll, choices.length > 0);
            put(this.list.actor, 'visible', choices.length > 0);
            this.connectedDisplays.update(displays.monitors.map(monitor => ({ key: 'monitor:' + monitor.connector, name: monitor.name,
                detail: [monitor.detail, [monitor.port, monitor.primary ? _('Primary display') : ''].filter(Boolean).join(' · ')].filter(Boolean).join('\n'),
                wrapDetail: true, icon: 'video-display-symbolic' })));
            put(this.connectedDisplaysHeader, 'visible', displays.available || ddc.available);
            put(this.connectedDisplays.actor, 'visible', displays.monitors.length > 0);
            put(this.monitorBrightnessHeading, 'visible', brightnessDisplays.length > 0);
            put(this.detailSectionTitle, 'visible', false);
            put(this.displayModesHeader, 'visible', choices.length > 0);
            const shortcut = displays.shortcut;
            put(this.displayShortcut, 'text', shortcut);
            put(this.displayShortcut, 'accessible_name', _('Switch displays') + ': ' + shortcut);
            put(this.displayShortcut, 'visible', Boolean(shortcut));
            put(this.detailHelp, 'visible', false);
            this.setControlVisible(this.monitorsScroll, displays.available || ddc.available);
            put(this.monitorsBox, 'visible', displays.available || ddc.available);
            const buses = new Set(brightnessDisplays.map(display => display.bus));
            for (const [bus, control] of this.monitorLevels) {
                if (!buses.has(bus)) {
                    if (control.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                    control.actor.destroy(); this.monitorLevels.delete(bus);
                }
            }
            for (const display of brightnessDisplays) {
                let control = this.monitorLevels.get(display.bus);
                if (!control) {
                    control = new LevelControl(display.name, (value, target) => ddc.setBrightness(display.bus, value, target),
                        null, null, this.menu, undefined, this.theme);
                    control.fit(this.inner);
                    this.monitorsBox.add_actor(control.actor);
                    this.monitorLevels.set(display.bus, control);
                    control.applyAccent(this.levelAccent);
                }
                // The same name as in the connected displays list (matched by EDID), not ddcutil's model code.
                control.setTitle(displays.nameFor(display.identity) || display.name);
                control.update(display.maximum ? display.value / display.maximum : 0,
                    'display-brightness-symbolic', '', false, undefined, display);
                enable(control.slider.actor, display.ready && !ddc.scanning);
            }
            const empty = !displays.monitors.length && !brightnessDisplays.length;
            put(this.detailEmpty, 'visible', empty);
            put(this.detailEmptyTitle, 'text', _('Display settings'));
            put(this.detailEmptyInfo, 'text', _('Manage connected displays in Cinnamon settings.'));
            this.detailEmptyIcon.icon_name = 'display-brightness-symbolic';
        }
        protected refreshNetwork(): void {
            const s = this.services.network;
            const wireless = this.current === 'wifi';
            if (this.networkLoginAction) {
                put(this.networkLoginAction, 'visible', s.portal);
                enable(this.networkLoginAction, this.services.desktop.canOpenUri);
            }
            const networkingOff = s.ready && !s.networkingEnabled;
            const focus = global.stage.get_key_focus();
            if (!networkingOff && focus && this.networkPowerSwitch.actor.contains(focus)) this.back.grab_key_focus();
            put(this.networkPowerSwitch.actor, 'visible', networkingOff);
            this.networkPowerSwitch.update(_('Networking'), s.networkingEnabled ? _('On') : _('Off'),
                s.networkingEnabled ? 'network-wired-symbolic' : 'network-offline-symbolic',
                s.networkingTarget, s.ready);
            const wired = wireless ? [] : s.wiredRows.reduce((rows, row) => rows.concat(s.profileRows(row)), [] as NetworkRow[]);
            const other = wireless ? [] : s.otherInterfaces;
            for (const actor of [this.wiredHeader, this.wiredHeading]) put(actor, 'visible', !wireless && (wired.length > 0 || other.length > 0));
            const showWired = wired.length > 0 || other.length > 0;
            this.setControlVisible(this.wiredScroll, showWired);
            put(this.wiredList.actor, 'visible', showWired);
            this.wiredList.update([...wired.map(row => ({ ...row,
                name: _('Ethernet'),
                detail: cleanLabel(row.device?.get_iface(), _('Wired interface')) + ' · ' + row.detail,
                actionLabel: row.active ? _('Disconnect') : row.connecting ? _('Cancel') : _('Connect'),
                // Connecting is safe via the whole row; keep a distinct button
                // for disconnecting an active wired link to avoid accidents.
                rowAction: !row.active && !row.connecting,
                actionIcon: row.active || row.connecting ? 'window-close-symbolic' : 'list-add-symbolic',
                action: () => {
                    s.activate(row, (device, ap) => {
                        this.menu.close(); this.services.desktop.advancedNetwork(device, ap);
                    });
                }
            })), ...other.map(row => ({ ...row, actionLabel: _('Network settings'), rowAction: true,
                action: () => this.openSettings('network') }))]);
            const adapters = s.wifiAdapters;
            this.setControlVisible(this.wifiToggle, wireless && adapters.length > 0);
            const wifiSummary = !s.networkingEnabled ? _('Networking is off') :
                !s.hardwareEnabled ? _('Blocked by hardware') :
                adapters.map(a => a.name + ' · ' + a.detail).join(' / ');
            this.wifiSwitch.update(_('Wi-Fi'), wifiSummary,
                s.wifiEnabled ? 'network-wireless-symbolic' : 'network-wireless-disabled-symbolic',
                s.wifiTarget && s.hardwareEnabled && s.networkingEnabled,
                s.ready && s.networkingEnabled && s.hardwareEnabled);
            put(this.wifiAdapterLabel, 'visible', !s.ready || (wireless ? !adapters.length : !wired.length && !other.length));
            put(this.wifiAdapterLabel, 'text', !s.ready ? _('NetworkManager is unavailable.') :
                wireless ? _('No Wi-Fi adapters detected.') : _('No wired interfaces detected.'));
            const hasNetworks = wireless && adapters.length > 0 && s.networkingEnabled && s.wifiEnabled && s.hardwareEnabled;
            this.setControlVisible(this.wifiNetworksHeader, hasNetworks);
            this.setControlVisible(this.wifiScroll, hasNetworks);
            put(this.wifiList.actor, 'visible', hasNetworks);
            enable(this.refreshNetworksAction, s.ready && hasNetworks);
            const networks = hasNetworks ? s.rows.filter(r => r.kind === 'wifi')
                .reduce((rows, row) => rows.concat(s.profileRows(row)), [] as NetworkRow[]) : [];
            if (this.wifiList.exceeds(networks.length)) this.wifiList.resize(this.listWidth(this.wifiScroll, true));
            this.wifiList.update(networks.map(row => ({ ...row,
                actionLabel: row.active ? _('Disconnect') : row.connecting ? _('Cancel') : _('Connect'),
                // Connected = check; secured = padlock; open = no end glyph.
                trailingIcon: row.secure ? 'system-lock-screen-symbolic' : undefined,
                rowAction: true,
                action: () => {
                    s.activate(row, (device, ap) => {
                        this.menu.close(); this.services.desktop.advancedNetwork(device, ap);
                    });
                }
            })));
            this.growWifiList();
            put(this.wifiEmpty, 'visible', hasNetworks && !networks.length);
            put(this.wifiEmptyTitle, 'text', s.wifiRefresh.phase === 'running' ? _('Searching for Wi-Fi networks...') : _('No nearby networks'));
            put(this.wifiEmptyInfo, 'text', s.wifiRefresh.phase === 'error' ? s.wifiRefresh.message : _('Try refreshing the network list.'));
        }
        protected renderStatus(): void {
            const s = this.services;
            if (this.current === 'bluetooth') {
                this.detailStatusIcon.icon_name = s.bluetooth.powered ? 'bluetooth-active-symbolic' : 'bluetooth-disabled-symbolic';
                put(this.detailStatusTitle, 'text', !s.bluetooth.available ? _('Bluetooth unavailable') :
                    s.bluetooth.powered ? _('Bluetooth is on') : _('Bluetooth is off'));
                put(this.detailStatusInfo, 'text', s.bluetooth.powered ?
                    (s.bluetooth.connectedCount ? s.bluetooth.summary : _('No devices connected')) :
                    s.bluetooth.canTogglePower ? _('Turn on Bluetooth to see paired devices.') :
                        _('Bluetooth Manager can manage the adapter and pairing.'));
            }
            put(this.detailStatusInfo, 'visible', Boolean(this.detailStatusInfo.text));
        }
        protected refreshDetail(drivesRows = this.services.drives.rows): void {
            const s = this.services;
            this.renderStatus();
            this.setControlVisible(this.bluetoothSwitch.actor, this.current === 'bluetooth' && s.bluetooth.available);
            if (this.current === 'bluetooth') {
                this.bluetoothSwitch.update(_('Bluetooth'), s.bluetooth.powerBusy ? _('Changing...') : s.bluetooth.summary,
                    s.bluetooth.powered ? 'bluetooth-active-symbolic' : 'bluetooth-disabled-symbolic',
                    s.bluetooth.powered, s.bluetooth.canTogglePower && !s.bluetooth.powerBusy);
                put(this.detailStatus, 'visible', !s.bluetooth.available || !s.bluetooth.canTogglePower);
            }
            let help = '';
            put(this.quickToggle, 'visible', this.current === 'nightlight' || this.current === 'notifications');
            if (this.current === 'nightlight') {
                this.detailSwitch.update(_('Night light'), s.desktop.nightState,
                    s.desktop.nightEnabled ? 'weather-clear-night-symbolic' : 'weather-clear-symbolic',
                    s.desktop.nightEnabled, s.desktop.canToggleNightLight);
                help = (s.desktop.canToggleNightLight ? _('Adjust the schedule and color temperature in Cinnamon settings.') : _('Managed by system policy'));
            } else if (this.current === 'notifications') {
                this.detailSwitch.update(_('Do not disturb'), s.desktop.dnd ? _('On') : _('Off'),
                    'notifications-disabled-symbolic', s.desktop.dnd, s.desktop.canToggleNotifications);
                if (!s.desktop.canToggleNotifications) help = _('Managed by system policy');
            }
            if (help) put(this.detailHelp, 'text', help);
            put(this.detailHelp, 'visible', Boolean(help));
            if (this.current === 'network' || this.current === 'wifi') { put(this.detailEmpty, 'visible', false); this.refreshNetwork(); return; }
            if (this.current === 'displays') { this.refreshMonitors(); return; }
            let entries: ListEntry[] = [];
            let section = '';
            let emptyTitle = '';
            let emptyInfo = '';
            let emptyIcon = 'dialog-information-symbolic';
            switch (this.current) {
                case 'keyboard':
                    const keyboard = s.power.keyboard, keyboardTarget = keyboard.brightnessTarget;
                    entries = keyboard.levels.map(level => ({ key: String(level.value), name: level.name,
                        detail: level.value === 0 ? _('Off') : '', icon: 'keyboard-brightness-symbolic', active: level.active, rowAction: true,
                        enabled: !level.active && !s.power.keyboard.busy,
                        actionLabel: level.active ? _('Selected') : _('Select'),
                        action: () => keyboard.setLevel(level.value, keyboardTarget) }));
                    if (keyboard.devices.length > 1) entries.unshift(...keyboard.devices.map(device => ({
                        key: device.path, name: device.name, detail: device.active ? _('Selected') : '',
                        icon: 'input-keyboard-symbolic', active: device.active, rowAction: true,
                        enabled: !device.active && !keyboard.busy, actionLabel: _('Select'),
                        action: () => keyboard.selectDevice(device.path)
                    })));
                    if (keyboard.maxLevel <= KeyboardBacklightService.levelListMaximum) {
                        if (this.keyboardLevel.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                        this.keyboardLevel.cancelInput();
                    }
                    put(this.keyboardLevel.actor, 'visible', keyboard.maxLevel > KeyboardBacklightService.levelListMaximum);
                    if (this.keyboardLevel.actor.visible)
                        this.keyboardLevel.update(keyboard.brightness, 'keyboard-brightness-symbolic', '', false, keyboard.brightnessLabel, keyboardTarget);
                    section = _('Brightness levels');
                    emptyTitle = _('Keyboard backlight unavailable');
                    emptyInfo = _('No supported keyboard backlight was detected.');
                    emptyIcon = 'keyboard-brightness-symbolic'; break;
                case 'power-mode':
                    entries = s.powerMode.modes.map(mode => ({ key: mode.id, name: mode.name, detail: mode.detail, wrapDetail: true,
                        icon: mode.icon, active: mode.active, rowAction: true,
                        enabled: !mode.active && !s.powerMode.busy,
                        actionLabel: mode.active ? _('Selected') : _('Select'),
                        action: () => s.powerMode.setProfile(mode.id) }));
                    if (s.powerMode.degradation) entries.unshift({ key: 'degraded', name: _('Performance limited'),
                        detail: s.powerMode.degradation, icon: 'dialog-warning-symbolic', wrapDetail: true });
                    entries.push(...s.powerMode.holds.map(hold => ({ ...hold, wrapDetail: true })));
                    section = _('Power mode');
                    emptyTitle = _('Power profiles unavailable');
                    emptyInfo = _('Check that power-profiles-daemon is running.');
                    emptyIcon = 'power-profile-balanced-symbolic'; break;
                case 'power':
                    entries = s.power.batteryRows.map(row => ({ ...row, wrapDetail: true,
                        enabled: !s.power.busy,
                        actionLabel: row.canLimit ? (row.busy ? _('Changing...') : row.limited ? _('Disable charge limit') : _('Enable charge limit')) : '',
                        actionIcon: row.limited ? 'battery-full-charged-symbolic' : 'battery-good-symbolic',
                        action: () => s.power.setChargeLimit(row.key, !row.limited) }));
                    section = _('Batteries and devices');
                    emptyTitle = _('No batteries detected');
                    emptyInfo = _('Battery devices will appear when connected.');
                    emptyIcon = 'battery-missing-symbolic'; break;
                case 'virtual-networks':
                    entries = s.network.virtualRows.map(row => !row.profile ? { ...row, enabled: undefined } : { ...row,
                        actionLabel: row.active ? _('Disconnect') : row.connecting ? _('Cancel') : _('Connect'),
                        actionIcon: row.active || row.connecting ? 'window-close-symbolic' : 'list-add-symbolic',
                        rowAction: true,
                        action: () => s.network.activate(row, () => {}) });
                    section = _('Interfaces');
                    emptyTitle = _('No active virtual networks');
                    emptyIcon = 'network-workgroup-symbolic'; break;
                case 'vpn':
                    entries = s.network.vpnRows.map(row => ({ ...row,
                        actionLabel: row.active ? _('Disconnect') : row.connecting ? _('Cancel') : _('Connect'),
                        actionIcon: row.active || row.connecting ? 'window-close-symbolic' : 'list-add-symbolic',
                        rowAction: true,
                        action: () => s.network.activate(row, () => {}) }));
                    section = _('Saved connections');
                    emptyTitle = _('No saved VPN connections');
                    emptyInfo = _('Add a VPN connection in Network Settings.');
                    emptyIcon = 'network-vpn-symbolic'; break;
                case 'bluetooth':
                    entries = s.bluetooth.devices.map(device => ({ key: device.path, name: device.name,
                        detail: (device.blocked ? _('Blocked') : s.bluetooth.deviceAction(device.path) === 'connecting' ? _('Connecting...') :
                            s.bluetooth.deviceAction(device.path) === 'disconnecting' ? _('Disconnecting...') : device.connected ? _('Connected') : _('Paired')) +
                            (device.battery !== null ? ' · ' + device.battery + '%' : '') +
                            (s.bluetooth.adapterCount > 1 ? ' · ' + device.adapterName : ''),
                        icon: device.icon, active: device.connected,
                        connecting: s.bluetooth.deviceAction(device.path) === 'connecting',
                        enabled: device.available && !device.blocked && !s.bluetooth.powerBusy,
                        actionLabel: !device.generic && !device.connected ? _('Manage services') : s.bluetooth.deviceAction(device.path) === 'connecting' ? _('Cancel') :
                            s.bluetooth.deviceAction(device.path) === 'disconnecting' ? _('Connect') :
                            device.connected ? _('Disconnect') : s.bluetooth.powered && !device.blocked ? _('Connect') : '',
                        actionIcon: device.connected ? 'window-close-symbolic' : 'list-add-symbolic',
                        rowAction: device.available && !device.blocked,
                        status: !device.available ? _('Adapter is off') : device.blocked ? _('Blocked') : '',
                        action: () => {
                            if (!device.generic && !device.connected) { this.menu.close(false); s.desktop.bluetoothManager(); }
                            else {
                                const pending = s.bluetooth.deviceAction(device.path);
                                // Connecting may require Blueman's external authentication agent.
                                if (pending ? pending === 'disconnecting' : !device.connected) this.menu.close(false);
                                s.bluetooth.toggleDevice(device);
                            }
                        } }));
                    entries.push(...s.bluetooth.devices.filter(d => d.services && (d.generic || d.connected)).map(device => ({
                        key: device.path + ':services', name: device.name, detail: _('Manage services'),
                        icon: device.icon, rowAction: true, actionLabel: _('Manage services'),
                        action: () => { this.menu.close(); s.desktop.bluetoothManager(); }
                    })));
                    section = _('Paired devices');
                    emptyTitle = _('No paired devices');
                    emptyInfo = _('Pair a device using Bluetooth Manager.');
                    emptyIcon = 'bluetooth-disabled-symbolic'; break;
                case 'output': case 'input': {
                    const input = this.current === 'input';
                    const pending = s.audio.pendingSelection(input);
                    entries = s.audio.devices(input).map(device => ({ key: String(device.id), name: device.name,
                        detail: pending === device.id ? _('Changing...') : device.active ? _('Active device') : device.detail,
                        icon: input ? 'audio-input-microphone-symbolic' : 'audio-speakers-symbolic', active: device.active,
                        rowAction: true, enabled: !device.active && pending === undefined,
                        actionLabel: pending === device.id ? _('Changing...') : device.active ? _('Selected') : _('Select'),
                        actionIcon: 'object-select-symbolic',
                        action: () => s.audio.select(device.id, input) }));
                    section = input ? _('Recording devices') : _('Playback devices');
                    emptyTitle = _('No audio devices');
                    emptyInfo = _('Connect an audio device or check your sound settings.');
                    emptyIcon = 'audio-card-symbolic';
                    if (!(input && s.audio.hasInput)) {
                        if (this.input.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                        this.input.cancelInput();
                    }
                    put(this.input.actor, 'visible', input && s.audio.hasInput);
                    if (input && s.audio.hasInput) this.input.update(s.audio.inputVolume,
                        s.audio.inputIcon, '', s.audio.inputMuted, undefined, s.audio.inputVolumeTarget);
                    if (!(!input && s.audio.hasOutput)) {
                        if (this.detailOutput.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                        this.detailOutput.cancelInput();
                    }
                    put(this.detailOutput.actor, 'visible', !input && s.audio.hasOutput);
                    if (!input && s.audio.hasOutput) {
                        this.detailOutput.setScale(s.audio.outputScale);
                        this.detailOutput.update(s.audio.volume, s.audio.icon, '', s.audio.muted, s.audio.volumeText, s.audio.volumeTarget);
                    }
                    break;
                }
                case 'printers':
                    entries = s.printers.printers.map(printer => ({ key: 'printer:' + printer.id, name: printer.name,
                        detail: printer.detail, icon: printer.warning ? 'printer-error-symbolic' : 'printer-symbolic',
                        wrapDetail: true, rowAction: true, enabled: optionalTool('system-config-printer'),
                        trailingIcon: 'go-next-symbolic',
                        actionLabel: _('Open this printer queue'),
                        action: () => { this.menu.close(); s.printers.openManager(printer.id); } }));
                    entries.push(...s.printers.jobs.map(job => ({ key: job.key, name: job.name,
                        detail: printJobState(job.state) + ' · ' + job.detail,
                        icon: job.warning ? 'printer-error-symbolic' : 'printer-symbolic', wrapDetail: true,
                        trailingIcon: 'go-next-symbolic',
                        rowAction: true, enabled: optionalTool('system-config-printer'), actionLabel: _('Open this printer queue'),
                        action: () => { this.menu.close(); s.printers.openManager(job.printer); } })));
                    if (s.printers.truncated) entries.push({ key: 'more', name: _('List limited'),
                        detail: plural('%d print job', '%d print jobs', s.printers.jobCount), icon: 'view-more-symbolic',
                        rowAction: true, enabled: optionalTool('system-config-printer'), actionLabel: _('Manage printers'),
                        action: () => { this.menu.close(); s.printers.openManager(); } });
                    section = !s.printers.ready && entries.length ? _('Last known printer status') : _('Printers and jobs');
                    emptyTitle = s.printers.busy ? _('Loading print queue...') :
                        s.printers.ready ? _('No printers or pending jobs') : _('Printing service unavailable');
                    emptyInfo = s.printers.listRefresh.message || _('New print jobs will appear here.');
                    emptyIcon = 'printer-symbolic'; break;
                case 'drives':
                    entries = drivesRows.map(row => ({ key: row.key, name: row.name,
                        detail: [row.device || '', !row.mounted ? _('Not mounted') : row.eject ? _('Safely remove this device') : _('Mounted')]
                            .filter(Boolean).join(' · '),
                        icon: 'drive-removable-media-symbolic', actionLabel: !row.enabled ? '' : !row.mounted ? _('Mount') : row.eject ? _('Eject') : _('Unmount'),
                        actionIcon: 'media-eject-symbolic',
                        // Release the popup grab for native password and safe-removal dialogs.
                        enabled: row.enabled && !s.drives.busy, action: () => {
                            this.menu.close(false); this.scope.later(0, () => s.drives.operate(row));
                        } }));
                    section = _('Removable devices');
                    emptyTitle = _('No removable devices');
                    emptyInfo = _('Removable storage devices will appear when connected.');
                    emptyIcon = 'drive-removable-media-symbolic'; break;
            }
            put(this.detailSectionTitle, 'text', section);
            // A heading that only repeats the page title right above it adds nothing.
            for (const actor of [this.detailSectionHeader, this.detailSectionTitle]) put(actor, 'visible', Boolean(section) && section !== this.title.text &&
                !(this.current === 'bluetooth' && !s.bluetooth.powered && !entries.length));
            if (!entries.length && this.list.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            this.list.update(entries);
            put(this.detailEmpty, 'visible', Boolean(section) && !entries.length &&
                !(this.current === 'keyboard' && s.power.keyboard.brightnessAvailable) &&
                !(this.current === 'bluetooth' && !s.bluetooth.powered));
            put(this.detailEmptyTitle, 'text', emptyTitle);
            put(this.detailEmptyInfo, 'text', emptyInfo);
            this.detailEmptyIcon.icon_name = emptyIcon;
        }
    }
}
