'use strict';
// Custom buttons run as the desktop user. These checks keep a click from doing something other
// than what the user saw in the editor: no shell, no cwd-relative programs, no files that other
// accounts can swap, no sudo without a terminal, and apps referenced only by desktop ID.
const test = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');
const row = (command, extra = {}) => ({ id: 'b', name: 'Tool', icon: 'system-run-symbolic', command, enabled: true, ...extra });
const userLaunches = env => env.launched.filter(argv => !(argv[0] === 'python3' && argv[2] === '--capabilities'));

function run(env, app, command, extra) {
    const before = userLaunches(env).length;
    app.services.desktop.runCustom(row(command, extra));
    return { error: app.services.desktop.error, launched: userLaunches(env).slice(before) };
}

test('shell syntax is refused instead of being passed as literal arguments', () => {
    const env = environment(); const app = env.applet();
    for (const command of ['notify-send hi && rm x', 'a || b', 'ls | grep x', 'a ; b', 'a; b', 'echo hi > out', 'cat < in',
        'sleep 1 &', 'echo $(id)', 'echo `id`', 'echo $HOME', 'echo ${HOME}', 'a 2>&1']) {
        const result = run(env, app, command);
        assert.deepEqual(result.launched, [], command);
        assert.equal(result.error, "Tool: Shell syntax is not supported. Use sh -c '…' for that.", command);
    }
    assert.deepEqual(run(env, app, "sh -c 'a && b'").launched, [['/usr/bin/sh', 'sh', '-c', 'a && b']], 'explicit sh -c stays possible');
    assert.deepEqual(run(env, app, 'firefox https://example.org/a?b=1&c=2').launched.length, 1, 'an & inside a word is not an operator');
    app.on_applet_removed_from_panel();
});

test('privilege tools that need a terminal are refused with a pkexec hint', () => {
    const env = environment(); const app = env.applet();
    for (const command of ['sudo apt update', 'su -c x', 'doas x', '/usr/bin/sudo x']) {
        const result = run(env, app, command);
        assert.deepEqual(result.launched, [], command);
        assert.equal(result.error, 'Tool: sudo needs a terminal. Use pkexec to ask for a password.', command);
    }
    assert.equal(run(env, app, 'pkexec /usr/bin/true').launched.length, 1, 'pkexec asks through polkit');
    app.on_applet_removed_from_panel();
});

test('programs must come from PATH or an absolute path; ~/ expands to home', () => {
    const env = environment(); const app = env.applet();
    for (const command of ['bin/tool', './tool', '../tool', '~other/tool']) {
        const result = run(env, app, command);
        assert.deepEqual(result.launched, [], command);
        assert.equal(result.error, 'Tool: Use a program name, a full path or a path starting with ~/.', command);
    }
    env.context.imports.gi.GLib.find_program_in_path = () => null;
    assert.equal(run(env, app, 'not-installed').error, 'Tool: Program not found.');
    env.fileInfos.set('/home/test/bin/tool.sh', { mode: 0o755, uid: 1000 });
    env.fileInfos.set('/home/test/bin', { type: 2, mode: 0o755, uid: 1000 });
    assert.deepEqual(run(env, app, '~/bin/tool.sh ~/notes.txt ~ a~b').launched,
        [['/home/test/bin/tool.sh', '/home/test/bin/tool.sh', '/home/test/notes.txt', '/home/test', 'a~b']]);
    app.on_applet_removed_from_panel();
});

test('absolute programs must be executable files that only the user or root can change', () => {
    const env = environment(); const app = env.applet();
    env.fileInfos.set('/opt/tools', { type: 2, mode: 0o755, uid: 0 });
    const cases = [
        [null, 'Tool: Program not found.'],
        [{ type: 2 }, 'Tool: The file is not an executable program.'],
        [{ executable: false }, 'Tool: The file is not an executable program.'],
        [{ mode: 0o777 }, 'Tool: The file can be changed by other users.'],
        [{ mode: 0o775 }, 'Tool: The file can be changed by other users.'],
        [{ uid: 1001 }, 'Tool: The file can be changed by other users.'],
    ];
    for (const [info, message] of cases) {
        if (info) env.fileInfos.set('/opt/tools/run', info); else env.fileInfos.delete('/opt/tools/run');
        const result = run(env, app, '/opt/tools/run');
        assert.deepEqual(result.launched, [], message);
        assert.equal(result.error, message);
    }
    env.fileInfos.set('/opt/tools/run', { mode: 0o755, uid: 0 });
    env.fileInfos.set('/opt/tools', { type: 2, mode: 0o777, uid: 0 });
    assert.equal(run(env, app, '/opt/tools/run').error, 'Tool: The file can be changed by other users.', 'a shared folder lets others swap the file');
    env.fileInfos.set('/opt/tools', { type: 2, mode: 0o1777, uid: 0 });
    assert.equal(run(env, app, '/opt/tools/run').launched.length, 1, 'sticky folders (like /tmp) protect files of other owners');
    env.fileInfos.set('/opt/tools', { type: 2, mode: 0o755, uid: 1001 });
    assert.equal(run(env, app, '/opt/tools/run').error, 'Tool: The file can be changed by other users.');
    app.on_applet_removed_from_panel();
});

