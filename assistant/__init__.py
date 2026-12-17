"""Boundary for the planned recommendations assistant (brief section 11).

The assistant will answer from a curated library of citable agronomic sources, with a citation
on every answer and no uncited advice. It is kept as a separate package so its dependencies
(retrieval, language models) never enter the analysis pipeline:

- `assistant` may import the published result contract (`lab.export.schemas`) and nothing
  else from `lab`;
- `lab` and the core of `api` never import `assistant`; the API mounts `assistant.router` only
  when ACL_FEATURE_ASSISTANT is on.

tests/test_flags.py checks both rules. Nothing is built yet: the namespace answers 501.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/assistant", tags=["assistant (planned)"])

NOT_BUILT = "The recommendations assistant is planned but not built yet."


@router.get("", include_in_schema=False)
@router.get("/{path:path}", include_in_schema=False)
def not_built(path: str = "") -> None:
    raise HTTPException(status_code=501, detail=NOT_BUILT)
