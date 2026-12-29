// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Home page: header, media card, level controls and monitor levels. */
    export abstract class ViewHome extends ViewLayout {
        // Implemented by upper layers.
        abstract refresh(): void;
        protected abstract displayPage(view: ViewName, levelsPage: LevelsPage, focus: boolean, position?: NavigationPosition): void;
        protected abstract goBack(): void;
        protected abstract navigationPosition(origin?: Native): NavigationPosition;

        protected showLevelPage(page: LevelsPage): void {
            if (this.levelsPage === page) return;
            if (!page) { this.goBack(); return; }
            const level = page === 'input' ? this.homeInput : page === 'brightness' ? this.brightness : this.output;
            if (this.menu.isOpen)
                this.history.push(this.navigationPosition(level.selector));
            this.displayPage('home', page, true);
        }
        protected selectControlsPage(page: number, dot = false): void {
            if (page < 0 || page >= this.controlsPages.length) return;
            const forward = page > this.controlsPage, changed = page !== this.controlsPage;
            this.controlsPage = page; this.refresh();
            if (changed && this.menu.isOpen) enterPage(this.levelsBox, forward ? 1 : -1);
            const button = forward ? this.controlsNext : this.controlsPrevious;
            const target = dot ? this.controlsDots.get_children().find((item: Native) => item.pageIndex === page) :
                button.can_focus ? button : forward ? this.controlsPrevious : this.controlsNext;
            if (this.menu.isOpen) (this.keyboardNavigation && target ? target : this.focusRest).grab_key_focus();
            target?.highlightFocus(this.keyboardNavigation);
        }
        protected updateMediaArt(url: string): void {
            const square = this.owner.option('square-media-artwork') === true;
            const uiScale = global.ui_scale || 1;
            if (url === this.mediaArtUrl && square === this.mediaArtSquare && uiScale === this.mediaArtScale) return;
            this.mediaArtScope.destroy(); this.mediaArtScope = new Scope();
            this.mediaArtUrl = url;
            this.mediaArtSquare = square;
            this.mediaArtScale = uiScale;
            // Start square (most album art); wide artwork widens the box once it has loaded.
            this.mediaArtWidth = 64;
            this.mediaArt.set_size(Math.round(64 * uiScale), Math.round(64 * uiScale));
            this.mediaArt.style_class = square ? 'cc-media-art-square' : '';
            this.mediaArt.visible = Boolean(url);
            this.mediaArt.destroy_all_children();
            if (url) this.mediaArt.set_child(icon('audio-x-generic-symbolic', 28));
            this.fit();
            if (!url) return;
            try {
                const widthLimit = Math.round((square ? 56 : 88) * uiScale), heightLimit = Math.round((square ? 56 : 64) * uiScale);
                // Keep request dimensions stable: Cinnamon shares pending loads for the same URI.
                const texture = St.TextureCache.get_default().load_uri_async(url, Math.round(88 * uiScale), -1);
                this.mediaArtScope.add(() => texture.destroy());
                let ready = false;
                const loaded = (): void => {
                    if (ready || !this.scope.alive || this.mediaArtUrl !== url ||
                        this.mediaArtSquare !== square || this.mediaArtScale !== uiScale) return;
                    if (texture.opacity > 0) {
                        const [, , width, height] = texture.get_preferred_size();
                        if (width <= 0 || height <= 0) return;
                        const scale = Math.min(1, widthLimit / width, heightLimit / height);
                        texture.request_mode = Clutter.RequestMode.HEIGHT_FOR_WIDTH;
                        texture.set_size(width * scale, height * scale);
                        ready = true;
                        // The box takes the artwork's own width, so square covers sit on the
                        // card's inner line instead of floating in a wide box.
                        const boxWidth = square ? 64 : Math.max(64, Math.min(88, Math.round(width * scale / uiScale)));
                        if (boxWidth !== this.mediaArtWidth) {
                            this.mediaArtWidth = boxWidth;
                            this.mediaArt.set_size(Math.round(boxWidth * uiScale), Math.round(64 * uiScale)); this.fit();
                        }
                        this.mediaArt.destroy_all_children(); this.mediaArt.set_child(texture);
                    }
                };
                this.mediaArtScope.connect(texture, 'notify::opacity', loaded);
                loaded();
            } catch (_error) { /* Keep the themed placeholder when artwork is unavailable. */ }
        }
        protected refreshHeader(): void {
            const home = this.current === 'home';
            const custom = this.owner.option('header-custom') === true;
            const requestedSize = this.owner.option('header-icon-size');
            const size = custom && Number.isFinite(requestedSize) ? Math.round(clamp(requestedSize, 16, 48)) : 24;
            this.homeIcon.icon_size = size;
            put(this.homeIcon, 'visible', home);
            this.title.set_style('min-width: 0px; max-width: ' + Math.max(20,
                this.width - (home && this.batteryBox.visible ? 160 : 80) -
                (this.notificationCenter.button.visible ? 64 : 0) - (home ? size - 24 : 0)) + 'px;');
            if (!home) return;
            put(this.title, 'text', custom ? cleanLabel(this.owner.option('header-text')) : '');
            let name = custom ? this.owner.option('header-icon') : '';
            if (!name) {
                try {
                    const menus = imports.ui.appletManager.getRunningInstancesForUuid('menu@cinnamon.org');
                    const menu = menus.find((item: Native) => item.panel && item.panel === this.owner.panel) || menus[0];
                    name = menu?.menuCustom && menu.menuIcon ? menu.menuIcon : '';
                } catch (_error) { /* Other menus and older Cinnamon use the standard fallback. */ }
                if (!name) {
                    try { name = global.settings.get_string('app-menu-icon-name'); }
                    catch (_error) { /* Distribution settings are optional. */ }
                }
            }
            if (typeof name !== 'string' || !name || name.length > 4096 || /[\x00-\x1f\x7f]/.test(name)) name = 'start-here-symbolic';
            if (name === this.headerIconSource) return;
            this.headerIconSource = name;
            if (!name.startsWith('/')) {
                let found = false;
                try { found = Boolean(imports.gi.Gtk.IconTheme.get_default().lookup_icon(name, 24, 0)); }
                catch (_error) { /* Without an icon theme the standard icon is used. */ }
                this.setHomeIcon(found ? name : 'start-here-symbolic');
                return;
            }
            // The picture can be on a slow or network folder: ask without stopping the panel, then show it.
            const file = Gio.File.new_for_path(name);
            file.query_info_async('standard::type', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, this.scope.cancellable,
                (_file: Native, result: Native) => {
                    if (!this.scope.alive || name !== this.headerIconSource) return;
                    try { file.query_info_finish(result); } catch (_error) { this.setHomeIcon('start-here-symbolic'); return; }
                    this.setHomeIcon(name, new Gio.FileIcon({ file }));
                });
        }
        private setHomeIcon(name: string, picture: Native = null): void {
            if (picture) this.homeIcon.gicon = picture; else this.homeIcon.icon_name = name;
            this.homeIcon.icon_type = name.includes('-symbolic') ? St.IconType.SYMBOLIC : St.IconType.FULLCOLOR;
        }
        protected refreshOutputPicker(): void {
            const s = this.services.audio, input = this.levelsPage === 'input';
            const shown = this.current === 'home' && ['output', 'input'].includes(this.levelsPage);
            for (const actor of [this.outputScroll, this.outputPicker.actor]) put(actor, 'visible', shown);
            if (!shown) { this.outputPicker.update([]); return; }
            const pending = s.pendingSelection(input);
            this.outputPicker.update(s.devices(input).map(device => ({
                key: String(device.id), name: device.name, detail: pending === device.id ? _('Changing...') : device.detail,
                icon: input ? 'audio-input-microphone-symbolic' : 'audio-speakers-symbolic', active: device.active,
                rowAction: true, actionLabel: pending === device.id ? _('Changing...') : device.active ? _('Selected') : _('Select'),
                enabled: !device.active && pending === undefined,
                action: () => { s.select(device.id, input); this.showLevelPage(''); }
            })));
        }
        protected fitHomeLevels(): void {
            const main = this.levelsPage === '';
            const s = this.services.audio;
            const audioChoices = main ? [
                ...(this.visible('audio') && s.hasOutput ? [this.output] : []),
                ...(this.visible('microphone') && s.hasInput ? [this.homeInput] : [])
            ] : [];
            const brightChoices = main || this.levelsPage === 'brightness' ? this.brightnessChoices : [];
            const bodyWidth = this.inner;
            const gap = 12;
            const minimums = new Map([...audioChoices, ...brightChoices].map(control => [control, control.minimumWidth]));
            const required = (levels: LevelControl[]): number => levels.reduce((sum, level) => sum + minimums.get(level)!, 0);
            const fits = (audio: LevelControl[], brightness: LevelControl[]): boolean =>
                required(audio) + required(brightness) + (audio.length && brightness.length ? gap : 0) <= bodyWidth;
            let sharedAudio = audioChoices;
            if (audioChoices.length === 2 && brightChoices.length && !fits(audioChoices, brightChoices.slice(0, 1)) &&
                fits([this.output], brightChoices.slice(0, 1))) sharedAudio = [this.output];
            const brightPerPage = brightChoices.length > 1 && fits(sharedAudio, brightChoices.slice(0, 2)) ? 2 : 1;
            this.controlsPages = [];
            if (brightChoices.length && fits(sharedAudio, brightChoices.slice(0, 1))) {
                for (let i = 0; i < brightChoices.length; i += brightPerPage)
                    this.controlsPages.push({ audio: sharedAudio, brightness: brightChoices.slice(i, i + brightPerPage) });
                if (sharedAudio !== audioChoices) this.controlsPages.push({ audio: [this.homeInput], brightness: [] });
            } else {
                const audioPerPage = fits(audioChoices, []) ? 2 : 1;
                for (let i = 0; i < audioChoices.length; i += audioPerPage)
                    this.controlsPages.push({ audio: audioChoices.slice(i, i + audioPerPage), brightness: [] });
                const separateBrightness = fits([], brightChoices.slice(0, 2)) ? 2 : 1;
                for (let i = 0; i < brightChoices.length; i += separateBrightness)
                    this.controlsPages.push({ audio: [], brightness: brightChoices.slice(i, i + separateBrightness) });
            }
            this.controlsPage = Math.min(this.controlsPage, Math.max(0, this.controlsPages.length - 1));
            const { audio, brightness } = this.controlsPages[this.controlsPage] || { audio: [], brightness: [] };
            for (const control of [this.output, this.homeInput, this.brightness, ...this.homeMonitorLevels.values()]) {
                const shown = audio.includes(control) || brightness.includes(control);
                if (!shown && control.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                if (!shown) control.cancelInput();
                put(control.actor, 'visible', shown);
            }
            const controls = [...audio, ...brightness];
            const count = controls.length;
            const available = Math.max(0, Math.floor(bodyWidth) - (audio.length && brightness.length ? gap : 0));
            const extra = (available - required(controls)) / Math.max(1, count);
            const rawWidths = controls.map(level => count === 1 ? available :
                extra < 0 ? available / count : minimums.get(level)! + extra);
            const widths = new Map<LevelControl, number>();
            if (count > 0) {
                let remaining = available;
                controls.forEach((level, index) => {
                    const base = Math.max(0, Math.floor(rawWidths[index]));
                    widths.set(level, base);
                    remaining -= base;
                });
                for (let index = 0; remaining > 0; index = (index + 1) % count, remaining--)
                    widths.set(controls[index], widths.get(controls[index])! + 1);
            }
            const audioWidth = audio.reduce((total, level) => total + widths.get(level)!, 0);
            const brightWidth = brightness.reduce((total, level) => total + widths.get(level)!, 0);
            this.brightnessWidth = brightWidth;
            put(this.levelsBox, 'visible', count > 0);
            this.levelsBox.set_style('width: ' + bodyWidth + 'px;');
            put(this.audioCard, 'visible', audio.length > 0); put(this.brightnessCard, 'visible', brightness.length > 0);
            this.audioCard.set_style('width: ' + audioWidth + 'px;');
            this.brightnessCard.set_style('width: ' + brightWidth + 'px;');
            this.brightnessControls.set_style('width: ' + brightWidth + 'px;');
            this.brightnessScroll.set_style('width: ' + brightWidth + 'px; max-width: ' + brightWidth + 'px;');
            // Deliberate: several levels (volume, microphone, brightness) stand as vertical columns, so a
            // stack of same-direction bars never reads as endless controls (worse with the media player
            // above). A single level has no such risk and is laid out horizontally.
            for (const level of controls) { level.setCompact(count === 1); level.fit(widths.get(level)!); }
            this.refreshControlsPager();
        }
        protected refreshControlsPager(): void {
            const pages = this.controlsPages.length;
            const count = Math.max(1, Math.min(7, Math.floor((this.inner - 88) / 26)));
            const first = Math.max(0, Math.min(this.controlsPage - Math.floor(count / 2), pages - count));
            const last = Math.min(pages, first + count), range = first + ':' + last;
            if (range !== this.controlsDotRange) {
                const restore = this.controlsDots.contains(global.stage.get_key_focus());
                if (restore) this.settingsButton.grab_key_focus();
                this.controlsDots.destroy_all_children();
                for (let index = first; index < last; index++) {
                    const dot = new St.Button({ style_class: 'cc-page-dot', can_focus: true, track_hover: true,
                        accessible_role: Atk.Role.TOGGLE_BUTTON });
                    dot.pageIndex = index; dot.set_child(new St.Bin({ style_class: 'cc-page-dot-mark' }));
                    this.trackPagerFocus(dot);
                    dot.connect('clicked', (_dot: Native, button: number) => {
                        if (button !== undefined) this.keyboardNavigation = button === 0;
                        this.selectControlsPage(index, true);
                    });
                    this.controlsDots.add_actor(dot);
                }
                this.controlsDotRange = range;
                if (restore && this.keyboardNavigation) this.controlsDots.get_children().find((dot: Native) => dot.pageIndex === this.controlsPage)?.grab_key_focus();
            }
            for (const dot of this.controlsDots.get_children()) {
                put(dot, 'accessible_name', _('Page {0} of {1}').replace('{0}', String(dot.pageIndex + 1)).replace('{1}', String(pages)));
                setChecked(dot, dot.pageIndex === this.controlsPage);
                const mark = dot.get_children()[0]; this.theme.paintActive(mark, mark, dot.pageIndex === this.controlsPage);
            }
            if (pages <= 1 && this.controlsPager.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.controlsPager, 'visible', pages > 1);
            enable(this.controlsPrevious, this.controlsPage > 0); enable(this.controlsNext, this.controlsPage < pages - 1);
        }
        protected fitBrightnessScroll(): void {
            if (!this.brightnessCard.visible) return;
            // The card keeps its natural height beside the volume card: short screens shrink the
            // home and then scroll the popup body, never a second area inside this card.
            put(this.brightnessScroll, 'vscrollbar_policy', St.PolicyType.NEVER);
            this.brightnessScroll.set_style('width: ' + this.brightnessWidth + 'px; max-width: ' + this.brightnessWidth + 'px;');
            const width = this.brightnessWidth;
            this.brightnessControls.set_style('width: ' + width + 'px;');
            const controls = this.brightnessChoices.filter(control => control.actor.visible);
            const count = controls.length;
            if (count > 0) {
                const base = Math.floor(width / count), remainder = width - base * count;
                controls.forEach((control, index) => control.fit(base + (index < remainder ? 1 : 0)));
            }
        }
        protected setControlVisible(actor: Native, visible: boolean, fallback = this.current === 'home' ? this.settingsButton : this.back): void {
            if (!visible && this.menu.isOpen && actor.contains(global.stage.get_key_focus())) fallback.grab_key_focus();
            put(actor, 'visible', visible);
        }
        protected refreshHomeLevels(): void {
            const s = this.services, native = this.visible('brightness') && s.power.brightnessAvailable;
            const output = this.visible('audio') && s.audio.hasOutput, input = this.visible('microphone') && s.audio.hasInput;
            const externalEnabled = this.visible('displays');
            const external = externalEnabled && s.ddc.displays.some(display => display.ready && display.maximum > 0);
            if (this.current === 'home' && ((this.levelsPage === 'output' && !output) || (this.levelsPage === 'input' && !input) ||
                (this.levelsPage === 'brightness' && (!native || !externalEnabled || (!external && !s.ddc.scanning))))) {
                if (this.menu.isOpen) this.settingsButton.grab_key_focus();
                const last = this.history[this.history.length - 1];
                if (last?.view === 'home') {
                    this.history.pop();
                    this.resetScrollPositions();
                    this.tilePage = last.tilePage;
                    this.controlsPage = last.controlsPage;
                    this.restoreScrollPositions(last.scroll);
                }
                this.levelsPage = '';
            }
            const main = this.levelsPage === '';
            const outputCaption = s.audio.pendingSelection() === undefined ? s.audio.outputName : _('Changing...');
            this.output.setScale(s.audio.outputScale);
            this.output.update(s.audio.volume, s.audio.icon, outputCaption, s.audio.muted, s.audio.volumeText, s.audio.volumeTarget);
            this.output.setPickerAvailable(s.audio.devices().length > 1);
            this.output.setPickerLabel();
            const inputCaption = s.audio.pendingSelection(true) === undefined ? s.audio.inputName : _('Changing...');
            this.homeInput.update(s.audio.inputVolume, s.audio.inputIcon, inputCaption, s.audio.inputMuted, undefined, s.audio.inputVolumeTarget);
            this.homeInput.setPickerAvailable(s.audio.devices(true).length > 1);
            this.homeInput.setPickerLabel(_('Input devices') + ': ' + inputCaption);
            const externalGroup = !native || this.levelsPage === 'brightness';
            const builtins = s.displays.monitors.filter(monitor => monitor.builtin && monitor.active);
            // A short caption: "Monitores externos" did not fit the narrow level column.
            this.brightness.update(s.power.brightness, 'display-brightness-symbolic', external ? _('Monitors') :
                builtins.length === 1 ? builtins[0].name : _('Screen'), false, undefined, s.power.brightnessTarget);
            if ((!native || !external) && this.brightness.selector.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            this.brightness.setPickerAvailable(native && external);
            this.brightness.setPickerLabel(_('Show monitor brightness'));
            this.refreshHomeMonitors();
            // Power.Screen reports one shared level; physical monitor metadata does not add controls.
            this.brightnessChoices = !externalGroup ? [this.brightness] :
                externalEnabled ? [...this.homeMonitorLevels.values()] : [];
            const hasLevels = output || input || this.brightnessChoices.length > 0;
            this.setControlVisible(this.levelsPanel, hasLevels, this.settingsButton);
            put(this.levelsDivider, 'visible', hasLevels);
            this.setControlVisible(this.levelsHeader, !main, this.settingsButton);
            put(this.levelsTitle, 'text', this.levelsPage === 'brightness' ? _('External monitors') :
                this.levelsPage === 'input' ? _('Input devices') : _('Output devices'));
            describe(this.levelsBack, this.levelsTitle.text);
            this.refreshOutputPicker(); this.fitHomeLevels();
        }
        refreshPendingContent(): void {
            // A service can change before its coalesced notification is delivered.
            if (Object.values(this.services).some((service, index) => service.changeVersion !== this.renderedVersions[index]))
                this.refresh();
        }
        protected activateCustom(id: string): void {
            if (!this.scope.alive) return;
            const row = customShortcuts(this.owner.option('custom-shortcuts')).find(row => row.id === id && row.enabled);
            if (!row) return;
            this.menu.close(); this.services.desktop.runCustom(row);
        }
        protected refreshHomeMonitors(): void {
            const ddc = this.services.ddc;
            const displays = ddc.displays.filter(display => display.ready && display.maximum > 0);
            const buses = new Set(displays.map(display => display.bus));
            for (const [bus, control] of this.homeMonitorLevels) {
                if (!buses.has(bus)) {
                    if (control.actor.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
                    control.actor.destroy(); this.homeMonitorLevels.delete(bus);
                }
            }
            const names = new Map<string, number>(), seen = new Map<string, number>();
            const nameOf = (display: DdcDisplay): string => this.services.displays.nameFor(display.identity) || display.name;
            for (const display of displays) names.set(nameOf(display), (names.get(nameOf(display)) || 0) + 1);
            for (const display of displays) {
                const name = nameOf(display);
                const index = (seen.get(name) || 0) + 1; seen.set(name, index);
                const caption = (names.get(name) || 0) > 1 ? name + ' · ' + index : name;
                let control = this.homeMonitorLevels.get(display.bus);
                if (!control) {
                    control = new LevelControl(_('Brightness'), (value, target) => ddc.setBrightness(display.bus, value, target),
                        null, null, this.menu, 'display-brightness-symbolic', this.theme, null, true);
                    this.brightnessControls.add_actor(control.actor); this.homeMonitorLevels.set(display.bus, control);
                    control.setTrack(this.levelTrack);
                    control.applyAccent(this.levelAccent);
                }
                control.setTitle(_('Brightness'), _('Brightness') + ': ' + caption);
                control.update(display.value / display.maximum, 'display-brightness-symbolic', caption, false, undefined, display);
                enable(control.slider.actor, !ddc.scanning);
            }
        }
    }
}
