# Score your own human and synthetic survey responses

Use this when both panels answered the same questions with the same answer
coding. The offline `score-panels` command compares observed distributions;
it does not call an LLM, upload responses, require a key, or fit the benchmark
risk model. If you have synthetic answers only, this command cannot compare
them with humans. Discuss the study and the available reference data with
[Kernsignal](mailto:hello@kernsignal.ai?subject=My%20study%20CSV%20comparison).

## 1. Install and try the complete example

From a checkout of this repository, use Python 3.11 or 3.12:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m scripts.make_demo_panels --out data/demo_pair
python -m kernsignal.cli score-panels \
  --human data/demo_pair/human.csv \
  --synthetic data/demo_pair/synthetic.csv \
  --output-dir artifacts/demo-scorecard
```

Both example panels are simulated; deliberately injected distortions exercise
the report. They are not a performance result for any real provider. The
generator writes provenance manifests alongside the CSVs. Read
`artifacts/demo-scorecard/scorecard.md`; use `scorecard.json` to inspect every
question × subgroup cell. Reusing an output directory overwrites its report,
so choose a separate directory for each study or run.

## 2. Prepare your files

Use a UTF-8 CSV with these exact column names in **both** files:

| Column | Meaning and rule |
|---|---|
| `respondent_id` | Nonempty pseudonymous ID. Reuse within a panel across questions; IDs must not overlap between panels. Prefix human IDs with `H-` and synthetic IDs with `S-` if needed. |
| `question_id` | Nonempty stable question ID, with identical meaning in both files. At most 100 distinct questions per file. |
| `answer` | Integer answer code from 1 through 10. Use the same mapping in both panels. |
| `age_band` | Nonempty age-group label with consistent definitions in both panels. |
| `region` | Nonempty region label with consistent definitions in both panels. |
| `weight` | Positive finite numeric weight; use `1` for unweighted data. |

These are **format examples**, not runnable panels on their own:

```csv
respondent_id,question_id,answer,age_band,region,weight
H-001,Q1,3,30-44,West,1
H-001,Q2,2,30-44,West,1
H-002,Q1,4,45-64,West,1
```

```csv
respondent_id,question_id,answer,age_band,region,weight
S-001,Q1,3,30-44,West,1
S-001,Q2,1,30-44,West,1
S-002,Q1,4,45-64,West,1
```

Each file must contain at least **100 distinct respondent IDs**. Each
respondent/question pair may occur only once. Do not duplicate records to meet
the minimum. Missing answers should be omitted as rows, never replaced with
zero. Retain a codebook outside the report so the numbered options remain
interpretable. Strip names, emails and other direct identifiers before sharing
data with anyone; they are not needed by the scorer.

The CLI compares `age_band` and `region` separately, plus the overall panel;
it does not automatically form intersections or inspect arbitrary subgroup
columns. If one dimension is genuinely unavailable, a common documented label
such as `not-collected` allows overall comparison but supplies no demographic
evidence. Do not infer or fabricate demographic values.

Questions are matched by ID, not wording. Only shared IDs are evaluated;
unmatched questions are excluded. Questions whose largest observed answer code
is 1 are skipped. The implementation infers the category count from the largest
observed code (up to 10), so verify the complete response codebook yourself.
It cannot detect a reversed scale or a reused ID with different wording.
Multi-select, free text and continuous responses require an appropriate
preparation and analysis plan; do not force them into ordinal categories.

## 3. Run your study

```bash
python -m kernsignal.cli score-panels \
  --human /path/to/human.csv \
  --synthetic /path/to/synthetic.csv \
  --output-dir artifacts/my-study \
  --tvd-threshold 0.15
```

The optional TVD threshold must be greater than zero and at most one. The
default `0.15` is a review trigger; choose a threshold before looking at results
based on the decision and tolerable error. It is not a significance level.

The default effective-sample minimum is 30 per panel in each cell. Kish
effective sample size can be smaller than the raw count when weights vary.
This minimum is configured in the Python `score_panels` API, not exposed as
a CLI flag. It is an analysis guardrail, not a general sample-size guarantee.

## 4. Read the result

| Output or flag | What to do with it |
|---|---|
| `scorecard.md` | Read the summary and up to 12 subgroup cells with the largest TVD. Overall-only differences may require opening the JSON. |
| `scorecard.json` | Inspect all cells, input SHA-256 hashes, thresholds, sample sizes, statuses and flags. |
| `distribution_divergence` | TVD meets the chosen trigger. Investigate which answer shares differ and whether they matter for your decision. |
| `observed_decision_disagreement` | The most frequent coded answer differs. Check ties and the real business decision before interpreting this as a change in action. |
| `reference_decision_near_tie` | The human reference's top two answer shares are less than five percentage points apart. Avoid a strong winner claim. |
| `aggregate_masks_subgroup_failure` | The overall cell passes the TVD trigger while this subgroup crosses it. Review that audience separately. |
| `insufficient_evidence` / `underpowered` | At least one panel lacks the required effective sample size. This cell is not a pass. |
| `missing_panel_cell` | A subgroup is present in only one panel. Check coding and coverage before comparison. |

TVD ranges from 0 (identical observed answer distributions) to 1 (no overlap).
The report's mean gap is synthetic minus human, with ordered answer codes
mapped to evenly spaced positions from 0 to 1; that mean is meaningful
only where the scale has an appropriate numeric interpretation. A modal answer
is a descriptive statistic, not a causal estimate or a probability that a
business decision will change. Compare uncertainty and survey design separately
when making consequential decisions.

## 5. Fix common input errors

| Message or outcome | Check |
|---|---|
| `Missing required columns` | Exact headers, delimiters and export format; long form is required. |
| `Need at least 100 distinct human respondents` | Both inputs use the same validator; the message can also refer to the synthetic file. |
| `Respondent IDs overlap across panels` | Use disjoint ID namespaces; the scorer compares distributions, not paired individual twins. |
| `Duplicate respondent × question rows` | Resolve repeated answers according to the study design before scoring. |
| `Answers must be integer categories 1..10` | Recode with a shared codebook; omit missing responses rather than coding them as 0. |
| `Weights must be positive and finite` | Remove export placeholders and check weighting logic; do not silently replace invalid weights. |
| `Human and synthetic panels have no shared questions` | Align IDs and confirm the questions actually match. |
| `No overlapping comparable cells` | Shared questions may all have maximum observed code 1; inspect data and coding. |
| Many missing or underpowered cells | Check subgroup coverage and effective sample sizes. Collect more relevant data or narrow the claim. |

## Bring the result to a readout

Record the decision at stake, the top three consequential gaps, and which
human responses would change the next action. Share a description of the study
first with [the founder](mailto:hello@kernsignal.ai?subject=CSV%20scorecard%20readout);
agree scope and a transfer method before sending confidential data.

For the trained risk-ranking experiment and its transfer evidence, see
[RESULTS](RESULTS.md), [TRANSFER_GSS](TRANSFER_GSS.md) and
[limitations](limitations.md). Those benchmark numbers do not automatically
describe your study.
