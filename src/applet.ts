// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export class ControlCenterPopupMenu extends AppletAPI.AppletPopupMenu {
        private positionWarned = false;
        constructor(launcher: Native, orientation: Native) { super(launcher, orientation); }
        open(animate = false): void {
            if (this.isOpen || this.actor.is_finalized()) return;
            this.actor.remove_all_transitions();
            // An interrupted native close leaves a fixed size on the menu actor.
            this.actor.set_size(-1, -1);
            const fade = animate && Main.wm.desktop_effects_menus && St.Settings.get().animations_enabled;
            this.actor.opacity = fade ? 0 : 255;
            this.emit('prepare-open');
            super.open(false);
            if (fade) {
                this.animating = true;
                this.actor.ease({ opacity: 255, duration: 120, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                    onComplete: () => { this.animating = false; } });
            }
        }
        panelGap(): number {
            const value = this.launcher?.option?.('popup-gap');
            return Number.isFinite(value) ? Math.round(clamp(value, 0, 32)) : 2;
        }
        _calculatePosition(): number[] {
            let position: number[] = [0, 0];
            try {
                const native = typeof super._calculatePosition === 'function' ? super._calculatePosition() :
                    this.launcher?.actor?.get_transformed_position?.();
                if (Array.isArray(native) && native.length === 2 && native.every(Number.isFinite)) position = [...native];
                const panel = this.launcher?.panel?.actor;
                if (!panel?.get_stage()) return position;
                const monitor = Main.layoutManager.findMonitorForActor(panel);
                if (!monitor) return position;
                let area = monitor;
                try { area = global.workspace_manager.get_active_workspace().get_work_area_for_monitor(monitor.index); }
                catch (_error) { /* Older compositors use monitor geometry. */ }
                const [x, y] = panel.get_transformed_position();
                const [panelWidth, panelHeight] = panel.get_transformed_size();
                const [, , width, height] = this.actor.get_preferred_size();
                // Native positioning assumes an edge panel; floating panels need their actual rectangle.
                const horizontal = this._orientation === St.Side.TOP || this._orientation === St.Side.BOTTOM;
                const gap = this.panelGap() * (global.ui_scale || 1);
                const node = this.actor.get_theme_node();
                const marginBefore = node.get_margin?.(horizontal ? St.Side.BOTTOM : St.Side.RIGHT) || 0;
                const marginAfter = node.get_margin?.(horizontal ? St.Side.TOP : St.Side.LEFT) || 0;
                const start = horizontal ? y : x, end = start + (horizontal ? panelHeight : panelWidth);
                const length = horizontal ? height : width;
                const requiredBefore = length + gap - marginBefore, requiredAfter = length + gap - marginAfter;
                const requiredSpace = length + gap - marginBefore - marginAfter;
                const before = start - (horizontal ? area.y : area.x);
                const after = (horizontal ? area.y + area.height : area.x + area.width) - end;
                const preferBefore = this._orientation === St.Side.BOTTOM || this._orientation === St.Side.RIGHT;
                this.sideFlipped = preferBefore ? before >= requiredSpace || (after < requiredSpace && before >= after)
                    : after < requiredSpace && before > after;
                position[horizontal ? 1 : 0] = this.sideFlipped ? start - requiredBefore : end + gap - marginAfter;
                // Clamp the visible edge on the opening axis, so theme margins do not impose a minimum gap.
                const minX = area.x - (horizontal ? 0 : marginAfter), minY = area.y - (horizontal ? marginAfter : 0);
                return [Math.round(clamp(position[0], minX, Math.max(minX, area.x + area.width - width + (horizontal ? 0 : marginBefore)))),
                    Math.round(clamp(position[1], minY, Math.max(minY, area.y + area.height - height + (horizontal ? marginBefore : 0))))];
            } catch (error) {
                if (!this.positionWarned) { this.positionWarned = true; report('optional popup positioning', error); }
                return position;
            }
        }
    }

    let sessionServices: Services | null = null;
    let serviceUsers = 0;
    const keyOwners = new Set<ControlCenterApplet>();
    function acquireServices(path: string): Services {
        if (!sessionServices) {
            const services = {} as Services;
            try {
                services.network = new NetworkService();
                services.bluetooth = new BluetoothService();
                services.audio = new AudioService();
                services.desktop = new DesktopService();
                services.notifications = new NotificationsService(false);
                services.displays = new DisplaysService();
                services.power = new PowerService();
                services.drives = new DrivesService(path);
                services.printers = new PrintersService(path);
                services.ddc = new DdcService();
                services.media = new MediaService();
                services.powerMode = new PowerModeService();
                services.airplane = new AirplaneService(services.network, services.bluetooth);
                sessionServices = services;
            } catch (error) {
                for (const service of Object.values(services)) service.destroy();
                throw error;
            }
        }
        serviceUsers++;
        return sessionServices;
    }
    function releaseServices(services: Services): void {
        if (services !== sessionServices || --serviceUsers > 0) return;
        for (const service of Object.values(services)) service.destroy();
        sessionServices = null;
    }

    export class ControlCenterApplet extends AppletAPI.Applet {
        private scope = new Scope();
        private services!: Services;
        private view!: ControlCenterView;
        private panelBox: Native;
        private panelIcons = new Map<string, Native>();
        private panelBatteryPercentage: Native;
        private panelNotificationCount: Native;
        private preferences: Native;
        private options: Record<string, Native> = {};
        private orientation: Native;
        private instance: number | string;
        private added = false;
        private refreshId = 0;
        menu: Native;
        menuManager: Native;
        private panelSignature = '';
        private panelBadgeWidths = new Map<Native, string>();
        private lastPanelTooltip = '';
        private batchingPreferences = false;
        private boundKey: string | null = null;
        private xletKey = false;
        constructor(metadata: Native, orientation: Native, height: number, instance: number | string) {
            super(orientation, height, instance);
            this.orientation = orientation; this.instance = instance;
            try {
                initTranslations(metadata.path);
                this.setAllowedLayout(AppletAPI.AllowedLayout.BOTH);
                this.set_applet_tooltip(_('Control Center'));
                const tooltip = this._applet_tooltip;
                if (tooltip?._tooltip) {
                    const show = tooltip.show;
                    tooltip.show = () => {
                        tooltip._tooltip.set_size(-1, -1);
                        show.call(tooltip);
                        if (tooltip.visible) constrainTooltip(tooltip._tooltip, Main.layoutManager.findMonitorForActor(this.actor));
                    };
                    this.scope.add(() => { tooltip.show = show; });
                }
                this.panelBox = new St.BoxLayout({ style_class: 'cc-panel-indicators', reactive: false });
                this.actor.add_actor(this.panelBox);
                this.panelBatteryPercentage = label('', 'applet-label');
                this.panelBatteryPercentage.x_expand = false;
                this.panelNotificationCount = label('', 'applet-label');
                this.panelNotificationCount.x_expand = false;
                migrateInstancePreferences(instance);
                this.preferences = new Settings.AppletSettings(this.options, metadata.uuid, instance);
                const keys = ['panel-mode', 'show-network', 'show-wifi', 'show-virtual-networks', 'show-bluetooth', 'show-vpn', 'show-audio', 'show-microphone',
                    'show-notifications', 'show-notification-center', 'show-nightlight', 'show-brightness', 'show-keyboard', 'show-drives', 'show-airplane', 'show-printers',
                    'show-displays', 'show-monitors', 'show-media', 'square-media-artwork', 'media-timeline-style', 'show-power-mode', 'show-battery-percentage', 'scroll-volume', 'key-open',
                    'accent-source', 'accent-color', 'tile-icon-style', 'tile-layout', 'shortcut-order', 'header-custom', 'header-icon', 'header-icon-size', 'header-text',
                    'popup-width', 'popup-height', 'popup-gap', 'flexible-height', 'footer-button-height', 'custom-shortcuts', 'buttons-per-page'];
                for (const key of keys) this.preferences.bind(key, key, () => {
                    if (!this.scope.alive || this.batchingPreferences) return;
                    if (this.added && key === 'key-open') this.bindKey();
                    if (key.startsWith('accent-') || key === 'media-timeline-style') {
                        if (this.menu?.isOpen) this.view?.applyTheme();
                        else this.view?.invalidateTheme();
                    }
                    if (key === 'show-displays') this.services?.ddc.setEnabled(this.enabled('displays'), this);
                    if (key === 'show-printers') this.services?.printers.setEnabled(this.enabled('printers'), this);
                    if (key === 'show-notification-center') {
                        this.services?.notifications.setEnabled(this.enabled('notification-center'), this);
                        this.view?.syncNotificationSetting();
                    }
                    if (['tile-layout', 'popup-width', 'popup-height', 'popup-gap', 'flexible-height', 'footer-button-height'].includes(key)) this.view?.fit();
                    this.view?.refresh(); this.refreshPanel();
                });
                this.menuManager = new PopupMenu.PopupMenuManager(this);
                this.menu = new ControlCenterPopupMenu(this, orientation);
                if (typeof this.menu.setCustomStyleClass === 'function') this.menu.setCustomStyleClass('cc-popup');
                else this.menu.actor.add_style_class_name('cc-popup');
                this.menuManager.addMenu(this.menu);
                this.menu.actor.add_style_class_name('cc-popup');
                this.services = acquireServices(metadata.path);
                this.services.notifications.setEnabled(this.enabled('notification-center'), this);
                this.scope.add(() => this.services.notifications.setEnabled(false, this));
                this.view = new ControlCenterView(this, this.menu, this.services, key => this.enabled(key));
                for (const service of Object.values(this.services)) this.scope.add(service.subscribe(() => this.queueRefresh()));
                this.services.ddc.setEnabled(this.enabled('displays'), this);
                this.scope.add(() => this.services.ddc.setEnabled(false, this));
                this.services.printers.setEnabled(this.enabled('printers'), this);
                this.scope.add(() => this.services.printers.setEnabled(false, this));
                this.scope.connect(this.actor, 'scroll-event', (_actor, event) => {
                    if (!this.options['scroll-volume'] || global.settings.get_boolean('panel-edit-mode') || !this.services.audio.hasOutput)
                        return Clutter.EVENT_PROPAGATE;
                    const direction = event.get_scroll_direction();
                    const step = direction === Clutter.ScrollDirection.UP ? 0.05 : direction === Clutter.ScrollDirection.DOWN ? -0.05 : 0;
                    if (!step) return Clutter.EVENT_PROPAGATE;
                    // Five points of 100% per notch, also when the range goes above 100%.
                    this.services.audio.setVolume(this.services.audio.volume + step / this.services.audio.outputScale);
                    return Clutter.EVENT_STOP;
                });
                this.scope.connect(Main.layoutManager, 'monitors-changed', () => {
                    this.view.reposition(true);
                    if (this.menu.isOpen) { this.view.fit(); this.view.refresh(); }
                });
                this.refreshPanel();
                global.log('[Control Center] ' + VERSION + ' loaded');
            } catch (error) {
                this.releaseResources();
                throw error;
            }
        }
        option(key: string): Native { return this.options[key]; }
        resetPopupSize(): void {
            if (!this.scope.alive) return;
            this.batchingPreferences = true;
            try {
                for (const key of ['popup-width', 'popup-height', 'popup-gap', 'flexible-height', 'footer-button-height', 'tile-layout', 'buttons-per-page'])
                    this.preferences.setValue(key, this.preferences.getDefaultValue(key));
            } finally {
                this.batchingPreferences = false;
            }
            this.view.fit(); this.view.refresh(); this.refreshPanel();
        }
        private enabled(key: string): boolean { return this.options['show-' + key] !== false; }
        private queueRefresh(): void {
            if (this.refreshId || !this.scope.alive) return;
            this.refreshId = this.scope.later(20, () => {
                this.refreshId = 0;
                this.refreshPanel();
                const unseen = Object.values(this.services).map(service => service.takeUnseenError()).filter(Boolean);
                // The closed menu is not repainted for every daemon event.
                if (this.menu.isOpen) this.view.refreshPendingContent();
                else for (const message of unseen) Main.notifyError(_('Control Center'), message);
            });
        }
        private bindKey(): void {
            const binding = this.options['key-open'] || '';
            if (binding === this.boundKey) return;
            const previousBinding = this.boundKey;
            const name = UUID + '-toggle-' + this.instance;
            const manager = Main.keybindingManager;
            const unbind = (): void => {
                if (this.xletKey) manager.removeXletHotKey(this, 'toggle');
                else manager.removeHotKey(name);
                this.xletKey = false; keyOwners.delete(this);
            };
            const cleanup = (): void => {
                manager.removeXletHotKey?.(this, 'toggle');
                manager.removeHotKey(name);
                this.xletKey = false; keyOwners.delete(this);
            };
            const apply = (target: string): void => {
                this.boundKey = target;
                if (!target) return;
                const callback = (): void => { if (this.scope.alive) this.menu.toggle(); };
                if (typeof manager.addXletHotKey === 'function' && typeof manager.removeXletHotKey === 'function') {
                    const shared = new Set([...keyOwners].filter(owner => owner.xletKey)
                        .reduce((keys, owner) => keys.concat((owner.boundKey || '').split('::')), [] as string[]));
                    // Xlet registration commits asynchronously; check unshared combinations through the native API first.
                    for (const key of target.split('::')) if (key && !shared.has(key)) {
                        const accepted = manager.addHotKey(name, key, callback);
                        manager.removeHotKey(name);
                        if (accepted === false) throw new Error('ShortcutUnavailable');
                    }
                    if (manager.addXletHotKey(this, 'toggle', target, callback) === false) throw new Error('ShortcutUnavailable');
                    this.xletKey = true; keyOwners.add(this);
                } else if (manager.addHotKey(name, target, callback) === false) throw new Error('ShortcutUnavailable');
            };
            unbind();
            try {
                apply(binding);
            } catch (error) {
                cleanup();
                this.boundKey = null;
                if (previousBinding && previousBinding !== binding) {
                    try { apply(previousBinding); }
                    catch (_restoreError) { cleanup(); this.boundKey = null; }
                }
                report('keyboard shortcut', error);
                Main.notifyError(_('Control Center'), _('Could not register the keyboard shortcut. It may already be in use.'));
            }
        }
        configureApplet(): void {
            if (!this.scope.alive) return;
            this.services.desktop.clearError();
            launch(['xlet-settings', 'applet', UUID, '-i', String(this.instance)], error => report('applet preferences', error));
        }
        private refreshPanel(): void {
            if (!this.panelBox || !this.services || !this.scope.alive) return;
            const s = this.services;
            const indicators: Indicator[] = [];
            const wired = this.enabled('network') && s.network.hasNonWifiHardware;
            const wifi = this.enabled('wifi') && s.network.hasWifi;
            if (this.enabled('power-mode') && s.powerMode.available && (s.powerMode.isPerformance || s.powerMode.isSaver))
                indicators.push({ id: 'power-mode', icon: s.powerMode.icon, text: _('Power mode') + ': ' + s.powerMode.label });
            if (wired || wifi)
                indicators.push({ id: 'network', icon: s.network.icon, text: _('Network') + ': ' + s.network.summary });
            if (this.enabled('airplane') && s.airplane.engaged)
                indicators.push({ id: 'airplane', icon: 'airplane-mode-symbolic', text: _('Airplane mode') + ': ' + _('On') });
            if (this.enabled('bluetooth') && s.bluetooth.powered)
                indicators.push({ id: 'bluetooth', icon: s.bluetooth.connectedCount > 0 ? 'bluetooth-active-symbolic' : 'bluetooth-symbolic',
                    text: _('Bluetooth') + ': ' + s.bluetooth.summary });
            if (this.enabled('vpn') && s.network.vpnActive)
                indicators.push({ id: 'vpn', icon: 'network-vpn-symbolic', text: _('VPN') + ': ' + _('Connected') });
            const backlight = this.enabled('brightness') && s.power.brightnessAvailable;
            const keyboard = this.enabled('keyboard') && s.power.keyboard.brightnessAvailable;
            const monitors = this.enabled('displays') ? s.ddc.displays.filter(display => display.ready && display.maximum > 0).length : 0;
            if (backlight || monitors)
                indicators.push({ id: 'brightness', icon: 'display-brightness-symbolic', text: _('Brightness') + ': ' +
                    (backlight ? percent(s.power.brightness) : plural('%d monitor', '%d monitors', monitors)) });
            else if (keyboard)
                indicators.push({ id: 'brightness', icon: 'keyboard-brightness-symbolic',
                    text: _('Keyboard backlight') + ': ' + percent(s.power.keyboard.brightness) });
            if (this.enabled('audio') && s.audio.hasOutput)
                indicators.push({ id: 'audio', icon: s.audio.icon, text: _('Volume') + ': ' + (s.audio.muted ? _('Muted') : s.audio.volumeText) });
            if (this.enabled('microphone') && s.audio.hasInput)
                indicators.push({ id: 'microphone', icon: s.audio.inputIcon,
                    text: _('Microphone') + ': ' + (s.audio.inputMuted ? _('Muted') : percent(s.audio.inputVolume)) });
            const notificationCount = this.enabled('notification-center') && s.notifications.available ? s.notifications.count : 0;
            if (notificationCount || (this.enabled('notifications') && s.desktop.dnd))
                indicators.push({ id: 'notifications', icon: s.desktop.dnd ? 'notifications-disabled-symbolic' :
                    'cinnamon-control-center-notifications-symbolic', text: notificationCount ?
                    plural('%d notification', '%d notifications', notificationCount) + (s.desktop.dnd ? ' · ' + _('Do not disturb') : '') : _('Do not disturb') });
            if (this.enabled('nightlight') && s.desktop.nightHighlight)
                indicators.push({ id: 'nightlight', icon: 'weather-clear-night-symbolic', text: _('Night light') + ': ' + s.desktop.nightState });
            if (s.power.hasBattery)
                indicators.push({ id: 'battery', icon: s.power.icon, text: s.power.batterySummary });
            if (this.enabled('printers') && s.printers.available &&
                (s.printers.jobCount || s.printers.needsAttention || s.printers.error))
                indicators.push({ id: 'printers', icon: s.printers.icon, text: _('Printers') + ': ' + s.printers.summary });
            if (this.enabled('media') && s.media.playing)
                indicators.push({ id: 'media', icon: 'media-playback-start-symbolic', text: _('Media player') + ': ' + s.media.title });
            // Wired and Wi-Fi share one status icon at the first visible network shortcut.
            const order: string[] = shortcutOrder(this.options['shortcut-order'])
                .filter(key => (key !== 'network' || wired) && (key !== 'wifi' || wifi))
                .map(key => key === 'wifi' ? 'network' : key);
            // Volume is not a tile: it goes just before the microphone so the two audio levels sit
            // together; brightness stays beside the battery (power group).
            const microphone = order.indexOf('microphone');
            if (microphone >= 0) order.splice(microphone, 0, 'audio'); else order.push('audio');
            order.push('brightness', 'battery', 'printers', 'media');
            indicators.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
            const mode: PanelMode = this.options['panel-mode'] === 'compact' ? 'compact' : 'grouped';
            const selected = mode === 'compact' && notificationCount ? indicators.filter(item => item.id === 'notifications') :
                selectIndicators(mode, indicators);
            this.panelNotificationCount.text = notificationCount ? (notificationCount > 99 ? '99+' : String(notificationCount)) : '';
            const batteryPercentage = this.options['show-battery-percentage'] !== false && s.power.batteryPercentAvailable && selected.some(item => item.id === 'battery');
            this.panelBatteryPercentage.text = batteryPercentage ? Math.round(s.power.batteryPercent) + '%' : '';
            const vertical = this.orientation === St.Side.LEFT || this.orientation === St.Side.RIGHT;
            this.panelBox.vertical = vertical;
            const size = this.getPanelIconSize(St.IconType.SYMBOLIC) || 16;
            const signature = selected.map(i => i.id + ':' + i.icon).join('|') + ':' + size + ':' + vertical + ':' + batteryPercentage + ':' + Boolean(notificationCount);
            if (signature !== this.panelSignature) {
                // Remove stale icons first, then re-add remaining ones in correct order.
                // Using set_child_at_index() causes a clutter_actor_iter_next age mismatch
                // when the actor tree is traversed concurrently during a paint cycle.
                this.panelSignature = signature;
                this.panelBadgeWidths.clear();
                this.panelBatteryPercentage.get_parent()?.remove_actor(this.panelBatteryPercentage);
                this.panelNotificationCount.get_parent()?.remove_actor(this.panelNotificationCount);
                const present = new Set(selected.map(i => i.id));
                for (const [id, image] of this.panelIcons) {
                    if (!present.has(id)) { image.destroy(); this.panelIcons.delete(id); }
                }
                for (const item of selected) {
                    let image = this.panelIcons.get(item.id);
                    if (!image) {
                        image = icon(item.icon, size); image.add_style_class_name('system-status-icon');
                        this.panelIcons.set(item.id, image);
                    } else {
                        this.panelBox.remove_actor(image);
                    }
                    setIcon(image, item.icon); image.icon_size = size;
                    image.set_style((vertical ? 'margin-top: ' : 'margin-left: ') + (item === selected[0] ? 0 : 3) + 'px;');
                    this.panelBox.add_actor(image);
                    if (item.id === 'notifications' && notificationCount) this.panelBox.add_actor(this.panelNotificationCount);
                    if (item.id === 'battery' && batteryPercentage) this.panelBox.add_actor(this.panelBatteryPercentage);
                }
            }
            const badgeScale = global.ui_scale || 1;
            for (const text of [this.panelBatteryPercentage, this.panelNotificationCount]) if (text.get_parent() && text.get_stage()) {
                const badgeKey = this.panelSignature + '\0' + badgeScale + '\0' + text.text;
                if (this.panelBadgeWidths.get(text) === badgeKey) continue;
                this.panelBadgeWidths.set(text, badgeKey);
                // The panel can retain an empty label's width; reserve the full themed text width.
                text.get_theme_node();
                const layout = text.clutter_text.get_layout().copy();
                layout.set_width(-1); layout.set_ellipsize(Pango.EllipsizeMode.NONE);
                layout.set_text(text.text, -1);
                text.set_style('min-width: ' + Math.ceil(layout.get_pixel_size()[0] / badgeScale) + 'px;');
            }
            const nextTooltip = [_('Control Center'), ...indicators.map(i => i.text)].join('\n');
            if (nextTooltip !== this.lastPanelTooltip) {
                this.lastPanelTooltip = nextTooltip;
                this.set_applet_tooltip(nextTooltip);
            }
        }
        on_applet_clicked(): void { this.menu?.toggle(); }
        on_applet_added_to_panel(): void {
            if (!this.scope.alive) return;
            this.added = true; this.bindKey(); this.refreshPanel(); this.view.reposition(true);
        }
        on_orientation_changed(orientation: Native): void {
            this.orientation = orientation;
            if (this.panelBox) { this.panelSignature = ''; this.refreshPanel(); }
            this.view?.reposition(true);
            if (this.menu?.isOpen) { this.view.fit(); this.view.refresh(); }
        }
        on_panel_height_changed(): void {
            if (this.panelBox) { this.panelSignature = ''; this.refreshPanel(); }
            this.view?.reposition(true);
            if (this.menu?.isOpen) { this.view.fit(); this.view.refresh(); }
        }
        on_panel_icon_size_changed(): void { this.on_panel_height_changed(); }
        on_applet_removed_from_panel(): void { this.releaseResources(); }
        private releaseResources(): void {
            if (!this.scope.alive) return;
            this.scope.destroy();
            if (this.xletKey) Main.keybindingManager.removeXletHotKey(this, 'toggle');
            else Main.keybindingManager.removeHotKey(UUID + '-toggle-' + this.instance);
            keyOwners.delete(this);
            this.menu?.close(false);
            this.view?.destroy();
            this.menu?.destroy();
            this.panelBatteryPercentage?.destroy();
            this.panelNotificationCount?.destroy();
            // Cinnamon makes these two for every applet and never destroys them. They would stay on the
            // stage after each reload, holding this whole instance in memory.
            try {
                this._applet_context_menu?.close?.(false);
                this._applet_context_menu?.destroy?.();
                this._applet_tooltip?.destroy?.();
            } catch (error) { report('panel leftovers', error); }
            if (this.services) releaseServices(this.services);
            this.preferences?.finalize();
            this.panelIcons.clear();
            global.log('[Control Center] resources released');
        }
    }
}
// Cinnamon's legacy loader requires this module-level entry point (no Node runtime).
function main(metadata: Native, orientation: Native, panelHeight: number, instanceId: number | string): Native {
    return new CC.ControlCenterApplet(metadata, orientation, panelHeight, instanceId);
}
