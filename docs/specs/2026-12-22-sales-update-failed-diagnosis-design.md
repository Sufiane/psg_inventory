# Edit drawer "Update failed." on PENDING -> SOLD: diagnosis and error surfacing

Supersedes the earlier kickoff-guard spec (SALE_AFTER_KICKOFF is ruled out: the user's match is
10 April 2027, today is 2026-12-22).

## Resolution

The production root cause was a 500 from a missing DB migration, handled separately in PSG-117 and
PSG-118. PSG-119 is only the web side: surface API refusals readably, redirect on 401, log the
upstream status, and return a generic server-error copy for 5xx. The diagnosis below is kept as
background; rows 2, 3, 5 to 7 are no longer being chased.

## Symptom

Saving the edit drawer on a PENDING sale with Sold selected returns the SvelteKit action result
`{"type":"failure","status":400,"data":"[{\"message\":1},\"Update failed.\"]"}`. That is
`fail(400, { message: 'Update failed.' })` from the `update` action
(`web/src/routes/(app)/sales/+page.server.ts:129-132`).

## What is proven

1. The action reached its `catch`, and the caught value is not an `Error`. The `fail(400, ...)` status
   is hardcoded in the action, so it says nothing about the upstream status. `api()` threw
   `error(response.status, message)` (`web/src/lib/api.ts:41`), i.e. the Nest API answered with a
   non-2xx response. (A network failure would be a `TypeError`, an `Error`, and would have shown
   `fetch failed`.)
2. SvelteKit's `HttpError` is not an `Error`. Read from `@sveltejs/kit@3.4.0`
   `src/exports/internal/shared.js`: `class HttpError { status; body; toString() }`, no `extends
   Error`. The message lives at `err.body.message`. `isHttpError(err, status?)` is
   `instanceof HttpError`. So `err instanceof Error ? err.message : 'Update failed.'` returns the
   fallback for every non-OK API response, always.
3. This is not a PSG-71 (kit 3) regression. The same `instanceof Error` catch was written on
   2026-06-04 (commits `8484773`, `d0e8b3f`), when kit 2 had the same non-Error `HttpError`. The
   failure copy has therefore never shown an API reason. The same pattern is in 5 other actions
   (`[saleId]/+page.server.ts:35,49`, `new/+page.server.ts:68`, `season/+page.server.ts:92,120,142`,
   plus delete/create in the sales page).
