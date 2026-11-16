"""Public API/pickle compatibility and deterministic generated-copy checks."""
from dataclasses import asdict
import json
from pathlib import Path
import pickle
import shutil
import subprocess
import sys

import numpy as np
import pytest

from kernsignal.scoring import CellScore, InvalidCell, score_counts

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize('audit,synthetic,expected_tvd,choice,status', [
    ([50, 50, 0], [0, 50, 50], .5, (1, 2), 'scored'),
    ([100, 0], [0, 100], 1., (1, 2), 'scored'),
    ([20, 20], [20, 20], 0., (1, 1), 'scored'),
    ([1, 2], [2, 1], 1/3, (2, 1), 'insufficient_evidence'),
])
def test_baseline_contract(audit, synthetic, expected_tvd, choice, status):
    score = score_counts(audit, synthetic)
    assert score.tvd == pytest.approx(expected_tvd)
    assert (score.audit_choice, score.synthetic_choice) == choice
    assert score.status == status
    assert np.isfinite(score.features()).all()
    restored = pickle.loads(pickle.dumps(score))
    assert asdict(restored) == asdict(score)
    assert type(restored) is CellScore
    assert CellScore.__module__ == 'kernsignal.scoring'
    assert InvalidCell.__module__ == 'kernsignal.scoring'
    assert b'kernsignal.scoring' in pickle.dumps(score)
    assert pickle.loads(pickle.dumps(score_counts)) is score_counts
    error = pickle.loads(pickle.dumps(InvalidCell('legacy error')))
    assert type(error) is InvalidCell
    assert str(error) == 'legacy error'


def test_locked_core_matches_source_or_manifest():
    subprocess.run([sys.executable, str(ROOT / 'scripts/sync_scoring_core.py'), '--check'],
                   check=True, cwd=ROOT)


def test_local_check_detects_modified_consumer(tmp_path):
    for name in ('kernsignal/_vendor', 'scripts'):
        (tmp_path / name).mkdir(parents=True)
    manifest = json.loads((ROOT / 'kernsignal/_vendor/scoring_core.lock.json').read_text())
    for name in [*manifest['generated_sha256'], 'kernsignal/_vendor/scoring_core.lock.json']:
        shutil.copyfile(ROOT / name, tmp_path / name)
    target = tmp_path / 'kernsignal/_vendor/scoring_core.py'
    target.write_bytes(target.read_bytes() + b'\n# accidental local edit\n')
    result = subprocess.run([sys.executable, str(tmp_path / 'scripts/sync_scoring_core.py'), '--check'],
                            text=True, capture_output=True)
    assert result.returncode == 1
    assert 'DRIFT:' in result.stderr
    assert 'scoring_core.py' in result.stderr
