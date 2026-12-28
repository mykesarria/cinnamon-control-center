"""Simulated BlueZ and Blueman applet. Runs only on the private bus."""
import dbus, dbus.service, json, os, sys
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib
assert os.environ.get('CC_SIM') == '1' and os.environ['DBUS_SYSTEM_BUS_ADDRESS'] == os.environ['DBUS_SESSION_BUS_ADDRESS']
DBusGMainLoop(set_as_default=True); bus = dbus.bus.BusConnection(os.environ['DBUS_SYSTEM_BUS_ADDRESS']); P = 'org.freedesktop.DBus.Properties'
A, D, T = 'org.bluez.Adapter1', 'org.bluez.Device1', 'org.bluez.Battery1'; OBJ = {}; LOG = []; BEH = {}; b = dbus.Boolean; s = dbus.String
class E(dbus.DBusException):
    def __init__(self, n, m='simulated'): super().__init__(m, name=n)
class O(dbus.service.Object):
    def __init__(self, path, props): self.p = props; self.path = path; super().__init__(bus, path); OBJ[path] = self; root.InterfacesAdded(dbus.ObjectPath(path), {i: dbus.Dictionary(v, signature='sv') for i, v in props.items()})
    def gone(self): OBJ.pop(self.path, None); root.InterfacesRemoved(dbus.ObjectPath(self.path), dbus.Array(self.p, signature='s')); self.remove_from_connection()
    def set(self, i, **k): self.p[i].update(k); self.PropertiesChanged(i, dbus.Dictionary(k, signature='sv'), dbus.Array([], signature='s'))
    @dbus.service.method(P, in_signature='s', out_signature='a{sv}')
    def GetAll(self, i): return self.p[i]
    @dbus.service.method(P, in_signature='ssv', async_callbacks=('ok', 'err'))
    def Set(self, i, n, v, ok, err):
        LOG.append(['Set', self.path.split('/')[-1], n, bool(v)]); how = BEH.get('power')
        if how == 'blocked': err(E('org.bluez.Error.Failed', 'Blocked through rfkill')); return
        if how == 'hang': return
        def go(): power(self, bool(v)); ok()
        GLib.timeout_add(BEH.get('delay', 20), lambda: go() and None)
    @dbus.service.signal(P, signature='sa{sv}as')
    def PropertiesChanged(self, i, c, x): pass
class Root(dbus.service.Object):
    @dbus.service.method('org.freedesktop.DBus.ObjectManager', out_signature='a{oa{sa{sv}}}')
    def GetManagedObjects(self): return {dbus.ObjectPath(p): {i: dbus.Dictionary(v, signature='sv') for i, v in x.p.items()} for p, x in OBJ.items()}
    @dbus.service.signal('org.freedesktop.DBus.ObjectManager', signature='oa{sa{sv}}')
    def InterfacesAdded(self, p, i): pass
    @dbus.service.signal('org.freedesktop.DBus.ObjectManager', signature='oas')
    def InterfacesRemoved(self, p, i): pass
class Device(O):
    @dbus.service.method(D, async_callbacks=('ok', 'err'))
    def Connect(self, ok, err):
        LOG.append(['Connect', str(self.p[D]['Alias'])]); how = BEH.get(str(self.p[D]['Alias']), 'ok')
        if how == 'hang': return
        if how == 'fail': GLib.timeout_add(60, lambda: err(E('org.bluez.Error.Failed', 'br-connection-page-timeout')) and None); return
        def go():
            if self.path not in OBJ or not OBJ[str(self.p[D]['Adapter'])].p[A]['Powered']: err(E('org.bluez.Error.NotReady')); return
            self.set(D, Connected=b(True)); self.p[T] = {'Percentage': dbus.Byte(77)}; root.InterfacesAdded(dbus.ObjectPath(self.path), {T: dbus.Dictionary(self.p[T], signature='sv')}); ok()
        GLib.timeout_add(BEH.get('delay', 60), lambda: go() and None)
    @dbus.service.method(D, async_callbacks=('ok', 'err'))
    def Disconnect(self, ok, err):
        LOG.append(['Disconnect', str(self.p[D]['Alias'])]); GLib.timeout_add(40, lambda: (off(self), ok()) and None)
def off(d):
    if d.p[D]['Connected']: d.set(D, Connected=b(False))
    if T in d.p: del d.p[T]; root.InterfacesRemoved(dbus.ObjectPath(d.path), dbus.Array([T], signature='s'))
def power(a, v):
    if not v:
        for x in list(OBJ.values()):
            if D in x.p and str(x.p[D]['Adapter']) == a.path: off(x)
    a.set(A, Powered=b(v), PowerState=s('on' if v else 'off'))
def adapter(n, on=True): return O('/org/bluez/' + n, {A: dict(Powered=b(on), Alias=s('PC ' + n), PowerState=s('on' if on else 'off'), Address=s('02:00:00:00:00:0' + n[-1]))})
def dev(a, mac, name, icon='audio-headset', uuid='0000110b-0000-1000-8000-00805f9b34fb', paired=True, **k): return Device(f'/org/bluez/{a}/dev_{mac}', {D: dict(Paired=b(paired), Connected=b(False), Adapter=dbus.ObjectPath('/org/bluez/' + a), Icon=s(icon), UUIDs=dbus.Array([s(uuid)], signature='s'), Alias=s(name), Name=s(name), Blocked=b(False), **k)})
class Blueman(dbus.service.Object):
    st = True
    @dbus.service.method('org.blueman.Applet', out_signature='b')
    def GetBluetoothStatus(self): return b(self.st)
    @dbus.service.method('org.blueman.Applet', in_signature='b')
    def SetBluetoothStatus(self, v):
        LOG.append(['Blueman', bool(v)]); self.st = bool(v)
        for x in list(OBJ.values()):
            if A in x.p: power(x, bool(v))
        self.BluetoothStatusChanged(b(v))
    @dbus.service.signal('org.blueman.Applet', signature='b')
    def BluetoothStatusChanged(self, v): pass
class Control(dbus.service.Object):
    @dbus.service.method('sim.Control', in_signature='s', out_signature='s')
    def Do(self, c): return json.dumps(eval(c, globals()), default=str)
root = Root(bus, '/'); a0 = adapter('hci0'); fone = dev('hci0', '11_11', 'Fone'); mouse = dev('hci0', '22_22', 'Mouse', 'input-mouse', '00001124-0000-1000-8000-00805f9b34fb'); dev('hci0', '33_33', 'Vizinho', paired=False); dev('hci0', '44_44', 'Celular', 'phone', '00001105-0000-1000-8000-00805f9b34fb')
blueman = None
def with_blueman():
    global blueman; blueman = blueman or Blueman(bus, '/org/blueman/Applet'); bus.request_name('org.blueman.Applet')
ctl = Control(bus, '/sim'); bus.request_name('org.bluez'); print('ready', flush=True); GLib.timeout_add_seconds(120, lambda: os._exit(0)); GLib.MainLoop().run()
