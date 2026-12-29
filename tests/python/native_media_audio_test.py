"""Offline checks for the native media/audio verifier; never contact services."""
import copy
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

try:
    from gi.repository import Gio
except ImportError:
    checker = None
else:
    spec = importlib.util.spec_from_file_location('media_audio', Path(__file__).resolve().parents[1] / 'native/media_audio.py')
    checker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(checker)


@unittest.skipIf(checker is None, 'Native checker requires the existing Python GI bindings')
class NativeMediaAudioTests(unittest.TestCase):
    def setUp(self):
        self.native = {'audio': {'available': True, 'output': {
            'name': 'private-output-name', 'index': 7, 'volume': 49152, 'mute': False, 'port': 'speaker-port'},
            'input': None}, 'media': {'ownerChanged': False, 'players': {
                'org.mpris.MediaPlayer2.private': {'owner': ':1.987', 'properties': {
                    'PlaybackStatus': 'Playing', 'CanControl': True, 'CanPlay': True,
                    'CanPause': False, 'CanGoNext': True, 'CanGoPrevious': False, 'CanSeek': True,
                    'Metadata': {'mpris:trackid': '/private/track', 'mpris:length': 60000000,
                                 'xesam:url': 'https://private.example/media'}}}}}}
        self.model = {'audio': {'ready': True, 'normal': 65536, 'hasOutput': True, 'hasInput': False,
            'output': {'index': 7, 'port': 'speaker-port'}, 'input': None,
            'volume': .75, 'inputVolume': 0, 'muted': False, 'inputMuted': False,
            'outputs': [{'index': 7, 'port': 'headphone-port', 'active': False},
                        {'index': 7, 'port': 'speaker-port', 'active': True}], 'inputs': []},
            'media': {'name': 'org.mpris.MediaPlayer2.private', 'owner': ':1.987', 'status': 'Playing',
                      'busy': False, 'settling': False, 'next': True, 'previous': False, 'toggle': False,
                      'track': '/private/track', 'duration': 60000000,
                      'timeline': {'position': 30000123, 'duration': 60000000, 'canSeek': True}}}

    def test_stereo_maximum_volume_and_ports_pass_without_exposing_identifiers(self):
        entries = [{'name': 'private-output-name', 'index': 7, 'mute': False, 'active_port': 'speaker-port',
                    'volume': {'front-left': {'value': 32768}, 'front-right': {'value': 49152}}}]
        results = [SimpleNamespace(stdout=json.dumps(value)) for value in (
            {'default_sink_name': 'private-output-name', 'default_source_name': 'missing-input'}, entries, [])]
        with patch.object(checker.shutil, 'which', return_value='/usr/bin/pactl'), \
                patch.object(checker.subprocess, 'run', side_effect=results) as run:
            audio = checker.pulse()
        self.assertEqual(audio, self.native['audio'])
        self.assertEqual([args.args[0] for args in run.call_args_list], [
            ['pactl', '--format=json', 'info'], ['pactl', '--format=json', 'list', 'sinks'],
            ['pactl', '--format=json', 'list', 'sources']])
        result = checker.verify(self.native, self.model, self.native)
        self.assertEqual(result['status'], 'passed')
        for private in ('private-output-name', 'speaker-port', '/private/track', ':1.987', 'private.example'):
            self.assertNotIn(private, json.dumps(result))

    def test_speaker_monitor_as_default_source_is_not_a_microphone(self):
        # Without a microphone PipeWire makes the monitor of the output the default source.
        sinks = [{'name': 'private-output-name', 'index': 7, 'mute': False, 'active_port': 'speaker-port',
                  'volume': {'front-left': {'value': 49152}}}]
        sources = [{'name': 'private-output-name.monitor', 'index': 7, 'mute': False, 'active_port': 'speaker-port',
                    'volume': {'front-left': {'value': 65536}}, 'properties': {'device.class': 'monitor'}}]
        results = [SimpleNamespace(stdout=json.dumps(value)) for value in (
            {'default_sink_name': 'private-output-name', 'default_source_name': 'private-output-name.monitor'}, sinks, sources)]
        with patch.object(checker.shutil, 'which', return_value='/usr/bin/pactl'), \
                patch.object(checker.subprocess, 'run', side_effect=results):
            self.native['audio'] = checker.pulse()
        self.assertEqual(checker.verify(self.native, self.model, self.native)['status'], 'passed')
        self.model['audio']['hasInput'] = True
        self.assertIn({'check': 'audio.input.available', 'status': 'failed'},
                      checker.verify(self.native, self.model, self.native)['checks'])

    def test_cvc_ids_wrong_ports_and_nonmaximum_channel_volume_are_detected(self):
        for field, mutate in (
                ('audio.output.default_index', lambda model: model['audio']['output'].update(index=1007)),
                ('audio.output.volume', lambda model: model['audio'].update(volume=.5)),
                ('audio.output.selection', lambda model: [row.update(active=not row['active'])
                                                         for row in model['audio']['outputs']])):
            with self.subTest(field=field):
                model = copy.deepcopy(self.model)
                mutate(model)
                result = checker.verify(self.native, model, self.native)
                self.assertEqual(result['status'], 'failed')
                self.assertIn({'check': field, 'status': 'failed'}, result['checks'])

    def test_missing_duration_does_not_revoke_cached_timing_or_invent_an_announcement(self):
        state = copy.deepcopy(self.native)
        del state['media']['players']['org.mpris.MediaPlayer2.private']['properties']['Metadata']['mpris:length']
        result = checker.verify(state, self.model, state)
        self.assertEqual(result['status'], 'passed')
        self.assertIn({'check': 'media.announced_duration', 'status': 'skipped',
                       'reason': 'duration_not_announced'}, result['checks'])
        model = copy.deepcopy(self.model)
        model['media']['toggle'] = True
        result = checker.verify(state, model, state)
        self.assertIn({'check': 'media.toggle', 'status': 'failed'}, result['checks'])

    def test_changing_state_and_missing_pactl_are_skipped(self):
        after = copy.deepcopy(self.native)
        after['audio']['output']['volume'] = 0
        after['media']['ownerChanged'] = True
        result = checker.verify(self.native, self.model, after)
        self.assertEqual(result['status'], 'passed')
        self.assertEqual(result['counts'], {'passed': 0, 'failed': 0, 'skipped': 2})
        with patch.object(checker.shutil, 'which', return_value=None), \
                patch.object(checker.subprocess, 'run') as run:
            missing = checker.pulse()
        run.assert_not_called()
        after['audio'] = missing
        result = checker.verify(after, self.model, after)
        self.assertIn({'check': 'audio', 'status': 'skipped', 'reason': 'pactl_unavailable'}, result['checks'])

    def test_mpris_reads_target_unique_owner_without_transport_or_property_writes(self):
        calls = []

        def call(_bus, destination, _path, _interface, method, _arguments=None):
            calls.append((destination, method))
            if method == 'ListNames':
                return (['org.mpris.MediaPlayer2.private'],)
            if method == 'GetNameOwner':
                return (':1.987',)
            if method == 'GetAll':
                self.assertEqual(destination, ':1.987')
                return ({'PlaybackStatus': 'Playing', 'Position': 12345, 'CanPlay': True},)
            self.fail('Unexpected D-Bus operation')

        with patch.object(checker, 'pulse', return_value={'available': False, 'reason': 'pactl_unavailable'}), \
                patch.object(checker, 'call', side_effect=call):
            result = checker.native(object())
        self.assertEqual([method for _, method in calls], ['ListNames', 'GetNameOwner', 'GetAll', 'GetNameOwner'])
        props = result['media']['players']['org.mpris.MediaPlayer2.private']['properties']
        self.assertNotIn('Position', props)
        self.assertEqual(props['CanPlay'], True)


if __name__ == '__main__':
    unittest.main()
