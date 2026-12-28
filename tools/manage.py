#!/usr/bin/env python3
"""User-only transactional installation. No panel/GSettings writes or sudo.
Backups contain only this applet, its preferences, and its own gettext domains.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from datetime import datetime, timezone
import uuid as uuidlib

UUID = 'control-center@cinnamon-dev'
ROOT = Path(__file__).resolve().parents[1]
LANGUAGES = ('en', 'pt', 'pt_BR', 'es')


class Manager:
    def __init__(self, home: Path | None = None):
        self.home = home or Path.home()
        self.data = Path(os.environ.get('XDG_DATA_HOME') or self.home / '.local/share')
        self.config = Path(os.environ.get('XDG_CONFIG_HOME') or self.home / '.config')
        self.state = Path(os.environ.get('XDG_STATE_HOME') or self.home / '.local/state')
        self.backups = self.state / 'control-center/backups'
        self.paths = {
            'applet': self.data / 'cinnamon/applets' / UUID,
            'preferences': self.config / 'cinnamon/spices' / UUID,
        }
        # xlet-settings searches this standard per-user locale directory.
        for language in LANGUAGES:
            self.paths['locale-' + language] = self.home / '.local/share/locale' / language / 'LC_MESSAGES' / (UUID + '.mo')

    def validate_target(self, path: Path) -> None:
        if path not in self.paths.values():
            raise ValueError('Refusing to change an unmanaged path')
        if path.is_symlink():
            raise ValueError(f'Refusing to overwrite a symbolic link: {path}')

    @staticmethod
    def fingerprints(base: Path) -> dict[str, str]:
        result = {}
        if not base.exists():
            return result
        for path in sorted(base.rglob('*')):
            if path.is_symlink():
                value = ('symlink:' + os.readlink(path)).encode()
            elif path.is_file():
                value = path.read_bytes()
            else:
                continue
            result[path.relative_to(base).as_posix()] = hashlib.sha256(value).hexdigest()
        return result

    def snapshot(self, reason: str) -> Path:
        stamp = datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S') + '-' + uuidlib.uuid4().hex[:8]
        backup = self.backups / stamp
        backup.mkdir(parents=True, mode=0o700)
        payload = backup / 'payload'
        payload.mkdir(mode=0o700)
        manifest = {'format': 1, 'uuid': UUID, 'reason': reason, 'items': {}, 'sha256': {}}
        for name, target in self.paths.items():
            self.validate_target(target)
            manifest['items'][name] = target.exists()
            if target.is_dir():
                shutil.copytree(target, payload / name, symlinks=True)
            elif target.exists():
                shutil.copy2(target, payload / name)
        manifest['sha256'] = self.fingerprints(payload)
        (backup / 'manifest.json').write_text(json.dumps(manifest, indent=2, sort_keys=True) + '\n')
        self.verify(backup)
        return backup

    def verify(self, backup: Path) -> dict:
        if backup.parent != self.backups or backup.is_symlink():
            raise ValueError('Backup is outside the managed backup directory')
        manifest = json.loads((backup / 'manifest.json').read_text())
        if manifest.get('format') != 1 or manifest.get('uuid') != UUID or set(manifest.get('items', {})) != set(self.paths):
            raise ValueError('Invalid backup manifest')
        if self.fingerprints(backup / 'payload') != manifest.get('sha256'):
            raise ValueError('Backup verification failed; no files will be changed')
        for name, exists in manifest['items'].items():
            if type(exists) is not bool or (backup / 'payload' / name).exists() != exists:
                raise ValueError('Incomplete backup payload')
        return manifest

    def delete_target(self, target: Path) -> None:
        self.validate_target(target)
        if target.is_dir():
            shutil.rmtree(target)
        elif target.exists():
            target.unlink()

    def replace_target(self, source: Path, target: Path) -> None:
        self.validate_target(target)
        target.parent.mkdir(parents=True, exist_ok=True)
        # Stage on the same filesystem so the final replacement uses rename.
        with tempfile.TemporaryDirectory(prefix='.control-center-stage-', dir=target.parent) as name:
            stage = Path(name)
            new, old = stage / 'new', stage / 'old'
            if source.is_dir():
                shutil.copytree(source, new, symlinks=True)
            else:
                shutil.copy2(source, new)
            replaced = target.exists()
            if replaced:
                target.rename(old)
            try:
                new.rename(target)
            except BaseException:
                if replaced:
                    old.rename(target)
                raise

    def restore(self, backup: Path) -> None:
        manifest = self.verify(backup)
        for name, target in self.paths.items():
            if manifest['items'][name]:
                self.replace_target(backup / 'payload' / name, target)
            else:
                self.delete_target(target)

    def install(self, source: Path) -> Path:
        meta = json.loads((source / 'metadata.json').read_text())
        if meta.get('uuid') != UUID:
            raise ValueError('Package UUID mismatch')
        required = ['applet.js', 'settings-schema.json', 'stylesheet.css']
        # Compiled catalogs sit next to the package, which carries only their sources.
        catalogs = {lang: source.parent / 'locale' / lang / 'LC_MESSAGES' / (UUID + '.mo') for lang in LANGUAGES}
        if not all(path.is_file() for path in [*(source / relative for relative in required), *catalogs.values()]):
            raise ValueError('Incomplete package; run npm run build first')
        backup = self.snapshot('before-install')
        try:
            self.replace_target(source, self.paths['applet'])
            for lang in LANGUAGES:
                self.replace_target(catalogs[lang], self.paths['locale-' + lang])
        except BaseException:
            self.restore(backup)
            raise
        return backup

    def uninstall(self) -> Path:
        backup = self.snapshot('before-uninstall')
        try:
            for name, path in self.paths.items():
                if name != 'preferences':
                    self.delete_target(path)
        except BaseException:
            self.restore(backup)
            raise
        return backup

    def latest(self) -> Path:
        choices = sorted(
            (p for p in self.backups.glob('*') if (p / 'manifest.json').is_file()),
            key=lambda p: ((p / 'manifest.json').stat().st_mtime_ns, p.name),
        )
        if not choices:
            raise ValueError('No backups available')
        return choices[-1]


def refuse_loaded_applet() -> None:
    if not os.environ.get('DBUS_SESSION_BUS_ADDRESS') or not shutil.which('gsettings'):
        return
    try:
        check = subprocess.run(['gsettings', 'get', 'org.cinnamon', 'enabled-applets'],
                               capture_output=True, text=True, timeout=4, check=False)
        if check.returncode == 0 and UUID in check.stdout:
            raise ValueError('Close the Cinnamon session before updating, uninstalling or restoring files. Keep the configured applet instances to preserve their settings.')
    except (subprocess.TimeoutExpired, OSError):
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['install', 'uninstall', 'rollback', 'backups'])
    parser.add_argument('--backup', help='Backup ID to restore (default: latest)')
    args = parser.parse_args()
    if os.geteuid() == 0:
        raise SystemExit('Run this command as your regular desktop user, WITHOUT sudo.')
    manager = Manager()
    if args.action == 'backups':
        for path in sorted(manager.backups.glob('*')):
            if (path / 'manifest.json').exists():
                print(path.name)
        return
    refuse_loaded_applet()
    if args.action == 'install':
        backup = manager.install(ROOT / 'dist' / UUID)
        print('Control Center installed in:', manager.paths['applet'])
        print('Existing instances load next session. Add further instances through Cinnamon Applets.')
    elif args.action == 'uninstall':
        backup = manager.uninstall()
        print('Control Center removed. Its preferences were preserved.')
    else:
        if args.backup and not re.fullmatch(r'[0-9]{8}-[0-9]{6}-[0-9a-f]{8}', args.backup):
            raise ValueError('Invalid backup ID')
        selected = manager.backups / args.backup if args.backup else manager.latest()
        manager.verify(selected)
        backup = manager.snapshot('before-rollback')
        try:
            manager.restore(selected)
        except BaseException:
            manager.restore(backup)
            raise
        print('Restored backup:', selected.name)
    print('Verified safety backup:', backup)
    print('No other applets, services or global settings were changed.')


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, json.JSONDecodeError) as error:
        raise SystemExit(str(error)) from error
