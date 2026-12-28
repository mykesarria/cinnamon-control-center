'use strict';
// Mint-X draws "muted" as faded waves, nearly the picture of sound that is on; Cinnamon's own crossed-out icons replace it there.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { environment } = require('../harness.cjs');

function iconTheme(env, name, folder, own = true) {
    const Gtk = env.context.imports.gi.Gtk;
    Gtk.Settings = { get_default: () => ({ gtk_icon_theme_name: name }) };
    Gtk.IconTheme = { get_default: () => ({ has_icon: icon => own && icon.startsWith('xsi-'),
        lookup_icon: icon => ({ get_filename: () => '/usr/share/icons/' + folder + '/status/scalable/' + icon + '.svg' }) }) };
}
const mute = env => { for (const stream of [env.sink, env.source]) stream.is_muted = true; };

for (const [name, folder, own, prefix] of [['Mint-X', 'Mint-X', true, 'xsi-'], ['Mint-X-Aqua', 'Mint-X', true, 'xsi-'],
    ['Papirus-Dark', 'Papirus-Dark', true, ''], ['Mint-Y', 'Adwaita', true, ''], ['Mint-X', 'Mint-X', false, '']])
    test('muted icons with ' + name + (own ? '' : ' and no Cinnamon icons installed'), () => {
        const env = environment(); iconTheme(env, name, folder, own); mute(env);
        const app = env.applet(), { audio } = app.services; env.flush();
        assert.equal(audio.icon, prefix + 'audio-volume-muted-symbolic');
        assert.equal(audio.inputIcon, prefix + 'microphone-sensitivity-muted-symbolic');
        env.sink.is_muted = false;
        assert.match(audio.icon, /^audio-volume-(low|medium|high)-symbolic$/, 'sound that is on keeps the icon of the theme');
        app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
    });

test('changing the icon theme updates the muted icon in the panel and in the open popup', () => {
    const env = environment(), cache = new env.GObject(); mute(env);
    const St = env.context.imports.gi.St, old = St.TextureCache.get_default(); cache.load_uri_async = old.load_uri_async;
    St.TextureCache = { get_default: () => cache };
    iconTheme(env, 'Papirus', 'Papirus'); const app = env.applet(); app.menu.open(); env.flush();
    assert.equal(app.view.output.image.icon_name, 'audio-volume-muted-symbolic');
    iconTheme(env, 'Mint-X', 'Mint-X'); cache.emit('icon-theme-changed'); env.flush();
    assert.equal(app.view.output.image.icon_name, 'xsi-audio-volume-muted-symbolic');
    assert.equal(app.panelIcons.get('microphone').icon_name, 'xsi-microphone-sensitivity-muted-symbolic');
    app.on_applet_removed_from_panel(); env.flush(); assert.equal(env.timers.size, 0);
});
