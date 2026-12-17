# 0017. Docker images, compose and shared-hosting configuration

- Status: accepted
- Date: 2026-12-17

## Context
Brief section 9 asks for a Dockerfile and compose file with a static frontend and a small API.
Hosting is still open: an own server or shared hosting (ADR 0008). Both must serve the same
build with the same security headers. While testing the first nginx setup, a direct visit to
`/data` (the Data explorer) answered 404: the artifacts were served from a folder called
`data/`, and nginx and Apache answer a URL that names a folder with that folder, not the app.

## Decision
- One `Dockerfile`, two targets. `web`: the app is built in a Node stage and served by
  unprivileged nginx on port 8080. `api`: Python slim with only the API's dependencies,
  installed with hashes from `api/requirements.txt`, which is exported from `uv.lock` (dependency
  group `api`; CI and `tests/test_deploy.py` check that it matches). The analysis libraries are
  not in the image because the API only reads finished artifacts. It runs as a non-root user.
  Base images are pinned by version and digest.
- `compose.yaml` runs both. nginx forwards `/api/` to the API, so the browser sees one origin
  and CORS stays closed. Both containers have a read-only file system, no Linux capabilities and
  health checks. nginx resolves the API per request, so the web image also runs alone and only
  `/api/` fails (502).
- Security headers live once in `deploy/nginx/security-headers.conf`: a Content-Security-Policy
  that allows scripts from this origin only, plus nosniff, no-referrer, DENY framing, COOP and a
  restrictive Permissions-Policy. Every nginx location includes the file, because nginx drops
  inherited `add_header` lines in a location that sets its own. `web/public/.htaccess` repeats the
  same values for Apache or LiteSpeed, and `vite preview` reads the nginx file, so the
  end-to-end tests run under the production policy. `tests/test_deploy.py` checks that they
  match.
- Caching: hashed build files for a year (immutable), artifacts revalidated after five minutes,
  the app shell never cached. gzip for text, JSON, SVG and GeoJSON.
- The static artifact folder is now `artifacts/` (URL `/artifacts/v1/`), and neither server
  serves directories: unknown paths without a file get the app shell, while missing files under
  `/assets/` and `/artifacts/` stay 404. A test fails if a route and a served folder share a name.
- `deploy/smoke-test.sh` checks a running deployment (app shell, routes, artifacts, 404s,
  headers, compression, caching and the API); the CI `docker` job builds both images, starts the
  stack and runs it.

## Consequences
`docker compose up --build` gives the full site on one port; uploading `web/dist/` gives the same
site on shared hosting, without the API. TLS is out of scope for the images: put them behind the
host's HTTPS or a reverse proxy. The policy needs `'unsafe-inline'` for styles (style attributes
from charts and KaTeX, and the style element the menu adds while open); scripts stay locked down.
