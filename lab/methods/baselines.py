"""Baselines: what any climate model must beat (brief, section 5; ANALYSIS_PLAN section 5).

B1 region mean, B2 region mean + linear trend, B3 persistence (previous year's value; B1 where
the previous year is missing). For leave-one-region-out, region information is unavailable:
B1' grand mean, B2' grand mean + common trend. All are fitted on training rows only.
"""

from __future__ import annotations

import numpy as np


def _region_trend(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray
) -> dict[str, tuple[float, float]]:
    """Per-region intercept and slope on training rows (slope 0 with fewer than 2 years)."""
    out = {}
    for r in np.unique(regions[train]):
        m = train & (regions == r)
        t, v = years[m].astype(float), y[m]
        if len(np.unique(t)) >= 2:
            slope, icept = np.polyfit(t, v, 1)
        else:
            slope, icept = 0.0, float(v.mean())
        out[str(r)] = (float(icept), float(slope))
    return out


def region_mean(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    means = {r: y[train & (regions == r)].mean() for r in np.unique(regions[train])}
    return np.array([means.get(r, np.nan) for r in regions[test]])


def region_trend(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    coef = _region_trend(y, regions, years, train)
    return np.array(
        [
            coef[r][0] + coef[r][1] * t if r in coef else np.nan
            for r, t in zip(regions[test], years[test].astype(float), strict=True)
        ]
    )


def persistence(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    """Previous year's observed value of the same region if it is a training row, else B1."""
    lookup = {(r, t): v for r, t, v in zip(regions[train], years[train], y[train], strict=True)}
    fallback = region_mean(y, regions, years, train, test)
    return np.array(
        [
            lookup.get((r, t - 1), fb)
            for r, t, fb in zip(regions[test], years[test], fallback, strict=True)
        ]
    )


def grand_mean(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    return np.full(int(test.sum()), y[train].mean())


def grand_trend(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray, test: np.ndarray
) -> np.ndarray:
    slope, icept = np.polyfit(years[train].astype(float), y[train], 1)
    return icept + slope * years[test].astype(float)


LOYO_BASELINES = {
    "region_mean": region_mean,
    "region_mean_trend": region_trend,
    "persistence": persistence,
}
LORO_BASELINES = {"grand_mean": grand_mean, "grand_mean_trend": grand_trend}


def trend_coefficients(
    y: np.ndarray, regions: np.ndarray, years: np.ndarray, train: np.ndarray
) -> dict[str, tuple[float, float]]:
    return _region_trend(y, regions, years, train)
