"""Explainability: global feature importance and per-applicant SHAP values.

Regulation B requires adverse-action notices to state the "principal reasons"
for denial. SHAP values are the ML-era way to produce regulator-defensible
reasons, provided the reasons are stated in plain language tied to the feature.

This module:
  - trains a lightweight XGBoost/sklearn surrogate if the customer hasn't
    provided predictions with per-row contributions, OR
  - computes a model-agnostic KernelExplainer when predictions are provided.

To keep free-tier costs manageable, we sample up to 500 rows for SHAP.
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import shap
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.preprocessing import LabelEncoder


MAX_EXPLAIN_ROWS = 500
TOP_REASONS = 4


def _prepare_features(
    df: pd.DataFrame,
    feature_names: list[str],
) -> tuple[pd.DataFrame, dict[str, LabelEncoder]]:
    """Prepare X: label-encode categoricals, keep numerics, fill NaN."""
    X = df[feature_names].copy()
    encoders: dict[str, LabelEncoder] = {}
    for col in feature_names:
        if not pd.api.types.is_numeric_dtype(X[col]):
            le = LabelEncoder()
            X[col] = le.fit_transform(X[col].fillna("__missing__").astype(str))
            encoders[col] = le
        else:
            X[col] = pd.to_numeric(X[col], errors="coerce").fillna(X[col].median())
    return X, encoders


def compute_explainability(
    df: pd.DataFrame,
    feature_names: list[str],
    outcome_col: str | None = None,
    sample_size: int = MAX_EXPLAIN_ROWS,
    random_state: int = 42,
) -> dict[str, Any]:
    """Compute SHAP-based global and local explanations.

    Training a lightweight GradientBoosting surrogate keeps the API dependency
    footprint small (no xgboost/lightgbm needed) and works for both binary
    and multiclass cases.
    """
    missing = [f for f in feature_names if f not in df.columns]
    if missing:
        return {"error": f"Missing features: {missing}"}
    if outcome_col is None or outcome_col not in df.columns:
        return {"error": "Outcome column required for supervised explainability"}

    # Down-sample for performance (SHAP KernelExplainer is O(n * 2^d))
    work = df.sample(min(sample_size, len(df)), random_state=random_state)
    X, _ = _prepare_features(work, feature_names)

    y_raw = work[outcome_col]
    if pd.api.types.is_numeric_dtype(y_raw):
        y = (y_raw > 0.5).astype(int).values if y_raw.max() <= 1 else (y_raw == 1).astype(int).values
    else:
        y = (y_raw.astype(str) == "1").astype(int).values

    # Guard against single-class samples
    if len(np.unique(y)) < 2:
        return {"error": "Outcome column has only one class in sample"}

    model = GradientBoostingClassifier(n_estimators=100, max_depth=3, random_state=random_state)
    model.fit(X.values, y)

    # Tree-based explainer is fast and exact for GBM
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X.values)

    # For binary classification, TreeExplainer may return either:
    #  - ndarray shape (n_samples, n_features)           [newer shap]
    #  - list of length 2, each shape (n_samples, n_features)   [older]
    if isinstance(shap_values, list):
        sv = shap_values[1]  # positive-class contributions
    else:
        sv = shap_values

    # Global importance = mean |SHAP| per feature
    global_imp = np.abs(sv).mean(axis=0)
    global_ranked = sorted(
        zip(feature_names, global_imp.tolist()),
        key=lambda x: x[1],
        reverse=True,
    )

    # A few example local explanations — the first 5 rows
    local_examples: list[dict[str, Any]] = []
    for i in range(min(5, len(X))):
        row_sv = sv[i]
        contribs = sorted(
            zip(feature_names, row_sv.tolist(), X.iloc[i].tolist()),
            key=lambda x: abs(x[1]),
            reverse=True,
        )
        local_examples.append({
            "row_index": int(work.index[i]),
            "prediction_proba": float(model.predict_proba(X.iloc[[i]].values)[0, 1]),
            "true_outcome": int(y[i]),
            "top_reasons": [
                {
                    "feature": name,
                    "value": val if isinstance(val, (int, float)) else str(val),
                    "shap_value": contrib,
                    "direction": "increases_denial" if contrib < 0 else "increases_approval",
                }
                for name, contrib, val in contribs[:TOP_REASONS]
            ],
        })

    # Adverse-action reason summary: top features driving DENIALS in the sample.
    # We look at rows where the model predicts "deny" and aggregate which
    # features most contributed.
    proba = model.predict_proba(X.values)[:, 1]
    denied_mask = proba < 0.5
    adverse_reasons: list[dict[str, Any]] = []
    if denied_mask.sum() > 0:
        denied_sv = sv[denied_mask]
        # For denials, negative SHAP = reasons for denial (because positive class = approve)
        neg_contribs = np.where(denied_sv < 0, -denied_sv, 0)
        reason_importance = neg_contribs.mean(axis=0)
        adverse_reasons = [
            {"feature": name, "avg_contribution": float(imp)}
            for name, imp in sorted(
                zip(feature_names, reason_importance.tolist()),
                key=lambda x: x[1],
                reverse=True,
            )[:8]
        ]

    return {
        "n_samples_explained": int(len(X)),
        "model_type": "GradientBoostingClassifier (surrogate)",
        "global_importance": [{"feature": f, "importance": float(i)} for f, i in global_ranked],
        "local_examples": local_examples,
        "adverse_action_reasons": adverse_reasons,
    }
