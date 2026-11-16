# Public scoring core ownership

The benchmark repository's `packages/scoring-core/kernsignal_core/scoring.py`
is the single authoritative implementation of the public baseline scoring
primitives. Edit it there, then generate consumers. Never hand-edit
`kernsignal/_vendor/scoring_core.py` or `kernsignal/scoring.py` in either active
repository. The compatibility adapter retains existing imports and the
`kernsignal.scoring.CellScore` / `InvalidCell` pickle paths. The independently
installed package uses the `kernsignal_core` namespace.

The scope is descriptive metrics, validation, weighted counts and evidence
thresholds. Learned models, calibration and private production algorithms remain
private and are not copied by this workflow.

## Deterministic sync and verification

From a benchmark checkout, using the actual private product checkout path:

```sh
python scripts/sync_scoring_core.py --target . --target /path/to/kernsignal-mvp
python scripts/sync_scoring_core.py --check --target . --target /path/to/kernsignal-mvp
```

Both generated trees include the exact upstream source hashes, package version,
repository identity, generated-file hashes and MIT license. Review source changes
and generated diffs together. Commit the benchmark source and its generated copy;
commit the matching product copy and lock in the private product repository.
The hashes identify exact content even before a benchmark commit is pushed.
This is checked vendoring, with no runtime network download or mutable Git
requirement. It is an interim distribution mechanism until an immutable package
release is justified.

A product checkout verifies its locked files without another checkout or network:

```sh
python scripts/sync_scoring_core.py --check
```

To also prove that the lock matches the current authoritative benchmark checkout:

```sh
python scripts/sync_scoring_core.py --source /path/to/kernsignal-benchmark --check
```

A local-only check detects consumer drift against its lock; comparing against
`--source` also detects an outdated lock. Neither operation changes files. Sync
requires an authoritative source checkout and has no inferred sibling paths.
`tests/test_scoring_core_contract.py` runs the applicable check in both repos and
covers public baseline results, pickle round trips and deliberate drift.

## Installation and containers

A clean checkout can run existing scripts/tests without installing a new package:
the `kernsignal` tree contains the generated dependency. Existing requirements
already install NumPy. The product Dockerfile copies `kernsignal`, so the exact
locked core and license enter the image with no Docker build changes or extra
network dependency. The product setuptools configuration includes
`kernsignal._vendor` and its lock/license for wheel installs.

The standalone package can be installed or built independently as documented in
`packages/scoring-core/README.md` in benchmark. Do not install it alongside the
vendored copy as an alternate application source: application imports deliberately
use the compatibility adapter and the locked generated implementation.
