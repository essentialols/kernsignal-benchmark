#!/usr/bin/env python3
"""Fail when a tracked file in this public repo is data. Public by design: code only, no data, no private code.
All data lives in the private repo kernsignal-data."""
import subprocess
import sys

DATA = (".csv", ".tsv", ".parquet", ".dta", ".sav", ".xlsx", ".xls", ".zip", ".sqlite", ".db", ".npz", ".jsonl", ".pkl")
files = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout.split()
bad = [f for f in files if f.lower().endswith(DATA) or f.startswith("data/")]
print("\n".join(bad) or "ok: no data files tracked")
sys.exit(1 if bad else 0)
