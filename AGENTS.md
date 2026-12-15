# AGENTS.md

Guidance for coding agents working in this repository. See [README.md](README.md) for background and results.

## Layout

- `kernsignal/`: library package; `kernsignal/cli.py` is the CLI entry (`demo-reference`, `score-panels`).
- `scripts/`: runnable modules, invoked as `python -m scripts.<name>`.
- `tests/`: pytest suite (`test_cross_study.py`, `test_paired_validation.py`, `test_scorecard.py`).
- `docs/`: `RESULTS.md`, `TRANSFER_GSS.md`, `architecture.md`, `limitations.md`.

## Commands

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt        # requirements.txt plus pytest
pytest                                     # offline; configured in pyproject.toml
python -m scripts.make_demo_panels --out data/demo_pair
python -m kernsignal.cli score-panels --human data/demo_pair/human.csv \
  --synthetic data/demo_pair/synthetic.csv --output-dir artifacts/scorecard
```

The full benchmark needs network access and an extra package (see the README Quickstart):

```bash
pip install 'huggingface_hub[hf_xet]>=0.30,<2'
python -m scripts.twin2k_benchmark --revision f883165a3026fde855dfd448e0cd16443ab257b6
```

## Conventions

- Python 3.11 or newer (`requires-python = ">=3.11"`); the README names 3.11 and 3.12.
- Run from the repository root: pytest sets `pythonpath = ["."]`, and `pyproject.toml` defines no console script, so use `python -m`.
- Runtime dependencies live in `requirements.txt` (numpy, pandas, scikit-learn, pyarrow); dev dependencies in `requirements-dev.txt`.

## Gotchas

- The repository ships no data. `data/` and `artifacts/` are git-ignored; do not commit their contents.
- Third-party data keeps its own license; see `NOTICE`. Keep the pinned dataset revision and GSS commit in the README in sync with any change.
- The demo panels are simulated; do not present demo output as evidence about a real system.
- The GSS transfer run needs the replication package fetched as described in `docs/TRANSFER_GSS.md`.
