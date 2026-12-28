imports.searchPath.unshift(imports.gi.GLib.getenv('CC_SIM_DIR')); const L = imports.lib, { CC, Main, errors, until, sleep, ok, py, start, run, keep } = L; const { nm, st, boot, row, go, idle, told } = imports.net_common; const GLib = imports.gi.GLib;
let seed = Number(GLib.getenv('SEED')) * 7919 + 11; const rnd = k => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
run('rede aleatória ' + GLib.getenv('SEED'), async () => {
 let n = await boot(); const view = {}, log = []; let bad = [];
 const acts = [() => { const r = n.rows[rnd(Math.max(1, n.rows.length))]; if (r) { log.push('rede ' + r.name); n.activate(r, () => {}); } }, () => { const v = n.vpnRows[0]; if (v) { log.push('vpn'); n.activate(v, () => {}); } }, () => { const e = rnd(3) > 0; log.push('wifi ' + e); n.setWifiEnabled(e); },
  () => { const e = rnd(4) > 0; log.push('geral ' + e); n.setNetworkingEnabled(e); }, () => { log.push('busca'); n.scan(true); }, () => { const e = rnd(2); log.push('lista ' + e); n.setListOpen(view, Boolean(e)); }, () => { const h = ['ok', 'password', 'dhcp', 'gone', 'hang', 'slow', 'refused'][rnd(7)]; log.push('Casa=' + h); nm(`BEH.update({'Casa':'${h}'})`); },
  () => { const c = rnd(2); log.push('cabo ' + c); nm(`eth.set(N+'.Device.Wired', Carrier=b(${c ? 'True' : 'False'}))`); }, () => { const c = [0, 0, 60, 200][rnd(4)]; log.push('demora ' + c); nm(`BEH.update({'set-delay':${c},'reply-delay':${c}})`); }, () => { log.push('externo'); nm("w.act and w.drop(30,39,2)"); }];
 for (let round = 0; round < 9; round++) {
  for (let i = 0; i < 14; i++) { acts[[0, 0, 0, 0, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9][rnd(14)]](); await sleep(rnd(70)); }
  if (rnd(4) === 0) { log.push('serviço reinicia'); L.kill('fake_nm.py'); await sleep(rnd(80)); await start('fake_nm.py'); await until(() => n.ready, 4000); }
  nm("BEH.update({'set-delay':0,'reply-delay':0})");
  for (const r of n.rows.concat(n.vpnRows)) if (r.connecting) n.activate(r, () => {}); // anything still hanging is cancelled by hand
  const same = () => { const s = st(); if (!idle(n) || n.networkingEnabled !== s.net || n.wifiEnabled !== s.wifi || n.wifiTarget !== s.wifi || n.networkingTarget !== s.net) return false; const wa = n.rows.find(r => r.kind === 'wifi' && r.active), ea = n.rows.find(r => r.kind === 'wired' && r.active); return Boolean(wa) === (s.dev.wlan0[0] === 100) && (!wa || s.dev.wlan0[1] === wa.name) && Boolean(ea) === (s.dev.eth0[0] === 100) && (n.vpnRows.some(v => v.active) === (s.net && s.vpn.length > 0)); };
  let good = await until(same, 2500); if (!good) { for (const r of n.rows.concat(n.vpnRows)) if (r.connecting) n.activate(r, () => {}); good = await until(same, 2500); }
  if (!good) { bad.push({ round, st: st(), painel: [n.networkingEnabled, n.wifiEnabled, n.wifiTarget, n.networkingTarget, n.busy, n.powerBusy, [...n.attempts.keys()], n.pendingActivations.size, n.rows.filter(r => r.active || r.connecting).map(r => [r.name, r.detail])], ultimos: log.slice(-18) }); break; }
 }
 ok('painel e serviço iguais depois de cada rodada (' + log.length + ' ações)', !bad.length, bad); 
 n.setNetworkingEnabled(true); await until(() => idle(n) && n.networkingEnabled); n.setWifiEnabled(true); await until(() => idle(n) && n.wifiEnabled && row(n, 'Trabalho')?.enabled); if (!row(n, 'Trabalho').active) go(n, 'Trabalho'); ok('no fim ainda conecta', await until(() => row(n, 'Trabalho')?.active && idle(n)), [n.error, st()]); ok('nenhum erro interno', errors.length === 0, errors.slice(0, 4)); });
