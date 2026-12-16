"""Cross-validation splits. Random K-fold is never used (brief, section 5).

A fold holds boolean masks over the rows of the panel being analysed.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np


@dataclass(frozen=True)
class Fold:
    name: str
    train: np.ndarray
    test: np.ndarray


def loyo(years: np.ndarray, rows: np.ndarray | None = None) -> list[Fold]:
    """Leave one year out, over the rows in ``rows`` (all rows if None)."""
    rows = np.ones(len(years), dtype=bool) if rows is None else rows
    return [Fold(str(y), rows & (years != y), rows & (years == y)) for y in np.unique(years[rows])]


def loro(regions: np.ndarray, rows: np.ndarray | None = None) -> list[Fold]:
    rows = np.ones(len(regions), dtype=bool) if rows is None else rows
    return [
        Fold(str(r), rows & (regions != r), rows & (regions == r)) for r in np.unique(regions[rows])
    ]


def grouped_kfold(groups: np.ndarray, rows: np.ndarray, k: int, seed: int) -> list[Fold]:
    """Whole groups (regions) kept together; groups shuffled once with ``seed``."""
    uniq = np.unique(groups[rows])
    rng = np.random.default_rng(seed)
    order = rng.permutation(uniq)
    parts = np.array_split(order, min(k, len(uniq)))
    return [
        Fold(f"g{i}", rows & ~np.isin(groups, p), rows & np.isin(groups, p))
        for i, p in enumerate(parts)
    ]


def forward_chaining(
    years: np.ndarray, test_years: tuple[int, int], min_train_years: int
) -> list[Fold]:
    """Train on all years before t, test on t, for t in [first, last] of ``test_years``."""
    folds = []
    first_year = int(years.min())
    for t in range(test_years[0], test_years[1] + 1):
        if t - first_year < min_train_years or not (years == t).any():
            continue
        folds.append(Fold(str(t), years < t, years == t))
    return folds
