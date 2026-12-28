"""Simulated NetworkManager. Runs only on the private bus given in DBUS_SYSTEM_BUS_ADDRESS."""
import dbus, dbus.service, json, os, sys, time, uuid as U
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib
assert os.environ.get('CC_SIM') == '1' and os.environ['DBUS_SYSTEM_BUS_ADDRESS'] == os.environ['DBUS_SESSION_BUS_ADDRESS'], 'only on the private bus'
DBusGMainLoop(set_as_default=True)
bus = dbus.bus.BusConnection(os.environ['DBUS_SYSTEM_BUS_ADDRESS'])
N = 'org.freedesktop.NetworkManager'; R = '/org/freedesktop/NetworkManager'; P = 'org.freedesktop.DBus.Properties'
u = dbus.UInt32; o = dbus.ObjectPath; b = dbus.Boolean; s = dbus.String; NONE = o('/')
ao = lambda l=(): dbus.Array([o(x) for x in l], signature='o'); boot = lambda: int(time.clock_gettime(time.CLOCK_BOOTTIME) * 1000)
OBJ = {}; LOG = []; BEH = {}; ids = iter(range(1, 10**6))
class NMError(dbus.DBusException):
    def __init__(self, name, msg='simulated'): super().__init__(msg, name=name)
class O(dbus.service.Object):
    def __init__(self, path, props): self.p = props; self.path = path; super().__init__(bus, path); OBJ[path] = self
    def show(self): root.InterfacesAdded(o(self.path), {i: dbus.Dictionary(v, signature='sv') for i, v in self.p.items()})
    def gone(self):
        OBJ.pop(self.path, None); root.InterfacesRemoved(o(self.path), dbus.Array(self.p, signature='s')); self.remove_from_connection()
    def set(self, iface, **k):
        ch = {a: v for a, v in k.items() if self.p[iface].get(a) != v}
        if ch: self.p[iface].update(ch); self.PropertiesChanged(iface, dbus.Dictionary(ch, signature='sv'), dbus.Array([], signature='s'))
    @dbus.service.method(P, in_signature='ss', out_signature='v')
    def Get(self, i, n): return self.p[i][n]
    @dbus.service.method(P, in_signature='s', out_signature='a{sv}')
    def GetAll(self, i): return self.p[i]
    @dbus.service.method(P, in_signature='ssv', async_callbacks=('ok', 'err'))
    def Set(self, i, n, v, ok, err):
        LOG.append(['Set', n, bool(v)])
        def go():
            if BEH.get('set') == 'denied': err(NMError(N + '.PermissionDenied')); return
            ok()
            if n == 'WirelessEnabled': wireless(bool(v))
            else: self.set(i, **{n: v})
        d = BEH.get('set-delay', 0); GLib.timeout_add(d, lambda: go() and None) if d else go()
    @dbus.service.signal(P, signature='sa{sv}as')
    def PropertiesChanged(self, i, c, x): pass
class Root(dbus.service.Object):
    @dbus.service.method('org.freedesktop.DBus.ObjectManager', out_signature='a{oa{sa{sv}}}')
    def GetManagedObjects(self): return {o(p): {i: dbus.Dictionary(v, signature='sv') for i, v in x.p.items()} for p, x in OBJ.items()}
    @dbus.service.signal('org.freedesktop.DBus.ObjectManager', signature='oa{sa{sv}}')
    def InterfacesAdded(self, p, i): pass
    @dbus.service.signal('org.freedesktop.DBus.ObjectManager', signature='oas')
    def InterfacesRemoved(self, p, i): pass
class Con(O):
    def __init__(self, settings):
        self.s = settings; super().__init__(f'{R}/Settings/{next(ids)}', {N + '.Settings.Connection': {'Unsaved': b(False), 'Flags': u(0), 'Filename': s('')}})
    uuid = property(lambda x: str(x.s['connection']['uuid'])); id = property(lambda x: str(x.s['connection']['id'])); type = property(lambda x: str(x.s['connection']['type']))
    ssid = property(lambda x: bytes(x.s.get('802-11-wireless', {}).get('ssid', b'')))
    @dbus.service.method(N + '.Settings.Connection', out_signature='a{sa{sv}}')
    def GetSettings(self): return {k: dbus.Dictionary(v, signature='sv') for k, v in self.s.items()}
class Settings(O):
    def add(self, st): c = Con(st); c.show(); self.sync(); return c
    def sync(self):
        c = [x for x in OBJ.values() if isinstance(x, Con)]; self.set(N + '.Settings', Connections=ao(x.path for x in c))
        for d in devs(): d.avail()
