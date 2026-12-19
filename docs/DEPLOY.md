# Deploying the app

The app is a static site built from the committed result artifacts (ADR 0008). The API is
optional. Four ways to put it online; the first three send the same security headers (ADR 0017):

| Option | What runs | Use when |
| --- | --- | --- |
| Docker (`compose.yaml`) | nginx with the app, plus the API behind `/api/` | you have a server or VPS with Docker |
| Own server without Docker | any web server with `web/dist/`, optionally `uvicorn` | you already run nginx or Apache |
| Shared hosting | the files of `web/dist/` only | your host serves files and PHP but no Python |
| GitHub Pages | the files of `web/dist/`, built and published by `.github/workflows/pages.yml` | a free public preview, e.g. for colleagues |

Before a commercial launch, get written confirmation from the Statistics Agency that SIAT data may
be reused commercially (ADR 0007). Attributions stay in the footer and on the Methods page.

## Docker

```bash
docker compose up --build -d          # app on http://localhost:8080, API under /api/
deploy/smoke-test.sh                  # 15 checks against http://localhost:8080
docker compose down
```

- `ACL_PORT=80 docker compose up -d` publishes another port.
- The images hold the artifacts they were built from. After a new pipeline run and
  `uv run python -m lab.export.web`, rebuild: `docker compose up --build -d`.
- Both containers run with a read-only file system, no Linux capabilities and a health check;
  nginx runs as an unprivileged user on 8080, the API as user 10001 on 8000 (not published).
- TLS is not in the images. On a public server, put them behind your host's HTTPS or a reverse
  proxy (Caddy, Traefik or nginx with Let's Encrypt) that forwards to port 8080.
- Only the web image is needed for the site: `docker build --target web -t acl-web .` and
  `docker run -p 8080:8080 --read-only --tmpfs /tmp acl-web`. `/api/` then answers 502 and the
  app is unaffected, because it reads the artifact files directly.
- `--build-arg VITE_BASE=/lab/` builds the app for a sub-path; the nginx file then needs its
  `location` paths prefixed to match.

## Own server without Docker

1. Build: `cd web && npm ci && npm run build` (Node 22+). The site is `web/dist/`.
2. nginx: use `deploy/nginx/default.conf` as the server block, with `root` pointing to the copied
   `dist/` folder and `deploy/nginx/security-headers.conf` at the path the `include` lines name.
   Drop the `location /api/` block if you do not run the API, or point `proxy_pass` at
   `http://127.0.0.1:8000` and remove the `resolver` line (that line is Docker's internal DNS).
   Apache: the `.htaccess` that the build copies into `dist/` already holds the rules.
3. API (optional), the same way the image installs it, from the repository root:

   ```bash
   python3 -m venv .venv-api
   .venv-api/bin/pip install --require-hashes --no-deps -r api/requirements.txt
   .venv-api/bin/uvicorn api.main:app --host 127.0.0.1 --port 8000 --proxy-headers
   ```

   Settings are in [`api/README.md`](../api/README.md).

## Shared hosting

1. Build on your computer: `cd web && npm ci && npm run build`.
2. Upload everything inside `web/dist/` to the site's web root (often `public_html/`), including
   the hidden file `.htaccess`; some FTP clients hide dotfiles unless told to show them.
3. The host needs Apache 2.4 or LiteSpeed with `.htaccess` allowed (`AllowOverride All`), and
   `mod_rewrite`, `mod_headers` and `mod_deflate`, which most hosts enable. Without
   `mod_rewrite`, opening `/data` directly gives 404; without `mod_headers`, the security
   headers are missing.
4. For a sub-folder such as `example.org/lab/`, build with `VITE_BASE=/lab/ npm run build`
   (PowerShell: `$env:VITE_BASE="/lab/"; npm run build`) and upload into that folder.
5. Check it: `deploy/smoke-test.sh https://example.org --static-only` (Git Bash or WSL on
   Windows).

## GitHub Pages

The `pages` workflow builds the site and publishes it on every push to `main` (and on demand
from the Actions tab). The address is `https://imomovbm.github.io/cotton-climate-lab/`
(until 2026-12-19 the repository was `apricot-climate-lab`; Pages does not redirect the old path).

1. Pages is free for public repositories; a private one needs a paid plan. Making the repository
   public shows all code, docs and committed result data (SIAT, FAOSTAT figures included) to
   anyone. Public does not mean open licence: without a LICENSE file, reuse is not permitted.
2. Settings > Pages > Build and deployment > Source: **GitHub Actions**. Leave it on that; the
   workflow does the rest.
3. Push to `main` or run the workflow by hand. Its summary shows the live address.

How it differs from the other hosts:

- The workflow reads the site path from Pages (`/cotton-climate-lab/`, or `/` on a custom
  domain) and builds with it as `VITE_BASE`.
- Pages sends no custom headers. The build puts the Content-Security-Policy and Referrer-Policy
  into the page as meta tags instead (`VITE_META_CSP=1`). `frame-ancestors`, `X-Frame-Options`,
  `nosniff`, COOP and Permissions-Policy cannot be set that way, so the site can be framed by
  other pages; it has no forms or accounts, so that exposes nothing.
- Client-side routes such as `/data` have no file on Pages, so the workflow copies the app shell
  to `404.html`. Deep links open the right page, but the server answers them with status 404
  (invisible to visitors, visible to crawlers and in the browser console).
- No API: the app reads the artifact files directly, as on shared hosting.
- The smoke test does not apply; it checks headers that Pages cannot send.

## What the smoke test checks

The app shell at `/`; that client-side routes (`/data`, `/methods/knn`) return the app instead of
404; a result artifact; 404 for a missing build file; dotfiles hidden; the Content-Security-Policy
and `nosniff` headers; `no-cache` on the shell; gzip and `immutable` caching on build files; and,
without `--static-only`, the API health, verdict, input validation and that the planned
`/api/v1/scenario` namespace is off.

## Planned modules

The Scenarios and Assistant modules are off by default (ADR 0015). Web: build with
`VITE_FEATURE_SCENARIOS=1` or `VITE_FEATURE_ASSISTANT=1` to show their "planned" pages. API:
`ACL_FEATURE_SCENARIOS=1` or `ACL_FEATURE_ASSISTANT=1` makes their namespaces answer 501. Leave
them off in production until the modules are built and reviewed.
