// What changes under the applet while the PC sleeps: radios detected again, a first Wi-Fi try that fails, a monitor still waking up.
imports.searchPath.unshift(imports.gi.GLib.getenv('CC_SIM_DIR')); const L = imports.lib, { CC, Main, errors, until, sleep, ok, py, start, run, keep } = L; const GLib = imports.gi.GLib;
const nm = c => py('org.freedesktop.NetworkManager', c), bt = c => py('org.bluez', c), told = () => Main.notified.splice(0).map(x => x[1]);
const S = GLib.getenv('CC_SIM_STATE') + '/', put = (f, t) => GLib.file_set_contents(S + f, t + '\n'), lines = f => imports.byteArray.toString(GLib.file_get_contents(S + f)[1]).trim().split('\n');
const powered = () => bt("bool(a0.p[A]['Powered'])"), casa = "next(c for c in OBJ.values() if isinstance(c, Con) and c.id == 'Casa')";
const sleepAdapter = address => { bt('[x.gone() for x in list(OBJ.values())]');
 bt(`globals().update(a0=O('/org/bluez/hci0', {A: dict(Powered=b(False), Alias=s('PC'), PowerState=s('off'), Address=s('${address}'))}))`); bt("dev('hci0', '11_11', 'Fone') and None"); };
run('volta da suspensão', async () => {
 Main.layoutManager.connect = () => 1; Main.layoutManager.disconnect = () => {};
 await start('fake_nm.py'); await start('fake_bt.py'); const n = new CC.NetworkService(), b = new CC.BluetoothService(), a = new CC.AirplaneService(n, b); for (const s of [a, b, n]) keep(s);
 await until(() => n.ready && b.ready && b.devices.length === 3 && n.rows.length > 5); const quiet = () => !n.powerBusy && !b.powerBusy && !a.resuming;
 const casaRow = () => n.rows.find(r => r.name === 'Casa');

 print('-- modo avião atravessa a suspensão'); a.toggle(); await until(() => a.engaged && quiet() && !powered()); sleepAdapter('02:00:00:00:00:00'); await until(() => b.devices.length === 1); await sleep(100);
 ok('o rádio detectado de novo continua desligado', !powered() && a.engaged, a.status); a.toggle(); ok('sair religa o mesmo rádio', await until(() => powered() && quiet()), a.status);
 a.toggle(); await until(() => a.engaged && quiet() && !powered()); sleepAdapter('02:00:00:00:00:99'); await until(() => b.devices.length === 1); await sleep(100); const writes = bt("len([x for x in LOG if x[0]=='Set'])");
 a.toggle(); await until(() => nm("state()['wifi']") && quiet()); await sleep(200); ok('outro rádio no lugar não é ligado sozinho', !powered() && bt("len([x for x in LOG if x[0]=='Set'])") === writes);

 print('-- a rede demora a voltar, e o monitor também'); await until(() => nm("state()['dev']['wlan0'][0]") === 30 && n.rows.some(r => r.name === 'Casa')); told();
 const wake = () => { nm('w.drop(20, 37, 2)'); nm('w.state(30)'); }, attempt = how => { nm(`BEH.update({'Casa': '${how}'})`); nm(`nm.begin(${casa}, w, aps[0]) and None`); };
 attempt('ok'); ok('conectada antes de dormir', await until(() => casaRow()?.active)); told();
 put('ddc-detect', 'Invalid display\n   I2C bus:  /dev/i2c-4\n   DRM connector:           card1-DP-1\n   EDID synopsis:\n'); put('ddc-4', '40'); const d = keep(new CC.DdcService()); d.setEnabled(true, {});
 await until(() => d.ready && !d.scanning); const looks = () => lines('ddc.log').filter(l => l.startsWith('detect')).length, first = looks(); d.detect(); await sleep(150);
 ok('monitor sem resposta: não pergunta de novo a cada abertura', d.displays.length === 0 && looks() === first, looks());
 wake(); attempt('gone'); await until(() => nm("state()['dev']['wlan0'][0]") === 30); await sleep(1500); attempt('ok'); ok('a segunda tentativa conecta', await until(() => casaRow()?.active));
 put('ddc-detect', 'Display 1\n   I2C bus:  /dev/i2c-4\n   Monitor: ACR:Tela A:123\n'); await sleep(10500); ok('  sem aviso da primeira', !n.error && told().length === 0, n.error); d.detect();
 ok('monitor acordado: o brilho aparece na abertura seguinte', await until(() => d.displays.length === 1 && d.displays[0].ready && d.displays[0].value === 40), d.displays.length);
 wake(); attempt('gone'); await until(() => nm("state()['dev']['wlan0'][0]") === 30); await sleep(1500); ok('rede que não volta: ainda não avisa', !n.error && told().length === 0, n.error); attempt('gone');
 await until(() => n.error, 14000); await sleep(300); const said = told(); ok('  avisa uma vez, com o motivo', said.length === 1 && /no longer available/.test(n.error), [said, n.error]);
 ok('nenhum erro interno', errors.length === 0, errors.slice(0, 4)); });
