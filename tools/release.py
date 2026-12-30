#!/usr/bin/env python3
"""Make the archive of a GitHub release, in dist/release. Sends nothing.

It has the built applet, its translations and the installer, so it needs neither Node.js nor npm.
"""
from __future__ import annotations
import hashlib
import json
from pathlib import Path
import zipfile
from build import ROOT, UUID
from manage import LANGUAGES

INSTALLER = ('LICENSE', 'install.sh', 'uninstall.sh', 'rollback.sh', 'diagnose.sh', 'tools/manage.py')


def archive(root: Path = ROOT) -> Path:
    package = root / 'dist' / UUID
    catalogs = [root / 'dist/locale' / language / 'LC_MESSAGES' / (UUID + '.mo') for language in LANGUAGES]
    if not all(path.is_file() for path in (package / 'metadata.json', package / 'applet.js', *catalogs)):
        raise SystemExit('The package is incomplete. Run npm run build first.')
    version = json.loads((package / 'metadata.json').read_text())['version']
    applet = [path for path in package.rglob('*') if path.is_file() and '__pycache__' not in path.parts]
    output = root / 'dist/release' / f'{UUID}-{version}.zip'
    output.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(output, 'w') as file:
        for path in sorted([*applet, *catalogs, *(root / name for name in INSTALLER)]):
            # A fixed date and fixed permissions: the same files always give the same archive.
            entry = zipfile.ZipInfo(f'control-center-{version}/{path.relative_to(root).as_posix()}')
            entry.external_attr = (0o100755 if path.stat().st_mode & 0o100 else 0o100644) << 16
            entry.compress_type = zipfile.ZIP_DEFLATED
            file.writestr(entry, path.read_bytes())
    return output


if __name__ == '__main__':
    result = archive()
    print(result.relative_to(ROOT), hashlib.sha256(result.read_bytes()).hexdigest())
