"""The /api/v1/scenario namespace, reserved for the scenario module (brief section 11).

Nothing is computed here yet. When the module is built, a scenario response must carry its
uncertainty, an out-of-domain warning when inputs leave the training range, and an
"exploratory, not a forecast" label. Until then the namespace answers 501 when its flag is on
and does not exist when it is off.
"""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/scenario", tags=["scenario (planned)"])

NOT_BUILT = "The scenario module is planned but not built yet."


@router.get("", include_in_schema=False)
@router.get("/{path:path}", include_in_schema=False)
def not_built(path: str = "") -> None:
    raise HTTPException(status_code=501, detail=NOT_BUILT)
