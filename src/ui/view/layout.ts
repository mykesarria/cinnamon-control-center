// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    /** Popup geometry, tile pagination and scroll handling. */
    /** Matches .cc-root: right padding and spacing between its rows. */
    const ROOT_PADDING = 14, ROOT_SPACING = 10;
    /** Space between the cards and the thin body scrollbar drawn in the root's margin. */
    const BAR_GAP = 5;
    /** Level track: full, the shortest that still avoids scrolling, and the length kept when scrolling anyway. */
    const FULL_TRACK = 128, MIN_TRACK = 66, SCROLL_TRACK = 72;
    const trackFor = (excess: number): number =>
        FULL_TRACK - excess >= MIN_TRACK ? Math.floor(FULL_TRACK - excess) : SCROLL_TRACK;
    export abstract class ViewLayout extends ViewState {
        private rootMinHeight = 0;
        /** The state after the last complete home fit; the same state needs no new fit. */
        private fittedHome = '';
        /** Height the dense home saves, by everything that decides it; see `densityKey`. */
        protected denseSavings = new Map<string, number>();
        // Implemented by upper layers.
        protected abstract fitBrightnessScroll(): void;
        protected abstract fitHomeLevels(): void;

        protected reflow(keys: string[]): void {
            this.tileKeys = keys;
            if (this.current !== 'home') return;
            const count = this.pageSize();
            const pages = Math.max(1, Math.ceil(keys.length / count));
            this.tilePage = Math.min(this.tilePage, pages - 1);
            if (pages === 1 && this.menu.isOpen && this.tilePager.contains(global.stage.get_key_focus())) this.settingsButton.grab_key_focus();
            put(this.tilePager, 'visible', pages > 1);
            const first = Math.max(0, Math.min(this.tilePage - 3, pages - 7));
            const last = Math.min(pages, first + 7);
            const dotRange = first + ':' + last;
            if (dotRange !== this.tileDotRange) {
                const restore = this.menu.isOpen && this.tilePageDots.contains(global.stage.get_key_focus());
                if (restore) this.settingsButton.grab_key_focus();
                this.tilePageDots.destroy_all_children();
                for (let index = first; index < last; index++) {
                    const dot = new St.Button({ style_class: 'cc-page-dot', can_focus: true, track_hover: true,
                        accessible_role: Atk.Role.TOGGLE_BUTTON });
                    dot.pageIndex = index;
                    dot.set_child(new St.Bin({ style_class: 'cc-page-dot-mark' }));
                    this.trackPagerFocus(dot);
                    dot.connect('clicked', (_dot: Native, button: number) => {
                        this.keyboardNavigation = button !== undefined ? button === 0 : true;
                        this.selectTilePage(index);
                        this.tilePageDots.get_children().find((current: Native) => current.pageIndex === index)
                            ?.highlightFocus(this.keyboardNavigation);
                    });
                    this.tilePageDots.add_actor(dot);
                }
                this.tileDotRange = dotRange;
                if (restore && pages > 1) this.tilePageDots.get_children()[this.tilePage - first]?.grab_key_focus();
            }
            for (const dot of this.tilePageDots.get_children()) {
                put(dot, 'accessible_name', _('Page {0} of {1}').replace('{0}', String(dot.pageIndex + 1)).replace('{1}', String(pages)));
                setChecked(dot, dot.pageIndex === this.tilePage);
                const mark = dot.get_children()[0];
                this.theme.paintActive(mark, mark, dot.pageIndex === this.tilePage);
            }
            enable(this.tilePrevious, this.tilePage > 0);
            enable(this.tileNext, this.tilePage < pages - 1);
            keys = keys.slice(this.tilePage * count, (this.tilePage + 1) * count);
            const signature = this.columns + ':' + keys.join('|');
            if (signature === this.layoutKey) { this.resizeTiles(); return; }
            this.layoutKey = signature;
            const focus = global.stage.get_key_focus();
            const restoreFocus = this.menu.isOpen && focus && this.grid.contains(focus);
            if (restoreFocus) this.settingsButton.grab_key_focus();
            for (const tile of this.tiles.values()) {
                const parent = tile.actor.get_parent(); if (parent) parent.remove_actor(tile.actor);
            }
            this.grid.destroy_all_children();
            keys.forEach((key, index) => {
                this.grid.add(this.tiles.get(key)!.actor, {
                    row: Math.floor(index / this.columns), col: index % this.columns,
                    x_expand: true, x_fill: true, y_fill: true
                });
            });
            // Keep both table columns when a page has only one control.
            if (keys.length === 1 && this.columns === 2)
                this.grid.add(new St.Bin({ reactive: false, can_focus: false }), { row: 0, col: 1 });
            this.resizeTiles();
            this.grid.visible = keys.length > 0;
            this.gridEmpty.visible = keys.length === 0;
            if (restoreFocus && this.grid.contains(focus) && focus.can_focus) focus.grab_key_focus();
        }
        protected trackPagerFocus(button: Native): void {
            // Native pointer focus persists after a click; only keyboard focus keeps the highlight.
            // Hover background is handled by the .cc-page-dot:hover CSS rule;
            // keyboard focus uses the :focus pseudo-class via add_style_pseudo_class.
            const highlight = (): void => { if (!button.reactive) button.set_hover(false); };
            button.highlightFocus = (focused: boolean): void => {
                button.change_style_pseudo_class('focus', focused);
            };
            button.connect('notify::hover', highlight);
            button.connect('notify::reactive', () => {
                // Disabled arrows can miss the pointer leave event at a page boundary.
                highlight();
            });
            button.connect('key-focus-in', () => button.highlightFocus(this.keyboardNavigation));
            button.connect('key-focus-out', () => button.highlightFocus(false));
        }
        protected clearPointerFocus(): void {
            const focus = global.stage.get_key_focus();
            if (this.menu.isOpen && !this.keyboardNavigation && focus !== this.focusRest && focus !== this.menu.actor && this.menu.actor.contains(focus))
                this.focusRest.grab_key_focus();
        }
        protected pageSize(): number {
            const value = this.owner.option('buttons-per-page');
            const requested = Math.round(clamp(Number.isFinite(value) ? value : 6, 1, 12));
            if (this.current !== 'home' || !this.mediaRow.visible) return requested;
            const scale = global.ui_scale || 1;
            const height = (actor: Native): number => actor.visible && actor.get_stage() ? actor.get_preferred_size()[3] / scale : 0;
            const font = this.title.clutter_text.get_layout().copy();
            font.set_width(-1); font.set_text('Ag', -1);
            // Reserve two title lines and a state line; detached pages have no theme node.
            const row = Math.max(this.owner.option('tile-layout') === 'tall' ? 88 : 60,
                Math.ceil(font.get_pixel_size()[1] * 3 / scale) + 19) + 8;
            // Leave the complete player visible before scrolling the level controls.
            const fixed = height(this.header) + height(this.errorBox) + height(this.footerGroup) +
                height(this.mediaRow) + 100;
            const rows = Math.max(1, Math.floor((this.availableHeight - fixed) / row));
            return Math.min(requested, rows * this.columns);
        }
        protected changeTilePage(offset: number): void {
            this.selectTilePage(this.tilePage + offset);
            if (!this.scope.alive || !this.tilePager.visible) return;
            const button = offset > 0 ? this.tileNext : this.tilePrevious;
            (this.keyboardNavigation ? (button.can_focus ? button : offset > 0 ? this.tilePrevious : this.tileNext) : this.focusRest).grab_key_focus();
        }
        protected selectTilePage(page: number): void {
            if (!this.scope.alive) return;
            const pages = Math.max(1, Math.ceil(this.tileKeys.length / this.pageSize()));
            const previous = this.tilePage;
            this.tilePage = Math.max(0, Math.min(pages - 1, page));
            this.reflow(this.tileKeys);
            if (this.tilePage !== previous && this.menu.isOpen) enterPage(this.grid, this.tilePage - previous);
            if (!this.keyboardNavigation) { this.focusRest.grab_key_focus(); return; }
            if (!this.tilePager.visible) { this.settingsButton.grab_key_focus(); return; }
            this.tilePageDots.get_children().find((dot: Native) => dot.pageIndex === this.tilePage)?.grab_key_focus();
        }
        protected resizeTiles(): void {
            const cell = Math.floor((this.inner - (this.columns - 1) * 8) / this.columns);
            // Keep automatic width responsiveness, but use the alpha.9 compact
            // height by default. Taller tiles are explicitly opt-in only.
            const roomy = this.owner.option('tile-layout') === 'tall';
            for (const tile of this.tiles.values()) tile.fit(cell, roomy, this.denseHome);
            // St.Table averages homogeneous rows; give every visible card the same minimum.
            // Count the other pages too: one two-line title must not resize the popup on every page change.
            const height = Math.max(0, ...this.tileKeys.map(key => this.tiles.get(key)?.naturalHeight || 0));
            for (const tile of this.tiles.values()) if (tile.actor.get_parent() === this.grid) tile.matchHeight(height);
        }
        protected popupInsets(): { width: number; height: number } {
            let width = 0, height = 0;
            // Theme padding, borders and margins belong to the menu, outside our root.
            for (const actor of [this.menu.actor, this.menu.box]) {
                if (!actor) continue;
                const node = actor.get_theme_node();
                width += (node.get_horizontal_padding?.() || 0);
                height += (node.get_vertical_padding?.() || 0);
                for (const side of [St.Side.TOP, St.Side.BOTTOM])
                    height += (node.get_border_width?.(side) || 0) + (node.get_margin?.(side) || 0);
                for (const side of [St.Side.LEFT, St.Side.RIGHT])
                    width += (node.get_border_width?.(side) || 0) + (node.get_margin?.(side) || 0);
            }
            return { width: width / (global.ui_scale || 1), height: height / (global.ui_scale || 1) };
        }
        fit(reuseGeometry = false): boolean {
            const panel = this.owner.panel?.actor;
            const source = panel?.get_stage() ? panel : this.owner.actor.get_stage() ? this.owner.actor : null;
            const monitor = (source && Main.layoutManager.findMonitorForActor(source)) || Main.layoutManager.primaryMonitor;
            if (!monitor) return false;
            const scale = global.ui_scale || 1;
            const previousHeight = this.availableHeight, previousWidth = this.width;
            let area = monitor;
            try { area = global.workspace_manager.get_active_workspace().get_work_area_for_monitor(monitor.index); }
            catch (_error) { /* Older compositors use monitor geometry. */ }
            const chrome = this.popupInsets();
            const vertical = this.owner.orientation === St.Side.LEFT || this.owner.orientation === St.Side.RIGHT;
            const extraGap = Math.max(0, this.menu.panelGap() - 2);
            const available = area.width / scale - (vertical ? extraGap : 0);
            this.availableHeight = Math.max(120, area.height / scale - chrome.height - 4 - (vertical ? 0 : extraGap));
            const size = (key: string, low: number, high: number): number => {
                const value = this.owner.option(key);
                return Math.round(clamp(Number.isFinite(value) ? value : this.owner.preferences.getDefaultValue(key), low, high));
            };
            // Flexible by default; a custom minimum must never hide overflowing controls.
            this.width = Math.floor(Math.max(154, Math.min(size('popup-width', 320, 800), available - chrome.width - 32)));
            if (this.width !== previousWidth || this.availableHeight !== previousHeight) { this.bodyOverflow = false; this.bodyMaxHeight = 0; }
            const flexible = this.owner.option('flexible-height') !== false;
            const height = flexible ? 0 : Math.floor(Math.max(180,
                Math.min(size('popup-height', 360, 1000), this.availableHeight - 24)));
            this.body.y_expand = !flexible;
            // St applies the root's padding outside its CSS width.
            const width = this.width;
            this.inner = width;
            this.columns = width < 318 ? 1 : 2;
            const footerHeight = size('footer-button-height', 56, 104);
            const geometry = [scale, this.width, this.inner, this.availableHeight, height, flexible,
                footerHeight, this.owner.option('tile-layout')].join(':');
            if (reuseGeometry && geometry === this.fittedGeometry) return false;
            this.fittedGeometry = geometry;
            if (this.owner.actor.get_stage()) this.menu.setMaxHeight?.();
            // Pin the outer width and both page canvases. Without min/max bounds
            // the menu may size to the natural width of a newly visible detail
            // page, shifting its X position on every navigation.
            this.rootMinHeight = height;
            this.applyRootStyle();
            this.pages.set_style('width: ' + this.inner + 'px; min-width: ' + this.inner +
                'px; max-width: ' + this.inner + 'px;');
            // The header's padding puts its glyphs on the cards' inner line; the width excludes it.
            this.header.set_style('width: ' + (width - horizontalInset(this.header, 6)) + 'px;');
            this.footer.set_style('width: ' + width + 'px;');
            this.errorBox.set_style('width: ' + Math.max(80, width - horizontalInset(this.errorBox, 24)) + 'px;');
            for (const actor of [this.home, this.detail, this.grid, this.networkPage, this.detailActions,
                this.wifiNetworksHeader, this.wiredHeader, this.detailSectionHeader])
                actor.set_style('width: ' + this.inner + 'px;');
            this.tilePager.set_style('width: ' + (this.inner - horizontalInset(this.tilePager, 10)) + 'px;');
            this.detailStatus.set_style('width: ' + Math.max(80, this.inner - horizontalInset(this.detailStatus, 24)) + 'px;');
            this.detailEmpty.set_style('width: ' + Math.max(80, this.inner - horizontalInset(this.detailEmpty, 28)) + 'px;');
            this.wifiEmpty.set_style('width: ' + Math.max(80, this.inner - horizontalInset(this.wifiEmpty, 28)) + 'px;');
            this.applyBodyStyle();
            for (const row of [this.scrollHint, this.scrollHintTop]) row.set_style('width: ' + width + 'px;');
            // Older theme rules can still paint a rectangle on the outer session button.
            for (const button of this.footer.get_children())
                button.set_style('min-height: ' + (footerHeight - 8) + 'px; background-color: transparent; box-shadow: none;');
            this.fitHomeLevels(); this.input.fit(this.inner); this.detailOutput.fit(this.inner); this.keyboardLevel.fit(this.inner);
            this.detailSwitch.fit(this.inner); this.wifiSwitch.fit(this.inner);
            this.bluetoothSwitch.fit(this.inner); this.networkPowerSwitch.fit(this.inner);
            this.outputPicker.resize(this.inner);
            this.mediaRow.set_style('width: ' + this.inner + 'px; padding: 0;');
            this.mediaBody.vertical = this.inner < 288;
            const mediaTextWidth = Math.max(45, this.inner - 36 - (this.mediaArt.visible
                ? (this.mediaBody.vertical ? 0 : this.mediaArtWidth + 12) : 0));
            const titleScale = global.ui_scale || 1;
            const mediaFitKey = mediaTextWidth + '\0' + titleScale + '\0' + this.mediaTitle.text;
            if (mediaFitKey !== this.mediaFitKey) {
                this.mediaFitKey = mediaFitKey;
                const titleLayout = this.mediaTitle.clutter_text.get_layout().copy();
                titleLayout.set_width(-1); titleLayout.set_ellipsize(Pango.EllipsizeMode.NONE); titleLayout.set_text('Ag', -1);
                const mediaLineHeight = titleLayout.get_pixel_size()[1];
                titleLayout.set_text(this.mediaTitle.text, -1); titleLayout.set_width(Math.floor(mediaTextWidth * titleScale * Pango.SCALE));
                // Ellipsized St.Label requests one line unless its wrapped height is reserved explicitly.
                const titleHeight = Math.ceil(Math.max(mediaLineHeight, Math.min(mediaLineHeight * 2, titleLayout.get_pixel_size()[1])) / titleScale);
                this.mediaTitle.set_style('max-width: ' + mediaTextWidth + 'px; height: ' + titleHeight + 'px;');
                this.mediaArtist.set_style('max-width: ' + mediaTextWidth + 'px;');
            }
            for (const level of this.monitorLevels.values()) level.fit(this.inner);
            this.secondaryBox.set_style('width: ' + width + 'px;');
            // Keep group spacing and summary insets stable across stylesheet reloads.
            this.footerGroup.set_style('width: ' + width + 'px; spacing: 8px;');
            this.monitorsBox.set_style('width: ' + this.inner + 'px;');
            this.printersRow.set_style('padding: 10px;');
            this.drivesRow.set_style('padding: 10px;');
            this.wiredList.resize(this.inner);
            // Its own page sizes it with room for the scroll bar; doing both would style every row twice.
            if (this.current !== 'wifi') this.wifiList.resize(this.inner);
            this.list.resize(this.inner);
            this.displayShortcut.set_style('max-width: ' + Math.floor(this.inner / 2) + 'px;');
            this.wifiAdapterLabel.set_style('width: ' + this.inner + 'px;');
            this.detailEmptyTitle.set_style('max-width: ' + Math.max(100, this.inner - 60) + 'px;');
            this.detailEmptyInfo.set_style('max-width: ' + Math.max(100, this.inner - 60) + 'px;');
            this.wifiEmptyTitle.set_style('max-width: ' + Math.max(100, this.inner - 60) + 'px;');
            this.wifiEmptyInfo.set_style('max-width: ' + Math.max(100, this.inner - 60) + 'px;');
            this.detailStatusInfo.set_style('max-width: ' + Math.max(95, this.inner - 65) + 'px;');
            this.detailStatusTitle.set_style('max-width: ' + Math.max(95, this.inner - 65) + 'px;');
            for (const button of this.detailActions.get_children())
                if (!this.refreshActions.some(action => action.actor === button))
                    button.set_style('width: ' + Math.max(80, this.inner - horizontalInset(button, 24)) + 'px;');
            this.resizeTiles();
            this.notificationCenter.fit(this.inner);
            return true;
        }
        reposition(reset = false): void {
            if (reset) this.popupAnchor = -1;
            if (!this.menu.isOpen) return;
            if (this.popupAnchor < 0) this.constrainPopupAnchor();
            this.menu.shiftToPosition?.(this.popupAnchor);
        }
        protected constrainPopupAnchor(): void {
            const [x, y] = this.owner.actor.get_transformed_position();
            const [width, height] = this.owner.actor.get_transformed_size();
            const vertical = this.owner.orientation === St.Side.LEFT || this.owner.orientation === St.Side.RIGHT;
            const start = vertical ? y : x, end = start + (vertical ? height : width);
            // Reopening stays stable while the anchor still belongs to the indicator group.
            this.popupAnchor = this.popupAnchor < 0 ? (vertical ? y : x + width / 2) : clamp(this.popupAnchor, start, end);
        }
        protected scrollList(content: Native, resize: (width: number) => void): Native {
            const viewport = new St.ScrollView({ style_class: 'cc-list-scroll', overlay_scrollbars: false,
                enable_mouse_scrolling: true, hscrollbar_policy: St.PolicyType.NEVER,
                vscrollbar_policy: St.PolicyType.NEVER, x_expand: true, y_expand: false });
            viewport.add_actor(content);
            const bar = viewport.get_vscroll_bar();
            this.scope.connect(bar, 'scroll-start', () => { this.menu.passEvents = true; });
            this.scope.connect(bar, 'scroll-stop', () => { this.menu.passEvents = false; });
            this.listScrolls.push({ viewport, content, resize });
            return viewport;
        }
        /** A list keeps its own `visible` when its page is hidden, so its containers count too. */
        private isShown(actor: Native): boolean {
            for (let current = actor; current && current !== this.root; current = current.get_parent())
                if (!current.visible) return false;
            return true;
        }
        protected listWidth(viewport: Native, overflow: boolean): number {
            return this.inner - (overflow ? viewport.get_vscroll_bar().get_preferred_size()[2] / (global.ui_scale || 1) : 0);
        }
        protected fitListScrolls(): void {
            const scale = global.ui_scale || 1;
            const visible = this.listScrolls.filter(item => this.isShown(item.viewport));
            if (!visible.length) return;
            const viewportsHeight = visible.reduce((sum, item) => sum + item.viewport.get_preferred_size()[3], 0);
            const outside = (this.root.get_preferred_size()[3] - viewportsHeight) / scale;
            const totalBudget = Math.max(56 * visible.length, this.availableHeight - outside);
            const entries = visible.map((item, index) => {
                const cap = item.viewport === this.outputScroll
                    ? this.levelsHeight - this.levelsHeader.get_preferred_size()[3] / scale - 8 : Infinity;
                const natural = item.content.get_preferred_size()[3] / scale;
                return { item, index, cap, natural };
            });
            const heights = new Array<number>(visible.length);
            if (visible.length === 1) {
                const only = entries[0];
                heights[0] = Math.floor(Math.max(56, Math.min(totalBudget, only.cap)));
            } else {
                // Share available height across simultaneous viewports (e.g. displays) without starving short lists.
                let remaining = totalBudget, count = entries.length;
                for (const entry of [...entries].sort((a, b) => a.natural - b.natural)) {
                    const share = remaining / count;
                    const desired = Math.max(56, Math.ceil(Math.min(entry.natural, entry.cap)));
                    const allocated = count > 1 && desired <= share ? desired : Math.floor(Math.max(56, Math.min(share, entry.cap)));
                    heights[entry.index] = allocated;
                    remaining = Math.max(0, remaining - allocated);
                    count--;
                }
            }
            visible.forEach(({ viewport, content, resize }, index) => {
                const height = heights[index];
                // A list still being completed keeps room for its bar: a later width change would restyle every row.
                const overflow = content.get_preferred_size()[3] / scale > height ||
                    (viewport === this.wifiScroll && this.wifiList.incomplete);
                put(viewport, 'vscrollbar_policy', overflow ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER);
                viewport.set_style('width: ' + this.inner + 'px; min-width: ' + this.inner +
                    'px; max-width: ' + this.inner + 'px; max-height: ' + height + 'px;');
                resize(this.listWidth(viewport, overflow));
            });
        }
        protected scrollAdjustments(): Native[] {
            return [this.body, this.brightnessScroll, ...this.listScrolls.map(item => item.viewport)]
                .map(viewport => viewport.get_vscroll_bar().get_adjustment());
        }
        protected applyScrollPositions(positions: ScrollPositions): void {
            for (const [adjustment, value] of positions) adjustment.set_value(value);
        }
        protected restoreScrollPositions(positions: ScrollPositions): void {
            this.pendingScroll = positions;
            this.applyScrollPositions(positions);
        }
        protected cancelScrollRestore(): void {
            this.scope.cancel(this.scrollRestoreTimer); this.scrollRestoreTimer = 0;
            this.pendingScroll = null;
        }
        protected resetScrollPositions(resetOverflow = true): void {
            if (resetOverflow) this.bodyOverflow = false;
            // A fresh view of a page also shows its lists in their current order.
            for (const list of [this.list, this.wiredList, this.wifiList, this.outputPicker, this.connectedDisplays]) list.resetOrder();
            this.cancelScrollRestore();
            for (const adjustment of this.scrollAdjustments()) if (adjustment.get_value()) adjustment.set_value(0);
        }
        /** Width the scrollbar takes from the root's right padding: the bar plus its gap to the cards. */
        private barRoom(): number {
            if (!this.bodyOverflow) return 0;
            const bar = this.body.get_vscroll_bar().get_preferred_size()[2] / (global.ui_scale || 1);
            return Math.min(ROOT_PADDING, Math.ceil(bar) + BAR_GAP);
        }
        protected applyRootStyle(): void {
            // The cards keep their full width; a scrolling body extends into the right padding for its bar.
            const room = this.barRoom(), width = this.width + room;
            this.root.set_style('width: ' + width + 'px; min-width: ' + width + 'px; max-width: ' + width +
                'px; min-height: ' + this.rootMinHeight + 'px;' + (room ? ' padding-right: ' + (ROOT_PADDING - room) + 'px;' : ''));
        }
        protected applyBodyStyle(): void {
            const width = this.width + this.barRoom();
            // The limit matters only while scrolling. St restyles every control inside whenever this text
            // changes, so writing each page's different room made every page switch slower.
            this.body.set_style('width: ' + width + 'px; min-width: ' + width + 'px; max-width: ' + width + 'px;' +
                (this.bodyOverflow && this.bodyMaxHeight > 0 ? ' max-height: ' + this.bodyMaxHeight + 'px;' : ''));
        }
        private homeLevels(): LevelControl[] {
            return [this.output, this.homeInput, this.brightness, ...this.homeMonitorLevels.values()];
        }
        private applyHomeDensity(dense: boolean, track: number): void {
            if (dense !== this.denseHome) {
                this.denseHome = dense;
                if (dense) this.home.add_style_class_name('cc-dense'); else this.home.remove_style_class_name('cc-dense');
                this.resizeTiles();
            }
            if (track !== this.levelTrack) {
                this.levelTrack = track;
                for (const level of this.homeLevels()) level.setTrack(track);
            }
        }
        /** Natural content height and the room the body has; a shown arrow row is not counted against it. */
        private measureBody(): { need: number; room: number } {
            const scale = global.ui_scale || 1;
            const hint = this.hintRowsHeight(this.scrollHint.visible);
            const outside = (this.root.get_preferred_size()[3] - this.body.get_preferred_size()[3]) / scale - hint;
            return { need: this.pages.get_preferred_size()[3] / scale, room: Math.floor(Math.max(56, this.availableHeight - outside)) };
        }
        private placeSecondary(inside: boolean): void {
            if (inside === this.secondaryInside) return;
            const focus = global.stage.get_key_focus();
            const restore = this.menu.isOpen && focus && this.secondaryBox.contains(focus);
            for (const actor of [this.drivesDivider, this.secondaryBox]) actor.get_parent()?.remove_actor(actor);
            if (inside) { this.home.add_actor(this.drivesDivider); this.home.add_actor(this.secondaryBox); }
            else {
                this.footerGroup.insert_child_at_index(this.drivesDivider, 0);
                this.footerGroup.insert_child_at_index(this.secondaryBox, 1);
            }
            this.secondaryInside = inside;
            if (restore) focus.grab_key_focus();
        }
        protected fitBodyScroll(): void {
            // Every decision here changes sizes; a measurement must never start another pass.
            if (this.fittingBody) return;
            this.fittingBody = true;
            try { this.fitBody(); } finally { this.fittingBody = false; }
        }
        /** Everything the home's density, track length and summary position were decided from. */
        private homeFitKey(need: number, room: number): string {
            return [need, room, this.width, global.ui_scale || 1, this.denseHome, this.levelTrack, this.secondaryInside,
                this.secondaryBox.visible, this.homeMonitorLevels.size, this.layoutKey,
                ...this.home.get_children().map((child: Native) => child.visible)].join('|');
        }
        /** Whether a level on screen is a vertical column; a single horizontal one has no length to give up. */
        private hasTracks(): boolean {
            return this.homeLevels().some(level => level.hasTrack && level.actor.visible);
        }
        /** Everything that decides how much height the denser spacing and tiles save. */
        private densityKey(): string {
            return [this.width, global.ui_scale || 1, Clutter.get_default_backend?.()?.get_resolution?.(),
                this.owner.option('tile-layout'), this.layoutKey, this.secondaryInside,
                ...this.home.get_children().map((child: Native) => child.visible),
                ...this.tileKeys.map(key => this.tiles.get(key)?.textKey)].join('|');
        }
        /**
         * The home's size without trying the larger ones on screen: each trial restyles every tile and level,
         * about 0.3 s on a slow PC, and each song with another cover or title length needs a new decision.
         * Null when the saving is not known yet or the result is not the calculated one.
         */
        private calculateHome(need: number, room: number): { need: number; room: number } | null {
            const saving = this.denseSavings.get(this.densityKey());
            if (saving === undefined) return null;
            const tracks = this.hasTracks();
            const full = need + (this.denseHome ? saving : 0) + (tracks ? FULL_TRACK - this.levelTrack : 0);
            const dense = full > room, excess = full - (dense ? saving : 0) - room;
            const track = tracks && excess > 0 ? trackFor(excess) : FULL_TRACK;
            if (dense === this.denseHome && track === this.levelTrack) return { need, room };
            this.applyHomeDensity(dense, track);
            const measured = this.measureBody();
            const expected = full - (dense ? saving : 0) - (tracks ? FULL_TRACK - track : 0);
            return Math.abs(measured.need - expected) <= 1 && measured.room === room ? measured : null;
        }
        /** Shrinks before scrolling: spacing and tiles first, then the vertical level track. */
        private tryHome(): { need: number; room: number } {
            this.applyHomeDensity(false, FULL_TRACK);
            let size = this.measureBody();
            if (size.need <= size.room) return size;
            const full = size.need;
            this.applyHomeDensity(true, FULL_TRACK);
            size = this.measureBody();
            if (this.denseSavings.size > 32) this.denseSavings.clear();
            this.denseSavings.set(this.densityKey(), full - size.need);
            if (size.need > size.room && this.hasTracks()) {
                this.applyHomeDensity(true, trackFor(size.need - size.room));
                size = this.measureBody();
            }
            return size;
        }
        private fitBody(): void {
            let { need, room } = this.measureBody();
            const home = this.current === 'home';
            if (home && this.homeFitKey(need, room) !== this.fittedHome) {
                ({ need, room } = this.calculateHome(need, room) || this.tryHome());
                // Moving the summaries changes content and room alike; the margin only avoids flip-flopping.
                const inside = this.secondaryBox.visible && need - room > (this.secondaryInside ? -12 : 0);
                if (inside !== this.secondaryInside) {
                    this.placeSecondary(inside);
                    ({ need, room } = this.measureBody());
                }
                this.fittedHome = this.homeFitKey(need, room);
            }
            const overflow = need > room;
            // The arrow rows keep their space for as long as the body scrolls; scrolling only fades their arrows.
            for (const row of [this.scrollHint, this.scrollHintTop]) put(row, 'visible', overflow);
            const height = Math.floor(Math.max(56, room - this.hintRowsHeight(overflow)));
            this.bodyMaxHeight = height;
            this.bodyOverflow = overflow;
            put(this.body, 'vscrollbar_policy', overflow ? St.PolicyType.AUTOMATIC : St.PolicyType.NEVER);
            this.applyRootStyle(); this.applyBodyStyle();
            this.syncScrollHint();
        }
        /** Height both reserved arrow rows take from the body, with the root spacing before each. */
        private hintRowsHeight(shown: boolean): number {
            if (!shown) return 0;
            const scale = global.ui_scale || 1;
            return [this.scrollHint, this.scrollHintTop].reduce((sum, row) => sum + row.get_preferred_size()[3] / scale + ROOT_SPACING, 0);
        }
        protected syncScrollHint(): void {
            // Opacity and reactivity only: size and visibility belong to the layout pass above.
            const adjustment = this.body.get_vscroll_bar().get_adjustment();
            const end = Math.max(0, (adjustment.upper || 0) - (adjustment.page_size || 0));
            const value = adjustment.get_value();
            const show = (button: Native, more: boolean, name: string): void => {
                const opacity = more ? 255 : 0;
                put(button, 'opacity', opacity); put(button, 'reactive', more);
                if (!more) button.set_hover?.(false);
                put(button, 'accessible_name', name);
            };
            show(this.scrollHintButton, end > 0 && value < end - 1, _('Scroll down'));
            show(this.scrollHintTopButton, value > 1, _('Scroll up'));
        }
        protected scrollByHint(direction: number): void {
            const adjustment = this.body.get_vscroll_bar().get_adjustment();
            const page = adjustment.page_size || 0, end = Math.max(0, (adjustment.upper || 0) - page);
            const step = Math.max(24, Math.round(page * 0.8));
            const target = Math.max(0, Math.min(end, adjustment.get_value() + direction * step));
            if (typeof adjustment.ease === 'function')
                adjustment.ease(target, { duration: 180, mode: Clutter.AnimationMode.EASE_OUT_QUAD });
            else adjustment.set_value(target);
        }
        protected revealListFocus(): void {
            // Back restores the previous reading position after the destination is allocated.
            if (!this.menu.isOpen || this.pendingScroll) return;
            const focus = global.stage.get_key_focus();
            if (!focus) return;
            const reveal = (viewport: Native, target: Native): void => {
                const [, top] = viewport.get_transformed_position();
                const [, y] = target.get_transformed_position();
                const bottom = top + viewport.get_transformed_size()[1];
                const end = y + target.get_transformed_size()[1];
                const delta = y < top ? y - top : end > bottom ? end - bottom : 0;
                if (delta) {
                    const adjustment = viewport.get_vscroll_bar().get_adjustment();
                    adjustment.set_value(adjustment.get_value() + delta);
                }
            };
            let target = focus;
            for (const { viewport, content } of [{ viewport: this.brightnessScroll, content: this.brightnessControls }, ...this.listScrolls]) {
                if (!viewport.visible || focus === content || !content.contains(focus)) continue;
                reveal(viewport, focus); target = viewport;
                break;
            }
            if (this.body.vscrollbar_policy === St.PolicyType.AUTOMATIC && this.body.contains(target)) reveal(this.body, target);
        }
    }
}
