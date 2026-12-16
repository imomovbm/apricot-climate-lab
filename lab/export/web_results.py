"""Result-derived web artifacts (overview, evaluations, permutation tests, ...).

Filled in as the Phase 2 results land; each builder reads results/v1/*.json and is skipped
when its inputs do not exist yet.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

Writer = Callable[..., Path]


def build(write: Writer) -> list[Path]:
    return []
