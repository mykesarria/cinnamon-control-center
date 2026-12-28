# Architecture and deliberate boundaries

## Orchestration contracts

Capability comes from the installed service and current device, independently
of the radio being enabled or the link being connected. A missing optional API
can select an existing fallback; a denial or timeout is not evidence of absence.
No additional driver, secret agent, RGB protocol or background daemon is installed.

| Integration | Authority and boundary |
| --- | --- |
| Ethernet / Wi-Fi | NetworkManager devices and profiles; new Wi-Fi security is completed by NM from the AP and adapter, with secrets owned by the existing agent. Carrier is meaningful only when supported. |
| VPN / WireGuard | Combine readable profiles and active NM connections, including opaque private profiles. Disconnect through NM; never invent a profile to reconnect an opaque connection. |
| Modem / other interfaces | Observe NM and open native settings; no modem, SIM or operator commands. |
| Offline restoration | Write-ahead runtime record of Device.Autoconnect values and NM's unique owner. Recover interrupted guards only after confirming networking is off. No activation replay; successful selective restore clears its record. Saved profiles are untouched. |
| Bluetooth | Observe BlueZ objects and parent adapters; use Blueman power API where supported. API absence permits direct BlueZ fallback; denial/timeout does not. Advanced services stay in Blueman. Missing PowerState is not a block. |
| Screen / keyboard | Cinnamon power daemon and UPower expose available controls and ranges; keyboard values stay discrete integers, with confirmed readback. Battery presence does not imply lighting or RGB support. |
| Battery / power profiles | UPower charge threshold requires the support flag and a valid settings-capability mask; advertised power profiles only; endpoint GetAll verifies Profiles/ActiveProfile. Denial/timeout blocks fallback. Writes address the checked unique owner. No sysfs writes. |
| Audio | Cvc controls server streams and devices; microphone level never implicitly unmutes it. Non-finite levels are ignored. |
| Storage | GIO VolumeMonitor identifies removable objects; revalidate identity before acting. Gtk.MountOperation handles system interaction, and the popup releases its grab first. No forced unmount. |
| External displays | Existing ddcutil and discovered VCP range; no writes while discovery can replace the bus list, and no non-finite values. |
| Display layout | Physical displays from Muffin DisplayConfig.GetCurrentState, asynchronously through the checked bus owner. Projection uses advertised MonitorManager switch_config enums and its lid policy; no xrandr scripts, generated layouts or saved monitor files. Persistent arrangement stays in cinnamon-settings display. |
| Printing | Discover installed Python/CLI clients without contacting the server. Read CUPS state on demand/events and open the installed printer manager for changes. |
| Desktop / session / media | Existing GSettings keys and writability signals, native session dialogs, MPRIS players. User confirmation and service authorization remain with the OS. |

Charge-limit actions require both ChargeThresholdSupported and a uint32
ChargeThresholdSettingsSupported mask containing known start/end/mode capabilities.
Missing, malformed or unknown-only settings keep battery information read-only,
including already-enabled limits. The legacy boolean alone does not enable writes.
There is no hardware write probe, vendor/version guess or dependency installation.
UPower charge-threshold capability is not proof that a write will succeed.
The known GeneralError write-failure prefix selects a local, sanitized diagnostic;
other remote errors retain their original classification. A disabled UPower flag
does not promise unrestricted full charging by the firmware. No failure triggers
a sysfs/helper fallback or automatic retries.

These contracts describe scope, not certification of every backend or hardware.

Display mode choices require a current physical snapshot and the compositor's
can_switch_config policy. Mirroring needs a shared resolution; internal/external
choices need both kinds of display. The backend still validates the final mode.
Quick projection calls are temporary and do not have the persistent settings
confirmation dialog. The native keyboard binding is read from switch-monitor
and displayed with GTK accelerator labels; it is neither replaced nor replayed.
The monitors page shows the first non-hardware keyboard combination. Its section
refresh combines independent Muffin and DDC statuses, keeping feedback running
until both finish and preserving either failure. Display metadata labels scale
explicitly; a primary logical group is marked as a physical primary only when
it contains one output. No hardware association is inferred between DDC buses
and physical display connectors.
Display state is independent of DDC brightness discovery, including inactive
connected outputs. Late replies from an older snapshot/owner are discarded.
The validation log distinguishes simulation from physical checks. Full connection
restore state remains session-local. The runtime record preserves only temporary
autoconnect guards, without credentials or automatic reconnection after reload.
Recovery must match the NM unique owner and current enumerated device path; unknown
or malformed data does not cause writes. A failed recovery keeps its record and
requires explicit retry instead of periodic attempts.

