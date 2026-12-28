imports.searchPath.unshift(imports.gi.GLib.getenv('CC_SIM_DIR')); var L = imports.lib; const { CC, Main, errors, until, sleep, ok, py, start, run, keep } = L;
var B = 'org.freedesktop.NetworkManager', nm = code => py(B, code), st = () => nm('state()');
var boot = async () => { await start('fake_nm.py'); const n = keep(new CC.NetworkService()); await until(() => n.ready && n.rows.length > 5); return n; };
var row = (n, name) => n.rows.find(r => r.name === name || r.name.includes(name)); var go = (n, name, adv = () => {}) => n.activate(row(n, name), adv);
var idle = n => !n.busy && !n.powerBusy && !n.attempts.size && !n.pendingActivations.size && !n.pendingPower.size;
var told = () => Main.notified.splice(0).map(x => x[1]);