class Ap(O):
    def __init__(self, name, sec, strength=70, mac=None, freq=2412):
        rsn = {'open': 0, 'psk': 0x100 | 0x88, 'sae': 0x400 | 0x88, 'eap': 0x200 | 0x88}[sec]; n = next(ids); self.sec = sec
        super().__init__(f'{R}/AccessPoint/{n}', {N + '.AccessPoint': dict(Flags=u(1 if sec != 'open' else 0), WpaFlags=u(0), RsnFlags=u(rsn), Ssid=dbus.ByteArray(name if isinstance(name, bytes) else name.encode()),
            Frequency=u(freq), HwAddress=s(mac or '02:00:00:%02X:%02X:%02X' % (n >> 16 & 255, n >> 8 & 255, n & 255)), Mode=u(2), MaxBitrate=u(54000), Bandwidth=u(20), Strength=dbus.Byte(strength), LastSeen=dbus.Int32(5))})
        self.p[N + '.AccessPoint']['Ssid'] = dbus.Array([dbus.Byte(c) for c in (name if isinstance(name, bytes) else name.encode())], signature='y')
    name = property(lambda x: bytes(x.p[N + '.AccessPoint']['Ssid']))
class Act(O):
    def __init__(self, c, d, ap, state=1):
        self.c, self.d = c, d
        super().__init__(f'{R}/ActiveConnection/{next(ids)}', {N + '.Connection.Active': dict(Connection=o(c.path), SpecificObject=o(ap.path) if ap else NONE, Id=s(c.id), Uuid=s(c.uuid), Type=s(c.type), Devices=ao([d.path] if d else []), State=u(state),
            StateFlags=u(0), Default=b(False), Default6=b(False), Ip4Config=NONE, Ip6Config=NONE, Dhcp4Config=NONE, Dhcp6Config=NONE, Vpn=b(c.type == 'vpn'), Master=NONE, Controller=NONE)} |
            ({N + '.VPN.Connection': dict(VpnState=u(1), Banner=s(''))} if c.type == 'vpn' else {}))
    st = property(lambda x: int(x.p[N + '.Connection.Active']['State']))
    def state(self, v, reason=0): self.set(N + '.Connection.Active', State=u(v)); self.StateChanged(u(v), u(reason)); nm.sync()
    def vpn(self, v, reason=0): self.set(N + '.VPN.Connection', VpnState=u(v)); self.VpnStateChanged(u(v), u(reason))
    @dbus.service.signal(N + '.Connection.Active', signature='uu')
    def StateChanged(self, a, r): pass
    @dbus.service.signal(N + '.VPN.Connection', signature='uu')
    def VpnStateChanged(self, a, r): pass
