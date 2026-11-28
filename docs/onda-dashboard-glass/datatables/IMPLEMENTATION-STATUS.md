# Glass data tables — implementation status and handoff

Reference: `datatables-glass.html` (visual + interaction), `HANDOFF.md` “Prompt 10”.
Scope: Authors, Works (admin) and the five Reference Data tabs. No Git operations.

## Progress

- [x] Inventory, shared pieces, seven pages, tests (first session)
- [x] Browser: real signed-in app, `developer` role, built assets (live QA, 2026-11-28)
- [x] Defects found live: fixed and rechecked
- [ ] Items marked **unverified** below

## Live walkthrough (2026-11-28)

How: 1920×911 window, `fr` and `ar`, wallpaper photo mode. The window could not
be resized, so other widths were the same signed-in app in a same-origin frame.
Keys and clicks were mostly scripted DOM events.

| Live case | Result |
|---|---|
| Seven tables reachable through navigation | passed (developer; no denial) |
| Cards, headers, cells, actions, footer | passed, 7/7 |
| Columns menu: all columns of this role, primary locked, every toggle | passed, 7/7 |
| Restricted columns hidden from a lower role | **unverified** (developer sees all) |
| Saved columns across table switches and reload (Authors, Types) | passed |
| Comfortable / Compact (Authors 63 / 53 px, icon-only when compact) | passed |
| Sidebar collapse and expand refits (Authors, Works, Documents, Qualities) | passed. Documents “Règles” under the sticky actions (1280 px, sidebar open) -> **fixed**, see “Actions overlap fix” |
| Arabic 390 px: stacked rows, labels, actions, no overflow | **failed** (French values on the wrong side; also at desktop width) -> fixed, passed 7/7 |
| French 390 px alignment | Works author cell inset (CSS, both directions) -> fixed, passed 7/7 |
| Works filters with Back / Forward: URL, fields, chips, rows | passed (a filter change replaces the history entry) |
| “Works by this author” | **failed** (raw id) -> **partly fixed**. Arriving from Authors (tested: Vault Author One) still shows the id, because the default list excludes drafts and no row names the author. Field and chip show the name once a row carries it (draft filter); the query keeps the id. Rest: **missing contract** |
| Genuine empty state (Works default list is naturally empty) | passed |
| Slow visit: 6 skeleton rows follow columns and density, no empty flash | passed (Authors, Works, Colleges) |
| Loading -> populated, loading -> zero matches, clear recovers | passed |
| Latest request wins (Works status both orders; tab switch) | passed |
| Skeleton column widths | **failed** (# column and compact actions moved 8 px) -> fixed, passed on Authors (±1 px) |
| Browser network throttling | **unverified**: not available to the tools; requests were delayed by an in-page `XMLHttpRequest` wrapper |
| Per page 10, partial last page, filter returns to page 1 (Colleges) | passed |
| Create / edit sheets, five tabs: Cancel, Escape, focus return, no write request | passed (inline end in `fr` and `ar`). Some scripted readings caught the slide-in at its off-screen start; real clicks with reopen after about 1 s and 0.3 s showed the sheet on screen |
| Export labels: “this page”, “selection” | passed (labels only, nothing downloaded) |
| Photo mode contrast, Colleges, light / dark | passed: lowest sample 4.84 / 5.78 (header, selected and retired rows, secondary text, footer, column menu; background from screenshot pixels, text colour from CSS). Sticky header over scrolled rows: 6.23 / 7.13. Other tables not sampled |
| One Undo toast after publish / retire, restore after reload | **unverified**: no disposable record was authorised; nothing was changed |
| System theme, reduced motion | **unverified** |
| Reference: Authors, Works, Collèges headers; card width, toolbar, header row, footer | match (Works filter card is 23 px taller: the “creation date” label) |
| Reference: types, gestions, qualities, documents tabs | **no visual reference**: the prototype renders a placeholder for them |

Excluded contrast samples: in the scrolled screenshots the “retired” readings
(down to 1.03 light, 3.96 dark) are invalid. That row had scrolled out above the
header, the script’s occlusion test let it through, and it read toolbar pixels.
Retired rows are measured in the unscrolled screenshots only.

Checks after the last edit: `npm run test:unit` 93 files / 1531 tests passed;
`types:check` and `build` passed; ESLint and Prettier clean on the edited files
they cover. Both skip `components/ui`: with ignores off, ESLint reports nothing
on `GlassDataTable.vue`; Prettier flags `GlassDataTable.vue` and
`GlassDateRange.vue` (flagged lines not edited in this session, left as is).

Observed, not changed:

- A tab switch shows the outgoing table’s skeleton; the current tab moves on arrival.
- Works skeleton rows are 63 px, draft rows 59 px.
- Authors counts drafts; “Works by this author” opens a list that excludes them,
  so an author with only drafts lands on an empty result (owner decision).

## Actions overlap fix (2026-11-28)

Signed-in app, `developer` role, built assets, same-origin frame 855 px high.
Widths below are the frame’s viewport. Documents: 69 rows with `per_page=100`.

Step 1 (first pass): in the icons step, Documents cell padding 14 -> 8 px. Fixed
1280 px (before: `fr` 1024 / `ar` 1004 px minimum in a 939 px area, up to
71 / 51 px of rule tags covered), but the overlap returned below about
1267 px (`fr`) and 1247 px (`ar`).

Cause: the sticky actions column paints over whatever is scrolled under it, and
the unwrapped document key (`oeuvres_plastiques_graphiques`) was the widest
column, pushing the table into that stage.

Fix (`onda-glass-tables.css` only):

- **All glass tables:** the horizontal sticky rules are removed. A table still too
  wide after the icons step scrolls inside its viewport, actions in normal flow.
  `fit()` is unchanged; its `data-sticky` attribute now only goes with the
  viewport’s `tabindex=0` (the name and the component comment predate this).
- **Documents:** in the icons step the key column prefers 17rem and the key may
  wrap (minimum 14ch); cards (760 px and below) wrap it too. The 8 px padding
  stays: without it the key wrapped at 1280 (38 rows in `fr`).

| Documents, `fr`, sidebar open | Before | After (table / area) |
|---|---|---|
| 1280 | fits, one-line keys | 939 / 939, one-line keys |
| 1200 | sticky, 52 px text / 58 px tags covered | 859 / 859, 31 keys wrap |
| 1024 | not measured | 823 / 683, scrolls, nothing covered |

Verified on the build, Documents: 1280, 1200, 1024, 761, 390 px x `fr`, `ar`,
`en` x sidebar cookie open / closed x Comfortable / Compact. Text, tag and
control boxes never intersect the actions cell (initial and far-end scroll);
page overflow 0; no tag clipped; keys inside their cell; selecting the longest
key returns it whole. 761 and 390 px use the overlay sidebar. The table scrolls
at 1024 px (sidebar open) and at 761 px; sidebar closed, it fits at 1024 px.
Buttons: the scripted hit test passed 3 of 3 in 49 of 60 runs. The 11 misses
followed a `block: 'nearest'` scroll and the covering element was not recorded;
a centred re-probe (`fr`, Comfortable, 1024, 761, 390) passed. One real click (`ar` 1024) opened the edit
sheet, Escape closed it, nothing saved. A 69-character key set in the DOM (`fr`,
`ar`, sidebar open, Comfortable, all five widths) wrapped with nothing
covered.

Authors and Works, `fr`, old pinned rules injected into the new build:

| | Pinned (old) covered text and tags | In flow (new): first row’s buttons visible before scrolling |
|---|---|---|
| Authors 1280 (989 / 949) | activity 2 px, header 34 px | View 32 of 32 px, menu 6 of 32 |
| Authors 1200 (989 / 869) | activity 82 px, header 98 px | none |
| Works drafts 1280 (955 / 949) | nothing | 32 of 32 |
| Works drafts 1200 (955 / 869) | `ready` column 55 px | none |

After the fix, `fr` and `ar` at 1280, 1200, 1024: no intersection on either page.

Observed, not changed: one run (`en`, Compact, 761 px) read 1005 / 704 with no
step applied, so `fit()` had not run when it was measured (nothing covered); two
reruns gave the icons step.

Limitations:

- Trade-off: where a table overflows, the actions are reached by scrolling the
  table. At 1280 px, sidebar open, `fr`, Authors needs 40 px for the row menu.
- Keys can break inside a word (no break opportunity at `_` without markup).
- Not checked: Types, Gestions, Colleges, Qualities after the shared change;
  Authors and Works in `en`, Compact, cards; lengthened key in `en` and Compact;
  vertical sticky header outside Documents (too few rows to scroll); real
  browser window resize (frame only).

Checks: `npm run build` passed; Prettier clean on the stylesheet; ESLint has no
CSS configuration (file ignored). No component logic changed; unit suite not run.

## Pending owner decisions

- One-click publish / retire, confirmation when items are affected, then Undo.
- Reference create / edit forms as side sheets.

## Missing contracts (no backend support; controls not built)

- Works sorting (`sort`, `direction`); reference sorting.
- Authors storage filter (`storage`).
- Reference “Published” filter (`published`).
- Export of all filtered results.
- Name of the author in the Works filter when no row carries it (the page would
  need it as a prop, gated like the authors list).

Next command: sign in as a staff account with fewer permissions and open
`/admin/authors` and `/admin/referentiel/types`.

## Pieces

- `components/ui/glass-table/*` — page header, filter card and fields, table,
  columns menu, row actions, pager, highlight. ESLint **and Prettier** ignore
  `components/ui`; only the type check and tests cover it.
- `composables/useTablePreferences.ts` — `onda-dt:{user uuid}:{tableId}` holds
  column keys toggled and the density.
- `composables/useListFilters.ts` — one ticketed pending state per list
  (filters, sort, page, page size).
- `composables/useReferentielFlags.ts` — published switch / retire / restore,
  confirm on blast radius, undo.
- `css/onda-glass-tables.css` — all table styling and its tokens.

## Contract: reference control -> real data (reference-only items are NOT built)

| Reference | Real app | Decision |
|---|---|---|
| Authors: search, wilaya | `search`, `wilaya` params | built |
| Authors: storage-band filter | no param | **missing contract** `storage=low|mid|high` |
| Authors: sortable columns | `sort=activity|quota|oeuvres|files|name`, `direction` | built; wilaya not sortable |
| Authors: View / Edit / Email / Suspend / New author | only `authors.show` | View; “Works by this author” (`oeuvres?author={uuid}`, `oeuvre.list`) in the ⋯ menu; others absent |
| Authors: unfiltered total | not supplied when filtered | header pill only with no filter; no “of N” |
| Authors: quota colours at 80 / 95 % | `QuotaBar` uses 75 / 90 % | existing thresholds kept |
| Works: search, author, status, dates, À examiner | all real | built; dates filter **`created_at`**, labelled “creation date” |
| Works: sortable headers | no `sort` param (fixed order by `submitted_at`) | **missing contract** `sort`, `direction` |
| Works: `#id` subtitle, author email | sequential ids must not show; author email not sent | college name subtitle; name only |
| Works: Download / history / ask-more / Reject | no admin download; reject lives in Examine dialog | View + Examine only, no ⋯ menu |
| Reference: search, type, gestion, college, needs review | real per tab | built |
| Reference: “Published” filter | no param | **missing contract** `published=y|n|retired` |
| Reference: sortable headers | no param | **missing contract** |
| Reference: “n of total” | tab counts are every row | used |
| Reference: Published switch | PATCH `status` (`.deactivate`) | built; confirm when blast radius > 0; undo toast |
| Reference: Retire / Restore | PATCH `is_disabled` (types, colleges, members) | built; documents has no flag, gestions only `status` |
| Reference: Delete (+ disabled reason) | no destroy route anywhere | absent; real disabled reason used for enabling a college with no documents |
| Reference: edit sheet | existing edit and create dialogs | same forms, rendered as inline-end sheet |
| Bulk actions | no bulk endpoint | selection export only |
| CSV “all filtered results” | no export endpoint | **missing contract**; export is labelled “this page” / “selection” |
| Clear `.lg` glass on both cards | app rule: text-dense surfaces use `glass-strong` | `glass-strong`, for contrast |
| Retired rows faded with opacity | fails 4.5:1 | muted by text colour |
| Preview bar, state buttons, theme/lang demo | reference only | not built |

## Rollout candidates (not changed)

`admin/accounts/Index`, `admin/languages/Index`, `admin/authors/Show` (works list),
`author/oeuvres/Index`, `components/dashboard/DashboardRecentWorks`.
