"""Simulated UPower, power-profiles-daemon and cinnamon-settings-daemon power. Private bus only."""
import dbus, dbus.service, json, os
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib
assert os.environ.get('CC_SIM') == '1' and os.environ['DBUS_SYSTEM_BUS_ADDRESS'] == os.environ['DBUS_SESSION_BUS_ADDRESS']
DBusGMainLoop(set_as_default=True); bus = dbus.bus.BusConnection(os.environ['DBUS_SYSTEM_BUS_ADDRESS']); PR = 'org.freedesktop.DBus.Properties'
UP = 'org.freedesktop.UPower'; R = '/org/freedesktop/UPower'; DV = UP + '.Device'; PP = 'net.hadess.PowerProfiles'; SC = 'org.cinnamon.SettingsDaemon.Power.Screen'
u = dbus.UInt32; b = dbus.Boolean; s = dbus.String; d = dbus.Double; LOG = []; BEH = {}
class E(dbus.DBusException):
    def __init__(self, n): super().__init__('simulated', name=n)
class O(dbus.service.Object):
    def __init__(self, path, props): self.p = props; self.path = path; super().__init__(bus, path)
    def set(self, i, **k): self.p[i].update(k); self.PropertiesChanged(i, dbus.Dictionary(k, signature='sv'), dbus.Array([], signature='s'))
    @dbus.service.method(PR, in_signature='s', out_signature='a{sv}')
    def GetAll(self, i): return self.p.get(i, {})
    @dbus.service.method(PR, in_signature='ss', out_signature='v')
    def Get(self, i, n): return self.p[i][n]
    @dbus.service.method(PR, in_signature='ssv', async_callbacks=('ok', 'err'))
    def Set(self, i, n, v, ok, err):
        LOG.append(['Set', n, str(v)]); how = BEH.get('profile')
        if how == 'denied': err(E('org.freedesktop.DBus.Error.AccessDenied')); return
        if how == 'hang': return
        GLib.timeout_add(BEH.get('delay', 15), lambda: (how != 'ignored' and self.set(i, **{n: v}), ok()) and None)
    @dbus.service.signal(PR, signature='sa{sv}as')
    def PropertiesChanged(self, i, c, x): pass
class Dev(O):
    @dbus.service.method(DV, in_signature='b', async_callbacks=('ok', 'err'))
    def EnableChargeThreshold(self, v, ok, err):
        if BEH.get('limit') == 'error': err(dbus.DBusException('failed on setting charging threshold: Input/output error', name=UP + '.Device.GeneralError')); return
        self.set(DV, ChargeThresholdEnabled=b(v)); ok()
def battery(path, **k): return Dev(f'{R}/devices/{path}', {DV: dict(Type=u(2), IsPresent=b(True), PowerSupply=b(True), Percentage=d(63), State=u(2), TimeToEmpty=dbus.Int64(5400), TimeToFull=dbus.Int64(0), WarningLevel=u(1), BatteryLevel=u(1), Model=s('BAT'), IconName=s(''), ChargeThresholdSupported=b(True), ChargeThresholdSettingsSupported=u(3), ChargeThresholdEnabled=b(False), ChargeStartThreshold=u(75), ChargeEndThreshold=u(80), **k)})
class Root(O):
    devs = []; kbd = []
    @dbus.service.method(UP, out_signature='ao')
    def EnumerateDevices(self): return dbus.Array([dbus.ObjectPath(x.path) for x in self.devs], signature='o')
    @dbus.service.method(UP, out_signature='ao')
    def EnumerateKbdBacklights(self): return dbus.Array([dbus.ObjectPath(x.path) for x in self.kbd], signature='o')
    @dbus.service.signal(UP, signature='o')
    def DeviceAdded(self, p): pass
    @dbus.service.signal(UP, signature='o')
    def DeviceRemoved(self, p): pass
class Kbd(O):
    lvl = 0
    def __init__(self, n, mx): self.mx = mx; super().__init__(f'{R}/KbdBacklight/{n}', {})
    I = UP + '.KbdBacklight'
    @dbus.service.method(I, out_signature='i')
    def GetMaxBrightness(self): return self.mx
    @dbus.service.method(I, out_signature='i')
    def GetBrightness(self): return self.lvl
    @dbus.service.method(I, in_signature='i')
    def SetBrightness(self, v):
        if BEH.get('kbd') == 'error': raise E(UP + '.GeneralError')
        if BEH.get('kbd') != 'ignored': self.lvl = int(v); self.BrightnessChanged(v)
    @dbus.service.signal(I, signature='i')
    def BrightnessChanged(self, v): pass
class Screen(dbus.service.Object):
    raw = 30000; MN, MX = 1920, 96000; writes = 0
    def pct(self): return int((self.raw - self.MN) * 100 / (self.MX - self.MN))
    @dbus.service.method(SC, out_signature='u')
    def GetPercentage(self):
        if BEH.get('screen') == 'none': raise E('org.cinnamon.SettingsDaemon.Power.Error')
        return u(self.pct())
    @dbus.service.method(SC, in_signature='u', out_signature='u', async_callbacks=('ok', 'err'))
    def SetPercentage(self, v, ok, err):
        self.writes += 1; LOG.append(['screen', int(v)])
        if BEH.get('screen') == 'error': err(E('org.cinnamon.SettingsDaemon.Power.Error')); return
        def go(): self.raw = int(self.MN + (self.MX - self.MN) * int(v) / 100 - (int(v) % 5 and .6)); self.Changed(); ok(u(v))
        GLib.timeout_add(BEH.get('slow', 5), lambda: go() and None)
    @dbus.service.signal(SC)
    def Changed(self): pass
class Control(dbus.service.Object):
    @dbus.service.method('sim.Control', in_signature='s', out_signature='s')
    def Do(self, c): return json.dumps(eval(c, globals()), default=str)
def prof(*names): return dbus.Array([dbus.Dictionary({'Profile': s(n), 'Driver': s('x')}, signature='sv') for n in names], signature='a{sv}')
up = Root(R, {UP: dict(DaemonVersion=s('1.90.9'), OnBattery=b(True))}); disp = battery('DisplayDevice'); bat = battery('battery_BAT0'); up.devs = [bat]; k0 = Kbd('a', 2); up.kbd = [k0]
ppd = O('/net/hadess/PowerProfiles', {PP: dict(ActiveProfile=s('balanced'), Profiles=prof('power-saver', 'balanced', 'performance'), PerformanceDegraded=s(''), ActiveProfileHolds=dbus.Array([], signature='a{sv}'))})
scr = Screen(bus, '/org/cinnamon/SettingsDaemon/Power'); ctl = Control(bus, '/sim')
for n in (UP, PP, 'org.cinnamon.SettingsDaemon.Power', 'sim.Power'): bus.request_name(n)
print('ready', flush=True); GLib.timeout_add_seconds(100, lambda: os._exit(0)); GLib.MainLoop().run()