class Dev(O):
    def __init__(self, iface, kind):
        t = {'wifi': 2, 'eth': 1, 'bridge': 13}[kind]; self.kind = kind; self.act = None; self.serial = 0; self.aps = []
        base = dict(Udi=s('/sys/' + iface), Path=s(''), Interface=s(iface), IpInterface=s(''), Driver=s('x'), DriverVersion=s(''), FirmwareVersion=s(''), Capabilities=u({'wifi': 1, 'eth': 3, 'bridge': 5}[kind]), State=u(30), StateReason=dbus.Struct((u(30), u(0)), signature='uu'),
            ActiveConnection=NONE, Ip4Config=NONE, Ip6Config=NONE, Dhcp4Config=NONE, Dhcp6Config=NONE, Managed=b(True), Autoconnect=b(True), FirmwareMissing=b(False), NmPluginMissing=b(False), DeviceType=u(t), AvailableConnections=ao(),
            PhysicalPortId=s(''), Mtu=u(1500), Metered=u(4), Real=b(True), Ip4Connectivity=u(1), Ip6Connectivity=u(1), InterfaceFlags=u(3), HwAddress=s('02:00:00:00:00:01'), Ports=ao())
        spec = {'wifi': {N + '.Device.Wireless': dict(HwAddress=s('02:00:00:00:00:01'), PermHwAddress=s('02:00:00:00:00:01'), Mode=u(2), Bitrate=u(0), AccessPoints=ao(), ActiveAccessPoint=NONE, WirelessCapabilities=u(12287), LastScan=dbus.Int64(boot() - 60000))},
            'eth': {N + '.Device.Wired': dict(HwAddress=s('02:00:00:00:00:02'), PermHwAddress=s('02:00:00:00:00:02'), Speed=u(1000), S390Subchannels=dbus.Array([], signature='s'), Carrier=b(True))},
            'bridge': {N + '.Device.Bridge': dict(HwAddress=s('02:00:00:00:00:03'), Carrier=b(True), Slaves=ao())}}[kind]
        super().__init__(f'{R}/Devices/{next(ids)}', {N + '.Device': base, **spec})
    name = property(lambda x: str(x.p[N + '.Device']['Interface'])); st = property(lambda x: int(x.p[N + '.Device']['State']))
    def avail(self):
        c = [x for x in OBJ.values() if isinstance(x, Con)]; seen = {a.name for a in self.aps}
        self.set(N + '.Device', AvailableConnections=ao(x.path for x in c if self.st > 20 and ((self.kind == 'wifi' and x.ssid and x.ssid in seen) or (self.kind == 'eth' and x.type == '802-3-ethernet') or (self.kind == 'bridge' and x.type == 'bridge'))))
    def state(self, v, reason=0):
        old = self.st
        if old == v: return
        self.set(N + '.Device', State=u(v), StateReason=dbus.Struct((u(v), u(reason)), signature='uu')); self.StateChanged(u(v), u(old), u(reason)); self.avail(); nm.sync()
    def seen(self, aps): self.aps = aps; self.set(N + '.Device.Wireless', AccessPoints=ao(a.path for a in aps)); self.avail()
    def drop(self, state=30, reason=39, areason=2):
        self.serial += 1; a, self.act = self.act, None
        if self.kind == 'wifi': self.set(N + '.Device.Wireless', ActiveAccessPoint=NONE)
        self.set(N + '.Device', ActiveConnection=NONE)
        if a: a.state(4, areason)
        self.state(state, reason)
        if a: a.gone(); nm.sync()
    def up(self, c, ap, act):
        key = (ap.name.decode(errors='replace') if ap else c.id); how = BEH.get(key, 'ok'); self.serial += 1; me = self.serial; step = BEH.get('step', 25)
        self.act = act; self.set(N + '.Device', ActiveConnection=o(act.path))
        fail = {'password': ([40, 50, 60], 7, 9), 'dhcp': ([40, 50, 70], 5, 5), 'gone': ([40, 50], 53, 1)}.get(how)
        states = [40, 50, 70, 100] if how in ('ok', 'slow') else [40, 50] if how == 'hang' else [40, 60] if how == 'ask' else fail[0] + [120]
        if how == 'slow': step *= 12
        def go(i=0):
            if self.serial != me: return
            v = states[i]; self.state(v, 0 if v != 120 else fail[1])
            if v == 100:
                if ap: self.set(N + '.Device.Wireless', ActiveAccessPoint=o(ap.path))
                act.state(2, 1)
            if v == 120: GLib.timeout_add(step, lambda: self.serial == me and self.drop(30, 0, fail[2]) and None)
            elif i + 1 < len(states): GLib.timeout_add(step, lambda: go(i + 1) and None)
        GLib.timeout_add(step, lambda: go() and None)
    @dbus.service.method(N + '.Device', async_callbacks=('ok', 'err'))
    def Disconnect(self, ok, err):
        LOG.append(['Disconnect', self.name])
        if BEH.get('disconnect') == 'error': err(NMError(N + '.Device.NotActive')); return
        self.set(N + '.Device', Autoconnect=b(False)); ok(); self.drop(30, 39, 2)
    @dbus.service.method(N + '.Device.Wireless', in_signature='a{sv}', async_callbacks=('ok', 'err'))
    def RequestScan(self, opt, ok, err):
        LOG.append(['RequestScan', self.name]); how = BEH.get('scan', 'ok')
        if how == 'refused': err(NMError(N + '.Device.NotAllowed')); return
        ok()
        if how == 'silent': return
        GLib.timeout_add(150, lambda: self.path in OBJ and self.set(N + '.Device.Wireless', LastScan=dbus.Int64(boot())) and None)
    @dbus.service.signal(N + '.Device', signature='uuu')
    def StateChanged(self, a, c, r): pass
