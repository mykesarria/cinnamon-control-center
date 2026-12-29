#!/usr/bin/env python3
"""Read-only live Cvc/PulseAudio and MPRIS checks for an active Cinnamon session.

No transport, volume, device-selection or preference writes. Two native samples
surround the applet read; changing services are skipped. Output omits identifiers.
"""
import json
import math
import re
import shutil
import subprocess
import sys
from gi.repository import Gio, GLib

PLAYER = 'org.mpris.MediaPlayer2.Player'
PATH = '/org/mpris/MediaPlayer2'
MODEL = """JSON.stringify((()=>{
 const app=imports.ui.appletManager.get_object_for_uuid('control-center@mykesarria','control-center@mykesarria');
 if(!app)return null;
 const a=app.services.audio,m=app.services.media,p=m.player,t=m.timeline;
 const unpack=v=>v?.deep_unpack?.()??v;
 const stream=s=>s?{index:s.index,port:s.port||null}:null;
 const devices=input=>a.devices(input).map(row=>{
   const ui=(input?a.inputs:a.outputs).get(row.id),fallback=(input?a.fallbackInputs:a.fallbackOutputs).get(row.id);
   let s=fallback||null;try{if(ui)s=a.control.get_stream_from_device(ui);}catch(e){}
   return {active:row.active,index:s?.index??null,port:ui?.get_port()||null};
 });
 return {audio:{ready:a.ready,normal:a.normal,hasOutput:a.hasOutput,hasInput:a.hasInput,
   output:stream(a.sink),input:stream(a.source),volume:a.volume,inputVolume:a.inputVolume,
   muted:a.muted,inputMuted:a.inputMuted,outputs:devices(false),inputs:devices(true)},
   media:p?{name:p.name,owner:p.proxy.get_name_owner(),status:p.status,busy:m.busy,settling:!!p.settleId,
     next:m.canControl('Next'),previous:m.canControl('Previous'),toggle:m.canControl('PlayPause'),
     track:unpack(p.metadata?.['mpris:trackid']),duration:p.duration,
     timeline:t?{position:t.position,duration:t.duration,canSeek:t.canSeek}:null}:null};
})())"""


def call(bus, destination, path, interface, method, arguments=None):
    return bus.call_sync(destination, path, interface, method, arguments, None,
                         Gio.DBusCallFlags.NO_AUTO_START, 5000, None).unpack()


def owner(bus, name):
    try:
        return call(bus, 'org.freedesktop.DBus', '/org/freedesktop/DBus',
                    'org.freedesktop.DBus', 'GetNameOwner', GLib.Variant('(s)', (name,)))[0]
    except GLib.Error as error:
        if Gio.DBusError.get_remote_error(error) == 'org.freedesktop.DBus.Error.NameHasNoOwner':
            return None
        raise


def pulse():
    if not shutil.which('pactl'):
        return {'available': False, 'reason': 'pactl_unavailable'}
    try:
        def read(*arguments):
            result = subprocess.run(['pactl', '--format=json', *arguments], capture_output=True,
                                    text=True, timeout=5, check=True)
            return json.loads(result.stdout)
        info = read('info')
        result = {'available': True}
        for direction, kind in (('output', 'sinks'), ('input', 'sources')):
            entries = read('list', kind)
            selected = next((entry for entry in entries if entry['name'] == info['default_sink_name' if
                            direction == 'output' else 'default_source_name']), None)
            # Without a microphone the default source is the monitor of the output, which records no one.
            monitor = direction == 'input' and selected and selected.get('properties', {}).get('device.class') == 'monitor'
            result[direction] = None if selected is None or monitor else {
                'name': selected['name'], 'index': selected['index'], 'mute': selected['mute'],
                'volume': max((value['value'] for value in selected['volume'].values()), default=0),
                'port': selected.get('active_port') or None}
        return result
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return {'available': False, 'reason': 'pulse_read_unavailable'}


def native(session):
    result = {'audio': pulse(), 'media': {'players': {}, 'ownerChanged': False}}
    names = call(session, 'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames')[0]
    for name in sorted(n for n in names if n.startswith('org.mpris.MediaPlayer2.')):
        unique = owner(session, name)
        if not unique:
            result['media']['ownerChanged'] = True
            continue
        try:
            props = call(session, unique, PATH, 'org.freedesktop.DBus.Properties', 'GetAll',
                         GLib.Variant('(s)', (PLAYER,)))[0]
        except GLib.Error:
            result['media']['ownerChanged'] = True
            continue
        # Position changes while playing without a signal and is deliberately not compared.
        props = {key: value for key, value in props.items() if key in (
            'Metadata', 'PlaybackStatus', 'Rate', 'CanControl', 'CanPlay', 'CanPause',
            'CanGoNext', 'CanGoPrevious', 'CanSeek')}
        result['media']['players'][name] = {'owner': unique, 'properties': props}
        result['media']['ownerChanged'] |= owner(session, name) != unique
    return result


