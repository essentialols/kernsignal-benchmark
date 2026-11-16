#!/usr/bin/env python3
"""Generate/check locked public scoring copies. Only benchmark owns source edits."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import sys
import tomllib

PACKAGE = Path('packages/scoring-core')
VENDOR = Path('kernsignal/_vendor')
SOURCE_FILES = ('kernsignal_core/scoring.py', 'kernsignal_core/__init__.py', 'pyproject.toml', 'LICENSE')
SHIM = '''"""Compatibility API for the generated public scoring core.

Implementation is owned by benchmark packages/scoring-core. Do not edit the
vendored copy; see docs/SCORING_CORE.md for deterministic sync/check commands.
"""
from ._vendor import scoring_core as _core
from ._vendor.scoring_core import (
    CellScore, FEATURES, InvalidCell, MIN_EFFECTIVE_N, score_counts, weighted_counts,
)

# Preserve the historical pickle import paths for callers and persisted scores.
for _object in (CellScore, InvalidCell, score_counts, weighted_counts):
    _object.__module__ = __name__

__all__ = ["CellScore", "FEATURES", "InvalidCell", "MIN_EFFECTIVE_N", "score_counts", "weighted_counts"]


def __getattr__(name):
    # Retain explicit legacy imports of helper symbols without duplicating logic.
    return getattr(_core, name)
'''
VENDOR_INIT = b'"""Generated public dependencies; do not edit manually."""\n'
HEADER = b'# Generated from benchmark packages/scoring-core; DO NOT EDIT.\n'


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def expected(source: Path) -> dict[Path, bytes]:
    package = source / PACKAGE
    source_hashes = {name: digest((package / name).read_bytes()) for name in SOURCE_FILES}
    outputs = {
        VENDOR / 'scoring_core.py': HEADER + (package / SOURCE_FILES[0]).read_bytes(),
        VENDOR / '__init__.py': VENDOR_INIT,
        Path('kernsignal/scoring.py'): SHIM.encode(),
        Path('scripts/sync_scoring_core.py'): (source / 'scripts/sync_scoring_core.py').read_bytes(),
        VENDOR / 'SCORING_CORE_LICENSE': (package / 'LICENSE').read_bytes(),
    }
    manifest = {
        'schema': 1,
        'authoritative_repository': 'https://github.com/essentialols/kernsignal-benchmark',
        'authoritative_path': PACKAGE.as_posix(),
        'package': 'kernsignal-scoring-core',
        'version': tomllib.loads((package / 'pyproject.toml').read_text())['project']['version'],
        'source_sha256': source_hashes,
        'generated_sha256': {str(path): digest(data) for path, data in outputs.items()},
    }
    outputs[VENDOR / 'scoring_core.lock.json'] = (json.dumps(manifest, indent=2, sort_keys=True) + '\n').encode()
    return outputs


def check_locked(target: Path) -> bool:
    manifest = json.loads((target / VENDOR / 'scoring_core.lock.json').read_text())
    drift = [name for name, checksum in manifest['generated_sha256'].items()
             if not (target / name).is_file() or digest((target / name).read_bytes()) != checksum]
    for name in drift:
        print(f'DRIFT: {target / name}', file=sys.stderr)
    return not drift


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='authoritative benchmark checkout')
    parser.add_argument('--target', type=Path, action='append', help='consumer checkout; repeatable')
    parser.add_argument('--check', action='store_true', help='read-only drift check')
    args = parser.parse_args()
    own_root = Path(__file__).resolve().parents[1]
    source = args.source.resolve() if args.source else (own_root if (own_root / PACKAGE).is_dir() else None)
    targets = [p.resolve() for p in args.target] if args.target else [own_root]
    if source is None:
        if not args.check:
            parser.error('sync requires --source pointing at the authoritative benchmark checkout')
        ok = all([check_locked(target) for target in targets])
    else:
        outputs = expected(source)
        ok = True
        for target in targets:
            if not (target / 'kernsignal').is_dir():
                parser.error(f'not a consumer checkout: {target}')
            for relative, data in outputs.items():
                path = target / relative
                if args.check:
                    if not path.is_file() or path.read_bytes() != data:
                        print(f'DRIFT: {path}', file=sys.stderr)
                        ok = False
                else:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(data)
    if ok:
        print('Scoring core: verified' if args.check else 'Scoring core: synchronized')
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(main())