4. The happy path works on the backend. A scratch test (outside the repo, DB and Redis in
   throwaway containers, migrations applied) built a PENDING sale on a match dated
   2027-04-10 with two allocations on two 2026 passes, warmed the `getOneSale` cache the way the
   drawer's GET does, ran the exact drawer payload (`saleId, status: SOLD, allocations[2],
   listedPrice, invest`) through `ValidationPipe({ whitelist, transform })` and
   `UpdateSaleUsecase.execute` on the real `UpdateSaleUsecaseDb`. Result: success, status SOLD.
   The request DTO also validates cleanly with and without allocations. The e2e suite exercises
   PENDING -> SOLD on an upcoming match too. So the failure is specific to the user's data or
   environment, not to the code path in general.

## What is NOT proven: the upstream status and code

Nothing observable in the report identifies it. Every non-2xx path for this request, with how it
was checked:

| # | Upstream | Path | Reproduced? | Likelihood |
|---|---|---|---|---|
| 1 | 401 | Session expired. The cookie `maxAge` equals the JWT `exp` (`login/+page.server.ts:71`), so the browser drops it; `hooks.server.ts` finds no token; actions never call `requireAuth`, so `api()` sends no `Authorization`, gets 401, deletes the cookie and throws. The user sees "Update failed." instead of a login redirect. The web has no refresh-token flow. | Read only | Medium. Fits a drawer left open in a tab. Would equally break any save. |
| 2 | 400 `sale_allocation_pass_mismatch` | The drawer keeps a pass visible if it is already allocated to the sale, even when its season differs (`sale-passes.ts` `keepPassIds`), and posts its ticket count. `SaleAllocationsValidator` rejects any allocation whose pass season differs from the match season (`sale-allocations.validator.ts:49-51`). Only legacy rows can be cross-season: create, update, import all validate, the season-pass update DTO has no `seasonStartYear`, and the 2026-06 backfill joined on season. | Yes (scratch test, status unchanged, 400) | Low-medium. Needs inconsistent legacy data. Would break every save that sends allocations, not just Sold. |
| 3 | 400 `sale_after_kickoff` | `assertNotAfterKickoff`, `Match.date <= now`. | By reading | Low. Ruled out by the user's date, but unverified that the DB row says 2027-04-10. The drawer shows a "Match has already been played" banner when `Match.date < now`; its absence confirms it. |
| 4 | 500 `internal_error` | DB or Redis fault mid-request (`getOneSale` and `findById` go through Redis with no fallback). Prisma errors are unmapped and become 500. | No | Low. The drawer GET shares the same Redis and DB, so an outage would also have broken the page load. |
| 5 | 404 `sale_not_found` | Sale deleted in another tab or session, or P2025 in `updateSale`. | By reading | Low. |
| 6 | 400 `ValidationPipe` | Body the drawer cannot produce: non-UUID pass id, `listedPrice < 1`, non-integer price. Browser `min`/`step` constraints plus `validateWholeEuro` block these first. | Yes (DTO scratch test) | Very low. |
| 7 | 400 `sale_invalid_status_transition` | PENDING -> SOLD is legal. Only reachable if the sale was not PENDING in the DB (stale page). | By reading | Very low. |

Ruled out by reading: `readPayload` (omits, never nulls), `parseAllocationsFromForm`, the
`UpdateSaleDto` `PartialType` inheritance (nested `@Type`/`@ValidateNested` survive, scratch test),
the Redis date revival (`redis.service.ts:139` rebuilds `Date`, so the cached `Match.date` still has
`getTime`), `applySaleWrite` (ran fine with history), dependabot 2026-12-01 backend bumps (patch
only: nest 12.6.0 -> 12.6.3, swagger 12.1.2 -> 12.1.3), PSG-71 form/fail behaviour.

Consequence: the true cause cannot be named from the repo alone. Confidence that the cause is
one of rows 1 and 2: about 60 percent. Confidence it is an upstream non-2xx the user's UI hides:
near 100 percent. The cheapest decisive evidence is the Railway log line for `POST /sales/update`
at the time of the failure (Nest logs unmapped 500s; mapped 4xx carry the code in the response),
or the same click after the fix below.

## Design

Make every API refusal readable and diagnosable, and fix the one deterministic defect found (a
session-expiry save lands on a dead-end message). Do not guess a backend fix before the cause is
known.

### 1. `web/src/lib/api-error.ts`

- `errorText(err: unknown, fallback: string): string`. Uses `isHttpError(err)` from
  `@sveltejs/kit` to read `err.body.message`, and also accepts a plain `Error`. Maps the known
  snake_case codes to user copy; an unknown code returns `fallback`, never the raw code. Any 5xx HttpError returns
  "Server error, please try again." regardless of body.
- Known codes (the ones sales/season actions can hit): `sale_after_kickoff`,
  `sale_invalid_status_transition`, `sale_gift_recipient_required`,
  `sale_gift_recipient_not_found`, `sale_gift_recipient_not_applicable`,
  `sale_invalid_allocations`, `sale_allocation_pass_mismatch`, `sale_not_found`,
  `match_not_found`, `sale_listed_price_required`, `sale_listed_price_not_applicable`.
- `sale_allocation_pass_mismatch` copy names the cause: "A pass on this sale belongs to a different
  season than the match. Set its tickets to 0 or fix the pass, then save again."

### 2. Session expiry

In every action `catch`, `isHttpError(err, 401)` redirects to `/login?next=<current path>`
instead of returning `fail`. (`api()` already deletes the cookie on 401.)

### 3. Diagnosability

On any caught `HttpError`, log `status`, `apiMessage` (`body.message`) and the action name through the web
`Logger` (`web/src/lib/logger.ts`, goes to `wrangler tail`). The user-facing message stays
human-readable; the status is what future reports lack.

### 4. Apply to all actions that share the pattern

`sales/+page.server.ts` (update, delete, create), `sales/[saleId]/+page.server.ts` (update,
delete), `sales/new/+page.server.ts`, `season/+page.server.ts` (3 actions). Admin matches and
login/register are out of scope (different shapes, no user-facing code mapping needed).

## Out of scope (not built, notes only)

- Past-match PENDING sale guard in `isStatusAllowed` and hint copy.
- Cross-season legacy allocation fix (backend).
- Web refresh-token flow for long-lived tabs (product call).
