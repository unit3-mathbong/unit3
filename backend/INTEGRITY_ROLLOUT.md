# Integrity rollout (not deployed)

Coordinate all backend services and the frontend contract. Shared requests must
not arrive until round1/round2 startup migrations and round3 startup have created
their columns/table. Start/migrate the round services first with traffic gated,
then shared, then enable the updated frontend. Do not run the shared smoke test
manually against a persistent database; it is a deployment check that writes
and deletes its own test rows, not a read-only health probe.

Round1 adds nullable scoring_version and session_id; round2 adds nullable
round2_verified.session_id. Round3 creates round3_game_starts without a
cross-service ORM foreign key and adds nullable randomized to results to preserve
mode on new standalone retries as well as bound retries. Historical rows are not
backfilled, rebound, deleted, or reclassified. Unknown bowling versions and
invalid/mismatched scores are excluded rather than clamped.

Contract is unchanged from the agreed frontend plan: optional {session_id} on
round1/round2 creation (omitted body or {} is standalone; explicit null is invalid).
Basketball POST /api/games/start requires {session_id}, returns {submission_id},
and that server UUID is the court seed and final submission ID. Bound basketball
submissions require randomized=true. No ownership-update endpoint exists.

Tests use mocks, SQLite, or an explicitly disposable Docker MySQL instance.
Run the SQL regression with DISPOSABLE_MYSQL_TEST=1; it creates a uniquely named
container without host volumes, checks schema repetition and actual round1,
round2, and round3 migration repetition, and removes only that container in
finally. Connections explicitly target its random localhost port with test-only
credentials. Migration subprocesses override database environment settings.
Cross-service concurrency still merits additional integration coverage.

Known suite limitation: round1 test_play test_physics for diameters 18 and 20
expects six fallen pins while the unchanged simulation returns eight. This
integrity patch does not change physics. Four existing DB tests are opt-in.

## Follow-up regression evidence

Command from repository root:

```sh
DISPOSABLE_MYSQL_TEST=1 backend/round3/.venv/bin/python -m pytest backend/shared/test_ranking.py backend/shared/test_integrity.py backend/shared/test_sql_integrity.py -q --tb=short
```

Result: 39 passed (20 unit/query tests and 19 disposable MySQL cases).
No production code changes were needed for this evidence follow-up.

- Real shared linking for baseball and basketball: success, wrong proof,
  wrong session, standalone rejection, valid unbound historical linked retry,
  and wrong proof on retry. Bound basketball with randomized=false is rejected
  both on a new link and an existing identical link.
- Actual round2 and round3 lifespan migrations each run twice in subprocesses
  against populated old-schema tables. Historical verification JSON and
  basketball score/name/shots survive; session_id and randomized remain NULL,
  and randomized is confirmed nullable in information_schema.
- Markerless source score=13 AND snapshot=13 is excluded independently of
  snapshot mismatch. Summary is null, registration returns 409, no registration
  is inserted, and the original source score stays 13.
- Historical bowling 6 contributes exactly 100 normalized points; with maximum
  baseball/basketball the SQL total and session summary are exactly 300.
- All six round orders use bound source rows, real shared finish/session calls,
  immediate retries and post-completion retries. Each step checks next_round and
  completion, with three links and unchanged finished_at after final retries.
  Baseball 2.5 produces 25 points and the expected 283.33 total.

Limits: order tests seed completed source records rather than replaying all game
HTTP/physics flows; they exercise real shared functions and MySQL transactions,
not concurrent clients. The legacy destructive smoke test is never invoked.
Full physics was not rerun: isolated baseline commit
0d386edff9156d7ef662afc70562bada36341cca and current tests previously both reproduced
the two diameter-18/20 failures (8 fallen pins versus expected 6).

## Existing deployment entry point

`python3 scripts/deploy.py` remains the expected deployment entry point. It was
not run during this work. Existing environment validation, cache versioning,
build, database backup, health check, smoke check, and success marker are retained.

The minimal ordering change is after the successful backup: stop front and
shared, start round1/round2/round3 with Compose `--wait`, start shared with
`--no-deps --wait`, then start front with `--no-deps --wait`. The production
override adds HTTP healthchecks to the four APIs using Python's standard library
and `/openapi.json`. Uvicorn serves HTTP only after the FastAPI startup lifespan
has completed, so readiness waits for migrations rather than merely a running
container. No new dependency or orchestration tool is required.

There is a brief public outage from stopping front until the final frontend
start. If round migrations or shared readiness fail, `set -e` leaves front
stopped; inspect the failure before retrying. There is no automatic destructive
rollback. Backup still precedes any new service/migration startup.

The retained smoke test creates round1/round2 games with the test session ID and
requests a server basketball submission ID before randomized submission. All
six order/retry assertions remain. Wrong-proof checks use its own records, not
an arbitrary existing record ID. Finally cleanup discovers both partial and
completed creations by session binding, deletes attempts/results/verification
and start rows before the session, and never selects by nickname. Thus missing
game/finish response IDs do not prevent cleanup of already committed rows.
As with any networked check, loss of the session-create response itself or a DB
outage during cleanup requires operator inspection; cleanup errors are not hidden.

Offline deployment-template/contract checks and disposable MySQL cleanup tests:

```sh
DISPOSABLE_MYSQL_TEST=1 backend/round3/.venv/bin/python -m pytest backend/shared/test_deploy_compatibility.py -q --tb=short
```

The tests evaluate only the deployment command-template AST (never import or run
deploy.py), check phase/backup order and smoke binding, and exercise cleanup of
partial and complete test rows while preserving a different session's rows.
No SSH, deployment, or live smoke execution is performed.
Result: 3 tests passed. Compose configuration also validates offline using
`docker compose --env-file /dev/null -f compose.yaml -f compose.production.yaml config --quiet`
with dummy MYSQL_PASSWORD, MYSQL_ROOT_PASSWORD, and ADMIN_TOKEN values; no
application .env is loaded. Scoped `git diff --check` passes.
