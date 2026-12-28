#!/usr/bin/env python3
"""Assemble the folder a Cinnamon Spices pull request needs, in dist/spices. Sends nothing.

The page files come from spices/: info.json, screenshot.png and, optionally, README.md.
"""
from __future__ import annotations
import argparse
from pathlib import Path
import shutil
import subprocess
import sys
from build import ROOT, UUID

REQUIRED = ('info.json', 'screenshot.png')
OPTIONAL = ('README.md',)


def assemble(package: Path, sources: Path, output: Path) -> list[str]:
    """Rebuild output/UUID and return the required page files that are missing."""
    destination = output / UUID
    if destination.exists():
        shutil.rmtree(destination)
    shutil.copytree(package, destination / 'files' / UUID)
    for name in (*REQUIRED, *OPTIONAL):
        if (sources / name).is_file():
            shutil.copyfile(sources / name, destination / name)
    return [name for name in REQUIRED if not (destination / name).is_file()]


def main(arguments: list[str] | None = None, package: Path = ROOT / 'dist' / UUID,
         sources: Path = ROOT / 'spices', output: Path = ROOT / 'dist/spices') -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--validator', type=Path, metavar='FILE',
                        help='validate-spice from linuxmint/cinnamon-spices-applets, run on the result')
    options = parser.parse_args(arguments)
    if not (package / 'metadata.json').is_file():
        raise SystemExit('The package is missing. Run npm run build first.')
    missing = assemble(package, sources, output)
    print('Assembled', output / UUID, flush=True)
    if missing:
        print(f'Not ready to publish. Add to {sources}: {", ".join(missing)}', file=sys.stderr)
        return 1
    if not options.validator:
        return 0
    return subprocess.run([sys.executable, str(options.validator.resolve()), UUID], cwd=output).returncode


if __name__ == '__main__':
    raise SystemExit(main())
