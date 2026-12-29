'use strict';
// Deliberately a test double, not a Cinnamon renderer or a real GI environment.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');

function environment({ wifi = false, bluetooth = false, battery = false, brightness = false, keyboardBrightness = false, keyboardMaximum = 2, keyboardBacklights = null, printerStatus = null, powerDevices = [], defer = false,
    cups = false, pythonCups = cups, printerManager = cups, ddc = false, displays = false, mpris = false, mediaProperties = null, powerProfiles = false, powerProfilesApi = 'modern', jobsOutput = '', ddcDetectOutput = '', ddcValue = 45, audioPorts = 1, audioSignals = true } = {}) {
    const files = new Map(), fileInfos = new Map(), spawned = [];
    const shellParse = command => {
        // Minimal stand-in for GLib.shell_parse_argv: quotes and backslashes, no expansion.
        const argv = []; let word = null, quote = null;
        for (let i = 0; i < command.length; i++) {
            const c = command[i];
            if (quote) { if (c === quote) quote = null; else if (c === '\\' && quote === '"' && i + 1 < command.length) word += command[++i]; else word += c; continue; }
            if (c === "'" || c === '"') { quote = c; word = word ?? ''; continue; }
            if (c === '\\' && i + 1 < command.length) { word = (word ?? '') + command[++i]; continue; }
            if (/\s/.test(c)) { if (word !== null) { argv.push(word); word = null; } continue; }
            word = (word ?? '') + c;
        }
        if (quote) throw new Error('Unbalanced quote');
        if (word !== null) argv.push(word);
        if (!argv.length) throw new Error('Empty command');
        return [true, argv];
    };
    const queue = [], eases = [], timers = new Map(), calls = [], settingsWrites = [], launched = [], subprocessCalls = [], artLoads = [], notifications = [], trayNotifications = [], tooltips = [];
    let timerId = 0, signalId = 0, virtualTime = 0;
    class Emitter {
        constructor() { this.signals = new Map(); }
        connect(name, callback) { const id = ++signalId; this.signals.set(id, { name, callback }); return id; }
        disconnect(id) { this.signals.delete(id); }
        disconnectAll() { this.signals.clear(); }
        emit(name, ...args) {
            for (const [id, entry] of [...this.signals]) if (entry.name === name && this.signals.has(id)) entry.callback(this, ...args);
        }
    }
    class GObject extends Emitter {}
    class NMObject extends GObject {
        get_path() { return this.dbusPath ?? (this.get_path === NMObject.prototype.get_path ? null : this.get_path()); }
    }
    const stSettings = Object.assign(new GObject(), { animations_enabled: true });
    class Timeline extends GObject {
        constructor(props) { super(); Object.assign(this, props); this.elapsed = 0; this.playing = false; }
        start() { this.playing = true; }
        stop() { this.playing = false; this.elapsed = 0; }
        is_playing() { return this.playing; }
        get_elapsed_time() { return this.elapsed; }
        set_duration(value) { this.duration = value; }
        tick(elapsed) { if (this.playing) { this.elapsed = elapsed % this.duration; this.emit('new-frame'); } }
    }
    const stage = Object.assign(new GObject(), { focus: null, get_key_focus() { return this.focus; } });
    class Actor extends GObject {
        get checked() { return Boolean(this._checked); }
        set checked(value) { this._checked = Boolean(value); this.change_style_pseudo_class('checked', this._checked); }
        get reactive() { return this._reactive; }
        set reactive(value) { this._reactive = value; this.emit('notify::reactive'); }
        constructor(props = {}) {
            super(); this.children = []; this.parent = null; this.visible = true;
            this.transitions = new Map();
            this.reactive = true; this.can_focus = false; this.clutter_text = {
                get_layout: () => ({ copy: () => ({
                    text: '', width: -1, set_width(value) { this.width = value / 1024; }, set_ellipsize() {},
                    set_text(value) { this.text = value; },
                    get_pixel_size() {
                        const natural = this.text.length * 8;
                        return this.width > 0 ? [Math.min(natural, this.width), 18 * Math.max(1, Math.ceil(natural / this.width))] : [natural, 18];
                    }
                }) })
            };
            this.classes = new Set(); this.pseudo = new Set(); this.accessibleStates = new Set(); this.destroyed = false;
            this.opacity = 255; this.translation_x = 0;
            Object.assign(this, props);
        }
        add_actor(child) { if (child.parent) child.parent.remove_actor(child); this.children.push(child); child.parent = this; }
        add_child(child) { this.add_actor(child); }
        insert_child_at_index(child, index) { this.add_actor(child); this.set_child_at_index(child, index); }
        add(child, props = {}) { this.add_actor(child); child.layoutCell = props; }
        remove_actor(child) {
            if (child.contains(stage.focus)) stage.focus = null;
            this.children = this.children.filter(c => c !== child); child.parent = null;
        }
        set_accessible(accessible) { this.accessible = accessible; }
        get_accessible() { return this.accessible; }
        get_parent() { return this.parent; }
        get_child() { return this.children[0] || null; }
        get_stage() { return stage; }
        set_direction(value) { this.direction = value; }
        get_direction() { return this.direction || 0; }
        transform_stage_point(x, y) { return [true, x - (this.x || 0), y - (this.y || 0)]; }
        get_transformed_position() { return [this.x || 0, this.y || 0]; }
        get_transformed_size() { return [this.width || 64, this.height || 36]; }
        contains(child) { for (let actor = child; actor; actor = actor.parent) if (actor === this) return true; return false; }
        get_children() { return [...this.children]; }
        get_child_at_index(i) { return this.children[i]; }
        set_child_at_index(child, i) { this.children = this.children.filter(c => c !== child); this.children.splice(i, 0, child); }
        set_child(child) { for (const old of [...this.children]) this.remove_actor(old); this.add_actor(child); }
        add_style_class_name(value) { this.classes.add(value); }
        has_style_class_name(value) { return this.classes.has(value) || String(this.style_class || '').split(/\s+/).includes(value); }
        remove_style_class_name(value) { this.classes.delete(value); }
        is_finalized() { return this.destroyed; }
        change_style_pseudo_class(value, enabled) { enabled ? this.pseudo.add(value) : this.pseudo.delete(value); }
        add_accessible_state(value) { this.accessibleStates.add(value); }
        remove_accessible_state(value) { this.accessibleStates.delete(value); }
        set_style(style) { this.style = style; }
        ease(params) {
            this.remove_all_transitions();
            const id = ++timerId;
            const values = Object.entries(params).filter(([key]) => !['duration', 'mode', 'delay', 'onComplete', 'onStopped'].includes(key));
            eases.push({ actor: this, params, from: Object.fromEntries(values.map(([key]) => [key, this[key]])) });
            const complete = () => {
                this.transitions.clear();
                for (const [key, value] of values) this[key] = value;
                params.onComplete?.();
            };
            complete.due = virtualTime + params.duration;
            timers.set(id, complete);
            for (const [key] of values) this.transitions.set(key, id);
        }
        remove_all_transitions() {
            for (const id of new Set(this.transitions.values())) timers.delete(id);
            this.transitions.clear();
        }
        set_x_align(value) { this.actorXAlign = value; }
        get_x_align() { return this.actorXAlign; }
        set_y_align(value) { this.actorYAlign = value; }
        set_hover(value) {
            if (this.hover === value) return;
            this.hover = value; this.emit('notify::hover');
        }
        get_preferred_size() { return [0, 0, this.width || 64, this.height || 36]; }
        get_theme_node() { return { get_margin: side => this.margins?.[side] || 0, get_length: () => 10 }; }
        set_pivot_point(x, y) { this.pivot = [x, y]; }
        set_size(width, height) { this.width = width; this.height = height; }
        get_text() { return this.text || ''; }
        set_position(x, y) { this.x = x; this.y = y; }
        raise_top() {}
        get_preferred_width() { return [0, this.naturalWidth || (this.width > 0 ? this.width : 64)]; }
        get_preferred_height(width) { return [0, (this.naturalHeight || 36) * Math.max(1, Math.ceil((this.naturalWidth || 1) / width))]; }
        show() { this.visible = true; }
        hide() { this.visible = false; }
        set_policy() {}
        set_clip_to_allocation() {}
        get_vscroll_bar() {
            if (!this.scrollBar) {
                this.scrollBar = new GObject();
                this.scrollBar.get_preferred_size = () => [0, 0, 8, 8];
                this.scrollBar.adjustment = Object.assign(new GObject(), { value: 0, lower: 0, upper: 0, page_size: 0,
                    get_value() { return this.value; }, set_value(value) { this.value = value; this.emit('notify::value'); } });
                this.scrollBar.get_adjustment = () => this.scrollBar.adjustment;
            }
            return this.scrollBar;
        }
        get_hscroll_bar() {
            if (!this.horizontalBar) {
                this.horizontalBar = new GObject();
                const adjustment = { value: 0, get_value() { return this.value; }, set_value(value) { this.value = value; } };
                this.horizontalBar.get_adjustment = () => adjustment;
            }
            return this.horizontalBar;
        }
        grab_key_focus() { stage.focus = this; }
        navigate_focus() { return true; }
        destroy_all_children() { for (const child of [...this.children]) child.destroy(); }
        destroy() {
            if (this.destroyed) return;
            this.remove_all_transitions();
            this.emit('destroy'); this.destroy_all_children(); this.disconnectAll();
            if (this.parent) this.parent.remove_actor(this);
            this.destroyed = true;
        }
    }
    class Icon extends Actor {
        set icon_name(value) { this._icon_name = value; this.gicon = null; }
        get icon_name() { return this._icon_name; }
    }
    class Applet extends Emitter {
        constructor(_orientation, _height, instance) { super(); this.actor = new Actor(); this.instance_id = instance; this._uuid = 'control-center@mykesarria'; }
        setAllowedLayout(layout) { this.layout = layout; }
        set_applet_tooltip(text) { this.tooltip = text; }
        getPanelIconSize() { return 16; }
    }
    class Menu extends Emitter {
        constructor(launcher, orientation) {
            super(); this.launcher = launcher; this._orientation = orientation;
            this.actor = new Actor(); this.isOpen = false; this.passEvents = false;
            this.sourceActor = launcher.actor || launcher; this.childMenus = [];
            this.actor.connect('key-press-event', (_actor, event) => {
                if (event.get_key_symbol() === 27) this.close(false);
            });
        }
        addChildMenu(menu) { this.childMenus.push(menu); this.emit('child-menu-added', menu); }
        removeChildMenu(menu) { this.childMenus = this.childMenus.filter(item => item !== menu); this.emit('child-menu-removed', menu); }
        _calculatePosition() { return [this.actor.x || 0, this.actor.y || 0]; }
        setCustomStyleClass(name) { this.customStyleClass = name; this.actor.add_style_class_name(name); }
        addActor(actor) { this.actor.add_actor(actor); }
        open() { this.isOpen = true; this.animating = false; this.actor.show(); this.emit('open-state-changed', true); queue.push(() => { if(this.isOpen)this.actor.emit('paint'); }); }
        close(animate = false) {
            if (!this.isOpen) return;
            this.isOpen = false;
            this.animating = Boolean(animate && this.animateClose);
            if (!this.animating) this.actor.hide();
            this.emit('open-state-changed', false);
            if (!this.animating) this.emit('menu-animated-closed');
        }
        finishClose() { this.animating = false; this.actor.hide(); this.emit('menu-animated-closed'); }
        toggle() { this.isOpen ? this.close(true) : this.open(true); }
        destroy() { this.actor.destroy(); this.disconnectAll(); }
    }
    class Slider extends Emitter {
        constructor(value) { super(); this.value = value; this.actor = new Actor(); this._dragging = false; }
        setValue(value) { assert.ok(Number.isFinite(value)); this.value = value; }
        _onScrollEvent(_actor, event) {
            this.setValue(Math.max(0, Math.min(1, this.value + (event.get_scroll_direction() === 0 ? .05 : -.05))));
            this.emit('value-changed', this.value);
        }
        _sliderRepaint(area) { this.paintedSize = area.get_surface_size(); area.get_context().$dispose(); }
        _moveHandle(x,y) { this.nativeMove = [x,y]; }
        _onKeyPressEvent(_actor,event) { this.nativeKey = event.get_key_symbol(); return 0; }
    }
    class NativeSwitch {
        constructor(initial = false) {
            this.actor = new Actor({ style_class: 'toggle-switch' });
            this.actor.add_style_class_name('toggle-switch-us');
            this.setToggleState(initial);
        }
        setToggleState(value) {
            if (this.actor.is_finalized()) return;
            this.actor.change_style_pseudo_class('checked', Boolean(value));
            this.state = Boolean(value);
        }
    }
    class Variant {
        constructor(signature, value) { this.signature = signature; this.value = value; }
        deep_unpack() { return this.value; }
        get_type_string() { return this.signature; }
        equal(other) { return JSON.stringify(this.value) === JSON.stringify(other.value); }
    }
    class Cancellable { cancel() { this.cancelled = true; } }
    class Schema { has_key() { return true; } }
    const booleans = { 'display-notifications': true, 'night-light-enabled': false, 'disable-lock-screen': false, 'disable-log-out': false };
    const writable = {}, strings = {}, doubles = {}, processEnvironment = {};
    class GSettings extends GObject {
        constructor(props) { super(); this.settings_schema = props.settings_schema; }
        get_boolean(key) { return Boolean(booleans[key]); }
        get_string(key) { return strings[key] || ''; }
        get_double(key) { return doubles[key] ?? 0; }
        get_strv() { return displayData.shortcuts; }
        is_writable(key) { return writable[key] !== false; }
        set_boolean(key, value) { settingsWrites.push([key, value]); booleans[key] = value; this.emit('changed', key); return true; }
    }
    const notFound = () => Object.assign(new Error('No such file'), { code: 1, matches: (_domain, code) => code === 1 });
    class File {
        // Like g_file_new_for_path, absolute paths are canonicalized ('..' and '.' removed).
        constructor(path) { this.path = typeof path === 'string' && path.startsWith('/') ? require('path').posix.normalize(path) : path; }
        get_child(name) { return new File(this.path + '/' + name); }
        get_path() { return this.path; }
        // Waiting for a folder or a slow disk would freeze the panel: only the asynchronous forms exist here.
        query_info_async(_attributes, _flags, _priority, cancellable, callback) {
            queue.push(() => { if (!cancellable?.is_cancelled?.()) callback(this, {}); });
        }
        query_info_finish() { if (!files.has(this.path)) throw notFound(); return {}; }
        get_parent() { const index = this.path.lastIndexOf('/'); return index > 0 ? new File(this.path.slice(0, index)) : new File('/'); }
        query_info() {
            const info = fileInfos.get(this.path);
            if (!info) { const error = new Error('No such file'); error.code = 1; throw error; }
            if (info.link && !(arguments[1] & 1)) return new File(info.link.startsWith('/') ? info.link : this.get_parent().path + '/' + info.link).query_info(...arguments);
            return { get_file_type: () => info.link ? 3 : info.type ?? 1, get_attribute_uint32: name => name === 'unix::mode' ? info.mode ?? 0o755 : info.uid ?? 1000,
                get_attribute_boolean: () => info.executable ?? true, get_is_symlink: () => !!info.link, get_symlink_target: () => info.link || null };
        }
        load_contents() { if (!files.has(this.path)) throw notFound(); return [true, files.get(this.path), null]; }
        load_contents_async(cancellable, callback) {
            queue.push(() => { if (!cancellable?.is_cancelled?.()) callback(this, {}); });
        }
        load_contents_finish() {
            if (!files.has(this.path)) throw new Error('No such file');
            return [true, files.get(this.path), null];
        }
        enumerate_children_async(_attributes, _flags, _priority, cancellable, callback) {
            queue.push(() => { if (!cancellable?.is_cancelled?.()) callback(this, {}); });
        }
        enumerate_children_finish() {
            const depth = this.path.split('/').length, names = new Set([...files.keys()]
                .filter(path => path.startsWith(this.path + '/')).map(path => path.split('/')[depth]));
            if (!names.size) throw notFound();
            const rows = [...names].map(name => ({ get_name: () => name }));
            return {
                next_files_async(count, _priority, cancel, callback) {
                    queue.push(() => { if (!cancel?.is_cancelled?.()) callback(this, rows.splice(0, count)); });
                },
                next_files_finish: result => result, close() {}
            };
        }
    }
    const schema = JSON.parse(fs.readFileSync(path.join(root, 'package/settings-schema.json')));
    class AppletSettings {
        constructor(object, uuid, instance) {
            this.object = object; this.instance = instance; this.values = {}; this.callbacks = {};
            const saved = files.get('/test/config/cinnamon/spices/' + uuid + '/' + instance + '.json');
            if (saved) for (const [key, entry] of Object.entries(JSON.parse(saved)))
                if (entry && typeof entry === 'object' && 'value' in entry) this.values[key] = entry.value;
        }
        bind(key, property, callback) {
            if (!(key in this.values)) this.values[key] = JSON.parse(JSON.stringify(schema[key].default));
            this.callbacks[key] = callback;
            Object.defineProperty(this.object, property, { configurable: true, get: () => this.values[key] });
        }
        set(key, value) { this.values[key] = value; this.callbacks[key](); }
        setValue(key, value) { this.values[key] = value; }
        getDefaultValue(key) { return schema[key].default; }
        finalize() { this.finalized = true; }
    }
    class Stream extends GObject {
        constructor(description, id = 11) {
            super(); this.description = description; this.name = 'sink-' + id;
            this.id = id; this.volume = 32768; this.is_muted = false;
        }
        get_id() { return this.id; }
        change_is_muted(value) { this.is_muted = value; this.emit('notify::is-muted'); }
        push_volume() { this.emit('notify::volume'); }
    }
    const sink = new Stream('Test speakers', 11), source = new Stream('Test microphone', 31);
    const sinks = [sink, ...(audioPorts > 1 ? [
        new Stream('HDMI monitor', 12), new Stream('USB headset', 13)
    ].slice(0, audioPorts - 1) : [])];
    const outputDevice = { get_id: () => 1, description: 'Test speakers', origin: 'USB' };
    const inputDevice = { get_id: () => 2, description: 'Test microphone', origin: 'USB' };
    class MixerControl extends GObject {
        get_vol_max_norm() { return 65536; }
        get_vol_max_amplified() { return 99957; }
        get_state() { return 1; }
        get_default_sink() { return this.selectedSink || sink; }
        get_default_source() { return this.selectedSource || source; }
        get_sinks() { return sinks; }
        get_sources() { return [source]; }
        lookup_device_from_stream(stream) { return stream === sink ? outputDevice :
            stream === source ? inputDevice : null; }
        get_stream_from_device(device) { return device === outputDevice ? sink :
            device === inputDevice ? source : null; }
        lookup_output_id(id) { return id === 1 || id === 99 ? outputDevice : null; }
        lookup_input_id(id) { return id === 2 ? inputDevice : null; }
        change_output(device) { this.selectedOutput = device; }
        change_input(device) { this.selectedInput = device; }
        set_default_sink(stream) { this.selectedSink = stream; this.emit('default-sink-changed'); }
        set_default_source(stream) { this.selectedSource = stream; this.emit('default-source-changed'); }
        open() { queue.push(() => {
            this.emit('state-changed');
            if (audioSignals) { this.emit('output-added', 1); this.emit('input-added', 2); }
            this.emit('active-output-update', 1); this.emit('active-input-update', 2);
        }); return undefined; }
        close() { this.closed = true; }
    }
    class Device extends GObject {
        constructor(type = 1) {
            super(); this.type = type; this.state = 100; this.carrier = true; this.autoconnect = true;
            this.profile = { get_uuid: () => this.get_path(), get_path: () => this.get_path() + '/profile',
                get_id: () => 'Saved ' + this.get_iface(), get_connection_type: () => this.type === 2 ? '802-11-wireless' : '802-3-ethernet' };
            this.connection = new GObject(); Object.assign(this.connection, {
                get_devices: () => [this], get_connection: () => this.profile, get_uuid: () => this.profile.get_uuid(),
                get_path: () => this.get_path() + '/active',
                get_state: () => this.state === 100 ? 2 : this.state > 30 && this.state < 100 ? 1 : 4,
                get_vpn: () => false, get_id: () => this.profile.get_id()
            });
        }
        get_device_type() { return this.type; }
        get_path() { return '/org/test/device/' + this.type; }
        get_iface() { return 'test' + this.type; }
        get_available_connections() { return []; }
        get_autoconnect() { return this.autoconnect; }
        disconnect() { throw new Error('Network disconnect must NOT be used for signal cleanup'); }
        disconnect_async(cancellable, callback) {
            calls.push({ method: 'device.disconnect_async' });
            queue.push(() => { if (!cancellable.cancelled) { this.state = 30; this.emit('notify'); } callback(this, {}); });
        }
        disconnect_finish() { return true; }
    }
    class DeviceWifi extends Device {
        constructor() { super(2); this.state = 30; this.aps = []; }
        get_active_access_point() { return null; }
        get_access_points() { return this.aps; }
        request_scan_async(cancellable, callback) { queue.push(() => callback(this, {})); }
        request_scan_finish() { return true; }
    }
    const devices = [new Device(), ...(wifi ? [new DeviceWifi()] : [])];
    const active = { get_devices: () => [devices[0]], get_id: () => 'Test Ethernet' };
    class Client extends GObject {
        constructor() { super(); this.networking_enabled = true; this.wireless_enabled = true; this.wireless_hardware_enabled = true; }
        get_networking_enabled() { return this.networking_enabled; }
        get_devices() { return devices; }
        get_connections() { return []; }
        get_active_connections() { return devices.filter(d => d.state > 30 && d.state < 110).map(d => d.connection); }
        get_primary_connection() { return active; }
        get_nm_running() { return true; }
        get_dbus_name_owner() { return this.get_nm_running() ? this.dbus_name_owner || ':1.42' : null; }
        activate_connection_async(profile, device, path, cancellable, callback) {
            calls.push({ method: 'client.activate_connection_async', profile, device });
            const active = new GObject(); active.get_state = () => 2;
            queue.push(() => { if (device && !cancellable.cancelled) { device.state = 100; device.emit('notify'); } callback(this, active); });
        }
        activate_connection_finish(result) { return result; }
        add_and_activate_connection_async(...args) { this.activate_connection_async(...args); }
        add_and_activate_connection_finish(result) { return result; }
        static new_async(cancellable, callback) { queue.push(() => callback(null, client)); }
        static new_finish(result) { return result; }
    }
    const client = new Client();
    class Proxy extends GObject {
        constructor(properties = {}, path = '/') { super(); this.properties = properties; this.path = path; this.g_name_owner = ':test'; }
        get_cached_property(name) { return name in this.properties ? new Variant('', this.properties[name]) : null; }
        set_cached_property(name, value) { this.properties[name] = value.deep_unpack(); }
        get_object_path() { return this.path; }
    }
    const adapter = new Proxy({ Powered: true, PowerState: 'on' }, '/org/bluez/hci0');
    class BluemanProxy extends Proxy {
        constructor() { super({}, '/org/blueman/Applet'); this.g_name_owner = bluetooth ? ':blueman' : null; this.state = true; }
        get_name_owner() { return this.g_name_owner; }
        call(method, params, flags, timeout, cancellable, callback) {
            calls.push({ method: 'blueman.' + method, params });
            queue.push(() => {
                if (method === 'SetBluetoothStatus') {
                    this.state = params.deep_unpack()[0];
                    adapter.properties.Powered = this.state;
                    this.emit('g-signal', this.g_name_owner, 'BluetoothStatusChanged', new Variant('(b)', [this.state]));
                }
                callback(this, method === 'GetBluetoothStatus' ? new Variant('(b)', [this.state]) : new Variant('()', []));
            });
        }
        call_finish(result) { return result; }
    }
    const bluemanProxy = new BluemanProxy();
    const colorProxy = new Proxy({ NightLightActive: false, DisabledUntilTomorrow: false });
    colorProxy.get_name_owner = () => ':color';
    const sessionProxy = Object.assign(new Proxy({}, '/org/gnome/SessionManager'),
        { g_object_path: '/org/gnome/SessionManager', g_interface_name: 'org.gnome.SessionManager' });
    const screenSaverProxy = Object.assign(new Proxy({}, '/org/cinnamon/ScreenSaver'),
        { g_name: 'org.cinnamon.ScreenSaver', g_object_path: '/org/cinnamon/ScreenSaver', g_interface_name: 'org.cinnamon.ScreenSaver' });
    const screenSaverProxies = [];
    const activatableServices = ['org.cinnamon.ScreenSaver'];
    const btDevice = new Proxy({ Paired: true, Connected: false, Blocked: false, Alias: 'Test headset' }, '/org/bluez/hci0/dev_test');
    const objects = bluetooth ? [
        { get_interface: name => name === 'org.bluez.Adapter1' ? adapter : null, get_object_path: () => adapter.path },
        { get_interface: name => name === 'org.bluez.Device1' ? btDevice : null, get_object_path: () => btDevice.path }
    ] : [];
    class ObjectManager extends GObject {
        get_objects() { return objects; }
        get_name_owner() { return ':test'; }
        static new_for_bus(...args) {
            assert.equal(args.length, 7, 'GJS ObjectManager constructor signature');
            assert.equal(typeof args[6], 'function'); queue.push(() => args[6](null, manager));
        }
        static new_for_bus_finish(result) { return result; }
    }
    const manager = new ObjectManager();
    const batteryProxy = new Proxy({ IsPresent: battery, Type: battery ? 2 : 0, Percentage: 42, State: 2 });
    const upowerProxy = new Proxy({}, '/org/freedesktop/UPower');
    const screenProxy = new Proxy(), keyboardProxy = new Proxy();
    const powerDeviceProxies = new Map(powerDevices.map(({ path, ...properties }) => [path, new Proxy(properties, path)]));
    const backlightValues = { screen: 60, keyboard: 50 };
    const keyboardState = { maximum: keyboardMaximum, value: Math.round(keyboardMaximum / 2) };
    const keyboardStates = new Map(keyboardBacklights === null ? [['/org/freedesktop/UPower/KbdBacklight', keyboardState]] :
        keyboardBacklights.map(({path, maximum, value}) => [path, {maximum, value}]));
    const keyboardProxies = new Map([...keyboardStates.keys()].map(path => [path,
        path === '/org/freedesktop/UPower/KbdBacklight' ? keyboardProxy : new Proxy({}, path)]));
    const profileProperties = {
        ActiveProfile: 'balanced',
        Profiles: [
            { Profile: 'power-saver' },
            { Profile: 'balanced' },
            { Profile: 'performance' }
        ]
    };
    const modernPowerProfilesProxy = new Proxy({ ...profileProperties }, '/org/freedesktop/UPower/PowerProfiles');
    const legacyPowerProfilesProxy = new Proxy({ ...profileProperties }, '/net/hadess/PowerProfiles');
    modernPowerProfilesProxy.get_name_owner = () => powerProfiles && powerProfilesApi !== 'legacy' ? ':power-profiles' : null;
    legacyPowerProfilesProxy.get_name_owner = () => powerProfiles && powerProfilesApi !== 'modern' ? ':power-profiles' : null;
    const powerProfilesProxy = powerProfilesApi === 'legacy' ? legacyPowerProfilesProxy : modernPowerProfilesProxy;
    const subscriptions = new Map(); let subscriptionId = 0;
    const bus = {
        signal_subscribe(_sender, _iface, _signal, _path, _arg0, _flags, fn) {
            fn.iface = _iface; const id = ++subscriptionId; subscriptions.set(id, fn); return id;
        },
        signal_unsubscribe(id) { subscriptions.delete(id); },
        call(...args) {
            assert.equal(args.length, 10, 'GJS DBusConnection.call signature');
            const [destination, objectPath, iface, method, params, , , , , callback] = args;
            calls.push({ destination, objectPath, iface, method, params });
            if (method === 'Enable' && iface === 'org.freedesktop.NetworkManager') {
                client.networking_enabled = params.deep_unpack()[0];
                for (const device of devices) {
                    if (!client.networking_enabled) device.state = 20;
                    else if (device.state === 20) device.state = device.autoconnect && device.type === 1 && device.carrier ? 100 : 30;
                    device.emit('notify');
                }
                client.emit('notify');
            }
            if (method === 'DeactivateConnection' && iface === 'org.freedesktop.NetworkManager') {
                const [path] = params.deep_unpack();
                const device = devices.find(d => d.connection.get_path() === path);
                if (device) { device.state = 30; device.emit('notify'); client.emit('notify'); }
            }
            if (method === 'Set' && iface === 'org.freedesktop.DBus.Properties' && params && params.deep_unpack) {
                const unpacked = params.deep_unpack();
                if (unpacked[0] === 'org.freedesktop.NetworkManager.Device' && unpacked[1] === 'Autoconnect') {
                    const device = devices.find(d => NMObject.prototype.get_path.call(d) === objectPath);
                    if (device) device.autoconnect = unpacked[2].deep_unpack();
                }
                if (unpacked[0] === 'org.freedesktop.NetworkManager' && unpacked[1] === 'WirelessEnabled') {
                    client.wireless_enabled = unpacked[2].deep_unpack(); client.emit('notify');
                }
                if (['net.hadess.PowerProfiles', 'org.freedesktop.UPower.PowerProfiles'].includes(unpacked[0]) && unpacked[1] === 'ActiveProfile') {
                    const proxy = unpacked[0] === 'net.hadess.PowerProfiles' ? legacyPowerProfilesProxy : modernPowerProfilesProxy;
                    proxy.properties.ActiveProfile = unpacked[2].deep_unpack();
                    proxy.emit('g-properties-changed');
                }
            }
            const channel = iface.endsWith('.Keyboard') ? 'keyboard' : 'screen';
            if (method === 'SetPosition' && iface === 'org.mpris.MediaPlayer2.Player') {
                mediaProxy.properties.Position = params.deep_unpack()[1];
                mediaProxy.emit('g-signal', mediaProxy.g_name_owner, 'Seeked', new Variant('(x)', [mediaProxy.properties.Position]));
            }
            if (method === 'SetPercentage') backlightValues[channel] = params.deep_unpack()[0];
            if (method === 'StepUp' || method === 'StepDown')
                backlightValues[channel] = Math.max(0, Math.min(100, backlightValues[channel] + (method === 'StepUp' ? 10 : -10)));
            if (method === 'EnableChargeThreshold') {
                const proxy = powerDeviceProxies.get(objectPath);
                if (proxy) { proxy.properties.ChargeThresholdEnabled = params.deep_unpack()[0]; proxy.emit('g-properties-changed'); }
            }
            if (method === 'SetBrightness' && iface === 'org.freedesktop.UPower.KbdBacklight') {
                const state = keyboardStates.get(objectPath);
                if (state) { state.value = params.deep_unpack()[0];
                    keyboardProxies.get(objectPath).emit('g-signal', ':upower', 'BrightnessChanged', new Variant('(i)', [state.value])); }
            }
            const unknown = new Error(); unknown.name = 'UnknownMethod';
            const keyboard = keyboardStates.get(objectPath);
            const profileProxy = objectPath === '/org/freedesktop/UPower/PowerProfiles' ? modernPowerProfilesProxy : legacyPowerProfilesProxy;
            const result = method === 'Get' && iface === 'org.freedesktop.DBus.Properties' &&
                params?.deep_unpack()[0] === 'org.mpris.MediaPlayer2.Player' ?
                    (mediaProxy.positionError ? {error:mediaProxy.positionError} : new Variant('(v)', [new Variant('x', mediaProxy.properties.Position)])) :
                method === 'GetAll' && params?.deep_unpack()[0] === 'org.mpris.MediaPlayer2.Player' ?
                    new Variant('(a{sv})', [Object.fromEntries(Object.entries(mediaProperties || mediaProxy.properties)
                        .map(([k,v]) => [k,new Variant(k==='Metadata'?'a{sv}':k==='PlaybackStatus'?'s':
                            k==='Rate'||k==='Volume'?'d':k==='Position'?'x':'b',v)]))]) :
                method === 'GetCurrentState' ? new Variant('()', displayData.state) :
                method === 'GetAll' ? new Variant('(a{sv})', [Object.fromEntries(Object.entries(profileProxy.properties).map(([k,v]) => [k, new Variant('',v)]))]) :
                method === 'EnumerateKbdBacklights' ? (keyboardBacklights === null ?
                {error:unknown} : new Variant('(ao)', [[...keyboardStates.keys()]])) : method === 'GetPercentage' ? ((channel === 'keyboard' ? keyboardBrightness : brightness) ?
                new Variant('(u)', [backlightValues[channel]]) : { error: new Error('No backlight') }) :
                ['GetMaxBrightness', 'GetBrightness'].includes(method) ? (keyboardBrightness && keyboard ?
                    new Variant('(i)', [method === 'GetMaxBrightness' ? keyboard.maximum : keyboard.value]) : { error: new Error('No keyboard backlight') }) :
                ['SetPercentage', 'StepUp', 'StepDown'].includes(method) ? new Variant('(u)', [backlightValues[channel]]) :
                method === 'EnumerateDevices' ? new Variant('(ao)', [[...powerDeviceProxies.keys()]]) :
                method === 'Get' && iface === 'org.freedesktop.DBus.Properties' ?
                    new Variant('(v)', [new Variant('b', params.deep_unpack()[1] === 'NetworkingEnabled' ?
                        client.networking_enabled : powerDeviceProxies.get(objectPath)?.properties.ChargeThresholdEnabled)]) :
                method === 'ListNames' ? new Variant('(as)', [mpris ? ['org.mpris.MediaPlayer2.test'] : []]) :
                method === 'ListActivatableNames' ? new Variant('(as)', [[...activatableServices]]) : new Variant('()', []);
            queue.push(() => callback(bus, result));
        },
        call_finish(result) { if (result.error) throw result.error; return result; }
    };
    class Monitor extends GObject { constructor() { super(); this.volumes = []; this.mounts = []; } get_mounts() { return this.mounts; } get_volumes() { return this.volumes; } }
    const monitor = new Monitor();
    const mediaProxy = new Proxy({ PlaybackStatus: 'Playing', CanControl: true, CanPause: true, CanPlay: true, CanGoNext: true, CanGoPrevious: true,
        Metadata: { 'xesam:title': new Variant('s', 'Test song'), 'xesam:artist': new Variant('as', ['Test artist']) } });
    const mediaRootProxy = new Proxy({Identity:'Test player',DesktopEntry:'test-player'});
    const desktopApps = new Map(), desktopLookups = [];
    const displaySpecs = [['eDP-1','Test','Notebook','internal'], ['HDMI-1','Test','Monitor','external']];
    const displayData = { shortcuts: ['<Super>p'], state: [1, displaySpecs.map((spec, index) => [spec,
        [['1920x1080',1920,1080,60,1,[1],{'is-current':new Variant('b',true)}]],
        {'is-builtin':new Variant('b',index===0),'display-name':new Variant('s', index===0?'Built-in display':'External monitor')}]),
        displaySpecs.map((spec,index) => [index*1920,0,1,0,index===0,[spec],{}]), {}] };
    const displayProxy = new Proxy({}, '/org/cinnamon/Muffin/DisplayConfig'); displayProxy.g_name_owner = ':muffin';
    const displaySwitches = [];
    const displayManager = Object.assign(new GObject(), { canSwitch: true, config: 4,
        can_switch_config() { return this.canSwitch; }, get_switch_config() { return this.config; },
        switch_config(value) { displaySwitches.push(value); this.config = value; } });
    class FakeSubprocess {
        constructor(argv) { this.argv = [...argv]; this.success = true; subprocessCalls.push(this.argv); launched.push(this.argv); }
        static new(argv) { return new FakeSubprocess(argv); }
        communicate_utf8_async(_stdin, _cancellable, callback) { queue.push(() => callback(this, {})); }
        communicate_utf8_finish() {
            const argv = this.argv;
            let output = '';
            if (argv[0] === 'python3' && argv[1].endsWith('/removable-devices.py')) {
                output = JSON.stringify({status:'ok'});
            } else if (argv[0] === 'python3' && argv[1].endsWith('/printer-status.py')) {
                const jobs = jobsOutput.split(/\r?\n/).map(l => /^(\S+)-(\d+)\s+(\S+)\s+\d+/.exec(l)).filter(Boolean)
                    .map(m => ({id:Number(m[2]),printer:m[1],owner:m[3],name:'',state:0}));
                output = JSON.stringify(argv.includes('--capabilities') ? {available:cups || pythonCups} :
                    printerStatus || {backend:'lpstat',total:jobs.length,printersTotal:0,printers:[],jobs:jobs.slice(0,50)});
            } else if (argv[0] === 'lpstat') output = jobsOutput;
            else if (argv[0] === 'ddcutil' && argv.includes('detect')) output = ddcDetectOutput;
            else if (argv[0] === 'ddcutil' && argv.includes('getvcp')) output = 'VCP 10 C ' + ddcValue + ' 100\n';
            return [true, output, ''];
        }
        wait_async(_cancellable, callback) { queue.push(() => callback(this, {})); }
        wait_finish() { /* success */ }
        get_successful() { return this.success; }
        force_exit() { this.success = false; }
    }
    class TraySource extends Emitter {
        constructor(title = 'System Information') { super(); this.title = title; }
        notify(notice) {
            // Cinnamon's Source.pushNotification announces a new notification before 'notify'.
            this.notifications ||= [];
            if (!this.notifications.includes(notice)) { this.notifications.push(notice); this.emit('notification-added', notice); }
            trayNotifications.push({ notice, title:notice.title, body:notice.body, resident:notice.resident, urgency:notice.urgency }); this.emit('notify', notice);
        }
    }
    class TrayNotification extends Emitter {
        constructor(source,title,body) {
            super();this.source=source;this.urgency=1;this._destroyed=false;
            this.actor=new Actor();this._titleLabel=new Actor();this._bodyUrlHighlighter={actor:new Actor()};
            this.actor.connect('clicked',()=>{this.emit('clicked');if(!this.resident)this.destroy();});
            this.update(title,body);
        }
        update(title,body,params={}) {
            assert.ok(Object.keys(params).every(key=>['icon','titleMarkup','bodyMarkup','silent'].includes(key)),'Cinnamon Notification.update parameters');
            this.title=title;this.body=body;this._timestamp=new Date();this._titleLabel.text=title;this._bodyUrlHighlighter.actor.text=body;
        }
        addButton(id,label) {
            this._actionArea ||= new Actor(); const button=new Actor({label}); this._actionArea.add_actor(button);
            button.connect('clicked',()=>{this.emit('action-invoked',id);if(!this.resident)this.destroy();});
        }
        setResident(value) {this.resident=value;}
        setTransient(value) {this.isTransient=value;}
        setUrgency(value) {this.urgency=value;}
        destroy(reason) {if(this._destroyed)return;this._destroyed=true;this.destroyReason=reason;this.actor.destroy();this.emit('destroy');this.disconnectAll();}
    }
    const layout = new Emitter(); layout.primaryMonitor = { index: 0, x: 0, y: 0, width: 1920, height: 1080 };
    layout.findMonitorForActor = () => layout.primaryMonitor;
    const hotkeys = new Map();
    const logs = [];
    const context = {
        global: { ui_scale: 1, stage, get_current_time: () => 1, settings: { get_boolean: () => false },
            workspace_manager: { get_active_workspace: () => ({ get_work_area_for_monitor: () => layout.primaryMonitor }) },
            log: text => logs.push(text), logWarning: text => logs.push(text) },
        imports: {
            gi: {
                Gio: { IOErrorEnum: { NOT_FOUND: 1 }, io_error_quark: () => 42, AppInfo: { launch_default_for_uri: uri => launched.push(['uri',uri]) }, Cancellable, Settings: GSettings, File: { new_for_path: path => new File(path) }, FileIcon: class { constructor({ file }) { this.file = file; } },
                    SettingsSchemaSource: { get_default: () => ({ lookup: () => new Schema() }) },
                    BusType: { SYSTEM: 0, SESSION: 1 }, DBusCallFlags: { NONE: 0 },
                    DBusProxyFlags: { DO_NOT_AUTO_START: 1, GET_INVALIDATED_PROPERTIES: 2 }, DBusObjectManagerClientFlags: { DO_NOT_AUTO_START: 1 },
                    DBus: { system: bus, session: bus }, DBusSignalFlags: { NONE: 0 }, DBusObjectManagerClient: ObjectManager,
                    DriveStartStopType: { SHUTDOWN: 1 }, Subprocess: FakeSubprocess, SubprocessFlags: { NONE: 0, STDOUT_PIPE: 1, STDERR_PIPE: 2 }, MountMountFlags: { NONE: 0 },
                    DBusProxy: {
                        new_for_bus(...args) {
                            assert.equal(args.length, 8);
                            const name = args[5];
                            if (name === 'org.mpris.MediaPlayer2.Player')
                                assert.equal(args[1], 3, 'MPRIS must fetch invalidated properties without starting players');
                            if (name === 'org.blueman.Applet') {
                                assert.equal(args[3], 'org.blueman.Applet');
                                assert.equal(args[4], '/org/blueman/Applet', 'Blueman D-Bus path is case-sensitive');
                            }
                            const proxy = name === 'org.freedesktop.UPower.Device' ? (args[4].endsWith('/DisplayDevice') ? batteryProxy : powerDeviceProxies.get(args[4]) || new Proxy()) :
                                name === 'org.freedesktop.UPower' ? upowerProxy :
                                name.startsWith('org.cinnamon.SettingsDaemon.Power') ? assert.fail('Cinnamon supplies the power proxies') :
                                name === 'org.freedesktop.UPower.KbdBacklight' ? keyboardProxies.get(args[4]) || keyboardProxy :
                                name === 'org.blueman.Applet' ? bluemanProxy :
                                name === 'org.cinnamon.SettingsDaemon.Color' ? colorProxy :
                                name === 'org.gnome.SessionManager' ? assert.fail('Cinnamon supplies the session proxy') :
                                name === 'org.cinnamon.ScreenSaver' ? assert.fail('Cinnamon supplies the screensaver proxy') :
                                name === 'net.hadess.PowerProfiles' ? legacyPowerProfilesProxy :
                                name === 'org.freedesktop.UPower.PowerProfiles' ? modernPowerProfilesProxy :
                                name === 'org.mpris.MediaPlayer2.Player' ? mediaProxy :
                                name === 'org.mpris.MediaPlayer2' ? mediaRootProxy :
                                name === 'org.cinnamon.Muffin.DisplayConfig' ? displayProxy : new Proxy();
                            queue.push(() => args[7](null, proxy));
                        },
                        new_for_bus_finish: result => result
                    }, VolumeMonitor: { get: () => monitor }, MountUnmountFlags: { NONE: 0 },
                    DesktopAppInfo: {new(id){desktopLookups.push(id);return desktopApps.get(id)||null;}},
                    FileType: { REGULAR: 1, DIRECTORY: 2 }, FileQueryInfoFlags: { NONE: 0, NOFOLLOW_SYMLINKS: 1 },
                    Credentials: { new: () => ({ get_unix_user: () => 1000 }) }
                },
                GLib: { Variant, shell_parse_argv: shellParse, get_home_dir: () => '/home/test',
                    SpawnFlags: { SEARCH_PATH: 4, STDOUT_TO_DEV_NULL: 8, STDERR_TO_DEV_NULL: 16, FILE_AND_ARGV_ZERO: 64 },
                    spawn_async: (cwd, argv, envp, flags) => { spawned.push({ cwd, argv: [...argv], envp, flags }); launched.push([...argv]); return [true, 1]; },
                    getenv: name => processEnvironment[name] || null, get_user_runtime_dir: () => '/test/runtime', get_user_config_dir: () => '/test/config', file_set_contents: (path, text) => files.set(path, text), get_monotonic_time: () => 100000000 + virtualTime * 1000, uuid_string_random: () => '1234-5678', get_user_name: () => 'test-user', find_program_in_path: name => name === 'lpstat' ? cups : name === 'ddcutil' ? ddc : name === 'system-config-printer' ? printerManager : '/usr/bin/' + name },
                GObject: { Object: GObject },
                St: { Settings: { get: () => stSettings }, Widget: Actor, BoxLayout: Actor, Table: Actor, Button: Actor, Label: Actor, Icon, ScrollView: Actor, Bin: Actor,
                    TextureCache: { get_default: () => ({ load_uri_async(uri, width, height) {
                        const texture = new Actor({ opacity: 0 }); artLoads.push({ uri, width, height, texture }); return texture;
                    } }) },
                    TextDirection: { LTR: 0, RTL: 1 }, Align: { MIDDLE: 1 }, IconType: { SYMBOLIC: 1 }, Side: { TOP: 0, RIGHT: 1, BOTTOM: 2, LEFT: 3 }, PolicyType: { NEVER: 0, AUTOMATIC: 1 } },
                Clutter: { BinLayout: class {}, FixedLayout: class {}, Timeline, AnimationMode: { EASE_IN_QUAD: 1, EASE_OUT_QUAD: 2 }, RequestMode: { HEIGHT_FOR_WIDTH: 0 }, ActorAlign: { CENTER: 0, START: 1, FILL: 2, END: 3 }, ScrollDirection: { UP: 0, DOWN: 1 },
                    EventType: { KEY_PRESS: 1, BUTTON_PRESS: 2, TOUCH_BEGIN: 3, BUTTON_RELEASE: 4, TOUCH_END: 5 },
                    EVENT_STOP: true, EVENT_PROPAGATE: false, KEY_Escape: 27, KEY_Tab: 9, KEY_ISO_Left_Tab: 10, KEY_Left: 65361, KEY_Right: 65363, KEY_Up: 65362, KEY_Down: 65364, KEY_Home: 65360, KEY_Page_Up: 65365, KEY_Page_Down: 65366, ModifierType: { SHIFT_MASK: 1 } },
                Pango: { SCALE: 1024, EllipsizeMode: { END: 1, NONE: 0 }, WrapMode: { WORD_CHAR: 2 } }, Atk: {
                    Object: { prototype: { get_description() { return this.description ?? null; },
                        set_description(description) { this.description = description; } } },
                    StateType: { CHECKED: 1, BUSY: 2, VERTICAL: 3, SELECTED: 4 }, Role: { PUSH_BUTTON: 1, TOGGLE_BUTTON: 2, SLIDER: 3, CHECK_BOX: 4, REDUNDANT_OBJECT: 5 } },
                Gtk: { DirectionType: { TAB_BACKWARD: 0, TAB_FORWARD: 1 }, MountOperation: class extends GObject {},
                    accelerator_parse: () => [1,0], accelerator_get_label: () => displayData.shortcuts[0].replace('<Super>', 'Super+').replace(/\+([a-z])$/, (_m,k) => '+' + k.toUpperCase()) },
                Meta: displays ? { MonitorManager: { get: () => displayManager },
                    MonitorSwitchConfigType: { ALL_MIRROR: 0, ALL_LINEAR: 1, EXTERNAL: 2, BUILTIN: 3, UNKNOWN: 4 } } : {},
                Cvc: { MixerControl, MixerControlState: { READY: 1 } },
                NM: { Object: NMObject, Client, Device, DeviceWifi, utils_ssid_to_utf8: bytes => Buffer.from(bytes).toString('utf8'),
                    DeviceType: { ETHERNET: 1, WIFI: 2, BT: 5, MODEM: 8, VLAN: 11, BRIDGE: 13, TUN: 16,
                        IP_TUNNEL: 17, VXLAN: 19, VETH: 20, OVS_BRIDGE: 26, WIREGUARD: 29, WIFI_P2P: 30, LOOPBACK: 32 },
                    DeviceState: { UNMANAGED: 10, UNAVAILABLE: 20, DISCONNECTED: 30, PREPARE: 40, NEED_AUTH: 60, IP_CONFIG: 70, ACTIVATED: 100, DEACTIVATING: 110, FAILED: 120 },
                    DeviceCapabilities: { CARRIER_DETECT: 1 },
                    ActivationStateFlags: { EXTERNAL: 128 }, SettingsConnectionFlags: { UNSAVED: 1, NM_GENERATED: 2, VOLATILE: 4, EXTERNAL: 8 },
                    VpnConnectionState: { NEED_AUTH: 2, CONNECT: 3 },
                    ActiveConnectionState: { ACTIVATING: 1, ACTIVATED: 2, DEACTIVATING: 3, DEACTIVATED: 4 },
                    ActiveConnectionStateReason: { USER_DISCONNECTED: 2, SERVICE_STOPPED: 4, CONNECT_TIMEOUT: 6, SERVICE_START_TIMEOUT: 7, SERVICE_START_FAILED: 8, NO_SECRETS: 9, LOGIN_FAILED: 10 },
                    DeviceStateReason: { NO_SECRETS: 7, DHCP_FAILED: 17, SSID_NOT_FOUND: 53, CARRIER: 40, USER_REQUESTED: 39 }, SettingSecretFlags: { AGENT_OWNED: 1 },
                    SimpleConnection: class { constructor() { this.settings = []; } add_setting(setting) { this.settings.push(setting); } },
                    SettingConnection: class { constructor(props) { Object.assign(this, props); } add_permission(...args) { this.permission = args; } },
                    SettingWireless: class { constructor(props) { Object.assign(this, props); } },
                    SettingWirelessSecurity: class { constructor(props) { Object.assign(this, props); } }, SettingWired: class {},
                    '80211ApFlags': { PRIVACY: 1 }, '80211ApSecurityFlags': { KEY_MGMT_PSK: 256, KEY_MGMT_802_1X: 512,
                        KEY_MGMT_SAE: 1024, KEY_MGMT_OWE: 2048, KEY_MGMT_OWE_TM: 4096, KEY_MGMT_EAP_SUITE_B_192: 8192 } }
            },
            byteArray: { toString: value => String(value) },
            gettext: { bindtextdomain() {}, dgettext: (_, text) => text, dngettext: (_, one, many, n) => n === 1 ? one : many },
            mainloop: { timeout_add(ms, fn) { const id = ++timerId; const callback = () => fn(); callback.due = virtualTime + ms; timers.set(id, callback); return id; }, source_remove(id) { timers.delete(id); } },
            misc: { util: { trySpawn: argv => launched.push([...argv]) },
                gnomeSession: { SessionManager: callback => { queue.push(() => callback(sessionProxy, null)); return sessionProxy; } },
                interfaces: { getDBusProxyAsync(name, callback) {
                    assert.equal(name, 'org.cinnamon.SettingsDaemon.Power.Screen'); queue.push(() => callback(screenProxy, null));
                } },
                screenSaver: { ScreenSaverProxy: function () { screenSaverProxies.push(screenSaverProxy); return screenSaverProxy; } } },
            ui: { applet: { Applet, AppletPopupMenu: Menu, AllowedLayout: { BOTH: 3 } },
                popupMenu: { PopupMenu: Menu, PopupMenuManager: class { addMenu() {} }, Switch: NativeSwitch }, slider: { Slider }, settings: { AppletSettings },
                tooltips: { Tooltip: class {
                    constructor(actor, text) { this.item = actor; this.text = text; this._tooltip = new Actor({ text }); this.visible = false; tooltips.push(this); this.destroyId=actor.connect('destroy', () => this.destroy()); }
                    set_text(text) { this.text = text; this._tooltip.text = text; }
                    show() {
                        if (!this._tooltip.text || !this.mousePosition) return;
                        const area = layout.findMonitorForActor(this.item);
                        this._tooltip.set_position(Math.min(Math.max(this.mousePosition[0] + 12, area.x), area.x + area.width - (this._tooltip.width || 0)), this.mousePosition[1] + 16);
                        this._tooltip.show(); this.visible = true;
                    }
                    hide() { this.visible = false; this._tooltip.hide(); }
                    destroy() { if(this.destroyed)return;this.item.disconnect(this.destroyId);this.destroyed = true;this._tooltip.destroy(); }
                } },
                messageTray: {SystemNotificationSource:TraySource,Notification:TrayNotification,Urgency:{LOW:0,NORMAL:1,HIGH:2,CRITICAL:3},State:{HIDDEN:0,SHOWING:1,SHOWN:2,HIDING:3},NotificationDestroyedReason:{DISMISSED:2},extensionsHandlingNotifications:0},
                modalDialog: { State: { OPENED: 0, CLOSED: 1, OPENING: 2, CLOSING: 3 } },
                main: { uiGroup:new Actor(), messageTray:Object.assign(new Emitter(),{add(){}}),wm: { desktop_effects_menus: true }, notifyError: (...args) => notifications.push(args), networkAgent: { _native: new GObject(), _dialogs: {} }, layoutManager: layout, keybindingManager: { addHotKey: (key, value, fn) => hotkeys.set(key, { value, fn }), removeHotKey: key => hotkeys.delete(key) } }
            }
        }
    };
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(root, 'build/applet.js'), 'utf8'), context);
    function flush() {
        let n = 0;
        while (queue.length || timers.size) {
            if (++n > 1000) throw new Error('Non-terminating event loop / polling');
            while (queue.length) queue.shift()();
            if (timers.size) {
                const [id, fn] = [...timers.entries()].sort((a, b) => a[1].due - b[1].due || a[0] - b[0])[0];
                timers.delete(id); virtualTime = fn.due; fn();
            }
        }
    }
    function applet(instance = 1, orientation = 2) {
        const app = context.main({ uuid: 'control-center@mykesarria', path: '/test/applet' }, orientation, 36, instance);
        if (!defer) flush();
        return app;
    }
    function advance(ms) {
        const target = virtualTime + ms;
        let count = 0;
        while (true) {
            if (++count > 1000) throw new Error('Non-terminating event loop');
            while (queue.length) queue.shift()();
            const next = [...timers.entries()].sort((a,b) => a[1].due - b[1].due || a[0] - b[0])[0];
            if (!next || next[1].due > target) break;
            timers.delete(next[0]); virtualTime = next[1].due; next[1]();
        }
        virtualTime = target;
    }
    return { context, CC: context.CC, eases, files, fileInfos, spawned, applet, flush, advance, now: () => virtualTime, timers, queue, calls, settingsWrites, launched, sink, source, sinks, client,
        Proxy, upowerProxy, powerDeviceProxies, screenProxy, keyboardProxy, keyboardStates, keyboardProxies, backlightValues, keyboardState,
        devices, adapter, btDevice, manager, batteryProxy, bluemanProxy, colorProxy, sessionProxy, screenSaverProxy, screenSaverProxies, activatableServices, powerProfilesProxy, modernPowerProfilesProxy, legacyPowerProfilesProxy, booleans, writable, strings, doubles, processEnvironment, monitor, hotkeys, Actor, GObject, logs, mediaProxy, mediaRootProxy, desktopApps, desktopLookups, subprocessCalls, subscriptions, artLoads, notifications, trayNotifications, stSettings,
        displayData, displayManager, displayProxy, displaySwitches, tooltips };
}
module.exports = { environment, root };
