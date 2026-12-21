# 0002. Code lives in a private GitHub repository

- Status: accepted
- Date: 2026-12-16

## Context
Bekzod asked for a private GitHub repository. The build session could not create repositories
through the API, so he created it himself and granted the Claude GitHub App access. Since
2026-12-19 it is `imomovbm/cotton-climate-lab` (ADR 0019); GitHub forwards the earlier
repository address, Pages does not.

## Decision
All code, configuration, small processed data, docs and result artifacts are committed there.
Raw and interim data never are (see 0003).

## Consequences
CI runs on GitHub Actions. Large inputs are re-created from pinned sources by scripts.