Level controls retain Cinnamon's native slider, keyboard handling and drawing.
Their accessible names include the live value and muted state. Atk.Value is
connected only through the platform's St.GenericAccessible.new_for_actor factory
when available; Cinnamon 6.6.9 lacks it and retains native role/name semantics.
No custom accessible is initialized through an untyped gpointer from JavaScript.
Artwork signals belong to a per-cover Scope, and cancelled MPRIS creation scopes
detach from their parent rather than accumulating until applet removal.

The main MPRIS proxy fetches invalidated properties through GIO. Known timing is
retained only for the same player owner and track identity; Firefox can omit
length after SetPosition. Without current timing, a confirmed position is not
overwritten by a default zero from a fresh Get. New tracks without timing stay
hidden. An optional root proxy provides Identity/DesktopEntry; only installed
desktop entries supply source icons, with no site guesses or favicon requests.
See the [MPRIS root interface](https://specifications.freedesktop.org/mpris/latest/Media_Player.html)
and [GIO proxy flags](https://docs.gtk.org/gio/flags.DBusProxyFlags.html).

Home faders share title, value, slider, icon and picker row heights. Audio output
and input share one card; the row follows the page edges. A single control uses
a horizontal layout with a static title icon, trailing device picker and the value
at the end of the slider row. Its empty footer is removed. Narrow widths paginate
audio and brightness groups instead of stacking horizontal sliders. Page dots and
arrows reuse the quick-control styles and keyboard focus handling. A very narrow
viewport reduces each group to one control per page. Brightness pages contain at most two controls from the same
group; native and DDC groups never share a page. Only the brightness card may
scroll vertically if height is constrained; keyboard focus reveals its controls.
A compact audio picker replaces the faders in the same area, without reserving
their previous height. Pointer return clears stale hover and focuses the content;
keyboard return restores visible focus to the selector. The selector below native
brightness opens a dedicated external subpage, with the same back/title header as
the audio pickers. Audio and native faders stay hidden until Back or Escape returns
to the main controls. Without visible native brightness, ready DDC
faders appear directly with passive model captions. Power.Screen exposes one
shared percentage on the installed Cinnamon, not a per-display enumeration;
physical display metadata never creates additional brightness controls.
Microphone gain and server mute are separate values. Zero gain uses the quiet
input icon and an explicit percentage; the toggle continues to report the actual
mute flag. Neither rendering nor a gain change writes a microphone mute value.
The media footer reserves the artwork column only when that image is alongside
the controls; elapsed time and the source/duration group remain separate.

## Multiple instances

Cinnamon metadata allows unlimited instances (`max-instances: -1`). Each applet
has its own native AppletSettings ID, view, popup, UIStyle palette and shortcut name.
Palette objects flow through tiles, toggles, levels and keyed rows, including
widgets detached by pagination; there is no mutable module-wide visual palette.

A session service graph is acquired by each instance and released after its view
is disposed. The last release destroys the graph; partial startup rolls back
without disposing services owned by healthy instances. Shared controllers keep
operation guards, power-profile choice and airplane restoration state consistent.
Network scanning tracks each owning view rather than a single popup-open boolean.
Shortcut registration uses addXletHotKey/removeXletHotKey when present, so Cinnamon
chooses the instance for the current monitor. Unshared combinations are checked
through its native synchronous registration API before the asynchronous xlet commit.
The legacy API remains available with failure feedback. Other preference changes
do not re-register a shortcut. Optional private agent/dialog and popup position
integrations are guarded locally; no Cinnamon prototype is modified.

Before native settings initialization, a one-time migration copies legacy UUID.json
to the first instance ID.json if that target is absent. Legacy bytes remain for
rollback; `.instances-migrated` prevents later copies from inheriting legacy data.
Both string IDs from Cinnamon and numeric IDs are validated. Existing ID files
are retained. New instances use defaults and empty keyboard shortcuts.

Layout uses the owning panel actor for monitor selection, which also handles
hidden panels at monitor boundaries. Detached applet actors are not measured;
percentage width is calculated after insertion into the stage and scaled once.

The popup retains its opening anchor for the lifetime of each view, including
close/reopen cycles and smart-indicator changes while closed. On each opening,
the anchor is constrained to the source bounds, so a shrunken or moved group
cannot leave the popup anchored away from its indicators. Monitor, panel
orientation/size and insertion changes invalidate that anchor; closed views
measure the new source only on the next opening. Coordinates are not persisted.
A local AppletPopupMenu subclass retains the native along-panel position, then
anchors the other axis to the owning panel's transformed rectangle. Work-area
bounds and available space determine side flipping and screen clamping. Detached
panels fall back to native positioning. No global Cinnamon prototype is modified;
external floating-panel adapters may still supply the native starting position.
The base popup margin is 2 logical pixels. The per-instance `popup-gap` option
(default 2, bounded 0–32) controls only the near edge on the opening axis. Native
physical theme margins are subtracted from the requested gap so St does not add
that space a second time. Extra distance is reserved in the list/width budget,
without changing the along-panel anchor. The size reset includes this preference.

## Build and runtime

TypeScript 5.8.3, strict checking, ES2017 output, shared `CC` namespace. Source files
are grouped by responsibility and compiled in the explicit order in `tsconfig.json`.
The output exports the legacy Cinnamon module-level `main` function. No Node modules,
bundler or background helper process is needed at runtime.

### Source layout

Large classes are split into inheritance layers, one file each, so that every field
and method stays on the same object (tests and runtime code see one instance) and
field initialization order is unchanged. Each base layer is `abstract` and declares,
under `// Implemented by upper layers.`, the members it calls from layers above;
abstract declarations emit no JavaScript. `tsconfig.json` lists a base before the
layer that extends it.

| Class | Layers (base → final) |
| --- | --- |
| `ControlCenterView` | `ui/view/state.ts` (all fields, constructor parameters) → `layout.ts` (geometry, tile pages, scrolling) → `home.ts` (header, media, levels) → `detail.ts` (detail pages, network, monitors) → `builder.ts` (actor tree, signals) → `ui/control-center.ts` (constructor, navigation, `refresh`, `destroy`) |
| `NetworkService` | `services/network/state.ts` (fields, recovery journal of earlier versions, power, attempts) → `links.ts` (runtime autoconnect writes) → `rows.ts` (UI read models, simple toggles) → `services/network.ts` (client, refresh, scans, activation) |

Shared widgets live in `ui/widgets/` (`base`, `buttons`, `levels`, `lists`). Keep
new fields in the `state` layer, in initialization order, and put a method in the
lowest layer that owns its concern.

`Native` is the documented dynamic GI boundary, not a complete set of Cinnamon GIR types.
Device/view states, callbacks and service contracts are typed in the application layer.
The tests deliberately emulate part of GI and St; they cannot validate GI ABI or rendering.

Popup preparation runs before the native open: reset home controls, apply theme,
fit and render cached state once while hidden. Auxiliary reads start in a one-shot
callback after the first paint; closing cancels a pending callback. Reopening the
home page respects the printer service's 15-second cache, while list entry, manual
refresh and CUPS events still force fresh data. Native open handles menu ownership,
stacking and signals without its slide; a single 120 ms opacity transition reveals
the whole popup when Cinnamon menu effects and animations are enabled. Interrupted
closes are cancelled and their fixed geometry is cleared before preparing again.
Unchanged fitting retains grid children; column/control changes still reflow.
Optional service reads remain asynchronous after opening.

Popup width is pinned across pages and bounded by the work area in logical pixels.
Flexible height is the default on every page, including shorter home pages. Disabling
it applies a custom minimum bounded by available work-area height. Content can grow
beyond that minimum; there is no fixed/max root height or global scroll view. Only the
custom mode lets the body expand into unused space above the footer. Quick controls
are paginated (six by default, configurable 1–12) in saved order, including custom
buttons. A noninteractive empty cell preserves the second homogeneous table column
when a page contains only one tile, keeping its width equal to a full page. Clickable dots show the current page; at most seven dots are visible, with
previous/next navigation for longer collections. Output-device and monitor-brightness
lists are mutually exclusive; the volume slider and mute action always stay visible.
Session buttons use a minimum height with vertically centered contents and
24 px symbolic icons horizontally centered above their labels. Size reset
writes only dimension/density/page-size preferences. Long collections get local
St.ScrollView bounds rather than forcing the whole popup beyond the screen. The
viewport budget subtracts non-list preferred height and the actual popup theme
insets from the monitor work area,
keeping navigation/actions outside. Short lists use natural height with no scrollbar.
The main page itself remains unscrolled; pagination applies to quick-control buttons.

Six shared viewport records cover wired/Wi-Fi lists, the generic detail list,
monitor detail controls and the two inline home collections. Scrollbar visibility
reserves row space, preventing horizontal clipping. Native wheel events handle
pointer scrolling; scrollbar drag temporarily releases menu event handling as in
Cinnamon's submenu. Stage key-focus notifications reveal the focused list row.
Refresh retains the adjustment, while page changes reset it. The existing keyed
rows remain the content, preserving identities and callbacks. Shared refresh actions
are compact icon-only buttons: rotation while running, then a success glyph for
1.2 seconds before returning to the refresh arrow. Errors retain their warning glyph.
The widget owns its one-shot reset, cancelling it on a new phase or destruction;
unrelated updates do not extend confirmation or change the backend result.
Icon changes use Cinnamon Actor.ease opacity fades (100 ms out, 150 ms in),
replacing the glyph and resetting rotation only at zero opacity. A new target
cancels the previous transition; hiding the popup or disabling animations settles
the current glyph at full opacity. Destruction cancels both transitions and timers.
Status remains in the accessible name/BUSY state, with native action/error tooltips;
rotation follows mapped state and the system animation preference.

Wi-Fi rows carry numeric strength. Deduplication prioritizes the connected AP and
otherwise the strongest duplicate; the final sort is active first, then descending
signal for Wi-Fi, then name/key. This replaces the old alphabetical final sort that
undid per-adapter signal ordering. Profiles and other interfaces remain independent.

Pagination arrows and dots share one highlight handler. Pagination captures input
modality before child event handlers. Pointer activation
keeps native focus without retaining its background; keyboard focus remains visible
even beneath a stationary pointer. When the seven-dot range is rebuilt, the current
input state is applied to the resulting button instead of its destroyed predecessor.

Grouped panel indicators follow the saved shortcut order and service state.
Audio, brightness, battery with optional percentage, printers and media form the
fixed trailing group; battery is immediately after brightness. Native brightness and detected DDC
monitors contribute at most one brightness icon. Bluetooth follows radio
power, distinguishing powered and connected states. Power profiles contribute an
icon only for performance/power-saver; night light follows its active highlight.
The aggregate network indicator remains present while visible wired/Wi-Fi hardware
exists, including the disconnected state. A stale primary connection cannot override
offline device state; global networking-off also clears connected/connecting status.
The aggregate network icon occupies the earliest visible, available wired/Wi-Fi
shortcut position. Printer jobs contribute an icon only for a known nonempty queue;
queue refresh remains on demand. Media contributes an icon only while playing.
A reusable percentage label follows the battery icon when the
percentage preference is enabled (the default), updating with the rounded level.
Its themed Pango text width is reserved explicitly because Cinnamon can retain the
width of the initially empty label. No battery or compact mode means no percentage.
Visibility settings and the existing one-icon compact mode remain authoritative.
External brightness discovery still belongs to explicit menu activity, without
new polling or startup hardware probes.

Audio capability excludes the server's automatic `auto_null` dummy sink and its
`auto_null.monitor` source from defaults and selectable devices, without rejecting
other named virtual routes. Absent output hides volume and closes its picker;
input capability stays independent. Night light requires its settings key, retaining
the existing settings-only fallback when optional Color state properties are absent.
Power mode requires a running endpoint advertising supported profiles.

Capability visibility is independent of enabled/connected state. Ethernet requires
an enumerated wired interface; Wi-Fi requires an enumerated wireless interface.
Absent interfaces hide their tiles; cable-unplugged, disabled or hardware-blocked
interfaces remain visible. Hardware/service signals update the view without writing
visibility preferences or controlling the other interface. Bluetooth requires a live
BlueZ owner and adapter, clearing stale devices when either disappears; a running
Blueman process alone is insufficient. Airplane mode turns off radios only (Wi-Fi and
Bluetooth, as GNOME and Windows do) and requires a Wi-Fi interface, Bluetooth, or an
active restoration state; wired links are never touched. When
NetworkManager is unavailable, the Bluetooth-only flow leaves it untouched.
Existing software capability checks and legacy
power/audio/Bluetooth fallbacks remain; this is not certification of older Cinnamon.

The home header uses a 24px icon and an optional plain-text label. Automatic mode
reads the native Cinnamon application's menu settings in memory, preferring an
instance on the same panel; global distribution settings and a generic icon are
fallbacks. A separate preference enables custom theme/file icons and text without
writing to the menu. Icon resolution is cached by source, bounding filesystem checks
to icon changes. Ellipsized text shares the fixed header with battery/options; detail
pages retain Back and their titles. Settings binding updates the header immediately;
automatic menu recognition is repeated on view refresh, without polling.

## Ownership

Applet owns services, preferences and menu. Services own a `Scope` with signal subscriptions,
cancellable asynchronous work and one-shot timers. Widgets own their actors and slider
connections. Disposal cancels pending work before destroying UI and closing Cvc.

GObjects are disconnected through the GObject base method: NM.Device also has a network
`disconnect` method, which must never be called accidentally during signal cleanup.
Cancellable async callbacks still invoke their finish method before checking lifetime.
The menu avoids rebuilding device buttons for each device-state notification.

## State and user actions

State that must survive a Cinnamon restart or a new login goes through `SessionState`
(`core/runtime.ts`): one JSON file in the XDG state directory, shared by all instances,
holding only flags and object paths (no SSIDs, MACs or names). Current keys: `airplane`
(what to restore on exit) and `power-mode-last`. A saved value is applied only after
checking that the system is still in the matching state.

Services expose actual state, busy status and translated generic errors. UI never claims a
network is connected solely because the request was dispatched. The system's signals remain
the source of truth. Services do not write global preferences on construction.

Native services: libNM, Cvc, BlueZ ObjectManager, UPower, Cinnamon SettingsDaemon,
Gio.VolumeMonitor, Gio.Settings, Cinnamon ScreenSaver and the session manager.
Long operations use asynchronous APIs. User settings use Cinnamon AppletSettings.
Wi-Fi scans are explicitly requested in the separate wireless page and rate-limited; no poll loop.

Session shutdown/logout go through the normal session dialog, not direct login1 power calls.
Drive removal is never forced. Microphone volume does not implicitly unmute capture.
No Wi-Fi credential storage is implemented: standard NetworkManager/Cinnamon agent behavior
is used. Initial enterprise Wi-Fi and Bluetooth pairing delegate to native managers.

## Presentation

St widgets inside AppletPopupMenu, no detached GTK control window. Two-column controls,
sliders, keyed lists and session footer. The popup and interactive states follow Cinnamon theme classes such as
`St.Table` with equal columns and bounded allocation; weak neutral translucent surfaces distinguish cards and rows,
without a fixed accent color. Custom CSS also sizes and spaces the hybrid layout.
Ethernet and Wi-Fi have separate detail routes. Ethernet's main button toggles
wired connections and its arrow opens per-interface actions; it never toggles
NetworkManager globally or writes WirelessEnabled. Wi-Fi only toggles its radio.
Wi-Fi owns radio controls and scan results. The power-mode card offers an explicit
profile picker and toggles the selected non-default profile against balanced;
it prefers the modern UPower.PowerProfiles API with a legacy API fallback. Blueman coordinates Bluetooth power when its plugin is
available; BlueZ is the fallback and restores the per-adapter airplane snapshot. The title/status widgets
observe the real BlueZ state, while the arrow opens paired-device controls.
One bundled symbolic SVG provides the applet customization sliders; GTK/St
recolors its filled shapes to the theme foreground. This avoids full-color
theme SVGs with fixed light strokes. Other system icons remain theme-provided.
Own glyphs live in `glyphs/` and load by path: Cinnamon registers a folder named
`icons/` in the icon search path, which reloads every icon of the desktop.
No copied themes or custom fonts are bundled.
The approved mockup is a layout reference, not a promise of pixel-identical output.

## Translation

English source strings, en/pt_BR/es catalogs and pt fallback. Build extracts strings from
source, metadata and settings and rejects missing translations and placeholder mismatches.
The package carries only `po/` sources, as Cinnamon Spices requires: Cinnamon compiles them into
`~/.local/share/locale`, the one folder read by the applet and by its preference widgets. Build also
compiles MO files deterministically into `dist/locale`, which the local installer copies there.
After changing a string, run `python3 tools/i18n.py` to update `po/control-center.pot`.

## Installation

No sudo, dependency downloads, service changes, panel edits or changes to other applets.
Backups include this applet's files, preferences and locale domains. Payload manifests are
verified before restoration. Replacements are staged on the destination filesystem and
renamed; an error triggers restoration of the prior backup. This is transactional per
replacement, not a filesystem-wide transaction or protection from power loss/full disk.
No system-wide rollback is promised. Manual install/upgrade runs outside the
Cinnamon session, preserving configured instance IDs. Removing an instance via
the native manager deletes its ID.json and must not be used as an update step.

## Shortcut order

Shortcut order is saved per instance in a generic JSON setting. A custom preferences
widget uses Gtk.ListBox rows with icons, positions, visibility switches and move
buttons. Rows are sorted in place to preserve keyboard focus. It persists stable IDs;
translated names are display only. Both editor and grid normalize invalid/duplicate
IDs and append missing known IDs. Availability never changes the saved order.
The native preferences layout separates General, Shortcuts, Custom buttons, Size and More controls; all
existing settings keys remain unchanged. Visibility switches only write show-* settings.

## Deliberate omissions in current alpha

This alpha reads CUPS via a short-lived Python helper (optional system python3-cups,
with lpstat fallback), observes the local CUPS notifier, and delegates queue operations
to the installed printer manager. It also includes
MPRIS2, per-display DDC/CI via `ddcutil`, and plugged-but-unmounted removable volumes.
Its airplane toggle is **not** a system rfkill implementation: it records the Wi-Fi radio
state and the powered BlueZ adapters in the session state file, so a reload or new login
resumes the mode. No privilege helpers
are installed; ddcutil permissions must be configured outside the applet.
Notification history, encrypted-volume unlock,
third-party status icons are still out of scope.
Full daemon restart recovery and real runtime/rendering behavior remain to be validated.

## User-defined buttons

Custom buttons are stored as stable IDs, names, icons, command lines and enabled
flags in a generic per-instance setting. The GTK editor does not execute commands.
The view normalizes settings before rendering and revalidates the current entry on
each click. Only DesktopService launches parsed argv through the existing no-shell
launcher. Application startup, setting changes and visibility never trigger commands.
Absolute icon paths use Gio.FileIcon; other icons follow the active theme.
Custom buttons follow the built-in grid order and can be reordered among themselves.
They are launch actions, with no polling, state inference or shell expansion. External
apps keep running after the popup closes; successful launch does not imply completion.
The existing show-* preferences hide built-in controls without powering off devices.

Media artwork comes exclusively from MPRIS `mpris:artUrl` (local file or HTTP/HTTPS).
The native St texture cache loads it asynchronously; the slot stays hidden until a
successful load. Images retain their aspect ratio within 104 × 64 logical pixels, centered in a fixed 104 × 80 slot.
Metadata changes destroy old image actors; late loads cannot replace the current
track's image. Missing/invalid/failed artwork returns the text to full width. There
is no independent artwork lookup or polling.

Media position uses the same MPRIS Player proxy. Duration and track identity come
from metadata; position is read asynchronously from Properties.Get, targeted at
the unique owner. Property events and Seeked rebase a monotonic clock, advancing
according to PlaybackStatus and Rate. A per-player revision rejects late reads
after another position event, track replacement or owner loss. Invalid events or
read failures preserve the last valid position for that identity; they cannot
hide an already available bar. One delayed retry may recover the snapshot, with
the same revision and owner checks. Initial unknown position still hides the bar.
Position has no periodic PropertiesChanged notification; there is no bus polling. Opening the
visible card refreshes the snapshot; its one-second UI timer stops on pause,
navigation, dismissal, closure or destruction. Initially unknown timing hides
the bar; unknown capability or invalid TrackId leaves valid progress read-only.

MediaTimeline uses the native Cinnamon slider and the shared accessible factory
where supported. Its accessible name includes elapsed and total times. Dragging
previews locally and commits on release; keyboard/scroll changes are coalesced.
An in-flight operation preserves slider focus and retains the last pending input
until completion. Losing support moves focus before disabling/hiding the actor.
Closing or changing player/track cancels pending input and releases any grab.
SetPosition includes the current TrackId and targets the same unique owner, with
fresh capability and identity checks. The actual position is read after the
operation; the UI does not claim that a requested position was accepted.

The media card precedes volume, with 16px between text and artwork and 4px between
title and artist. The position footer shows elapsed time, the slider, then a
duration/source column under the artwork. Duration hugs the slider and the
source icon takes the trailing edge. Without adjacent artwork the column uses
its natural width. Artwork never stretches.
MediaTitle clips two identical labels inside a fixed-width
viewport. Pango layout copies measure current text independently of actor size
caches; mapping/style changes remeasure with the current font. A native Clutter
timeline moves both copies at 30 logical pixels/second with a 32px gap, holding
for 1800ms only at each beginning. The repeated copy makes the cycle continuous;
it is marked redundant for accessibility. Only overflowing titles on the visible,
playing home page animate. Pausing or hiding stops and resets to the beginning;
new titles restart, unrelated service refreshes preserve progress. Destroying the
viewport stops the timeline and disconnects its frame callback.

The close button stays at the top-right without reserving a column or moving the
artwork. Its background remains transparent; only its glyph opacity changes on
hover or keyboard focus. Large square, portrait and landscape images use the same
centered slot and cannot resize the card. Texture actors switch from CONTENT_SIZE
to HEIGHT_FOR_WIDTH before setting dimensions, because CONTENT_SIZE ignores size
requests. The image slot clips to its allocation as a final overflow guard.
Dismissal belongs to the view; it does not call transport or change settings. It
resets on a new playing track or a paused/stopped-to-playing transition, using the
MPRIS player, track ID, title and artist as identity. Reopening the menu alone does
not reset dismissal.

Home output, microphone and brightness share vertical LevelControl cards. A
single control centers without hidden-hardware placeholders. Percentages stay
visible; device selectors sit below the icons. Compact input/output lists replace
the faders and restore focus through their back button. DDC controls use passive
model captions and move into that row when native brightness is absent/hidden.
Unready DDC values remain on the diagnostic page, without a home write control.
LevelControl's default orientation remains horizontal for detail pages.

VerticalSlider keeps the native slider's painting, theme, signals and drag/grab
lifecycle. A rotated Cairo surface adapts the painter without rotating the actor;
stage-to-local coordinates map pointer height to value. The actor stays LTR so
vertical increase is independent of text direction. Up/right increase and
down/left decrease; brightness key/wheel input delegates to the native step
service. Accessible role/name and the platform's optional value factory remain;
the actor additionally announces vertical state. Losing a home control moves
focus before hiding it. Printer/removable-device summaries retain their insets.

Native notebook brightness supplies a passive icon and an external-monitor
selector only when ready DDC devices exist. Microphone volume never changes its
mute state implicitly; only its mute button calls the existing Cvc mute action.
Native screen writes continue through Cinnamon's Power.Screen service;
DDC/CI remains independent for external displays. The header groups UPower's
battery icon and percentage in a compact button that opens power settings, fills
the header height alongside the settings button, and centers its contents using
St.Bin's St.Align.MIDDLE rather than Clutter.ActorAlign. It hides as a unit when
the battery is absent or a detail page is open; focus leaves a disappearing button.
Battery icons use UPower Percentage and State, because its generic IconName can
say full at 75%. Ten-percent levels share charging/charged state semantics between
header and panel. Pending charge and fully charged are not active charging.

Optional printer/removable-device controls and session actions share a non-expanding
footer group. In custom-height mode, extra configured height remains in the body
above that group, keeping
the optional rows close to session actions. Both optional dividers follow the
secondary controls' visibility; session actions remain available when all optional
rows are hidden. Detail pages hide the whole footer group.

Custom header icon size is bounded to 16–48 logical pixels (default 24) in both
settings and runtime. Non-finite/non-numeric settings use the default. Automatic
mode keeps 24 px. Size updates precede the source-cache early return, avoiding file
reloads while resizing. The title budget subtracts any extra icon width so long
captions ellipsize while battery and configuration controls remain available.

The popup's native custom class adds an 8 px outer margin for themes without a
panel gap. Popup actor/content padding, borders and margins are measured with
St.ThemeNode and converted to logical pixels once; these replace fixed estimates
for width, local list height and the optional minimum root height. Theme-set and
menu style-changed notifications coalesce into a deferred palette/layout update,
covering extension stylesheets that finish after the desktop theme. Refresh asks
the native menu to reposition through shiftToPosition, including unchanged-size
theme swaps. Cinnamon retains control of orientation and panel placement.
