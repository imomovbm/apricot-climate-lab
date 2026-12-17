"""Feature flags for modules that are planned but not built yet (brief section 11).

Every flag is off unless the environment turns it on, so a default deployment exposes nothing
of these modules:

    ACL_FEATURE_SCENARIOS=1   mounts the /api/v1/scenario namespace
    ACL_FEATURE_ASSISTANT=1   mounts the /api/v1/assistant namespace (the assistant package)

The web app has matching build-time flags (VITE_FEATURE_SCENARIOS, VITE_FEATURE_ASSISTANT).
"""

from __future__ import annotations

import os

FLAGS = ("scenarios", "assistant")
TRUE = {"1", "true", "yes", "on"}


def enabled(name: str) -> bool:
    if name not in FLAGS:
        raise KeyError(name)
    return os.environ.get(f"ACL_FEATURE_{name.upper()}", "").strip().lower() in TRUE
