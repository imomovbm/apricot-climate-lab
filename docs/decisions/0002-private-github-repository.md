# 0002. Code lives in a private GitHub repository

- Status: accepted
- Date: 2026-12-16

## Context
Bekzod asked for a private GitHub repository. The build session could not create repositories
through the API, so he created `imomovbm/apricot-climate-lab` and granted the Claude GitHub App
access.

## Decision
All code, configuration, small processed data, docs and result artifacts are committed there.
Raw and interim data never are (see 0003).

## Consequences
CI runs on GitHub Actions. Large inputs are re-created from pinned sources by scripts.