devs = lambda: [x for x in list(OBJ.values()) if isinstance(x, Dev)]
class Manager(O):
    def sync(self):
        acts = [x for x in OBJ.values() if isinstance(x, Act) and x.st != 4]; main = next((a for a in acts if a.st == 2 and a.d and a.d.kind != 'port'), None); M = self.p[N]
        self.set(N, Devices=ao(d.path for d in devs()), AllDevices=ao(d.path for d in devs()), ActiveConnections=ao(a.path for a in acts), PrimaryConnection=o(main.path) if main else NONE, PrimaryConnectionType=s(main.c.type if main else ''),
            State=u(10 if not M['NetworkingEnabled'] else 70 if main else 40 if any(a.st == 1 for a in acts) else 20), Connectivity=u(BEH.get('connectivity', 4) if main else 1))
    def begin(self, c, d, ap):
        if d and d.act: d.drop(30, 60, 2)
        a = Act(c, d, ap); a.show(); self.sync()
        if d: d.up(c, ap, a)
        else: self.vpn(a, c)
        return a
    def vpn(self, a, c):
        how = BEH.get(c.id, 'ok'); seq = {'ok': [2, 3, 5, 'up'], 'service': [2, 'down:7'], 'auth': [2, 'down:10'], 'hang': [2, 3]}[how]
        def go(i=0):
            if a.path not in OBJ: return
            v = seq[i]
            if v == 'up': a.state(2, 1)
            elif isinstance(v, str): a.vpn(6, int(v[5:])) if c.type == 'vpn' else None; a.state(4, int(v[5:])); a.gone(); self.sync(); return
            elif c.type == 'vpn': a.vpn(v)
            if i + 1 < len(seq): GLib.timeout_add(30, lambda: go(i + 1) and None)
        GLib.timeout_add(30, lambda: go() and None)
    def refuse(self, name, err):
        if BEH.get(name) == 'refused': err(NMError(N + '.UnknownConnection')); return True
        if not self.p[N]['NetworkingEnabled']: err(NMError(N + '.UnmanagedDevice')); return True
    @dbus.service.method(N, in_signature='ooo', out_signature='o', async_callbacks=('ok', 'err'))
    def ActivateConnection(self, c, d, x, ok, err):
        c, d, x = OBJ.get(c), OBJ.get(d), OBJ.get(x); LOG.append(['Activate', c and c.id, d and d.name])
        if not c or self.refuse(c.id, err): c or err(NMError(N + '.UnknownConnection')); return
        go = lambda: ok(o(self.begin(c, d, x).path)); w = BEH.get('reply-delay', 0)
        GLib.timeout_add(w, lambda: go() and None) if w else go()
    def fill(self, st, x):
        st = {k: dict(v) for k, v in st.items()}; k = st.setdefault('connection', {}); k.setdefault('uuid', s(str(U.uuid4()))); k.setdefault('id', s(x.name.decode() if isinstance(x, Ap) else 'Wired')); return st
    @dbus.service.method(N, in_signature='a{sa{sv}}oo', out_signature='oo', async_callbacks=('ok', 'err'))
    def AddAndActivateConnection(self, st, d, x, ok, err):
        st = self.fill(st, OBJ.get(x)); LOG.append(['Add', str(st['connection']['id']), json.loads(json.dumps(st, default=str))]);
        if self.refuse(str(st['connection']['id']), err): return
        c = settings.add(st); ok(o(c.path), o(self.begin(c, OBJ[d], OBJ.get(x)).path))
    @dbus.service.method(N, in_signature='o', async_callbacks=('ok', 'err'))
    def DeactivateConnection(self, a, ok, err):
        a = OBJ.get(a); LOG.append(['Deactivate', a and a.c.id])
        if not a: err(NMError(N + '.ConnectionNotActive')); return
        ok()
        if a.d: a.d.drop()
        else: a.state(4, 2); a.gone(); self.sync()
    @dbus.service.method(N, in_signature='b')
    def Enable(self, v):
        LOG.append(['Enable', bool(v)])
        for d in devs():
            if not v: d.drop(10, 37)
        self.set(N, NetworkingEnabled=b(v))
        if v:
            for d in devs(): d.state(20 if d.kind == 'wifi' and not self.p[N]['WirelessEnabled'] else 30)
        self.sync()
    @dbus.service.method(N, out_signature='a{ss}')
    def GetPermissions(self): return dbus.Dictionary({}, signature='ss')
def wireless(v):
    nm.set(N, WirelessEnabled=b(v))
    for d in devs():
        if d.kind == 'wifi':
            if v: d.state(30 if nm.p[N]['NetworkingEnabled'] else 10); GLib.timeout_add(60, lambda d=d: d.path in OBJ and not d.aps and d.seen(d.old) and None)
            else: d.drop(20, 0); d.old = d.aps; d.seen([])
