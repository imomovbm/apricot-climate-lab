# API

Read-only FastAPI service over the pipeline's web artifacts (`results/v1/web`). The web app does
not need it: the app is static-first and reads the same JSON files (ADR 0008). The API adds typed
endpoints for other clients and can serve the built app from one process on a server.

```bash
uv run uvicorn api.main:app --port 8000            # API only
ACL_WEB_DIST=web/dist uv run uvicorn api.main:app   # API and the built web app at /
```

| Endpoint | Returns |
| --- | --- |
| `GET /api/health` | status, results version, git SHA, artifacts present |
| `GET /api/v1/artifacts` | names of the artifacts present |
| `GET /api/v1/artifacts/{name}` | one artifact, validated against its schema (`schemas/`) |
| `GET /api/v1/manifest` | file hashes, provenance, attributions |
| `GET /api/v1/verdict` | the pre-registered decision |
| `GET /api/v1/regions`, `/api/v1/variables` | lookup lists |
| `GET /api/v1/series?region=&variable=` | one variable for one region by year (`uzbekistan` for climate history) |

OpenAPI documentation is served at `/api/docs`.

Behaviour: GET only; artifact names and query values are checked against the known artifacts,
regions and variables (anything else is 404 or 422); responses carry an `ETag` and
`Cache-Control`, and `If-None-Match` returns 304; CORS is closed unless
`ACL_ALLOWED_ORIGINS` lists origins; API responses send `nosniff`, `no-referrer`, `DENY` framing
and `Content-Security-Policy: default-src 'none'`.

| Variable | Default |
| --- | --- |
| `ACL_RESULTS_DIR` | `results/v1/web` |
| `ACL_ALLOWED_ORIGINS` | empty (same origin only) |
| `ACL_WEB_DIST` | unset (app not served) |
| `ACL_FEATURE_SCENARIOS` | off: `/api/v1/scenario` does not exist (on: it answers 501, planned module) |
| `ACL_FEATURE_ASSISTANT` | off: `/api/v1/assistant` does not exist (on: it answers 501; code in `assistant/`) |

The planned modules and their boundaries are described in ADR 0015.
