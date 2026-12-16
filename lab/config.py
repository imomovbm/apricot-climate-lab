"""Load YAML configuration files from ``config/``."""

from __future__ import annotations

from functools import cache
from typing import Any

import yaml

from lab.paths import CONFIG


@cache
def load(name: str) -> dict[str, Any]:
    """Return the parsed contents of ``config/<name>.yaml``."""
    path = CONFIG / f"{name}.yaml"
    with path.open(encoding="utf-8") as fh:
        data = yaml.safe_load(fh)
    if not isinstance(data, dict):
        raise ValueError(f"{path} must contain a mapping at the top level")
    return data


def source(key: str) -> dict[str, Any]:
    """Return one entry of ``config/sources.yaml``."""
    sources = load("sources")["sources"]
    if key not in sources:
        raise KeyError(f"Unknown source '{key}'. Known: {sorted(sources)}")
    return sources[key]