root = Root(bus, '/org/freedesktop')
nm = Manager(R, {N: dict(Devices=ao(), AllDevices=ao(), Checkpoints=ao(), NetworkingEnabled=b(True), WirelessEnabled=b(True), WirelessHardwareEnabled=b(True), WwanEnabled=b(True), WwanHardwareEnabled=b(True), WimaxEnabled=b(False), WimaxHardwareEnabled=b(False),
    RadioFlags=u(1), ActiveConnections=ao(), PrimaryConnection=NONE, PrimaryConnectionType=s(''), Metered=u(4), ActivatingConnection=NONE, Startup=b(False), Version=s('1.52.1'), VersionInfo=dbus.Array([u(79953921)], signature='u'), Capabilities=dbus.Array([u(1)], signature='u'),
    State=u(20), Connectivity=u(1), ConnectivityCheckAvailable=b(True), ConnectivityCheckEnabled=b(True), ConnectivityCheckUri=s('http://check.invalid/'), GlobalDnsConfiguration=dbus.Dictionary({}, signature='sv'))})
settings = Settings(R + '/Settings', {N + '.Settings': dict(Connections=ao(), Hostname=s('sim'), CanModify=b(True), VersionId=dbus.UInt64(1))})
def con(id, type, **k): return {'connection': dict(id=s(id), uuid=s(str(U.uuid5(U.NAMESPACE_DNS, id))), type=s(type), timestamp=dbus.UInt64(k.pop('ts', 1000)), **k)}
def wifi(id, ssid=None, sec='psk', **k):
    c = con(id, '802-11-wireless', **k); c['802-11-wireless'] = dict(ssid=dbus.Array([dbus.Byte(x) for x in (ssid or id).encode()], signature='y'), mode=s('infrastructure'))
    if sec != 'open': c['802-11-wireless-security'] = {'key-mgmt': s({'psk': 'wpa-psk', 'sae': 'sae'}[sec])}
    return c
def device(name, kind): d = Dev(name, kind); d.show(); nm.sync(); d.avail(); return d
find = lambda n: next(d for d in devs() if d.name == n)
class Control(dbus.service.Object):
    @dbus.service.method('sim.Control', in_signature='s', out_signature='s')
    def Do(self, code):
        try: return json.dumps(eval(code, globals()), default=str)
        except SyntaxError: exec(code, globals()); return 'null'
def state(): return dict(net=bool(nm.p[N]['NetworkingEnabled']), wifi=bool(nm.p[N]['WirelessEnabled']), dev={d.name: [d.st, d.act and d.act.c.id] for d in devs()}, vpn=[a.c.id for a in OBJ.values() if isinstance(a, Act) and not a.d and a.st == 2])
for c in (wifi('Casa', ts=5000), wifi('Trabalho', ts=4000), wifi('Senha errada'), wifi('Sem DHCP'), wifi('Sumiu'), wifi('Trava'), wifi('Aberta', sec='open')): settings.add(c)
e = con('Cabo simples', '802-3-ethernet', ts=9000); e['802-3-ethernet'] = {}; settings.add(e)
e = con('Porta da ponte', '802-3-ethernet', ts=10, **{'master': s('br0'), 'slave-type': s('bridge')}); e['802-3-ethernet'] = {}; settings.add(e)
v = con('VPN escritório', 'vpn'); v['vpn'] = {'service-type': s('org.freedesktop.NetworkManager.openvpn')}; settings.add(v)
BEH.update({'Senha errada': 'password', 'Sem DHCP': 'dhcp', 'Sumiu': 'gone', 'Trava': 'hang'})
w = device('wlan0', 'wifi'); aps = [Ap(n, k, q) for n, k, q in (('Casa', 'psk', 80), ('Casa', 'psk', 40), ('Trabalho', 'psk', 60), ('Senha errada', 'psk', 55), ('Sem DHCP', 'psk', 54), ('Sumiu', 'psk', 53), ('Trava', 'psk', 52), ('Aberta', 'open', 51), ('Nova', 'psk', 50), ('Nova WPA3', 'sae', 49), ('Empresa', 'eap', 48), ('', 'psk', 47))]
for a in aps: a.show()
w.seen(aps); eth = device('eth0', 'eth'); ctl = Control(bus, '/sim')
assert bus.request_name(N) in (1, 4); print('ready', flush=True)
GLib.timeout_add_seconds(170, lambda: os._exit(0)); GLib.MainLoop().run()
