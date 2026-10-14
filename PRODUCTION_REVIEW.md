# Production review

## Applied hardening

- Nginx rejects dotfiles and backup/key artifacts, limits request bodies to 64 KB, and adds browser security headers.
- Admin endpoints have a separate request-rate limit. API limits allow bursts for exhibition clients.
- Admin API responses use `Cache-Control: no-store`; Unicode credentials fail authentication rather than raising a server error.
- Dashboard requests time out, stale responses cannot restore a logged-out dashboard, and hidden tabs stop automatic refreshes.
- Shared database connections have connection/read/write timeouts; `/api/health` verifies database connectivity.
- Docker build contexts exclude environment variants, keys, logs and Git metadata.
- Production restart policies keep containers running after SSH logout and VM restarts.

## Remaining release risks

1. Baseball now uses server-issued problems, server-recomputed scores, server time and idempotent result submission. Automated solvers remain possible; this is not an anti-bot competition system.
2. Round attachment now requires each game's private random identifier, not only its sequential record ID. The database already enforces a unique (round_no, record_id) constraint. These proofs are bearer capabilities; full account-based ownership remains future work.
3. Public rankings no longer expose tournament session IDs. Session IDs still act as private bearer capabilities in the current browser flow.
4. Admin access is a single shared token with no operator audit history. Add individual accounts and an audit table if multiple operators need access. The reset endpoint deletes all game data; JSON statistics export is not a database backup.
5. Rate limiting currently uses the immediate peer address. Behind the school's proxy, multiple visitors may share one limit. Configure trusted proxy addresses only after the administrator confirms the exact chain; never blindly trust forwarded IP headers.
6. Existing database backups, restore drills, off-host monitoring and retention policies still need operational setup. Restart policies are not backups.
7. Current geometry uses rectangular defender collision bodies. Visual gaps between limbs are not passable; higher movement speeds should be checked in browser playtests.

## Update workflow

Edit and test locally in VS Code, commit and push to GitHub, then explicitly deploy that revision on the VM. A GitHub push does not update the live site automatically. Keep production `.env` and database volumes on the VM; never overwrite them with development values. Before schema changes, take a database backup and verify the restoration procedure.

Run the frontend suites/builds and backend suites, validate `nginx -t`, then run `backend/shared/smoke_test.py` against the deployed stack. Check the public HTTPS address and database health after deployment. Record the deployed commit and retain the previous container images for rollback.

Deployment now includes a pre-update DB dump and a smoke test; see DEPLOY.md. Restore drills and off-host backups are still needed. npm audit reports remaining development-tool advisories in round2 (Tailwind 3 dependency tree); a forced major-version upgrade has not been applied.
