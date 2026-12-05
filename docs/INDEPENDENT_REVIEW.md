# Independent review of multi-user against main

Reviewed the branch changes and the existing working-tree edits against the local `main` ref using `docs/REVIEW.md`. Style was excluded.

## Important

1. **Concurrent moves can assign the same position in an empty Postgres column.** Two people can move deals from different stages into an empty stage. Each transaction locks its own source rows and finds no destination rows to lock. If both read the destination before either commits, both assign their deal position 0. Concurrent creates can produce the same result because creation does not take the move lock. This breaks the position guarantee in `docs/specs/pipeline.md`. Use a shared transaction lock for each affected stage, including empty stages, across moves, creates, and deletes. Verify with concurrent Postgres transactions. See `backend/accountable/deals.py:97`, `:181`, `:267`, and `:290`.

2. **A late 401 clears whichever session is active.** A request can start with one access token, then return 401 after the browser has renewed it or another tab has signed in. The response handler calls `endSession` on the current session, removes it from shared storage, and signs out the other tabs as well. Tie a 401 to the credentials the request used and clear the session only if those credentials are still current. Cover a delayed response arriving after renewal and after an account switch. See `frontend/src/api/client.ts:49`, `:64`, and `frontend/src/lib/auth.ts:137`.

3. **A temporary Auth outage can still sign out a user with an expired token.** When renewal cannot reach Supabase, the catch handler schedules a retry and resolves. `accessToken()` then returns the expired token it was waiting to replace. If the API is reachable and rejects it, the 401 handler clears the session and cancels that retry. This contradicts both the expired-token and recovery requirements in `docs/specs/auth.md`. Keep authenticated requests from using an expired token while renewal is temporarily unavailable, and test with a reachable API and an unreachable Auth service. See `frontend/src/lib/auth.ts:202`, `:211`, `:250`, and `frontend/src/api/client.ts:64`.

4. **A failed initial signing-key fetch signs out valid users.** The key cache starts empty on each backend restart. If its first fetch times out, the cache records the attempt, returns no key, and refuses valid tokens for the remainder of the one-minute cooldown. The browser treats those 401 responses as invalid sessions and drops the saved refresh token. This failure was already noted in `docs/STATUS.md`; it breaks the requirement to stay signed in across restarts. Distinguish unavailable verification keys from rejected credentials so the browser can retain the session during a temporary outage. See `backend/accountable/auth.py:46`, `:52`, `:61`, and `frontend/src/api/client.ts:64`.

5. **Concurrent SQLite saves can fail immediately despite the configured lock timeout.** With `autocommit=False`, each save starts a read transaction when it checks the person's row. If two saves do that before either writes, the second transaction can fail with `SQLITE_BUSY` when it tries to upgrade its read lock. The 15-second timeout cannot resolve that upgrade conflict. This affects local saves across tabs and contradicts the SQLite behavior described in `docs/specs/pipeline.md`. Acquire the SQLite write transaction before reading or retry the whole transaction after a lock-upgrade failure. See `backend/accountable/db.py:39`, `:70`, and `backend/accountable/api.py:165`.

## Nits

- **Activity write replies omit the attribution promised by the plan.** Part 2 of `docs/changes/multi-user/plan.md` promises `added_by` and `changed_by` on a single activity reply. Both write endpoints return `activities.item()`, which omits those fields. The activity API spec also leaves the mutation response shape implicit. Align the plan, spec, and response contract. See `backend/accountable/activities.py:29`, `:50`, and `docs/specs/activities.md:75`.

## Verification

The SQLite lock-upgrade failure was reproduced with two connections and a temporary database using the branch's connection settings. The other findings are from code inspection. The full check suite and live Supabase, Postgres, and Render checks were not run.
