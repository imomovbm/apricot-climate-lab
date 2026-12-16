# 0001. Monorepo layout and Python tooling

- Status: accepted
- Date: 2026-12-16

## Context
The brief (section 4) prescribes a monorepo with `config/ data/ lab/ api/ web/ results/ docs/`,
Python 3.12+, `uv`, ruff and pytest. The container has Python 3.13 installed.

## Decision
Use the prescribed layout. The `lab` package is built with hatchling from the repo root;
`requires-python = ">=3.12"`, developed on 3.13 (`.python-version`). Dependencies are locked in
`uv.lock`. `api/` and `web/` stay stubs until Phase 3.

## Consequences
`uv sync` reproduces the environment on Windows, macOS and Linux. Anyone on 3.12 can still install.