test('symlinks are followed: every folder on the way and the final file must be private', () => {
    const env = environment(); const app = env.applet();
    env.fileInfos.set('/home/test/bin', { type: 2, mode: 0o755, uid: 1000 });
    env.fileInfos.set('/home/test/bin/tool', { link: '/srv/shared/tool' });
    env.fileInfos.set('/srv/shared', { type: 2, mode: 0o777, uid: 0 });
    env.fileInfos.set('/srv/shared/tool', { mode: 0o755, uid: 0 });
    assert.equal(run(env, app, '~/bin/tool').error, 'Tool: The file can be changed by other users.', 'the target folder is shared');
    env.fileInfos.set('/srv/shared', { type: 2, mode: 0o755, uid: 0 });
    env.fileInfos.set('/home/test/bin/tool', { link: '../lib/tool' });
    env.fileInfos.set('/home/test/lib', { type: 2, mode: 0o755, uid: 1000 });
    env.fileInfos.set('/home/test/lib/tool', { link: '/srv/shared/tool' });
    assert.deepEqual(run(env, app, '~/bin/tool').launched, [['/home/test/bin/tool', '/home/test/bin/tool']], 'relative and chained links resolve');
    env.fileInfos.set('/home/test/lib', { type: 2, mode: 0o777, uid: 1000 });
    assert.equal(run(env, app, '~/bin/tool').error, 'Tool: The file can be changed by other users.', 'a shared folder in the middle of the chain');
    env.fileInfos.set('/home/test/lib/tool', { link: '/home/test/bin/tool' });
    env.fileInfos.set('/home/test/lib', { type: 2, mode: 0o755, uid: 1000 });
    assert.equal(run(env, app, '~/bin/tool').error, 'Tool: Program not found.', 'link loops end');
    app.on_applet_removed_from_panel();
});

test('application buttons launch the installed desktop entry by ID, never a path', () => {
    const env = environment(); const app = env.applet(); app.menu.open(); env.flush();
    const opened = [];
    env.desktopApps.set('firefox.desktop', { get_display_name: () => 'Firefox', launch: (files, context) => { opened.push(files); return true; } });
    app.preferences.set('custom-shortcuts', [row('', { app: 'firefox.desktop', name: 'Web' })]);
    const tile = app.view.tiles.get('custom:b');
    assert.ok(tile, 'an application row needs no command');
    tile.main.emit('clicked');
    assert.equal(opened.length, 1); assert.equal(opened[0].length, 0, 'no files or URIs are passed');
    assert.deepEqual(userLaunches(env), [], 'no command line is built for applications');
    env.desktopApps.delete('firefox.desktop');
    app.services.desktop.runCustom(row('', { app: 'firefox.desktop', name: 'Web' }));
    assert.equal(app.services.desktop.error, 'Web: Application not installed.');
    for (const app of ['../evil.desktop', '/usr/share/applications/firefox.desktop', 'firefox', 'a/b.desktop', '.desktop', 'x.desktop\n'])
        assert.equal(env.CC.customShortcuts([row('', { app })]).length, 0, app);
    assert.equal(env.CC.customShortcuts([row('', { app: 'org.mozilla.firefox.desktop' })]).length, 1);
    app.on_applet_removed_from_panel();
});

test('command lockdown disables command buttons but not application buttons', () => {
    const env = environment(); env.booleans['disable-command-line'] = true;
    const app = env.applet(); app.menu.open(); env.flush();
    env.desktopApps.set('firefox.desktop', { get_display_name: () => 'Firefox', launch: () => true });
    app.preferences.set('custom-shortcuts', [{ ...row('tool'), id: 'cmd' }, { ...row('', { app: 'firefox.desktop' }), id: 'web' }]);
    assert.equal(app.view.tiles.get('custom:cmd').main.reactive, false);
    app.services.desktop.runCustom(row('tool'));
    assert.deepEqual(userLaunches(env), []);
    assert.equal(app.view.tiles.get('custom:web').main.reactive, true);
    app.on_applet_removed_from_panel();
});
