const { Gio, GLib } = imports.gi; const System = imports.system;
if (GLib.getenv('CC_SIM') !== '1') throw new Error('only in the simulation');
globalThis.global = { log() {}, logError(m) { errors.push(String(m)); }, logWarning() {}, ui_scale: 1, settings: {} };
var errors = []; for (const k of ['logError']) { const old = globalThis[k]; globalThis[k] = (e, m) => { errors.push(String(m || '') + ' ' + e); }; }
imports.searchPath.unshift(GLib.getenv('CC_SIM_DIR') + '/stubs', GLib.getenv('CC_BUILD'));
imports.searchPath.push('/usr/share/cinnamon/js'); // Cinnamon's own modules, wherever there is no stub.
var CC = imports.applet.CC; var Main = imports.ui.main;
var loop = new GLib.MainLoop(null, false), fails = 0, count = 0;
var sleep = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
var until = async (f, ms = 3000) => { const end = GLib.get_monotonic_time() + ms * 1000; for (;;) { let v; try { v = f(); } catch (e) { v = false; print('    ! ' + e + ' ' + (e.stack || '').split('\n')[0]); } if (v) return v; if (GLib.get_monotonic_time() > end) return v; await sleep(10); } };
var ok = (name, cond, detail = '') => { count++; if (!cond) fails++; print((cond ? '  ok    ' : '  FALHA ') + name + (cond && !detail ? '' : '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); };
var py = (name, code, path = '/sim') => JSON.parse(Gio.DBus.system.call_sync(name, path, 'sim.Control', 'Do', new GLib.Variant('(s)', [code]), null, 0, 5000, null).deep_unpack()[0]);
var procs = {}; var start = async (file, wait = 'ready') => { const p = Gio.Subprocess.new(['/usr/bin/python3', GLib.getenv('CC_SIM_DIR') + '/' + file], Gio.SubprocessFlags.STDOUT_PIPE); procs[file] = p; const s = Gio.DataInputStream.new(p.get_stdout_pipe()); const [l] = s.read_line_utf8(null); if (l !== wait) throw new Error(file + ' did not start: ' + l); return p; };
var kill = file => { procs[file]?.force_exit(); procs[file]?.wait(null); };
var live = []; var keep = s => { live.push(s); return s; };
var run = (title, body) => { print('== ' + title); (async () => { try { await body(); } catch (e) { ok('cenário terminou', false, e + '\n' + e.stack); } for (const s of live) s.destroy(); await sleep(30); for (const f in procs) kill(f); print(`TOTAL ${title}: ${count}, falhas ${fails}`); loop.quit(); })(); loop.run(); System.exit(fails ? 1 : 0); };
