"""Provenance block stored with every result (brief, section 3.3): config hash, data hash, git
SHA, seeds and library versions."""

from __future__ import annotations

import hashlib
import platform
import subprocess
from datetime import UTC, datetime
from functools import cache
from importlib import metadata

import pandas as pd

from lab.paths import CONFIG, ROOT

LIBRARIES = [
    "numpy",
    "pandas",
    "scipy",
    "scikit-learn",
    "xgboost",
    "statsmodels",
    "shap",
    "pyarrow",
]


def config_hash() -> str:
    h = hashlib.sha256()
    for name in ("analysis.yaml", "agro_thresholds.yaml", "sources.yaml"):
        h.update(name.encode())
        h.update((CONFIG / name).read_bytes())
    return h.hexdigest()


def data_hash(df: pd.DataFrame) -> str:
    """Hash of a canonical text form of the table (stable across file-format versions)."""
    text = df.sort_index(axis=1).to_csv(index=False, float_format="%.10g", lineterminator="\n")
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


@cache
def git_state() -> dict[str, object]:
    """Commit and cleanliness of the code, captured once per process.

    Runners call this at start-up, so a commit made while a long run is going does not end up
    in that run's provenance.
    """

    def run(*args: str) -> str:
        return subprocess.run(
            ["git", *args], cwd=ROOT, capture_output=True, text=True, check=False
        ).stdout.strip()

    return {
        "sha": run("rev-parse", "HEAD"),
        "dirty": bool(run("status", "--porcelain", "--", "lab", "config")),
    }


def versions() -> dict[str, str]:
    out = {"python": platform.python_version()}
    for lib in LIBRARIES:
        try:
            out[lib] = metadata.version(lib)
        except metadata.PackageNotFoundError:
            out[lib] = "not installed"
    return out


def block(panel: pd.DataFrame, seed: int, extra: dict | None = None) -> dict[str, object]:
    return {
        "created_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        "config_sha256": config_hash(),
        "panel_sha256": data_hash(panel),
        "git": dict(git_state()),
        "seed": seed,
        "versions": versions(),
        **(extra or {}),
    }
