imports.searchPath.unshift(imports.gi.GLib.getenv('CC_SIM_DIR')); const L = imports.lib, { CC, Main, errors, until, sleep, ok, py, start, run, keep } = L; const { nm, boot } = imports.net_common; const { GLib } = imports.gi;
// A scan reports every network around, one signal at a time: the page must not redo its work for each one.
run('rede: avisos de uma busca', async () => {
 const n = await boot(); n.setListOpen(true, {}); await until(() => n.wifiRefresh.phase === 'done'); let work = 0, calls = 0; const refresh = n.refresh.bind(n); n.refresh = () => { work++; refresh(); }; n.subscribe(() => calls++);
 nm("exec(\"global many\\nmany=[Ap('Vizinho %d'%i,'psk',50) for i in range(40)]\\nfor a in many: a.show()\\nw.seen(aps+many)\", globals())"); ok('40 redes aparecem', await until(() => n.rows.length > 40), n.rows.length); await sleep(600);
 ok('  com poucas atualizações', work <= 6, [work, calls]); work = calls = 0;
 nm("[x.set(N+'.AccessPoint', LastSeen=dbus.Int32(900+i)) for i,x in enumerate(many)] and None"); await sleep(700); ok('horário da última visão não refaz nada', work === 0 && calls === 0, [work, calls]); work = calls = 0;
 nm("[x.set(N+'.AccessPoint', Strength=dbus.Byte(20+i)) for i,x in enumerate(many)] and None"); ok('sinal novo aparece', await until(() => n.rows.find(r => r.name === 'Vizinho 13')?.strength === 33)); await sleep(600); ok('  em poucas atualizações', work <= 3 && calls <= 3 && calls > 0, [work, calls]);
 ok('nenhum erro interno', errors.length === 0, errors);
});
