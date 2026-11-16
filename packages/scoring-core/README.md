# Kernsignal public scoring core

This is the authoritative implementation of deterministic survey-distribution
metrics, weighted effective sample size, input validation and evidence gating.
It contains no learned risk model, model weights, credentials or production
product decisions. Production learned assets belong in the private product repo.

Install independently with `python -m pip install ./packages/scoring-core` and
import `score_counts` from `kernsignal_core`. Build a wheel with
`python -m pip wheel --no-deps ./packages/scoring-core --wheel-dir /tmp/core-wheels`.
The package needs Python 3.11+ and NumPy. See `../../docs/SCORING_CORE.md` for the
locked vendoring workflow used by the active applications.
