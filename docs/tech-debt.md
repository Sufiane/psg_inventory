# Tech debt & deferred decisions

Things found while working on something else, deliberately not fixed at the time. Each
entry says what it is, why it was deferred, and what acting on it would cost — so the
decision can be re-taken later with the same information, instead of re-derived.

Add an entry when you find something real but out of scope. Delete it when it's done.


## Edit drawer shows pre-invest profit while rows show net (PSG-87)

Sales table rows now show net (`profit - invest`, PSG-82). The edit drawer in
`web/src/routes/(app)/sales/+page.svelte` still renders `editSale.profit` in the SOLD
summary, the Mark sold button and the revert confirmation, so a row and its drawer can
disagree. Deferred because the drawer was out of scope for the Sales page redesign. Acting
costs swapping three spots to `saleNet(editSale)` and relabelling.

## All-seasons sales list is unbounded (PSG-85)

`GET /sales` returns every sale with allocations and gift joined, no pagination, and the
Sales page "All seasons" tab now loads it in one call. Deferred because the page totals
and tab counts are computed client-side over the full list, so paging needs server
aggregates; payload is about 100-200 KB after several seasons. Acting costs backend
pagination plus an aggregate endpoint, plus web changes (two tickets). Trigger: p95 payload
over about 1 MB or a user with thousands of sales.

## Web still resolves `$lib` through the deprecated `config.alias` (PSG-116)

SvelteKit 3 removed the built-in `$lib` alias. The kit 3 upgrade kept `$lib` and
`@psg/shared/*` working through `alias` in `web/vite.config.ts`, so web commands print a
`config_option_deprecated_alias` warning. Deferred because the replacement, `#lib` subpath
imports, needs an explicit file extension on all ~200 imports, which is too much churn for a
security bump. `@psg/shared` can't be a subpath import either, because it lives outside
`web/`. Acting costs a mechanical import rewrite, plus making `shared` a workspace dependency
of `web`.

## Open redirect on login/register `next` param (PSG-120)

The login and register flows redirect to the `next` query param without checking it is a
same-origin relative path, so a crafted link can send a user to an external site after
sign-in. Pre-existing, found while adding `/login?next=` redirects for PSG-119; deferred
because it is out of scope for that fix. Acting costs a small validator (accept only paths
starting with a single `/`, reject `//` and schemes) applied in both flows, plus tests.
