"""Winter chill from hourly temperatures.

Dynamic Model (Fishman, Erez & Couvillon 1987; Erez et al. 1990), written after the chillR
``Dynamic_Model`` function: chill accumulates in two steps. An intermediate product forms at
cool temperatures and can be destroyed by warm ones; once it reaches a critical level, a fixed
share turns into a permanent chill portion. Vectorised over grid cells, looping over hours.

Chilling Hours: hours with temperature between 0 and 7.2 deg C (inclusive).
Parameters and sources are in config/agro_thresholds.yaml (``chilling``).
"""

from __future__ import annotations

import numpy as np

E0 = 4153.5
E1 = 12888.8
A0 = 139500.0
A1 = 2.567e18
SLOPE = 1.6
TETMLT = 277.0


def dynamic_model(hourly: np.ndarray) -> np.ndarray:
    """Chill portions accumulated over the hours (last axis); returns shape ``hourly.shape[:-1]``.

    Any missing hour makes the result missing for that series.
    """
    t = np.asarray(hourly, dtype=np.float64)
    tk = t + 273.0
    aa = A0 / A1
    ee = E1 - E0
    ftmprt = SLOPE * TETMLT * (tk - TETMLT) / tk
    sr = np.exp(ftmprt)
    xi = sr / (1.0 + sr)
    xs = aa * np.exp(ee / tk)
    ak1 = A1 * np.exp(-E1 / tk)
    decay = np.exp(-ak1)

    n = t.shape[-1]
    inter_e = np.zeros(t.shape[:-1])
    portions = np.zeros(t.shape[:-1])
    for h in range(1, n):
        prev = inter_e
        s = np.where(prev < 1.0, prev, prev - prev * xi[..., h - 1])
        inter_e = xs[..., h - 1] - (xs[..., h - 1] - s) * decay[..., h - 1]
        portions += np.where(inter_e >= 1.0, inter_e * xi[..., h], 0.0)
    bad = ~np.isfinite(t).all(axis=-1)
    portions[bad] = np.nan
    return portions


def chilling_hours(hourly: np.ndarray, low: float = 0.0, high: float = 7.2) -> np.ndarray:
    t = np.asarray(hourly, dtype=np.float64)
    out = ((t >= low) & (t <= high)).sum(axis=-1).astype(float)
    out[~np.isfinite(t).all(axis=-1)] = np.nan
    return out
