# Sales action error surfacing: implementation plan

Spec: `docs/specs/2026-12-22-sales-update-failed-diagnosis-design.md`

## Ticket split

Fits one PR. Web only, one layer, one actor (staff/owner user). Estimated 190-230 lines including
tests, under the 800-line cap. Backend untouched.

| Task | Files | Est. lines |
|---|---|---|
| 1 | `web/src/lib/api-error.ts` + `api-error.spec.ts` | 110 |
| 2 | `web/src/lib/api-error.ts` (401 + logging helper) + spec | 40 |
| 3 | `sales/+page.server.ts`, `sales/[saleId]/+page.server.ts`, `sales/new/+page.server.ts`, `season/+page.server.ts` | 50 |
| 4 | `sales/sales-actions.spec.ts` action-level test (mapped code, 5xx, 401) | 60 |

Not built here (notes only): past-match PENDING guard, cross-season legacy allocation fix, web
refresh-token flow. The prod cause was a missing migration (PSG-117, PSG-118).

Nothing to parallelise: no backend work. Dispatch `frontend-builder` only.

Conventions for every task: explicit return types, no single-letter names, braces and a blank
line before `if`/`return`/`throw`, nested `describe` per condition with short `it` titles, no
barrel files, no new comments unless a non-obvious why, snake_case codes stay on the wire only.
Conventional commits (`fix(web): ...`), staged for `/crit`, not committed without go-ahead. Pin
nothing new (no new deps). Run tests from `web/` with `npm test`.

## Task 1: `errorText` (TDD)

**Files:** create `web/src/lib/api-error.ts`, `web/src/lib/api-error.spec.ts`.

- [ ] Write failing specs first. Build errors with the real constructor path:
  `try { error(400, 'sale_allocation_pass_mismatch') } catch (thrown) { ... }` so the test uses an
  actual kit `HttpError` (not a hand-rolled lookalike), which is the whole point of the bug.
  - when given an HttpError with a known code: returns the mapped copy.
  - when given an HttpError with an unknown code: returns the fallback, not the raw code.
  - when given an HttpError whose body message is the generic `Request failed (500)`: returns the
    fallback.
  - when given a plain `Error`: returns the fallback (its message may be a network detail).
  - when given a non-error value (string, undefined): returns the fallback.
  - guard test: an `HttpError` is not `instanceof Error` (pins the premise; fails loudly if kit
    ever changes it).
- [ ] Implement `errorText(err, fallback)` (any 5xx -> "Server error, please try again.") with `isHttpError` from `@sveltejs/kit` and a
  `Record<string, string>` code map (codes listed in the spec, section 1).
- [ ] `npm test` in `web/`, confirm green.

## Task 2: session expiry and logging

**Files:** modify `web/src/lib/api-error.ts`, `web/src/lib/api-error.spec.ts`.

- [ ] Add `failureFromApiError(event, err, fallback, action)`: if `isHttpError(err, 401)`,
  `throw redirect(303, '/login?next=' + encodeURIComponent(event.url.pathname + event.url.search))`
  (same shape as `requireAuth` in `$lib/guards`); otherwise log `{ action, status, message }` via
  the web `Logger` for HttpError, and return `fail(400, { message: errorText(err, fallback) })`.
  Keep `fail(400)` for non-401 so existing e2e/page expectations on status stay valid; the
  upstream status goes to the log.
- [ ] Specs: when 401 -> throws a redirect to `/login?next=...`; when 500 HttpError -> returns
  fail with fallback and logs status 500; when 400 known code -> mapped copy, logs status 400.
- [ ] `npm test`.

## Task 3: use it in every action with the old pattern

**Files:** modify
- `web/src/routes/(app)/sales/+page.server.ts` (update ~line 129, delete ~151, create ~205)
- `web/src/routes/(app)/sales/[saleId]/+page.server.ts` (lines 34-37, 48-51)
- `web/src/routes/(app)/sales/new/+page.server.ts` (line 67)
- `web/src/routes/(app)/season/+page.server.ts` (lines 92, 120, 142)

- [ ] Replace each `const message = err instanceof Error ? err.message : '<fallback>'; return fail(400, { message })`
  with `return failureFromApiError(event, err, '<same fallback>', '<action name>')`. Keep each
  fallback string unchanged.
- [ ] Do not touch `redirect(303, ...)` after the try, and keep `throw` of the redirect outside the
  catch (a redirect thrown inside the catch must not be re-caught).
- [ ] `npm run check` / `npm run typecheck` and `npm run lint` in `web/`.

## Task 4: regression test for the action

**Files:** create or extend `web/src/routes/(app)/sales/` action spec (check for an existing
pattern next to `read-payload.spec.ts`; if actions have no unit harness, cover the 401 and
mapped-code paths in `api-error.spec.ts` only and note it). Done by mocking `$lib/api` rather than `event.fetch`.

- [ ] Stub `event.fetch` to return `{ ok: false, status: 400, json: () => ({ message:
  'sale_allocation_pass_mismatch' }) }`, call `actions.update`, assert the returned
  `data.message` is the mapped copy and not `Update failed.`.
- [ ] Same with status 401: assert it throws a redirect to `/login?next=...`.
- [ ] `npm test`.

## Verification before staging

- [ ] From `web/`: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`; then
  `test -f .svelte-kit/cloudflare/worker/index.js` (exit 0 alone is not evidence).
- [ ] Stage, do not commit; tell the user to run `/crit`.
