# AGENTS.md

Guidance for coding agents working in this repository. See [README.md](README.md) for background and results.

## What this is

A small Python research codebase (package `kernsignal`, project `kernsignal-benchmark` 0.1.0, MIT). It measures where LLM-simulated survey answers diverge from human answers on the public Twin-2K-500 dataset, fits a small logistic-regression risk model that predicts which question cells diverge (flag: TVD >= 0.15), and scores that model, frozen, on GSS items from a third-party replication package. A separate offline scorecard compares two panel CSVs and is demonstrated on simulated panels. No data, fitted models or run outputs are committed.

## Layout

- `kernsignal/`: library package.
  - `paired_validation.py`: the Twin-2K-500 benchmark (cell construction, hash-based respondent splits, question-family GroupKFold, metrics, bootstrap). Holds `SEED` and `THRESHOLD`.
  - `cross_study.py`: GSS adapter, frozen-model transfer, calibration (ECE), family bootstrap, within-study refit. Holds `GSS_COMMIT` and the list of GSS model run files it reads.
  - `scoring.py`, `validation.py`: per-cell distribution metrics and the human-versus-synthetic scorecard (no fitted model).
  - `reference.py`: panel CSV validation and the simulated demo panel generator.
  - `cli.py`: the CLI entry (`demo-reference`, `score-panels`).
- `scripts/`: runnable modules, invoked as `python -m scripts.<name>` (`twin2k_benchmark`, `cross_study_benchmark`, `inspect_twin2k`, `make_demo_panels`). There is no `scripts/__init__.py`.
- `tests/`: pytest suite (`test_cross_study.py`, `test_paired_validation.py`, `test_scorecard.py`). All fixtures are invented and built in memory or in `tmp_path`.
- `docs/`: `RESULTS.md`, `TRANSFER_GSS.md`, `architecture.md`, `limitations.md`, and `img/readme-banner.png`.
- `NOTICE`: third-party data sources, pinned revisions and their licenses.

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

The GSS transfer run needs the Twin-2K-500 files already in `data/twin2k` (it does not download them) and the replication package fetched as described in `docs/TRANSFER_GSS.md`:

```bash
python -m scripts.cross_study_benchmark
```

Flags each entry point accepts (from its `argparse` setup):

- `scripts.twin2k_benchmark`: `--cache-dir` (default `data/twin2k`), `--output` (default `artifacts/twin2k/validation.json`), `--seed`, `--audit-fraction` (default 0.10; the code rejects values outside 0.05 to 0.30), `--revision`, `--offline`.
- `scripts.cross_study_benchmark`: `--twin2k-dir` (default `data/twin2k`), `--gss-dir` (default `data/gss-when-synthetic-users-fail`), `--output` (default `artifacts/cross-study/gss_transfer.json`).
- `scripts.inspect_twin2k`: `--cache-dir`, `--output` (default `artifacts/twin2k/inspection.json`), `--revision`, `--offline`. Downloads the same files and writes an aggregate schema summary.
- `scripts.make_demo_panels`: `--out` (default `data/demo_pair`), `--respondents` (default 3200), `--seed` (default 41).
- `kernsignal.cli demo-reference`: `--output` (default `data/demo_reference.csv`), `--respondents`, `--seed`.
- `kernsignal.cli score-panels`: `--human` and `--synthetic` (required), `--output-dir` (default `artifacts/scorecard`), `--tvd-threshold` (default 0.15).

There is no CI workflow, Makefile, linter or formatter configuration, and no build or deploy step.

## Conventions

- Python 3.11 or newer (`requires-python = ">=3.11"`); the README names 3.11 and 3.12.
- Run from the repository root: pytest sets `pythonpath = ["."]`, and `pyproject.toml` defines no console script, so use `python -m`. The scripts import `kernsignal` and each other (`scripts.inspect_twin2k`) by package name, which is why they are run as modules from the root and not as file paths.
- Runtime dependencies live in `requirements.txt` (numpy, pandas, scikit-learn, pyarrow); dev dependencies in `requirements-dev.txt`. `pyproject.toml` lists no dependencies and no build backend. `huggingface_hub` is in neither requirements file; it is imported inside functions, not at module import.
- Reports are aggregate only: counts, metrics, file SHA-256 hashes. The scripts never print or save respondent-level rows; keep it that way.
- Splits are deterministic (SHA-256 of seed, a prefix and the respondent ID), and seeds are fixed, so the same data and code give the same report.
- Unexpected input fails closed with `ValueError` (missing `TWIN_ID`, duplicate IDs, answers outside documented options, runs that do not cover the pilot sample).
- `cross_study.py` reuses private helpers from `paired_validation.py` and addresses features by position (`BASE_ALL`, `SHAPE_BASE` and so on index into the feature order of `paired_validation._cell`). A test asserts that `cross_study.cell_features` reproduces `paired_validation._cell` exactly. Change the two together and do not reorder features.
- Panel CSVs for the scorecard need the columns `respondent_id`, `question_id`, `answer`, `age_band`, `region`, `weight`; answers are integer categories 1 to 10, weights positive, at least 100 distinct respondents, and respondent IDs must not overlap between the two panels.

