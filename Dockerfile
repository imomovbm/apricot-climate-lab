# syntax=docker/dockerfile:1
#
# Two images from one file (ADR 0017). Both serve the committed result artifacts in
# results/v1/web; nothing is computed at runtime and no secrets are needed.
#
#   docker build --target web -t apricot-climate-lab-web .   static app on nginx, port 8080
#   docker build --target api -t apricot-climate-lab-api .   read-only JSON API, port 8000
#
# `docker compose up --build` runs both (compose.yaml). Base images are pinned by version and
# digest; update them deliberately.

ARG NODE_IMAGE=node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30.6-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
ARG PYTHON_IMAGE=python:3.13.18-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7

# ---- build the static app ----------------------------------------------------------------
FROM ${NODE_IMAGE} AS web-build
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web/ ./
COPY results/v1/web/ /app/results/v1/web/
# VITE_BASE serves the app from a sub-path, e.g. /lab/ (default: the site root).
ARG VITE_BASE=/
ENV VITE_BASE=${VITE_BASE}
RUN npm run build

# ---- web: nginx serving web/dist --------------------------------------------------------
FROM ${NGINX_IMAGE} AS web
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=web-build /app/web/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1

# ---- api: FastAPI over the same artifacts ------------------------------------------------
FROM ${PYTHON_IMAGE} AS api
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    ACL_RESULTS_DIR=/app/results/v1/web
WORKDIR /app
# Only the API's own dependencies, pinned with hashes from uv.lock (the analysis libraries are
# not needed to serve results).
COPY api/requirements.txt api/requirements.txt
RUN pip install --require-hashes --no-deps -r api/requirements.txt
COPY lab/ lab/
COPY assistant/ assistant/
COPY api/ api/
COPY results/v1/web/ results/v1/web/
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"]
CMD ["uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*", "--no-server-header"]
