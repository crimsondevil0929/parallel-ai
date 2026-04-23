"""Drift analysis: Population Stability Index (PSI) and Kolmogorov–Smirnov (KS).

PSI is the industry-standard measure of distribution shift between two datasets
(typically a model's training baseline vs. recent scoring data). It's what every
bank model risk team computes quarterly.

Conventions (Siddiqi, Credit Risk Scorecards):
  PSI < 0.10     : no meaningful shift
  0.10 ≤ PSI < 0.25 : moderate shift — investigate
  PSI ≥ 0.25     : significant shift — model may require retraining

KS is a nonparametric two-sample test: the max vertical distance between two
empirical CDFs. Used both for drift and for model discrimination (KS of
prediction scores between good/bad populations).
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

# ---------------------------------------------------------------------------
# PSI
# ---------------------------------------------------------------------------

def _build_bins(series: pd.Series, n_bins: int) -> np.ndarray:
    """Build bin edges from the baseline series using quantiles.

    We use quantile bins rather than fixed-width so bins are balanced on the
    baseline. Small epsilon added to last edge to ensure max value is included.
    """
    clean = series.dropna().astype(float)
    if len(clean) == 0:
        return np.array([0.0, 1.0])

    quantiles = np.linspace(0, 1, n_bins + 1)
    edges = np.unique(np.quantile(clean, quantiles))

    if len(edges) < 2:
        # Degenerate constant feature
        v = float(clean.iloc[0])
        edges = np.array([v - 1e-9, v + 1e-9])

    edges[-1] = edges[-1] + 1e-9
    return edges


def _bin_proportions(series: pd.Series, edges: np.ndarray) -> np.ndarray:
    clean = series.dropna().astype(float)
    if len(clean) == 0:
        return np.zeros(len(edges) - 1)
    counts, _ = np.histogram(clean, bins=edges)
    props = counts / counts.sum() if counts.sum() > 0 else counts.astype(float)
    # Laplace smoothing so PSI is always finite
    eps = 1e-6
    return np.clip(props, eps, 1.0)


def psi_numeric(
    baseline: pd.Series,
    current: pd.Series,
    n_bins: int = 10,
) -> dict[str, Any]:
    """Population Stability Index for a numeric feature."""
    edges = _build_bins(baseline, n_bins)
    p_base = _bin_proportions(baseline, edges)
    p_curr = _bin_proportions(current, edges)
    psi = float(np.sum((p_curr - p_base) * np.log(p_curr / p_base)))

    bins_detail = [
        {
            "range": [float(edges[i]), float(edges[i + 1])],
            "baseline_pct": float(p_base[i]),
            "current_pct": float(p_curr[i]),
            "contribution": float((p_curr[i] - p_base[i]) * np.log(p_curr[i] / p_base[i])),
        }
        for i in range(len(edges) - 1)
    ]

    return {
        "psi": psi,
        "verdict": _psi_verdict(psi),
        "n_bins": len(edges) - 1,
        "bins": bins_detail,
    }


def psi_categorical(
    baseline: pd.Series,
    current: pd.Series,
) -> dict[str, Any]:
    """PSI for categorical features based on category frequencies."""
    base_counts = baseline.fillna("__missing__").astype(str).value_counts(normalize=True)
    curr_counts = current.fillna("__missing__").astype(str).value_counts(normalize=True)

    categories = sorted(set(base_counts.index) | set(curr_counts.index))
    eps = 1e-6
    p_base = np.array([max(base_counts.get(c, 0.0), eps) for c in categories])
    p_curr = np.array([max(curr_counts.get(c, 0.0), eps) for c in categories])

    psi = float(np.sum((p_curr - p_base) * np.log(p_curr / p_base)))

    bins_detail = [
        {
            "range": [cat, cat],
            "baseline_pct": float(p_base[i]),
            "current_pct": float(p_curr[i]),
            "contribution": float((p_curr[i] - p_base[i]) * np.log(p_curr[i] / p_base[i])),
        }
        for i, cat in enumerate(categories)
    ]

    return {
        "psi": psi,
        "verdict": _psi_verdict(psi),
        "n_bins": len(categories),
        "bins": bins_detail,
    }


def _psi_verdict(psi: float) -> str:
    if psi < 0.10:
        return "pass"
    if psi < 0.25:
        return "warn"
    return "fail"


# ---------------------------------------------------------------------------
# KS
# ---------------------------------------------------------------------------

def ks_statistic(
    baseline: pd.Series,
    current: pd.Series,
) -> dict[str, Any]:
    """Two-sample Kolmogorov–Smirnov test.

    H0: the two samples come from the same distribution.
    A small p-value indicates drift.
    """
    base = pd.to_numeric(baseline, errors="coerce").dropna().values
    curr = pd.to_numeric(current, errors="coerce").dropna().values

    if len(base) < 2 or len(curr) < 2:
        return {"ks": 0.0, "p_value": 1.0, "verdict": "pass"}

    result = stats.ks_2samp(base, curr)
    ks = float(result.statistic)
    p = float(result.pvalue)

    if p < 0.01 and ks > 0.10:
        verdict = "fail"
    elif p < 0.05:
        verdict = "warn"
    else:
        verdict = "pass"

    return {"ks": ks, "p_value": p, "verdict": verdict}


# ---------------------------------------------------------------------------
# Public orchestrator
# ---------------------------------------------------------------------------

def compute_drift_report(
    baseline_df: pd.DataFrame,
    current_df: pd.DataFrame,
    feature_names: list[str] | None = None,
    n_bins: int = 10,
) -> dict[str, Any]:
    """Compute per-feature drift and aggregate verdict.

    Returns a structured report that the frontend renders directly.
    """
    if feature_names is None:
        feature_names = [
            c for c in baseline_df.columns
            if c in current_df.columns and c != "prediction" and c != "score"
        ]

    per_feature: list[dict[str, Any]] = []
    worst_psi = 0.0
    fail_count = 0
    warn_count = 0

    for feat in feature_names:
        if feat not in baseline_df.columns or feat not in current_df.columns:
            continue
        b = baseline_df[feat]
        c = current_df[feat]

        is_numeric = pd.api.types.is_numeric_dtype(b) and pd.api.types.is_numeric_dtype(c)

        if is_numeric:
            psi_res = psi_numeric(b, c, n_bins=n_bins)
            ks_res = ks_statistic(b, c)
        else:
            psi_res = psi_categorical(b, c)
            ks_res = {"ks": None, "p_value": None, "verdict": "n/a"}

        per_feature.append({
            "feature": feat,
            "dtype": "numeric" if is_numeric else "categorical",
            "psi": psi_res["psi"],
            "verdict": psi_res["verdict"],
            "bins": psi_res["bins"],
            "ks": ks_res.get("ks"),
            "ks_p_value": ks_res.get("p_value"),
        })

        worst_psi = max(worst_psi, psi_res["psi"])
        if psi_res["verdict"] == "fail":
            fail_count += 1
        elif psi_res["verdict"] == "warn":
            warn_count += 1

    # Score drift (if a prediction/score column exists)
    score_drift = None
    for score_col in ("score", "prediction", "prediction_probability"):
        if score_col in baseline_df.columns and score_col in current_df.columns:
            score_drift = {
                "column": score_col,
                **ks_statistic(baseline_df[score_col], current_df[score_col]),
                **{f"psi_{k}": v for k, v in psi_numeric(
                    baseline_df[score_col], current_df[score_col], n_bins=n_bins
                ).items() if k in ("psi", "verdict")},
            }
            break

    # Aggregate verdict: worst feature wins
    if fail_count > 0:
        overall = "fail"
    elif warn_count > 0:
        overall = "warn"
    else:
        overall = "pass"

    # Sort features worst-drift-first
    per_feature.sort(key=lambda x: x["psi"], reverse=True)

    return {
        "overall_verdict": overall,
        "worst_psi": worst_psi,
        "n_features_failed": fail_count,
        "n_features_warned": warn_count,
        "n_features_total": len(per_feature),
        "score_drift": score_drift,
        "features": per_feature,
        "baseline_rows": int(len(baseline_df)),
        "current_rows": int(len(current_df)),
    }