## Outputs (all git-ignored)

- `data/twin2k/`: Twin-2K-500 files, in the dataset's own nested paths (`LLM_simulation_results/...`).
- `artifacts/twin2k/validation.json`, `artifacts/twin2k/inspection.json`, `artifacts/cross-study/gss_transfer.json`.
- `data/demo_pair/`: `human.csv`, `human.manifest.json`, `synthetic.csv`, `manifest.json`.
- `artifacts/scorecard/`: `scorecard.json`, `scorecard.md`.

## Gotchas

- The repository ships no data. `data/` and `artifacts/` are git-ignored; do not commit their contents, and never commit or upload respondent-level CSVs.
- Third-party data keeps its own license; see `NOTICE`. The World Values Survey files inside the GSS replication package must not be used.
- The pinned Twin-2K-500 revision and GSS commit appear in several places that must stay in sync: `README.md`, `NOTICE`, `docs/RESULTS.md`, `docs/TRANSFER_GSS.md`, `scripts/twin2k_benchmark.py` (hardcoded comparison), `scripts/cross_study_benchmark.py` (`TWIN_REVISION`) and `kernsignal/cross_study.py` (`GSS_COMMIT`).
- `twin2k_benchmark` without `--revision` resolves the dataset's current head on Hugging Face instead of the pin. Only the pinned revision gets `source_kind` set to `published_human_and_llm_outputs` in the report; any other revision, and every `--offline` run, stays `unverified_paired_inputs`.
- `--offline` does not reuse the download cache. It expects the five files flat in `--cache-dir` under their base names (`responses_llm_imputed_formatted.csv`, `responses_wave4_formatted.csv`, `responses_wave1_3_formatted.csv`, `wave4_formatted_to_catalog_mapping.json`, `question_catalog.json`), while a normal run stores them in nested paths.
- `scripts/inspect_twin2k.py` imports `huggingface_hub` at the top of `main()` even with `--offline`, so it needs that package installed in both modes. `twin2k_benchmark --offline` does not.
- `twin2k_benchmark` exits non-zero when the evaluation status is not `evaluated` (for example fewer than 10 eligible question families).
- The GSS run reads the fetched package's `.git/shallow` file to record which commit is on disk; a full clone leaves that field empty in the report.
- The numbers in `README.md`, `docs/RESULTS.md` and `docs/TRANSFER_GSS.md` are written into those files by hand; no script updates them, and the JSON reports the scripts write are git-ignored. After a change to features, eligibility rules, `SEED` or `THRESHOLD`, rerun the benchmarks and update the docs.
- The demo panels are simulated; do not present demo output as evidence about a real system.
- `.gitignore` lists MLflow paths (`mlruns/`, `mlartifacts/`, `mlflow.db`), but nothing in the code uses MLflow.

## Newer work on another branch

This file describes `main`. The branch `founder-csv-quickstart` is one commit ahead of `main` and not merged ("Add study CSV guide and canonical public scoring core", 2026-11-16). It adds `docs/SCORE_YOUR_STUDY.md`, `docs/SCORING_CORE.md`, a `packages/scoring-core` package, `kernsignal/_vendor/`, `scripts/sync_scoring_core.py` and `tests/test_scoring_core_contract.py`, rewrites `kernsignal/scoring.py` and edits `README.md`. Check with the owner before building on either branch's version of `scoring.py`.

## Ask the owner first

- Changing `THRESHOLD`, `SEED`, cell eligibility rules, the audit fraction default or the pinned data revisions. The docs state that the threshold and the GSS analysis plan were fixed before outcomes were computed.
- Editing published numbers or claims in `README.md` and `docs/`, including the limitations.
- Anything that pushes to this public repository.
- Running the downloads: `twin2k_benchmark` and `inspect_twin2k` contact Hugging Face, and the GSS step fetches a third-party GitHub repository. Tests and the demo need neither.

## Public by design (Ingmar, 2026-12-17)
This repo is public on purpose: code only, no data, linked from kernsignal.ai/benchmark. Never add data or private code here; all data lives in the private repo `kernsignal-data` (rule and details: its README). `python scripts/check_no_data.py` fails if a data file is tracked.