def verify(before, model, after):
    checks = []

    def check(name, actual, expected):
        checks.append({'check': name, 'status': 'passed' if actual == expected else 'failed'})

    def skip(name, reason):
        checks.append({'check': name, 'status': 'skipped', 'reason': reason})

    audio = after['audio']
    if before['audio'] != audio:
        skip('audio', 'state_changed_during_read')
    elif not audio['available']:
        skip('audio', audio['reason'])
    else:
        current = model['audio']
        check('audio.ready', current['ready'], True)
        normal = current['normal']
        check('audio.normal_volume', type(normal) in (int, float) and math.isfinite(normal) and normal > 0, True)
        for direction, prefix in (('output', ''), ('input', 'input')):
            state = audio[direction]
            present = bool(state and state['name'] != ('auto_null' if direction == 'output' else 'auto_null.monitor'))
            check('audio.' + direction + '.available', current['hasOutput' if direction == 'output' else 'hasInput'], present)
            if not present:
                check('audio.' + direction + '.default', current[direction], None)
                continue
            selected = current[direction]
            check('audio.' + direction + '.default_index', selected and selected['index'], state['index'])
            check('audio.' + direction + '.active_port', selected and selected['port'], state['port'])
            check('audio.' + direction + '.muted', current['inputMuted' if prefix else 'muted'], state['mute'])
            if normal > 0:
                expected = min(1, max(0, state['volume'] / normal))
                check('audio.' + direction + '.volume',
                      abs(current['inputVolume' if prefix else 'volume'] - expected) < 1e-8, True)
            rows = current['inputs' if prefix else 'outputs']
            eligible = [row for row in rows if row['index'] == state['index'] and
                        (not row['port'] or row['port'] == state['port'])]
            active = [row for row in rows if row['active']]
            if rows and all(row['index'] is None for row in rows):
                skip('audio.' + direction + '.selection', 'device_mapping_unavailable')
            else:
                check('audio.' + direction + '.selection', len(active) == 1 and active[0] in eligible, True)

    media = after['media']
    current = model['media']
    if before['media'] != media or media['ownerChanged']:
        skip('media', 'state_changed_during_read')
    elif current and current['settling']:
        skip('media', 'track_transition_pending')
    else:
        players = media['players']
        playing = {name: state for name, state in players.items() if state['properties'].get('PlaybackStatus') == 'Playing'}
        candidates = playing or {name: state for name, state in players.items()
                                 if state['properties'].get('PlaybackStatus') == 'Paused'}
        check('media.available', bool(current), bool(candidates))
        if not candidates:
            skip('media.properties', 'active_player_absent')
        elif current:
            state = candidates.get(current['name'])
            check('media.selected_player', bool(state), True)
            if state:
                props = state['properties']
                check('media.owner', current['owner'], state['owner'])
                check('media.playback_status', current['status'], props['PlaybackStatus'])
                if current['busy']:
                    skip('media.controls', 'operation_pending')
                else:
                    for field, capability in (('next', 'CanGoNext'), ('previous', 'CanGoPrevious'),
                                              ('toggle', 'CanPause' if props['PlaybackStatus'] == 'Playing' else 'CanPlay')):
                        if 'CanControl' in props and capability in props:
                            check('media.' + field, current[field], props['CanControl'] is True and props[capability] is True)
                        else:
                            skip('media.' + field, 'property_not_announced')
                metadata = props.get('Metadata', {})
                length = metadata.get('mpris:length')
                if type(length) is int and 0 < length <= 9007199254740991:
                    check('media.announced_duration', current['duration'], length)
                else:
                    skip('media.announced_duration', 'duration_not_announced')
                timeline = current['timeline']
                if timeline:
                    position = timeline['position']
                    check('media.position_bounds', isinstance(position, (int, float)) and
                          math.isfinite(position) and 0 <= position <= timeline['duration'], True)
                    track = metadata.get('mpris:trackid')
                    if track is not None:
                        check('media.track_identity', current.get('track'), track)
                    if 'CanControl' in props and 'CanSeek' in props:
                        allowed = bool(isinstance(track, str) and re.fullmatch(r'/(?:[A-Za-z0-9_]+(?:/[A-Za-z0-9_]+)*)?', track) and
                                       track != '/org/mpris/MediaPlayer2/TrackList/NoTrack' and
                                       props['CanControl'] is True and props['CanSeek'] is True)
                        check('media.seek_capability', timeline['canSeek'], allowed)
                else:
                    skip('media.timeline', 'position_or_duration_unavailable')
    failed = any(check['status'] == 'failed' for check in checks)
    return {'status': 'failed' if failed else 'passed', 'read_only': True,
            'observed': {'audio_server': audio['available'], 'media_players': len(media['players'])},
            'counts': {status: sum(check['status'] == status for check in checks)
                       for status in ('passed', 'failed', 'skipped')}, 'checks': checks}


def main():
    session = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    before = native(session)
    ok, model = call(session, 'org.Cinnamon', '/org/Cinnamon', 'org.Cinnamon', 'Eval', GLib.Variant('(s)', (MODEL,)))
    if not ok:
        raise RuntimeError('CinnamonEvalUnavailable')
    while isinstance(model, str):
        model = json.loads(model)
    if not model:
        raise RuntimeError('AppletNotLoaded')
    result = verify(before, model, native(session))
    print(json.dumps(result, indent=2))
    return int(result['status'] == 'failed')


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (GLib.Error, RuntimeError, KeyError, TypeError, ValueError) as error:
        print(json.dumps({'status': 'failed', 'read_only': True, 'error':
                          Gio.DBusError.get_remote_error(error) or 'LocalDBusError' if isinstance(error, GLib.Error)
                          else str(error) if isinstance(error, RuntimeError) else type(error).__name__}))
        sys.exit(1)
