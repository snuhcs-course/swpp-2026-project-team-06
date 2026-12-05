# Iteration 5 coverage run (4 December 2026)

Product commit `3e4b232d23a9884aa07ead90d1a844f0e178e049` (main). macOS (Apple Silicon), Python 3.12.13, uv 0.10.12, pytest 9.1.1, pytest-cov 7.1.0, coverage.py 7.18.0, Node 26.0.0, npm 11.12.1, Playwright 1.64.0 (Chromium build 1248), c8 12.0.0, PostgreSQL 16.15 in Docker with the database time zone set to UTC.

The scripts are the Iteration 2 scripts with the output folder changed to `.artifacts/i5-coverage` and the Mock step using `node scripts/run-mock-tests.mjs` (the `test:mock` list became a glob in DEV-212). Targets are unchanged from Testing Documentation 2.2.

How the run actually went:

1. Server: `collect-coverage.sh` ran pytest with coverage (19:06–19:16 KST): 3,038 passed, 1 skipped, 0 failed.
2. The first browser run used a database named `farmclub_i5cov`. The chat regression fixture only accepts databases whose name starts with `farmclub_dev`, so its tests failed at setup. The run was stopped and its client results discarded.
3. Mock, admin and browser steps were run again with `DATABASE_URL=.../farmclub_dev_i5cov`, using a copy of `collect-coverage.sh` without the pytest block (19:23–19:43 KST).
4. Two browser tests failed in the coverage run and passed when re-run alone without coverage. Because the script stops on a failure, the source-disabled run, the c8 report, typecheck, Ruff and the Alembic check were then run by hand with the same commands as the script.

Files here: the four scripts, `server-coverage-summary.json` (per-file coverage.py summary) and `client-coverage-summary.json` (c8 json-summary). Absolute local paths are replaced by repository-relative paths; counters are unchanged.
