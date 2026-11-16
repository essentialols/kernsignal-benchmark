"""Compatibility API for the generated public scoring core.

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
