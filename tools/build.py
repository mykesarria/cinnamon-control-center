#!/usr/bin/env python3
"""Compile TypeScript and standard gettext catalogs. Never changes the desktop."""
from __future__ import annotations
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from i18n import read_po, compile_mo, validate

ROOT = Path(__file__).resolve().parents[1]
UUID = 'control-center@cinnamon-dev'


def main() -> None:
    local = ROOT / 'node_modules/.bin/tsc'
    compiler = str(local) if local.exists() else shutil.which('tsc')
    if not compiler:
        raise SystemExit('TypeScript is missing. Install Node.js, then run npm ci.')
    version = subprocess.check_output([compiler, '--version'], text=True).strip()
    if version != 'Version 5.8.3':
        raise SystemExit(f'Expected TypeScript 5.8.3; found {version}. Run npm ci.')
    subprocess.run([compiler, '--project', str(ROOT / 'tsconfig.json')], cwd=ROOT, check=True)
    destination = ROOT / 'dist' / UUID
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(ROOT / 'package', destination, ignore=shutil.ignore_patterns('__pycache__', '*.pyc'))
    shutil.copyfile(ROOT / 'build/applet.js', destination / 'applet.js')
    shutil.copyfile(ROOT / 'LICENSE', destination / 'LICENSE')
    for language in ('en', 'pt_BR', 'es'):
        catalog = read_po(ROOT / 'po' / (language + '.po'))
        validate(ROOT, catalog)
        output = destination / 'locale' / language / 'LC_MESSAGES' / (UUID + '.mo')
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(compile_mo(catalog))
        source = destination / 'po' / (language + '.po')
        source.parent.mkdir(exist_ok=True)
        shutil.copyfile(ROOT / 'po' / (language + '.po'), source)
    # Language-level Portuguese fallback, with Brazilian terminology as agreed.
    shutil.copytree(destination / 'locale/pt_BR', destination / 'locale/pt')
    shutil.copyfile(ROOT / 'po/pt_BR.po', destination / 'po/pt.po')
    files = {}
    for path in sorted(destination.rglob('*')):
        if path.is_file():
            files[path.relative_to(destination).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    (ROOT / 'build/file-hashes.json').write_text(json.dumps(files, sort_keys=True, indent=2) + '\n')
    print(f'Built {destination.relative_to(ROOT)} ({len(files)} files, {len((destination / "applet.js").read_bytes())} JS bytes)')


if __name__ == '__main__':
    main()
