// SPDX-License-Identifier: GPL-3.0-or-later
namespace CC {
    export interface Services {
        network: NetworkService; audio: AudioService; bluetooth: BluetoothService;
        desktop: DesktopService; power: PowerService; drives: DrivesService;
        printers: PrintersService; ddc: DdcService; airplane: AirplaneService; media: MediaService;
        powerMode: PowerModeService;
        displays: DisplaysService;
        notifications: NotificationsService;
    }
    export type LevelsPage = '' | 'output' | 'input' | 'brightness';
    export type ScrollPositions = Array<[adjustment: Native, value: number]>;
    export interface NavigationPosition {
        view: ViewName;
        levelsPage: LevelsPage;
        tilePage: number;
        controlsPage: number;
        tileKey?: string;
        origin: Native;
        detailAction?: string;
        scroll: ScrollPositions;
    }
    /** Fields of the Control Center view, initialized in declaration order. */
    export abstract class ViewState {
        protected theme = new UIStyle();
        abstract readonly root: Native;
        /** Holds keyboard focus while no control does. It is empty on purpose: St restyles everything inside
         *  an actor that gains or loses focus, so resting on the root restyled the popup twice per page. */
        abstract readonly focusRest: Native;
        protected scope = new Scope();
        protected body: Native;
        /** The body scrolls; its thin bar then sits in the root's right margin. */
        protected bodyOverflow = false;
        protected bodyMaxHeight = 0;
        /** Short screens: tighter home spacing and tiles, then a shorter level track. */
        protected denseHome = false;
        protected levelTrack = 128;
        /** Removable devices and printers join the scrolling area on very short screens. */
        protected secondaryInside = false;
        protected fittingBody = false;
        /** Arrow rows below and above a scrolling body; each shows only while content lies on its side. */
        protected scrollHint: Native;
        protected scrollHintButton: Native;
        protected scrollHintIcon: Native;
        protected scrollHintTop: Native;
        protected scrollHintTopButton: Native;
        protected scrollHintTopIcon: Native;
        protected pages: Native;
        protected header: Native;
        protected footer: Native;
        protected footerGroup: Native;
        protected title: Native;
        protected homeIcon: Native;
        protected headerIconSource = '';
        protected back: Native;
        protected settingsButton: Native;
        protected notificationCenter!: NotificationCenter;
        protected batteryIcon: Native;
        protected batteryBox: Native;
        protected footerDivider: Native;
        protected detailStatus: Native;
        protected detailStatusIcon: Native;
        protected detailStatusTitle: Native;
        protected detailStatusInfo: Native;
        protected detailSectionTitle: Native;
        protected detailSectionHeader: Native;
        protected printerRefreshButton!: RefreshButton;
        protected quickToggle: Native;
        protected detailSwitch!: ToggleRow;
        protected bluetoothSwitch!: ToggleRow;
        protected networkPowerSwitch!: ToggleRow;
        protected outputPicker = new KeyedList(this.theme);
        protected levelsTitle: Native;
        protected levelsBack: Native;
        protected levelsHeader: Native;
        protected levelsPanel: Native;
        protected audioCard: Native;
        protected brightnessCard: Native;
        protected brightnessControls: Native;
        protected brightnessScroll: Native;
        protected brightnessWidth = 0;
        protected controlsPager: Native;
        protected controlsDots: Native;
        protected controlsDotRange = '';
        protected controlsPrevious: Native;
        protected controlsNext: Native;
        protected controlsPage = 0;
        protected controlsPages: Array<{ audio: LevelControl[]; brightness: LevelControl[] }> = [];
        protected brightnessChoices: LevelControl[] = [];
        protected levelsPage: LevelsPage = '';
        protected levelsHeight = 262;
        protected battery: Native;
        protected errorBox: Native;
        protected errorLabel: Native;
        protected home: Native;
        protected detail: Native;
        protected detailHelp: Native;
        protected detailActions: Native;
        protected detailEmpty: Native;
        protected detailEmptyIcon: Native;
        protected detailEmptyTitle: Native;
        protected detailEmptyInfo: Native;
        protected detailOutput!: LevelControl;
        protected keyboardLevel!: LevelControl;
        protected networkLoginAction: Native = null;
        protected energyAction: Native = null;
        protected list = new KeyedList(this.theme);
        protected grid: Native;
        protected tileKeys: string[] = [];
        protected tilePage = 0;
        protected tilePager: Native;
        protected tilePrevious: Native;
        protected tileNext: Native;
        protected tilePageDots: Native;
        protected tileDotRange = '';
        protected keyboardNavigation = false;
        protected gridEmpty: Native;
        protected tiles = new Map<string, Tile>();
        protected layoutKey = '';
        protected output!: LevelControl;
        protected homeInput!: LevelControl;
        protected input!: LevelControl;
        protected brightness!: LevelControl;
        protected levelsBox: Native;
        protected batteryTooltip: Native;
        protected drivesRow: Native;
        protected drivesLabel: Native;
        protected levelsDivider: Native;
        protected drivesDivider: Native;
        protected mediaRow: Native;
        protected mediaSourceIcon: Native;
        protected mediaSourceName: Native;
        protected mediaSource: Native;
        protected mediaSwitcher: Native;
        protected mediaPreviousPlayer: Native;
        protected mediaNextPlayer: Native;
        protected mediaPlayerCount: Native;
        protected sessionIcons: Native[] = [];
        protected mediaBody: Native;
        protected mediaTitle: Native;
        protected mediaArtist: Native;
        protected mediaArt: Native;
        protected mediaArtUrl = '';
        protected mediaArtSquare = false;
        /** Artwork box width in CSS px: follows the image's shape, 64 (square) to 88 (wide). */
        protected mediaArtWidth = 64;
        protected mediaArtScale = 1;
        protected mediaFitKey = '';
        protected mediaArtScope = new Scope();
        protected mediaClose: Native;
        protected mediaDismissed = false;
        protected mediaDismissedTrack = '';
        protected mediaWasPlaying = false;
        protected mediaToggle: Native;
        protected mediaToggleIcon: Native;
        protected mediaPrev: Native;
        protected mediaNext: Native;
        protected mediaTimeline!: MediaTimeline;
        protected printersRow: Native;
        protected printersAttention: Native;
        protected printersLabel: Native;
        protected printersIcon: Native;
        protected secondaryBox: Native;
        protected homeMonitorLevels = new Map<number, LevelControl>();
        protected levelAccent: Accent | null = null;
        protected monitorLevels = new Map<number, LevelControl>();
        protected connectedDisplays = new KeyedList(this.theme);
        protected connectedDisplaysHeading: Native;
        protected connectedDisplaysHeader: Native;
        protected displayModesHeader: Native;
        protected displayShortcut: Native;
        protected displayRefreshStatus = new RefreshStatus(() => {});
        protected displayRefreshButton!: RefreshButton;
        protected monitorBrightnessHeading: Native;
        protected monitorsBox: Native;
        protected lockButton: Native;
        protected logoutButton: Native;
        protected powerButton: Native;
        protected current: ViewName = 'home';
        protected history: NavigationPosition[] = [];
        protected pendingScroll: ScrollPositions | null = null;
        protected scrollRestoreTimer = 0;
        protected warmUpTimer = 0;
        protected keyboardTarget: Native = undefined;
        protected listScrolls: Array<{ viewport: Native; content: Native; resize: (width: number) => void }> = [];
        protected wifiScroll: Native;
        protected wiredScroll: Native;
        protected detailScroll: Native;
        protected monitorsScroll: Native;
        protected outputScroll: Native;
        protected availableHeight = 600;
        protected width = 420;
        protected inner = 420;
        protected columns = 2;
        protected popupAnchor = -1;
        protected readAfterPaint = false;
        protected openRead = 0;
        protected themeDirty = true;
        /** The last theme read ran while the popup was hidden, when St still hands out the previous theme's style. */
        protected themeProbedHidden = false;
        protected themeForeground = '';
        protected renderedVersions: number[] = [];
        protected fittedGeometry = '';

        // Network has distinct interface and Wi-Fi network sections. This is not
        // just a flat list of SSIDs: the user can see/control actual connections.
        protected networkPage: Native;
        protected wiredList = new KeyedList(this.theme);
        protected wifiList = new KeyedList(this.theme);
        protected wifiGrowth = 0;
        protected pageRead = 0;
        protected wiredHeading: Native;
        protected wiredHeader: Native;
        protected wifiNetworksHeader: Native;
        protected wifiAdapterLabel: Native;
        protected wifiToggle: Native;
        protected wifiSwitch!: ToggleRow;
        protected refreshNetworksAction: Native;
        protected wifiRefreshButton!: RefreshButton;
        protected refreshActions: RefreshButton[] = [];
        protected wifiNetworksHeading: Native;
        protected wifiEmpty: Native;
        protected wifiEmptyTitle: Native;
        protected wifiEmptyInfo: Native;

        constructor(protected owner: Native, protected menu: Native, protected services: Services,
            protected visible: (key: string) => boolean) {}
    }
}
