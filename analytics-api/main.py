"""Parallel AI — Analytics Service.

A private FastAPI service called by the Next.js backend to run heavy
statistical analyses (drift, fairness, explainability, LLM evals).

It is NOT exposed to end users; the Next.js layer authenticates users and
then calls us with an internal API key + pre-validated inputs.
"""
from __future__ import annotations

import io
import logging
from typing import Any, Literal

import httpx
import pandas as pd
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from config import get_settings
from drift import compute_drift_report
from explainability import compute_explainability
from fairness import compute_full_fairness_report
from llm_evals import compute_llm_eval_report

settings = get_settings()
logging.basicConfig(level=settings.log_level)
log = logging.getLogger(settings.service_name)

app = FastAPI(
    title="Parallel Analytics",
    description="Private analytics engine for drift, fairness, and explainability.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Locked down at ingress — this is a private service.
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Auth: every endpoint requires X-Internal-Key header
# ---------------------------------------------------------------------------

def require_internal_key(x_internal_key: str = Header(default="")):
    if x_internal_key != settings.internal_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal key",
        )


# ---------------------------------------------------------------------------
# CSV loading helper — accepts either a signed Supabase URL or raw CSV in the
# request body. This lets the Next.js side either (a) give us a short-lived
# signed URL to the dataset, or (b) stream CSV directly for small uploads.
# ---------------------------------------------------------------------------

async def _load_csv_from_url(url: str, max_rows: int = 100_000) -> pd.DataFrame:
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.get(url)
        resp.raise_for_status()
    df = pd.read_csv(io.BytesIO(resp.content), nrows=max_rows)
    return df


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------

class DriftRequest(BaseModel):
    baseline_url: str = Field(..., description="Signed URL to baseline CSV")
    current_url: str = Field(..., description="Signed URL to current CSV")
    feature_names: list[str] | None = None
    n_bins: int = 10


class FairnessRequest(BaseModel):
    dataset_url: str
    protected_attributes: list[str]
    outcome_column: str
    score_column: str | None = None
    favorable: Any = 1


class ExplainabilityRequest(BaseModel):
    dataset_url: str
    feature_names: list[str]
    outcome_column: str
    sample_size: int = 500


class LLMEvalRequest(BaseModel):
    dataset_url: str
    prompt_column: str = "prompt"
    expected_column: str = "expected"
    actual_column: str = "actual"
    category_column: str | None = "category"


class AnalysisResponse(BaseModel):
    status: Literal["completed", "failed"]
    analysis_type: str
    results: dict[str, Any] = Field(default_factory=dict)
    error: str | None = None


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/healthz")
def healthz():
    return {"ok": True, "service": settings.service_name}


@app.post("/drift", response_model=AnalysisResponse, dependencies=[Depends(require_internal_key)])
async def run_drift(req: DriftRequest):
    try:
        baseline = await _load_csv_from_url(req.baseline_url)
        current = await _load_csv_from_url(req.current_url)
        results = compute_drift_report(
            baseline_df=baseline,
            current_df=current,
            feature_names=req.feature_names,
            n_bins=req.n_bins,
        )
        return AnalysisResponse(status="completed", analysis_type="drift", results=results)
    except Exception as e:
        log.exception("drift failed")
        return AnalysisResponse(status="failed", analysis_type="drift", error=str(e))


@app.post("/fairness", response_model=AnalysisResponse, dependencies=[Depends(require_internal_key)])
async def run_fairness(req: FairnessRequest):
    try:
        df = await _load_csv_from_url(req.dataset_url)
        results = compute_full_fairness_report(
            df=df,
            protected_cols=req.protected_attributes,
            outcome_col=req.outcome_column,
            score_col=req.score_column,
            favorable=req.favorable,
        )
        return AnalysisResponse(status="completed", analysis_type="fairness", results=results)
    except Exception as e:
        log.exception("fairness failed")
        return AnalysisResponse(status="failed", analysis_type="fairness", error=str(e))


@app.post("/explainability", response_model=AnalysisResponse, dependencies=[Depends(require_internal_key)])
async def run_explainability(req: ExplainabilityRequest):
    try:
        df = await _load_csv_from_url(req.dataset_url)
        results = compute_explainability(
            df=df,
            feature_names=req.feature_names,
            outcome_col=req.outcome_column,
            sample_size=req.sample_size,
        )
        return AnalysisResponse(status="completed", analysis_type="explainability", results=results)
    except Exception as e:
        log.exception("explainability failed")
        return AnalysisResponse(status="failed", analysis_type="explainability", error=str(e))


@app.post("/llm-evals", response_model=AnalysisResponse, dependencies=[Depends(require_internal_key)])
async def run_llm_evals(req: LLMEvalRequest):
    try:
        df = await _load_csv_from_url(req.dataset_url)
        results = compute_llm_eval_report(
            df=df,
            prompt_col=req.prompt_column,
            expected_col=req.expected_column,
            actual_col=req.actual_column,
            category_col=req.category_column,
        )
        return AnalysisResponse(status="completed", analysis_type="llm_eval", results=results)
    except Exception as e:
        log.exception("llm-evals failed")
        return AnalysisResponse(status="failed", analysis_type="llm_eval", error=str(e))


# ---------------------------------------------------------------------------
# Dataset profiler — used on upload to capture schema + basic stats
# ---------------------------------------------------------------------------

class ProfileRequest(BaseModel):
    dataset_url: str
    sample_size: int = 10_000


@app.post("/profile", response_model=AnalysisResponse, dependencies=[Depends(require_internal_key)])
async def run_profile(req: ProfileRequest):
    try:
        df = await _load_csv_from_url(req.dataset_url, max_rows=req.sample_size)
        schema: list[dict[str, Any]] = []
        for col in df.columns:
            s = df[col]
            dtype = "numeric" if pd.api.types.is_numeric_dtype(s) else "categorical"
            col_info = {
                "name": col,
                "dtype": dtype,
                "null_rate": float(s.isna().mean()),
                "unique_count": int(s.nunique(dropna=True)),
            }
            if dtype == "numeric":
                clean = pd.to_numeric(s, errors="coerce").dropna()
                if len(clean) > 0:
                    col_info.update({
                        "min": float(clean.min()),
                        "max": float(clean.max()),
                        "mean": float(clean.mean()),
                        "median": float(clean.median()),
                    })
            else:
                top_vals = s.fillna("__missing__").astype(str).value_counts().head(5)
                col_info["top_values"] = [
                    {"value": k, "count": int(v)} for k, v in top_vals.items()
                ]
            schema.append(col_info)

        return AnalysisResponse(
            status="completed",
            analysis_type="profile",
            results={
                "row_count": int(len(df)),
                "column_count": int(len(df.columns)),
                "schema": schema,
            },
        )
    except Exception as e:
        log.exception("profile failed")
        return AnalysisResponse(status="failed", analysis_type="profile", error=str(e))
