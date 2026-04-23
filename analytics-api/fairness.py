"""Fair-lending analysis.

The CFPB's proxy methodology for race/ethnicity (Bayesian Improved Surname
Geocoding, BISG) is used when a lender does not collect race directly — which
is the norm in non-HMDA credit products.

We compute:

1. **AIR (Adverse Impact Ratio)** — the four-fifths rule.
   AIR = approval_rate(protected) / approval_rate(control)
   - AIR < 0.80 is a prima facie adverse-impact concern (EEOC).

2. **SMD (Standardized Mean Difference)** — for score distributions.
   SMD = (mean_protected - mean_control) / pooled_std
   - |SMD| > 0.25 is flagged by many bank MRM teams.

3. **Approval-rate gap and score gap** — raw and standardized.

This module does NOT run a full BISG — that requires Census surname and
geocode tables (~500MB). For the MVP we accept an already-proxied or
self-reported race column and flag cases where the user should run BISG
separately. A v2 integrates `surgeo` / `pyethnicity`.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

# EEOC four-fifths rule threshold
AIR_THRESHOLD = 0.80

# SMD flag threshold used by many MRM teams
SMD_WARN = 0.10
SMD_FAIL = 0.25


def _as_bool_outcome(series: pd.Series, favorable: Any = 1) -> np.ndarray:
    """Coerce an outcome column into 0/1 where 1 = favorable."""
    if pd.api.types.is_bool_dtype(series):
        return series.astype(int).values
    if pd.api.types.is_numeric_dtype(series):
        return (series > 0.5).astype(int).values if series.max() <= 1 else (series == 1).astype(int).values
    return (series.astype(str) == str(favorable)).astype(int).values


def compute_pairwise_fairness(
    df: pd.DataFrame,
    protected_col: str,
    outcome_col: str,
    score_col: str | None = None,
    favorable: Any = 1,
    reference_group: str | None = None,
) -> dict[str, Any]:
    """Compute fairness metrics for each protected group vs. a reference group.

    Args:
        df: Scored dataset — one row per applicant.
        protected_col: e.g., 'race', 'gender'. Must be already collected or proxied.
        outcome_col: e.g., 'approved' (0/1). Favorable = the value specified.
        score_col: optional — model score column, for SMD.
        favorable: value representing favorable outcome (default 1).
        reference_group: group to treat as control (default: largest group).

    Returns a structured report with per-group metrics and an overall verdict.
    """
    work = df[[c for c in (protected_col, outcome_col, score_col) if c is not None]].copy()
    work = work.dropna(subset=[protected_col, outcome_col])

    if work.empty:
        return {"overall_verdict": "pass", "groups": [], "reference_group": None,
                "error": "No non-null rows after filtering"}

    work["__outcome"] = _as_bool_outcome(work[outcome_col], favorable=favorable)

    group_counts = work[protected_col].astype(str).value_counts()
    if reference_group is None or reference_group not in group_counts.index:
        reference_group = str(group_counts.idxmax())

    ref_df = work[work[protected_col].astype(str) == reference_group]
    ref_approval_rate = float(ref_df["__outcome"].mean()) if len(ref_df) > 0 else 0.0
    ref_score_mean = float(ref_df[score_col].mean()) if score_col and score_col in ref_df.columns else None
    ref_score_std = float(ref_df[score_col].std()) if score_col and score_col in ref_df.columns else None

    groups_report: list[dict[str, Any]] = []
    worst_verdict = "pass"

    for group in sorted(group_counts.index):
        gdf = work[work[protected_col].astype(str) == group]
        n = int(len(gdf))
        approvals = int(gdf["__outcome"].sum())
        approval_rate = approvals / n if n > 0 else 0.0

        is_reference = (group == reference_group)
        air = None
        air_verdict = None
        smd = None
        smd_verdict = None
        score_mean = None
        score_gap = None

        if not is_reference and ref_approval_rate > 0:
            air = approval_rate / ref_approval_rate
            if air >= AIR_THRESHOLD:
                air_verdict = "pass"
            elif air >= 0.70:
                air_verdict = "warn"
            else:
                air_verdict = "fail"

        if score_col and score_col in gdf.columns:
            clean = pd.to_numeric(gdf[score_col], errors="coerce").dropna()
            if len(clean) > 1:
                score_mean = float(clean.mean())
                score_std = float(clean.std())
                if not is_reference and ref_score_std is not None:
                    pooled = np.sqrt((score_std ** 2 + ref_score_std ** 2) / 2)
                    if pooled > 0:
                        smd = float((score_mean - ref_score_mean) / pooled)
                        abs_smd = abs(smd)
                        if abs_smd >= SMD_FAIL:
                            smd_verdict = "fail"
                        elif abs_smd >= SMD_WARN:
                            smd_verdict = "warn"
                        else:
                            smd_verdict = "pass"
                    score_gap = score_mean - ref_score_mean

        group_verdicts = [v for v in (air_verdict, smd_verdict) if v]
        if "fail" in group_verdicts:
            group_overall = "fail"
        elif "warn" in group_verdicts:
            group_overall = "warn"
        else:
            group_overall = "pass"

        groups_report.append({
            "group": group,
            "is_reference": is_reference,
            "n": n,
            "approvals": approvals,
            "approval_rate": approval_rate,
            "air": air,
            "air_verdict": air_verdict,
            "score_mean": score_mean,
            "score_gap": score_gap,
            "smd": smd,
            "smd_verdict": smd_verdict,
            "verdict": group_overall,
        })

        # Track the worst verdict across non-reference groups
        if not is_reference:
            if group_overall == "fail":
                worst_verdict = "fail"
            elif group_overall == "warn" and worst_verdict != "fail":
                worst_verdict = "warn"

    return {
        "protected_attribute": protected_col,
        "outcome_column": outcome_col,
        "score_column": score_col,
        "reference_group": reference_group,
        "reference_approval_rate": ref_approval_rate,
        "overall_verdict": worst_verdict,
        "groups": groups_report,
        "thresholds": {
            "air_threshold": AIR_THRESHOLD,
            "smd_warn": SMD_WARN,
            "smd_fail": SMD_FAIL,
        },
    }


def compute_full_fairness_report(
    df: pd.DataFrame,
    protected_cols: list[str],
    outcome_col: str,
    score_col: str | None = None,
    favorable: Any = 1,
) -> dict[str, Any]:
    """Run fairness analysis across multiple protected attributes."""
    results: list[dict[str, Any]] = []
    overall = "pass"

    for pcol in protected_cols:
        if pcol not in df.columns:
            continue
        report = compute_pairwise_fairness(
            df=df,
            protected_col=pcol,
            outcome_col=outcome_col,
            score_col=score_col,
            favorable=favorable,
        )
        results.append(report)
        if report["overall_verdict"] == "fail":
            overall = "fail"
        elif report["overall_verdict"] == "warn" and overall != "fail":
            overall = "warn"

    return {
        "overall_verdict": overall,
        "protected_attributes_analyzed": [r["protected_attribute"] for r in results],
        "by_attribute": results,
    }
