"""Permutation null for "is there a climate signal?" (ANALYSIS_PLAN section 8).

Climate feature vectors are shuffled while outcomes, regions and baselines stay fixed, and the
complete nested cross-validation (including tuning) is rerun for every permutation. The
statistic is the largest skill over the climate models, so model selection is part of the null.

Two shuffles:
- ``within_region``: inside each region, the years' climate vectors are permuted;
- ``region_histories``: whole climate histories are reassigned between regions (keeps years).

Progress is written after every block of permutations so a long run can be resumed. A long
test can also be split into shards (consecutive ranges of the same shuffles) that run on
different machines; merged in order, the shards use the same shuffles as a single run (values
can differ in the last digits between processor types, as any rerun on other hardware can).
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from joblib import Parallel, delayed

from lab.methods.models import ModelSpec
from lab.validation.cv import Design, run_model


def permute_within_region(regions: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Row order that shuffles each region's rows among themselves."""
    order = np.arange(len(regions))
    for r in np.unique(regions):
        idx = np.flatnonzero(regions == r)
        order[idx] = rng.permutation(idx)
    return order


def permute_region_histories(
    regions: np.ndarray, years: np.ndarray, rng: np.random.Generator
) -> np.ndarray:
    """Row order that gives every region another region's climate for the same years."""
    uniq = np.unique(regions)
    target = dict(zip(uniq, rng.permutation(uniq), strict=True))
    pos = {(r, y): k for k, (r, y) in enumerate(zip(regions, years, strict=True))}
    return np.array([pos[(target[r], y)] for r, y in zip(regions, years, strict=True)])


def _skills(
    design: Design, specs: list[ModelSpec], order: np.ndarray, mse_bar: float, rows: np.ndarray
) -> np.ndarray:
    X = {k: v[order] for k, v in design.X.items()}
    out = []
    for spec in specs:
        pred = run_model(design, spec, X[spec.feature_set]).pred
        mse = float(np.mean((design.y[rows] - pred[rows]) ** 2))
        out.append(1.0 - mse / mse_bar)
    return np.array(out)


def null_orders(design: Design, n_perm: int, shuffle: str, seed: int) -> list[np.ndarray]:
    """The ``n_perm`` row orders of the null, drawn in sequence from one seeded generator."""
    rng = np.random.default_rng(seed)
    orders = []
    for _ in range(n_perm):
        if shuffle == "within_region":
            orders.append(permute_within_region(design.regions, rng))
        elif shuffle == "region_histories":
            orders.append(permute_region_histories(design.regions, design.years, rng))
        else:
            raise ValueError(shuffle)
    return orders


def _test_rows(design: Design) -> np.ndarray:
    rows = np.zeros(len(design.y), dtype=bool)
    for f in design.outer:
        rows |= f.test
    return rows


def null_skills_range(
    design: Design,
    specs: list[ModelSpec],
    mse_bar: float,
    orders: list[np.ndarray],
    n_jobs: int,
) -> np.ndarray:
    """Skills (len(orders) x models) for the given row orders, e.g. one shard of a test."""
    rows = _test_rows(design)
    res = Parallel(n_jobs=n_jobs, backend="loky")(
        delayed(_skills)(design, specs, o, mse_bar, rows) for o in orders
    )
    return np.array(res).reshape(len(orders), len(specs))


def null_skills(
    design: Design,
    specs: list[ModelSpec],
    mse_bar: float,
    n_perm: int,
    shuffle: str,
    seed: int,
    n_jobs: int,
    checkpoint: Path | None = None,
    block: int = 12,
) -> np.ndarray:
    """Matrix (permutations x models) of skills under the null; resumes from ``checkpoint``."""
    orders = null_orders(design, n_perm, shuffle, seed)
    done = np.empty((0, len(specs)))
    if checkpoint is not None and checkpoint.exists():
        with np.load(checkpoint) as z:
            done = z["skills"]
    for start in range(len(done), n_perm, block):
        chunk = orders[start : start + block]
        done = np.vstack([done, null_skills_range(design, specs, mse_bar, chunk, n_jobs)])
        if checkpoint is not None:
            checkpoint.parent.mkdir(parents=True, exist_ok=True)
            np.savez(checkpoint, skills=done, models=np.array([s.name for s in specs]))
    return done[:n_perm]


def p_value(observed: float, null: np.ndarray) -> float:
    """(1 + #{null >= observed}) / (1 + P)."""
    null = np.asarray(null)
    return float((1 + np.sum(null >= observed)) / (1 + len(null)))
