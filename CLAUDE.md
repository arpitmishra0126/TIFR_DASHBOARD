# ICMR Neurodevelopment Dashboard - Project Context

## PROJECT PURPOSE

This is a live clinical/research dashboard for the ICMR Neurodevelopment Study.

The dashboard reads data DIRECTLY from REDCap.

Architecture:

REDCap API
→ FastAPI backend
→ in-memory normalization/aggregation
→ React + TypeScript + Recharts frontend

## ABSOLUTE ARCHITECTURE RULE

THERE IS NO DATABASE.

Do not introduce PostgreSQL, SQLite, SQLAlchemy, ORM persistence, or any other database.

REDCap is the source of truth.

Credentials are supplied through environment variables:

REDCAP_API_URL
REDCAP_API_TOKEN

Do not hardcode credentials or participant data.

---

## DEPLOYMENT (Render) - PREPARED 2026-09-01, NOT YET DEPLOYED

`render.yaml` (repo root) defines two Render services matching the existing
architecture exactly - no database service, no new backend logic:

- **`icmr-dashboard-backend`** - Web Service, `env: python`, `rootDir: backend`.
  Build: `pip install -r requirements.txt`. Start:
  `uvicorn app.main:app --host 0.0.0.0 --port $PORT` (existing entrypoint,
  unmodified). Env vars `REDCAP_API_URL`, `REDCAP_API_TOKEN`,
  `CORS_ALLOW_ORIGINS` are `sync: false` (must be entered manually in the
  Render dashboard - never committed); `ENVIRONMENT=production` and
  `LOG_LEVEL=INFO` are set inline (non-secret).
- **`icmr-dashboard-frontend`** - Static Site, `env: static`,
  `rootDir: frontend`. Build: `npm install && npm run build`. Publish:
  `./dist`. Env var `VITE_API_BASE_URL` (`sync: false`, manual) must be set to
  `https://<backend-service>.onrender.com/api/v1`. A catch-all rewrite
  (`/* -> /index.html`) is configured so direct navigation/refresh on any
  client-side route (e.g. `/registry`, `/health-screening`) doesn't 404 - 
  required because `frontend/src/main.tsx` uses React Router's `BrowserRouter`.

No application code changed to support this - `frontend/src/api/client.ts`
already reads `import.meta.env.VITE_API_BASE_URL` (falling back to
`http://localhost:8000/api/v1` only for local dev, never committed as a prod
value), and `backend/app/config.py` already supports multiple comma-separated
CORS origins via `CORS_ALLOW_ORIGINS`, so both localhost and the deployed
Render frontend URL can be allowed simultaneously.

`backend/.env.example` was cleaned up: removed a stale, unused
`DATABASE_URL` line left over from the pre-REDCap V1 scaffold (never read by
any current code - `app/config.py` has no such field); this was a
documentation fix only, not a behavior change. `README.md` was also
corrected to match this section (it previously described the obsolete
PostgreSQL-based V1 architecture).

Actual current routes (for reference - task briefs sometimes list slightly
different paths): `/`, `/registry`, `/demographics`, `/health-screening`
(page title "Child Illness History" since 2026-09-03 - route/path unchanged),
`/physical-activity`, `/screen-time`, `/dietary-intake` (new 2026-09-03),
`/assessments` (new 2026-09-03 - now the grouped instrument-catalogue hub),
`/neurodevelopment`, `/progress` (2026-09-03: removed from all nav menus,
still a working route reachable only by direct URL) - all under
`frontend/src/App.tsx`.

Verified before this config was written (2026-09-01): backend 105/105 tests
pass; frontend `npm run build` succeeds; a temporary local backend instance
confirmed live REDCap data on `/health`, `/overview`, `/registry`, all four
assessment-module endpoints, and both export endpoints (200 OK, real live
counts e.g. core assessment battery 32/212 at time of check - expected to
keep changing as REDCap data grows). No `.env` files are tracked in git
(confirmed via `git ls-files`); only `.env.example` is tracked.

Deployment itself (clicking deploy, entering secrets into Render) was
intentionally NOT performed - prepared for manual review/execution by the
user.

---

## CORRECT REDCAP PROJECT

Project:
ICMR Neurodevelopment Study

Project ID:
196

The application must use whatever REDCAP_API_URL and REDCAP_API_TOKEN are configured to access this project.

DO NOT hardcode PID 196 into business logic. (It appears only in code comments/docstrings as documentation of what was verified against live metadata - never in a conditional or as a request parameter.)

Previous PID 200 data was from the wrong project and must NOT be used.

Old values such as:

2157
172
122
70
67

belonged to the wrong project and must never be reintroduced.

---

## CURRENT REDCAP INSTRUMENTS

The correct project contains these 11 instruments (confirmed live
2026-09-12 via the REDCap `instrument` API):

1. Registration
2. SES
3. DSEQ
4. Child Illness History
5. PAQ-C
6. Dietary Intake
7. SSRS Parent
8. SSRS Child
9. SSRS Teacher
10. Assessment Tool Status (added 2026-09-11 - see below)
11. Anthropometry Assessment Form (added 2026-09-12 - see below)

The project is classic/non-longitudinal.

**PAQ-A → PAQ-C rename (fixed 2026-09-10):** the live REDCap Physical
Activity instrument was renamed on the REDCap side from "PAQ-A" (form
`paq_a`) to "PAQ C" (form `paq_c`) - confirmed via the REDCap `instrument`
API. REDCap auto-derives a form's completion field name from the form
name, so this also silently changed the completion field from
`paq_a_complete` to `paq_c_complete`. `paq_a_complete` was still hardcoded
in `CORE_BATTERY_INSTRUMENTS` (`live_field_map.py`) and
`build_physical_activity_analysis()` (`module_analytics.py`), so every
`LIVE_FIELDS`-driven record fetch (Overview, Registry, Physical Activity,
the Excel/CSV export) started failing with REDCap's `"The following values
in the parameter 'fields' are not valid: 'paq_a_complete'"` error, surfaced
to the frontend as a 502 on `/dashboard/registry` (and every other
endpoint, since they all share the same record fetch). Fixed by updating
the completion field to `paq_c_complete` in both places, and the display
label from "PAQ-A" to "PAQ-C" everywhere it represents the current live
instrument (`CORE_BATTERY_INSTRUMENTS`'s label, `CORE_BATTERY_DESCRIPTION`,
`build_physical_activity_analysis()`'s `instrument` field). The
`paq_item1_score`/`paq_item8_score`/`paq_total_score` REDCap-calculated
score fields were **not** renamed on the REDCap side and are unchanged.
The internal dict/route key `"paq_a"` (used to match instrument status
across `RegistryChild.instrument_status`, `ALL_INSTRUMENTS`,
`all_instrument_coverage`, and frontend code) was deliberately **left
as-is** - it's a stable internal identifier, never sent to REDCap, same
precedent as `core_assessment_battery` staying an internal key after its
own display-label rename. The Active Cases Excel export's own hardcoded
group header (`_GROUP_E = "E. PAQ-A"`) and Data Dictionary/Summary-sheet
prose in `export_service.py` were deliberately left saying "PAQ-A" -
out of scope for this fix, consistent with this export's established
precedent of frozen wording (see EXPORT FEATURE below) - only the CSV
export's `<Instrument> Status` column header changed automatically to
"PAQ-C Status" since it derives from the now-corrected shared
`CORE_BATTERY_INSTRUMENTS` label (not a separate hardcoded string).
Verified: backend 138/138 tests pass; the full live `LIVE_FIELDS` list
(336 fields, including `paq_c_complete`) is accepted by REDCap's record
export; `/api/v1/dashboard/overview` and
`/api/v1/dashboard/registry?limit=25&offset=0` both return 200 against
live REDCap (212 registered, PAQ-C 44/212 complete, matching the other
core-battery instruments' live completion counts).

Field-level content is mapped into the **dashboard modules** (Overview/Registry/Demographics/Progress) for **Registration** and **SES** only - the other 6 instruments still show only completion status there. Separately, the **Active Cases Excel export** (see EXPORT FEATURE below) additionally reads real acquired/derived field-level data from **DSEQ, Child Illness History, PAQ-C, and Dietary Intake** (approved per the 2026-08-26 field audit) - this is export-only and does not change any dashboard module or calculation. SSRS Parent/Child/Teacher remain completion-status-only everywhere (dashboard and export) - their item-level data is mostly empty in the live project today and was not approved for export. See `backend/app/ingestion/live_field_map.py` for the dashboard field-availability ledger and `backend/app/services/export_service.py`'s `ACTIVE_CASES_FIELD_SPECS` for the export's field-by-field documentation.

**Assessment Tool Status - 10th instrument added (2026-09-11):** a brand-
new live REDCap instrument, `assessment_tool_status`, discovered via a
fresh `instrument` API check while implementing this feature (it did not
exist in earlier sessions' 9-instrument audits). It is a simple
administration/status tracker - NOT the actual SANGIAN/VWM/DCCS/CD Task
outcome data (those 4 tools plus ASER remain unmapped "Under Development"
placeholders on the Assessments hub, unchanged by this addition). It has 9
independent `radio` fields, each confirmed live to share the identical
`1, a) Done | 2, b) Not Done` choice string:
- **SANGIAN** (6 fields): `pkb_1` (Padh Ke Batao), `ank_2` (Angkanit),
  `lkt_3` (Lottery Ka Ticket), `hp_4` (Her Pher), `cmc_5` (Chalo Mela
  Chale), `chmc_6` (Chor Machaye Shor).
- **VWM & Related Tasks** (3 fields): `vwm_1` (VWM Mallet Box Assessment),
  `dccs_2` (DCCS Assessment), `cd_3` (CD Task Assessment).
- Completion field: `assessment_tool_status_complete` (same REDCap
  auto-derived `<form_name>_complete` convention as every other
  instrument).

All 9 fields + the completion field were added to `LIVE_FIELDS`
(`ASSESSMENT_TOOL_STATUS_ITEM_FIELDS`/`ASSESSMENT_TOOL_STATUS_COMPLETE_FIELD`
in `live_field_map.py`). New `build_assessment_tool_status_analysis()` in
`module_analytics.py` (field-name -> English-display-name tuples:
`SANGIAN_ASSESSMENT_FIELDS`/`VWM_ASSESSMENT_FIELDS` - REDCap's own labels
are bilingual English/Hindi; only the English name is ever shown) computes:
- **Per-field item status** (`items`, 9 rows) - `done_count`/`not_done_count`/
  `valid_n` (= done+not_done, i.e. children who actually answered that
  specific field - blank is excluded from both counts, never treated as
  Not Done) / `completion_percent` (done/valid_n).
- **Per-domain status** (`sangian`/`vwm`/`overall`, the last pooling all 9
  fields) - for each child who answered *at least one* field in the
  domain, counts how many of that domain's fields are marked Done (0..
  field_count); `mean_done` is the mean of these per-child counts across
  such children (`valid_n`), and `completion_percent` is
  `mean_done/field_count*100`. A domain nobody has answered reports
  `mean_done`/`completion_percent` as `null`, never a fabricated 0 - same
  no-data convention as every other coded-score card in this app.
New `AssessmentDomainStatus`/`AssessmentToolItemStatus`/
`AssessmentToolStatusResponse` schemas; `LiveDashboardService
.get_assessment_tool_status()`; new endpoint `GET /api/v1/dashboard
/assessment-tool-status`. Frontend: new page
`frontend/src/routes/AssessmentToolStatus.tsx` at route
`/assessment-tool-status` - 3 compact KPI cards (SANGIAN/VWM/Overall,
value = `mean_done/field_count`, e.g. "4.5/6", sublabel = completion % +
n/N (%)) followed by a compact 9-row Done/Not Done/Valid N/Completion %
table, both using the same sharp/almost-square `--radius-sharp` (3px)
corner token introduced for Demographics. **This route is intentionally
not wired into the top nav or the Assessments hub** - the hub's
`InstrumentCoverageCard` is tightly coupled to `OverviewResponse
.all_instrument_coverage` (Registry/Overview/Excel-export's `ALL_INSTRUMENTS`
list), which this feature deliberately does NOT touch, to keep this
addition scoped to its own analytics module rather than rippling into
Registry's per-child instrument-status columns or the Excel export - same
"reachable by direct URL only" precedent already established for
Neurodevelopment and `/progress`. Add it to the hub/nav explicitly if a
future task asks for that. Tests: `test_assessment_tool_status_done_flag_and_item_breakdown`,
`test_assessment_tool_status_analysis_field_mapping_and_denominators`,
`test_assessment_tool_status_domain_with_no_respondents_is_none_not_zero`
in `test_module_analytics.py`, plus an endpoint shape test in
`test_dashboard_endpoints.py`. Backend: **147/147 tests pass**. Frontend
`tsc --noEmit` and `npm run build` both succeed. Live-verified: the
instrument is genuinely brand-new with 0/212 completions and no field data
yet - every card/row correctly shows "No data (0/212)"/`0%`/null, not a
fabricated value; denominator logic itself is covered by the unit tests
above using synthetic records.

**Assessment Tool Status added to Overview (2026-09-11, same day -
presentation/new-section only; the dedicated `/assessment-tool-status` page
above is unchanged):** a compact "Assessment Tool Status" section was added
to Overview, positioned directly below Study Snapshot and clearly separate
from it (own `SectionHeader`, own container) - Study Snapshot's own 4 cards
are byte-for-byte unchanged. Per an explicit correction to the first draft
of this section: **SANGIAN, VWM, DCCS, and CD Task are four genuinely
separate tests** - VWM/DCCS/CD are each backed by exactly one REDCap field
(`vwm_1`/`dccs_2`/`cd_3`), confirmed live, so they are **never** shown with
a fabricated "/3" denominator; only SANGIAN (which genuinely has 6 fields)
shows a "done sub-tests / 6" figure.
- **New backend field**: `overall_pooled` on `AssessmentToolStatusResponse`
  (`AssessmentPooledStatus` schema, `_pooled_assessment_tool_status()` in
  `module_analytics.py`) - sums `done_count`/`not_done_count` directly
  across the 9 already-computed per-field `items` (i.e. a genuine
  field-response-level completion rate: done responses / valid responses
  across all 9 fields), explicitly **not** a per-child participant
  denominator, per instruction. This is additive - the existing per-child
  `sangian`/`vwm`/`overall` domain fields (used by the dedicated page) are
  unchanged.
- **Overview card** (`Overview.tsx`, new `AssessmentToolStatusCard` local
  component + `.ats-*` CSS in `app.css`): one container, "Overall
  Assessment Tool Status" (`overall_pooled`, e.g. "11/15 (73.3%)") on top
  with a divider, then exactly 4 equal columns below - **SANGIAN** (from
  the existing `sangian` domain: mean sub-tests done / 6), **VWM**, **DCCS**,
  **CD** (each read directly from its own single item in `items` by key -
  `done_count`/`valid_n`/`completion_percent`, e.g. "18/44 (40.9%)") - no
  column says "Assessment" repeatedly, labels are exactly SANGIAN/VWM/DCCS/CD.
  Almost-square corners via the existing `--radius-sharp` (3px) token (same
  one introduced for Demographics); top accent bars reuse the existing
  `.snapshot-tone-blue/aqua/amber/violet` classes (no new color system). A
  domain/item with `valid_n === 0` renders "No data"/"—", never a
  fabricated ratio or 0%. Overview fetches `getAssessmentToolStatus()`
  alongside `getOverview()` in the same `useEffect`; a failure on this
  secondary fetch is swallowed (`setAssessmentToolStatus(null)`) so it
  cannot break or block the rest of the Overview page - the section simply
  doesn't render if the data isn't available. No other Overview section,
  the population filters, or any REDCap mapping/calculation/denominator
  was touched. Tests: `overall_pooled` assertions added to the existing
  `test_assessment_tool_status_analysis_field_mapping_and_denominators`
  and the `/assessment-tool-status` endpoint test. Backend: **147/147**
  tests pass. Frontend `tsc --noEmit` and `npm run build` both succeed.
  Live-verified: the instrument still has 0 live responses, so Overview
  correctly shows "No data" throughout this new section (screenshot
  confirmed layout/labels/dividers/corners render correctly even in the
  fully-empty state).

**Overview Snapshot corrected + Assessment Tool Status participant-level
denominator fix (2026-09-12, supersedes the "Core REDCap Instruments
Completed"/"DSEQ / Screen Time" Snapshot cards and the `overall_pooled`/
per-item-`valid_n`-based Overview ATS section columns above):** a senior
correction found the Overview ATS section mixed denominators inconsistently
(e.g. "Overall 179/198", "VWM 22/22", "DCCS 21/22", "CD 4/22" - each
denominator was a different in-flight respondent/field-response count, not
the registered population), and that the Snapshot row's "Core REDCap
Instruments Completed"/"DSEQ / Screen Time" cards duplicated the Assessment
Coverage grid below. Fixed with a new backend participant-level aggregate,
not a frontend relabel:
- **New backend fields** on `AssessmentToolStatusResponse`:
  `sangian_participant`/`vwm_participant`/`dccs_participant`/
  `cd_participant`/`overall_participant` (`AssessmentParticipantStatus`
  schema: `done_count`/`total`/`percent`). Computed by a new
  `_assessment_tool_participant_status(records, fields, total_registered)`
  in `module_analytics.py` - a child counts as Done only when **every**
  field in that test's group is answered Done (1) (SANGIAN = all 6 fields;
  VWM/DCCS/CD = their own single field; Overall = all 9 fields) - the same
  "done" definition Registry's own `_ats_group_status` already uses for the
  participant detail panel, just aggregated across the whole registered
  population here instead of per-child. `total` is always
  `total_registered`, never a sub-test count (SANGIAN's 6 fields are never
  turned into a participant denominator) or a per-field `valid_n`. This is
  purely additive - `sangian`/`vwm`/`overall` (mean-done-per-respondent),
  `overall_pooled` (field-response-pooled), and `items` (per-field) are
  byte-for-byte unchanged and still power the dedicated
  `/assessment-tool-status` page and Registry exactly as before.
- **Overview ATS section** (`AssessmentToolStatusCard` in `Overview.tsx`):
  "Overall Assessment Tool Status" and the SANGIAN/VWM/DCCS/CD columns now
  all read from `*_participant` (`atsParticipantColumn()` replaces the old
  `atsDomainColumn()`/`atsItemColumn()` split) - every figure is now
  literally "completed participants / total registered participants"
  (live-verified: SANGIAN 48/212, VWM 49/212, DCCS 47/212, CD 8/212,
  Overall 8/212 - Overall correctly lower than any single test since it
  requires all 9 fields Done for the same child).
- **Overview Study Snapshot**: the "Core REDCap Instruments Completed" and
  "DSEQ / Screen Time" cards were replaced with **"SES Completed"** (from
  the existing `overview.all_instrument_coverage` "ses" entry -
  `screening_rural_complete`, already denominated by `total_registered`,
  live-verified 58/212) and **"Assessment Tool Status"** (from
  `assessmentToolStatus.completion` - the existing REDCap
  `assessment_tool_status_complete` instrument-level flag, already
  denominated by `total_registered`, live-verified 49/212) - both show
  "Data unavailable" rather than a fabricated value if the secondary ATS
  fetch fails, consistent with this page's existing failure-isolation
  pattern. `core_assessment_count`/`dseq_completion` themselves are
  unchanged in `OverviewResponse` (other consumers - Assessment Progress
  funnel, the Current Data Signals DSEQ subtitle - still use them
  unaffected) - only which Snapshot cards render changed. The Registered/
  SSRS Snapshot cards and every other Overview section are unchanged.
- **Assessments hub rename**: `AssessmentsHub.tsx`'s `GROUPS` "registration"
  entry's `name` changed from "Baseline / Participant Information" to
  **"Total Registered Cases"**, `purpose` (subtitle) to "All registered
  study participants" - it still renders via the existing
  `InstrumentCoverageCard`/`all_instrument_coverage` "registration" entry
  (`registration_form_complete`), so it already shows the live, dynamic
  "212/212 (100%)" with no backend change needed; this card is Assessments-
  hub-only (Overview's own instrument grid explicitly excludes the
  "registration" key, unaffected).
- The dedicated `/assessment-tool-status` page's own 3 KPI cards (SANGIAN/
  VWM/Overall, `mean_done`/`field_count` format) were **not** touched -
  they're a different, previously-approved mean-per-respondent metric, and
  the "22/22"-style figures the correction referenced come from Overview's
  4-column section (fixed above), not this page.
Tests: `test_assessment_tool_status_participant_level_denominators_are_total_registered`
(new, `test_module_analytics.py`) + a `*_participant` shape/zero-value
assertion added to the existing `/assessment-tool-status` endpoint test.
Backend: **151/151** tests pass. Frontend `tsc --noEmit` and `npm run
build` both succeed. Live-verified against a local backend hitting live
REDCap (212 registered): SES 58/212 (27.36%), Assessment Tool Status
instrument completion 49/212 (23.1%), participant-level SANGIAN 48/212,
VWM 49/212, DCCS 47/212, CD 8/212, Overall 8/212, Total Registered Cases
212/212 (100%) - all read directly from the live API responses.

**"View common participants" panel added to the Overview ATS section
(2026-09-12, same day - additive UI/data only, every calculation above is
byte-for-byte unchanged):** a collapsed-by-default expandable bar was added
directly below the SANGIAN | VWM | DCCS | CD row inside `AssessmentToolStatusCard`
(`Overview.tsx`) - "▾ View common participants" (a chevron that rotates
90°->0° via a new `ats-common-toggle-chevron-open` class on click); clicking
again collapses it. When expanded it shows "Common participants: X" plus a
plain Child-ID-only grid list (no other participant field is exposed) of the
children Done on **all four** of SANGIAN ∩ VWM ∩ DCCS ∩ CD - or an explicit
"No participant is Done on SANGIAN, VWM, DCCS, and CD all at once." empty
state, never a fabricated list.
- **Backend**: a new read-only helper, `_assessment_tool_done_child_ids(records,
  fields)` in `module_analytics.py`, added **alongside** (not a refactor of)
  the existing `_assessment_tool_participant_status()` - it applies the
  identical "Done on every field in the group" predicate that function
  already uses, just returning the child-ID set instead of a count, so the
  four existing `*_participant` done-counts/percents are untouched. A new
  `AssessmentToolStatusResponse.common_participant_ids: list[str]` field
  (default `[]`) is the sorted intersection of the four groups' done-ID
  sets, computed once in `build_assessment_tool_status_analysis()` and
  passed through unchanged by `LiveDashboardService.get_assessment_tool_status()`.
  This does not touch `sangian`/`vwm`/`overall`/`overall_pooled`/`items`/
  any `*_participant` field, the completion calculation, or any REDCap
  mapping.
- **Frontend**: `AssessmentParticipantStatus`-adjacent addition to
  `liveDashboard.ts` (`common_participant_ids: string[]` on
  `AssessmentToolStatusResponse`); `Overview.tsx`'s `AssessmentToolStatusCard`
  gained local `useState` toggle state and the new panel markup only - the
  Overall/SANGIAN/VWM/DCCS/CD columns above it are unchanged. New CSS in
  `app.css`: `.ats-common-toggle` (subtle full-width bar, `--surface-2`
  background, top hairline border, matching the card's existing typography
  scale), `.ats-common-toggle-chevron`/`-open` (rotation transition),
  `.ats-common-panel`/`-count`/`-empty`/`-list` (a compact wrapping grid of
  bordered Child-ID chips, `max-height: 220px` with scroll for a long list).
Tests: `test_assessment_tool_status_common_participant_ids_is_intersection_of_the_four_tests`
(new, `test_module_analytics.py` - asserts the intersection excludes a
child Done on only 3-of-4 groups and confirms the four `*_participant`
done-counts are unaffected) + a `common_participant_ids == []` assertion
added to the existing `/assessment-tool-status` endpoint test. Backend:
**152/152** tests pass. Frontend `tsc --noEmit` and `npm run build` both
succeed. Live-verified against a local backend hitting live REDCap: the
four `*_participant` counts (SANGIAN 48, VWM 49, DCCS 47, CD 8) and
`overall_participant` (8) are numerically identical to before this change;
`common_participant_ids` returned 8 real child IDs (e.g. `06IND077G`,
`06IND163B`, ...) - coincidentally equal to CD's count on the current live
data (CD's done-set of 8 happens to be fully contained within the other
three groups' done-sets today), not a hardcoded or derived-from-displayed-
counts value.

**"View common participants" refined into a "Participant Assessment
Status" mini-section (2026-09-12, same day, supersedes the simple Child-ID-
pill-list panel above - every SANGIAN/VWM/DCCS/CD/Overall calculation
remains byte-for-byte unchanged):** the plain ID list was replaced with a
collapsed-by-default expandable mini-section, still triggered by the same
chevron bar (now labelled "Participant Assessment Status" instead of "View
common participants") directly below the SANGIAN | VWM | DCCS | CD row.
Expanded, it shows: (1) the unchanged "Common participants: X" summary
(still `common_participant_ids.length`); (2) a compact "Search Child ID"
text input, filtering across the **whole registered cohort**, not just the
common set; (3) a completion-count filter (All / 4/4 / 3/4 / 2/4 / 1/4 /
0/4 Complete); (4) a Child ID | SANGIAN | VWM | DCCS | CD | Status table
(✓/— per tool, Status = "4/4 Complete" or "N/4 Complete — Pending: <tools>")
- a scrollable, sticky-header table (`max-height: 260px`) instead of a
pill grid, matching the dashboard's existing table/near-square-corner
language.
- **Backend (additive only)**: a new `_assessment_tool_participant_statuses()`
  in `module_analytics.py` returns one row per registered child -
  `{child_id, sangian, vwm, dccs, cd}` booleans - using the **identical**
  "every field in the group is Done" predicate as the existing
  `_assessment_tool_participant_status()`/`_assessment_tool_done_child_ids()`
  helpers (kept as a separate read-only view, not a refactor of either).
  New `AssessmentToolParticipantStatus` schema +
  `AssessmentToolStatusResponse.participant_statuses: list[...] = []`
  (default empty, additive); `LiveDashboardService.get_assessment_tool_status()`
  passes it through unchanged. No existing field
  (`sangian`/`vwm`/`overall`/`overall_pooled`/`items`/any `*_participant`/
  `common_participant_ids`) was touched.
- **Frontend**: new `AssessmentToolParticipantStatus` type in
  `liveDashboard.ts`; `Overview.tsx`'s old inline common-participants toggle
  state was extracted into a new `ParticipantAssessmentStatusPanel`
  component (search/filter local state, `useMemo`-filtered rows, a pure
  `atsDoneCount()`/`atsStatusText()` re-derivation of the Status column from
  the four booleans - never a second completion definition) rendered inside
  `AssessmentToolStatusCard` in place of the old panel. New CSS replaces the
  old `.ats-common-panel*` pill-list rules with `.ats-pstatus-*` (search
  input, select, sticky-header scrollable table, responsive stacked
  controls below 560px) - the toggle bar itself (`.ats-common-toggle*`)
  is reused unchanged.
Tests: `test_assessment_tool_status_participant_statuses_row_per_child_matches_aggregates`
(new, `test_module_analytics.py` - re-derives all four `*_participant`
done-counts and `common_participant_ids` from the per-child rows and
asserts they match exactly) + a `participant_statuses` shape assertion
added to the existing `/assessment-tool-status` endpoint test. Backend:
**153/153** tests pass. Frontend `tsc --noEmit` and `npm run build` both
succeed. Live-verified against a local backend hitting live REDCap: all
four `*_participant` counts (SANGIAN 48, VWM 49, DCCS 47, CD 8),
`overall_participant` (8), and `common_participant_ids` (8 IDs) are
unchanged from before this refinement; re-deriving each of those four
counts and the common-ID set from the new 212-row `participant_statuses`
list reproduces them exactly (verified programmatically, not just visually).

---

## CORE ASSESSMENT BATTERY

Core Assessment Battery means ALL SIX of these instruments are complete for the same child:

- SES
- DSEQ
- Child Illness History
- PAQ-C
- Dietary Intake
- SSRS Parent

Completion is determined dynamically from the REDCap instrument completion fields.

REDCap completion value:

"2" = Complete

Do not hardcode participant counts.

---

## CURRENT LIVE DATA OBSERVATION

The current live project has approximately (checked 2026-09-03):

Registered: 212
Core REDCap Instruments Completed (formerly "Core Assessment Battery" internally, "Completed Assessment Set" in the UI - see 2026-09-03 REVISION section): 33
SSRS Child after Core instruments: 21
SSRS Teacher after SSRS Child: 0

These are LIVE observations, NOT constants.

They must always be calculated dynamically from REDCap.

The numbers may change as REDCap data changes.

---

## PROGRESSION LOGIC

Assessment progression is cumulative:

Registered
↓
Core Assessment Battery
↓
SSRS Child
↓
SSRS Teacher

SSRS Child count:

children who completed ALL six Core Assessment instruments
AND completed SSRS Child.

SSRS Teacher count:

children who satisfy the SSRS Child stage
AND completed SSRS Teacher.

Do not count later-stage instruments independently of the preceding stages.

---

## ACTIVE CASE DEFINITION (confirmed)

A child is an **active case** if `baby_status` (registration_form, binary Live/Dead radio) is **not** "Dead". A blank/unset status counts as active, since REDCap does not default a new record to Dead.

This is the only status-like field in the live project - there is no multi-state "active/withdrawn/lost-to-follow-up" field. Confirmed with the user 2026-08-26. Implemented in `backend/app/services/export_service.py` (`_is_active`).

---

## IMPORTANT DATA RULES

Never:

- hardcode participant counts
- create mock production data
- substitute unrelated REDCap variables
- assume a variable exists without checking metadata
- use PID 200 fields/data
- introduce a database
- modify backend architecture unnecessarily

If a metric is unavailable:

say it is unavailable.

Do not fabricate a value.

---

## 2026-09-03 REVISION - SENIOR REQUIREMENTS AUDIT + IMPLEMENTATION

A full audit (against live REDCap metadata/data, read-only) was run against a
senior stakeholder's requested revisions, then implemented. Backend
**121/121** tests pass (up from 105 - new tests cover the additions below);
frontend `tsc --noEmit` and `npm run build` both succeed. Verified live
against REDCap (212 registered) after implementation.

**Age**: replaced the old 0-4/5-9/10-14/15+ bands everywhere (Overview,
Demographics, the Demographics age filter) with study-specific exact-year
groups - "8 years" / "9 years" / "10 years" / "Other (outside 8-10 years)"
(only shown if non-zero) / "Unknown" (only shown if non-zero). Source is
still `child_dob` via the existing `compute_age_years`; the reference date
is unchanged ("as of today") since no REDCap metadata establishes a
different convention - this is now a single named constant
(`_AGE_REFERENCE_DATE` in `live_dashboard_service.py`) so it can be changed
to e.g. each child's `visit_date` later without touching bucket logic. This
remains a **flagged clarification item** - not resolved by this change.

**SES category labels**: Udai Pareek (`scr_pareek_category`) and BG Prasad
(`scr_prasad_category`) are REDCap `calc` fields, so the API never returns a
choice list for them - but both fields' own `field_note` text documents
named categories (confirmed live 2026-09-03: `"1=I Upper >43; 2=II
Upper-middle 33-42; 3=III Middle 24-32; 4=IV Lower-middle 13-23; 5=V Lower
<13"`, same convention for both fields). `app/ingestion/choice_maps.py` now
has `parse_calc_category_note()`/`build_calc_category_maps()`, which parse
this documented convention into a normal `{code: label}` map; the result is
merged into the same `choice_maps` dict used everywhere else
(`LiveDashboardService._load()`), so these two fields resolve to real text
labels ("Upper", "Upper-middle", "Middle", "Lower-middle", "Lower")
anywhere a category is displayed (Overview, Demographics), ordered by the
underlying numeric code (not alphabetically) via the new
`_ordered_labeled_category_distribution()` helper. No label is invented - 
a field_note that doesn't match the pattern yields no entry and the raw
code is shown unchanged (same fallback behavior as any other choice field).

**Overview - Child Illness History + DSEQ**: `OverviewResponse` gained
`chh_completion`/`chh_named_conditions`/`chh_general_flags` and
`dseq_completion`/`dseq_screen_time_distribution`, built by reusing the
existing `build_health_screening_analysis()`/`build_screen_time_analysis()`
 - no parallel calculation engine. Overview now renders two compact tables
("Reported Health Conditions, n (%)" / "Reported Health and
Medical-History Indicators, n (%)") and a "Distribution of Total Daily
Screen Time" chart, positioned between Study Progress and Data Collection
& Quality Status.

**Named/general CHH indicators - denominator model rewrite**: each item in
`named_conditions`/`general_flags` (`HealthScreeningResponse` and the new
Overview fields) changed from a bare Yes-count (`CategoryCount`) to a full
`ConditionIndicator`: `yes_count`, `no_count`, `dont_know_count`
(surfaced as its own bucket wherever a field's REDCap choices actually
include a "don't know"-shaped option - never inferred for fields that don't
offer it), `valid_n` (children who answered THIS question - the correct
percentage denominator), `asked_n` (children who completed the CHH
instrument - kept as a separate, non-substituted denominator), and
`missing_count` (`asked_n - valid_n`). `percent_yes` is `yes_count /
valid_n`, never `/ asked_n` or `/ total_registered`. New helpers:
`response_breakdown()`, `build_condition_indicator()` in
`module_analytics.py`.

**DSEQ ordinal ordering fix**: `module_analytics.py` gained
`ordered_category_counts()`, which orders a field's categories by REDCap
choice-code order (ascending) instead of `category_counts()`'s
descending-frequency sort, and includes every defined category at zero
count so the full ordinal scale is always visible. `q10_total_screen_time`
(DSEQ Screen Time page and the new Overview DSEQ section) now uses this - 
confirmed live: `<30min(8) → 30min-1h(12) → 1-2h(13) → 2-4h(1) → >4h(0)`,
correctly ascending instead of the old descending-by-count order. The
Active Cases Excel/CSV export's own Summary-sheet chart for this field is
**unchanged** (still frequency-sorted via `category_counts()`) - out of
scope, same precedent as the export's frozen "Core Assessment Battery"
wording.

**Dietary Intake dashboard (new)**: previously export-only. New
`build_dietary_analysis()` in `module_analytics.py` (reuses the existing
`DIETARY_LABELS`/`ordered_category_counts`), new `DietaryFoodItem`/
`DietaryIntakeResponse` schemas, new `LiveDashboardService.get_dietary_intake()`,
new `GET /api/v1/dashboard/dietary-intake` endpoint, new
`frontend/src/routes/DietaryIntake.tsx` page (route `/dietary-intake`) - one
compact chart per food group with n/N/% and category order preserved.

**Dietary Intake chart layout fix (2026-09-08)**: the 10 food-group charts
originally used `CategoryBarChart` (vertical bars, category labels along
the x-axis), which visibly overlapped/collided once the live REDCap
`die_*_freq` choice labels turned out to be long (and, per the "Known data
characteristic" note above, Hindi-only with no short English segment to
fall back on). Fixed by switching `DietaryIntake.tsx` to
`HorizontalBarChart` (labels on the y-axis, read normally, no rotation
needed) - the same shared component already used for the SES charts on
Overview/Demographics, not a new one-off chart. `HorizontalBarChart.tsx`
itself gained two capabilities, usable by any future caller, not just this
page: (1) an optional `labelWidth` prop (default `124`, unchanged for
existing callers) controlling the y-axis category column width, and (2) a
custom Y-axis tick (`makeCategoryTick`) that word-wraps a label to fit that
width using the new `wrapLabel()` helper in `chartHelpers.ts` (greedy
word-wrap; hard-splits a single overlong word instead of ever truncating),
replacing recharts' default single-line tick that let long text overflow
past the reserved axis width into the bars - which was the actual root
cause of the collision, not a sizing/margin issue. Row height scales with
however many lines the widest label in a dataset needs
(`DEFAULT_ROW_HEIGHT` 44px + 16px per extra wrapped line), so short labels
(e.g. Udai Pareek's "Upper-middle") still render identically to before -
this is backward-compatible for every other `HorizontalBarChart` caller.
New exported `computeHorizontalBarChartHeight(datasets, labelWidth)`
computes one shared height across *all* of a group's datasets at once (not
each chart sizing itself independently); `DietaryIntake.tsx` calls this
once for all 10 food items and passes the same `height` + `labelWidth`
(`FOOD_GROUP_LABEL_WIDTH = 190`) to every chart, so all 10 charts in
"Consumption Frequency by Food Group" share identical dimensions and
y-axis alignment. No REDCap field, calculation, denominator, category
ordering, or API response changed - `CategoryBarChart.tsx` is untouched
and still used as-is by Overview/PhysicalActivity/ScreenTime/Demographics.
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend files
touched.

**"Completed Assessment Set" → "Core REDCap Instruments Completed"**: this
UI label (Overview KPI card, Overview footnote, Assessment Progress funnel
stage + instrument-table title) is renamed again - the six-instrument
intersection is a genuine, justified dashboard-level grouping (it gates the
SSRS Child/Teacher funnel stages), so this name honestly describes what it
measures without implying a validated clinical milestone. Internal
identifiers (`core_assessment_count`, stage key `core_assessment_battery`,
`CORE_BATTERY_*` constants) are unchanged. The Excel/CSV export still says
"Core Assessment Battery" - unchanged, out of scope (same established
precedent as the prior rename).

**Terminology renames applied** (dashboard UI only - the Active Cases
Excel/CSV export's own headers/chart titles are deliberately unchanged,
same precedent as above):
- "Health & Screening" → "Child Illness History" (page title, nav item;
  route `/health-screening` and the API path `/dashboard/health` are
  unchanged - only user-facing text moved).
- "Average Total Daily Screen Time" → "Distribution of Total Daily Screen
  Time" (Screen Time page section + chart title; also used on the new
  Overview DSEQ section).
- Module-status badges (Health & Screening / Screen Time / Physical
  Activity / Dietary Intake pages) changed from an ambiguous `"{tier}
  coverage"` badge (e.g. "Partial coverage") to `"Instrument Completion:
  n/N (%)"`.
- PhysicalActivity.tsx's invented subtitle gloss "Physical Activity
  Questionnaire for Adolescents" (not present anywhere in REDCap metadata - 
  the live REDCap instrument label is literally "PAQ A") was removed and
  replaced with a neutral, metadata-accurate subtitle. No UI claim was
  added resolving whether PAQ-A or PAQ-C is the more age-appropriate
  version for this ~9-10-year-old cohort - that remains an open
  confirmation item for the study team, not a code decision.

**Assessment instrument structure**: `frontend/src/routes/AssessmentsHub.tsx`
(route `/assessments`) is the authoritative instrument catalogue - "Explore
each study instrument and its current data availability." Instruments are
grouped into 5 sections matching established study terminology: **Core /
Baseline** (Baseline/Participant Information, SES), **Health & Behaviour**
(Child Illness History, DSEQ, PAQ, Dietary Intake), **Social Functioning**
(SSRS Parent/Child/Teacher), **Cognitive / Developmental** (ASER, SANGIAN,
Visual Working Memory, DCCS, Colour Detection Task), **Anthropometry**
(Anthropometry/BIA). The 9 real instruments render as compact cards
(icon, name, one-line purpose, a derived status - "Completed" if
completed_count equals total_registered, "Data Available" if >0, else "No
Data Available" - plus `n/N (%)` and a thin proportion bar) built entirely
from the existing `/dashboard/overview` response's `all_instrument_coverage`
 - no new backend endpoint or field was added for this page. The 6
placeholder instruments render identically in card shape but as a button
showing only "Under Development"; clicking expands an inline panel reading
"Under Development / Data for this assessment is not currently available in
the dashboard" - no route navigation, no API call, no fake numbers. This
remains a UI/product-status representation only, not evidence any of the
six exist in REDCap.

**Navigation simplification (2026-09-03, third pass)**: the standalone
"Progress" primary nav item was removed - study progress is already
communicated via Overview's Study Snapshot + Assessment Coverage, and the
per-instrument completion now visible on the Assessments hub. The
`/progress` route/`AssessmentProgress.tsx` page and its
`GET /dashboard/progress` endpoint are **unchanged and still reachable by
direct URL** - same precedent as Neurodevelopment being nav-hidden-but-not-
deleted.

**Navigation simplification (2026-09-03, fourth pass - dropdown removed)**:
the "Assessments" topnav item is no longer a dropdown at all - top
navigation is now exactly **Overview | Registry | Assessments**, each a
plain link (`frontend/src/components/Layout.tsx`; the `QUICK_NAV` array and
outside-click dropdown state/logic from the third pass were removed, not
just hidden, since the hub page now fully replaces that role). Clicking
"Assessments" goes straight to the `/assessments` hub, which is the single
authoritative instrument catalogue. A `ASSESSMENT_ROUTES` list still keeps
the "Assessments" nav item visually active while browsing any individual
assessment page (Child Illness History, Screen Time, Physical Activity,
Dietary Intake, Neurodevelopment), computed manually against
`location.pathname` since a plain `NavLink` would otherwise only match
`/assessments` exactly.

**Overview cleanup (2026-09-03, fourth pass)**: the "Study Progress" funnel
card was removed from Overview entirely (it duplicated the Assessment
Coverage table's per-instrument numbers and the Snapshot's headline counts;
the dedicated `/progress` page - still reachable by direct URL - keeps the
full funnel view). Study Profile's three charts were rebalanced: Sex
Distribution and Age Distribution now share a `two-col` row (donut height
168, age chart height 190 - more compact, matching "balanced, not
oversized"), and SES Category (Udai Pareek) was moved to its own full-width
card below rather than squeezed into a three-column row, since its
descriptive category labels ("Upper-middle", "Lower-middle") and
end-of-bar "n (%)" labels need more horizontal room than a one-third
column reliably provides.

**Shared chart layout fix**: `frontend/src/components/HorizontalBarChart.tsx`'s
right margin was increased from 46px to 68px - the fix lives in the shared
component (used by Overview's and Demographics' SES charts alike), not as
a one-off page-level patch. The previous 46px margin was tight enough that
the trailing `"n (%)"` end-of-bar label (e.g. `"34 (16.0%)"`) could clip
against the chart's right edge, especially in a narrower column; this was
the root cause of the "squeezed" SES chart, not a ResponsiveContainer or
grid sizing defect.

**Known data characteristic - Hindi-only REDCap choice labels, resolved by
a frontend display translation (2026-09-10):** the 10 Dietary Intake
frequency fields' (`die_*_freq`) REDCap choice labels, plus the separate
`die_other_freq` item, are **Hindi-only** (no English segment at all,
confirmed live - unlike most other bilingual fields in this project, which
are "English/Hindi"). `choice_maps.py`'s English-segment extraction has
nothing English to extract for these, so the API still returns/resolves
these labels in Hindi exactly as REDCap defines them - **no backend
mapping, choice code, or stored value was changed**. Per an explicit senior
request that the dashboard present in English, `frontend/src/routes
/DietaryIntake.tsx` now has a small display-only lookup,
`FREQUENCY_LABEL_EN` (the 8 known Hindi choice strings -> English:
Daily/3-6 times per week/1-2 times per week/Once every 15 days/Monthly/
Once every 6 months/Annually/Rarely-Never), applied via
`toEnglishFrequencyLabel()` just before charting the 10 food-group
distributions and before rendering the Other Food Specified table's
Frequency column. A label with no match (should never occur for these 8
known categories) renders unchanged rather than disappearing. This is a
presentation mapping only - REDCap choice codes, the API's resolved label
text, category ordering, and every denominator/calculation are unchanged.

**Dietary Intake - portion size + Other Food Specified (2026-09-09,
implemented after a read-only inspection pass against the senior's
"portion-size x frequency" specification):**

A live REDCap metadata check of the `dietary_intake` form found each of the
10 standard food groups actually has **two** fields, not one:
`die_<group>_freq` (already mapped, `radio`, 8-level ordinal) and
`die_<group>_portion` (**not previously fetched at all** - `text`, free
text, field_note: *"Record local unit (e.g., cup, katori, piece, spoon)
and quantity"*, e.g. live values like `"100 gram"`, `"250"`, `"3Pc"`).
There is also a separate, 11th open-ended item - `die_other_specify`
(free-text food name), `die_other_portion` (free text), `die_other_freq`
(same 8-level scale) - gated by REDCap skip logic (`die_other_portion`/
`die_other_freq` only apply once `die_other_specify` is non-blank; a
group's own `*_portion` only applies when that group's `*_freq` isn't
"rarely/never"). None of these 13 fields were previously in `LIVE_FIELDS`,
so they were never fetched regardless of what REDCap held.

**Implemented** (derivable-only, per explicit instruction not to invent a
portion-size classification):
- All 13 fields added to `DIETARY_EXPORT_FIELDS` in `live_field_map.py`
  (feeds `LIVE_FIELDS`, so they are now actually fetched from REDCap).
- The 10 food groups' frequency distributions are **unchanged** - still
  frequency-only, still `ordered_category_counts()` against the same
  denominators. Portion-size text is fetched but **deliberately not
  charted, categorized, or cross-tabbed with frequency anywhere** - a true
  "portion x frequency" 100%-stacked bar would require bucketing free text
  with inconsistent units (grams vs pieces vs no unit) into invented size
  categories, which no REDCap convention defines. This is called out
  explicitly as a **pending, study-team-defined item** (not an omission)
  in both `DietaryIntakeResponse.notes.scope` and a short note on
  `DietaryIntake.tsx`'s food-group `SectionHeader`.
- New `build_other_food_specified()` in `module_analytics.py` (called from
  `build_dietary_analysis()`) + new `OtherFoodEntry`/
  `OtherFoodSpecifiedSummary` schemas + `DietaryIntakeResponse
  .other_food_specified` field: one entry per child who actually filled
  `die_other_specify` (real text only - names are never grouped/matched
  across children, since fuzzy-matching free-text food names would be the
  same kind of invented-convention problem as portion buckets), each with
  `food_name`, `portion`, `frequency`, and a `portion_status`/
  `frequency_status` of `"recorded"` / `"not_applicable"` (REDCap's own
  skip logic - not counted as missing) / `"not_answered"` (a genuine
  non-response). `DietaryIntake.tsx` renders this as a small
  Food Name/Portion Size/Frequency table (`.table-card`/`.data-table`,
  reused as-is - no new table component) below the 10 food-group charts,
  with an "N/total specified an additional food (%)" line above it and an
  explicit empty state if nobody has. Live-verified: currently **1/212**
  children have specified one (`"Dal Chahal roti Sabji"`, portion
  `"50 grams"`, frequency "1-2 times/week").
- **Naming distinctness preserved**: "Other Vegetables"/"Other Fruits"
  (2 of the 10 *standard* food groups, `die_other_veg_freq`/
  `die_other_fruits_freq`) are unrelated to this 11th open-ended item -
  `DietaryIntake.tsx`'s new section is explicitly labelled "Other Food
  Specified" with a note clarifying it is not a duplicate of those two
  groups.

**Bug fixed in `choice_maps.py::_primary_language_segment`** (shared by
every coded field in the app, not dietary-specific): it previously split
every choice label on the first `/` unconditionally. This is correct for a
genuine "English /Hindi" bilingual label, but the dietary/DSEQ frequency
scale's "rarely/never" option, `"शायद ही कभी/कभी नहीं"`, is **pure Hindi
with no English segment at all** - the `/` there is ordinary punctuation
inside one Hindi phrase, not a language separator - so the old code
silently truncated it to `"शायद ही कभी"` ("rarely"), dropping "/कभी नहीं"
("never"). Fixed by only splitting when the text before the first `/`
contains at least one Latin letter (i.e. there is an actual English
segment to isolate); a label with no Latin text before the `/` is now
returned whole. This does **not** change any existing bilingual field's
behavior (every real "English/Hindi" label has Latin text before the
slash, by definition) and does **not** fix the separately-documented,
still-open quirk where a genuine English segment with its own mid-word `/`
(e.g. `"1-2 days/week / <hindi>"`) still truncates at that first slash -
that stays exactly as before, locked in by
`test_parse_choice_string_still_truncates_english_segment_with_mid_word_slash`.
Live-verified: the "rarely/never" bucket now displays the full Hindi label
correctly across all 10 dietary frequency charts, including buckets with
large real counts (e.g. Flesh Foods 29/44, Eggs 27/44) that were
previously mislabeled.

Tests added: `test_live_field_map.py` (new file - the 13 fields are in
`DIETARY_EXPORT_FIELDS`/`LIVE_FIELDS`), 2 new cases in
`test_choice_maps.py` (Hindi-only label preserved whole; existing
mid-word-slash quirk unchanged), 1 new integration test in
`test_module_analytics.py` (`build_other_food_specified` - skip-logic
statuses, real-entry-only inclusion, denominators), plus an assertion added
to the existing `/dietary-intake` endpoint test. Backend: **138/138 tests
pass**. Frontend `tsc --noEmit` and `npm run build` both succeed.

**Remaining limitation (explicitly not resolved by this change)**: portion
size for the 10 standard food groups still has no categorical
representation anywhere in the dashboard - the "100% stacked bar of
portion-size x frequency" from the original specification requires the
study team to define a portion-size classification (unit conversion and/or
size buckets) before it can be built without guessing. Raw portion text is
now fetched into `records` but not yet exposed on `DietaryFoodItem` or
`DietaryIntake.tsx` for the 10 groups (only for the separate Other Food
Specified table, where it's shown as plain text, not categorized).

**Spacing/text cleanup (2026-09-09, same day - UI only, no
calculation/mapping change):** the gap between the Instrument Completion
badge and the "Consumption frequency by food group" heading used the
shared `.module-status-line` margin-bottom (`--space-5`/24px), which reads
as too generous now that the rest of the dashboard's above-the-fold
spacing has been tightened. Fixed with a page-scoped override,
`.dietary-intake-page .module-status-line { margin-bottom: --space-3; }`
(root `<section>` now carries a `dietary-intake-page` class) - scoped to
this page only, since `.module-status-line` is shared by Health &
Screening/Physical Activity/Screen Time too and those were left unchanged.
Also removed the long explanatory `note` text on that same `SectionHeader`
("Category order follows..."/"Portion size... pending a study-team-defined
classification") - no replacement text was added. The underlying
denominators, category ordering, completion count, and the pending-
portion-size limitation itself are all unchanged and still documented
above in this section and in `DietaryIntakeResponse.notes.scope` - only
this one on-page sentence was removed. `PageBackNav` ("Back"/"Back to
Home") is rendered by `Layout.tsx`, not this page, and was not touched.
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend files
touched.

**Food-group chart visual refinement (2026-09-09, same day - presentation
only, no data/calculation/mapping/category change):** the 10 food-group
charts felt heavily rounded and sparse (a lot of empty space around thin
bars). Fixed via two new **opt-in** capabilities on the shared components
already used dashboard-wide, not one-off styling for any single chart:
- `ChartCard` gained a `compact?: boolean` prop -> adds a `chart-card-
  compact` class (`app.css`): padding reduced to `space-3`/`space-4`,
  `margin-bottom: 0` (relies on `.chart-grid`'s own `gap` instead of
  double-spacing), border-radius switched to the existing `--radius-
  control` token (8px, sharper than the default `--radius-card` 14px -
  reusing an existing design-system value, not a new one), and the title-
  subtitle gap tightened. Every other `ChartCard` caller (Overview,
  Demographics, Health & Screening, Physical Activity, Screen Time,
  Assessment Progress, Neurodevelopment) omits this prop and is completely
  unaffected.
- `HorizontalBarChart` gained a `dense?: boolean` prop (also added to the
  exported `computeHorizontalBarChartHeight(datasets, labelWidth, dense)`,
  so the page-level shared-height calculation and the chart's own internal
  sizing can never drift apart). A new internal `GEOMETRY` table holds
  `normal` (unchanged: 44px row height, 26px bars, `[0,7,7,0]` radius, 30%
  category gap, `{top:4,right:68,left:0,bottom:4}` margin) vs `dense` (28px
  row height, 16px thinner bars, `[0,3,3,0]` smaller radius - no longer
  pill-shaped, 14% category gap, `{top:2,right:58,left:0,bottom:2}`
  margin), selected by the prop. Every other caller (Demographics' village/
  SES charts, Overview's SES chart) omits `dense` and renders exactly as
  before. Axis/tick typography, gridline styling, the `n (%)` end-of-bar
  `LabelList`, and the tooltip are all untouched.
- `DietaryIntake.tsx` passes `compact`/`dense` only on its 10 food-group
  `ChartCard`/`HorizontalBarChart` calls (`computeHorizontalBarChartHeight`
  called with `dense=true` too, so all 10 stay the same height as each
  other, per the existing shared-height convention). The category set (all
  8 frequency levels, including zero-count ones), category order, Hindi
  choice labels, denominators, and completion count are all unchanged -
  confirmed by re-reading the diff before considering this done: no
  `module_analytics.py`/schema/service file was touched. The separate
  "Other Food Specified" table section is unaffected (different markup,
  not a `ChartCard`).
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend files
touched.

**Vertical label/bar misalignment fixed (2026-09-09, same day - shared
`HorizontalBarChart` fix, verified with a real headless-browser render):**
the density refinement above caused some food-group charts (e.g. Dairy) to
show Y-axis category labels that didn't line up with their bars. Root
cause, confirmed by inspecting the live-rendered SVG DOM (not just static
reasoning - installed a scratch Playwright/Chromium instance and measured
actual tick/bar pixel positions): recharts' `<YAxis type="category">` has
no `interval` prop set, so it defaults to `interval="preserveEnd"` and
**silently drops ticks it estimates would collide** using its own generic
size guess - at `dense` mode's tighter 28px row height, this was dropping
up to half of a chart's 8 category ticks (measured: only 4 of 8 rendered
for Dairy). A category still got a bar (bars are driven independently by
`data`, unaffected by axis tick-skipping) but no tick of its own nearby -
reading exactly as "label between bars." Fix:
added `interval={0}` to `HorizontalBarChart`'s `<YAxis>` (unconditional,
not `dense`-gated - every category must always show its own label, so
this isn't a density-specific fix) forcing all 8 ticks to always render.
A separate, smaller issue found during the same measurement pass: even
with all 8 ticks present, each was consistently 4-5px off from its bar's
true center (baseline-anchored SVG `<text>` vs. the bar's geometric
center) - harmless at the old 44px row height, more visible at 28px. Fixed
by adding `dominantBaseline="central"` to the custom tick's `<text>` in
`makeCategoryTick()`. Re-measured after both fixes: every one of the 10
food-group charts' non-zero bars now aligns with its tick within 0-1px,
all 8 categories (including every zero-count one, e.g. Grains' 5 zero-count
rows) render with reserved row space and no bar, and the compact/dense
visual design, bar thinness/radius, colors, category order, and Hindi
labels are all unchanged - confirmed visually via saved screenshots of
Dairy, Grains (many zero-count rows), and Nuts and Seeds, plus a full-page
screenshot of all 10 charts together. No `module_analytics.py`, schema, or
service file was touched - this was a pure `HorizontalBarChart.tsx`
rendering fix, so it applies identically wherever this shared component is
used (Overview/Demographics' SES and village charts get the same
`interval={0}`/`dominantBaseline` correctness fix in `normal` mode too,
with no visible change there since they were never hitting recharts'
tick-skipping threshold in the first place). Backend: 138/138 tests pass
(unaffected). Frontend `tsc --noEmit` and `npm run build` both succeed.

**English chart labels + slightly more vertical row spacing (2026-09-10,
presentation-only, no data/calculation/mapping change):** two senior-
requested refinements, both scoped to Dietary Intake's charts:
- **English labels**: see the "Known data characteristic" note above -
  `DietaryIntake.tsx` now translates the 8 Hindi `die_*_freq`/`die_other_freq`
  choice labels to English for display via a local lookup
  (`FREQUENCY_LABEL_EN`/`toEnglishFrequencyLabel()`), applied to the 10
  food-group chart distributions and the Other Food Specified table's
  Frequency column. Backend/API/REDCap side is completely unchanged.
- **Row spacing**: `HorizontalBarChart.tsx`'s `dense` geometry (used only by
  Dietary Intake - confirmed no other page opts into `dense`) had its
  `rowHeight` raised from 28 to 32px and `categoryGap` from 14% to 20%;
  `barSize` (bar thickness) is unchanged, so this adds breathing room
  around each bar rather than enlarging the bars themselves. Both
  `computeHorizontalBarChartHeight()` and the multi-line tick renderer read
  the same `GEOMETRY.dense.rowHeight` constant, so row-height alignment
  (bars centered in their row, ticks matching their bar) stays exact - no
  separate fix needed. Since `dense` is Dietary-Intake-only today, no other
  page's charts are visually affected by this change.
Re-verified visually via a full-page headless-browser screenshot against
live REDCap data: all 10 food-group charts show English labels, all 8
categories (including zero-count ones, e.g. Grains' zero-count rows) still
render with reserved row space, bars remain aligned with their labels, and
the extra vertical spacing is clearly visible without reintroducing the
excessive whitespace the earlier density pass had removed. Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched
(backend: 143/143 tests still pass, unaffected).

**Rebuilt around 100% stacked frequency bars, replacing the Instrument
Completion heading (2026-10-29):** per a senior spec, the page's primary
visualization changed from 10 plain horizontal bar charts (one bar per
category, sorted by REDCap choice-code order) to **one 100% stacked
horizontal bar per food group** - all 8 frequency categories shown as
proportional segments of that food group's own valid-response total, with
a shared legend, a hover/focus tooltip per segment, and a collapsed-by-
default expandable breakdown table (all 8 rows, including zero-count ones,
plus the valid-response/missing counts) below each bar. The page's old
"Instrument Completion: n/N (%)" `StatusBadge` was removed from the
primary visual position; a plain secondary line, "Dietary Intake
Questionnaires Completed: {completed}/{total_registered}", now sits just
below the page subtitle instead - completion is no longer used as a proxy
for consumption frequency anywhere on this page.
- **Backend (additive/restructuring, not a new calculation)**: `module_
  analytics.py` gained `dietary_frequency_segments(records, field,
  choice_maps)` - computes each food group's 8 segments **directly from
  the field's own REDCap choice codes** (not by matching resolved label
  text), returning `{code, label, count, percent}` per category, ordered
  by ascending numeric code, with every code the field's metadata defines
  always present (zero-count included). `percent` is `count/valid_n*100`
  - the correct per-category denominator for a 100%-stacked bar, never
  `count/total_registered`. A raw stored value is counted as valid **only**
  when it matches one of the field's own defined choice codes - a blank,
  missing, or unmapped/invalid code is excluded from both the segment
  counts and `valid_n`, never folded into any category (in particular,
  never silently counted as "Rarely/Never"). `build_dietary_analysis()`
  now calls this per food group instead of the generic `ordered_category_
  counts()`; `DietaryFoodItem.distribution` (schema) was replaced with
  `segments: list[DietaryFrequencySegment]` (`code`/`label`/`count`/
  `percent`) - `valid_n`/`missing_n`/`percent_valid` (coverage: valid_n/
  total_registered) are unchanged, so `StudyQuestionnaires.tsx`'s Dietary
  domain card (which only reads `field_label`/`valid_n`/`percent_valid`)
  needed no change. `live_dashboard_service.py` updated to construct
  `DietaryFrequencySegment` instead of `CategoryCount` for this response
  only - every other module's use of `CategoryCount`/`ordered_category_
  counts()` is untouched. Tests: `test_dietary_frequency_segments_
  excludes_invalid_code_from_denominator`, `test_dietary_frequency_
  segments_handles_zero_valid_responses_without_error` (new), `test_build_
  dietary_analysis_reports_per_food_group_distribution` (updated for the
  new shape + an invalid-code case) + a `segments` shape assertion on the
  existing `/dietary-intake` endpoint test. Backend: **192/192 tests
  pass** (up from 190).
- **Frequency-category color/label mapping moved to a shared, code-keyed
  source of truth**: new `frontend/src/lib/dietaryFrequency.ts` -
  `FREQUENCY_CATEGORIES` (8 entries, `{code, label, color}`) maps each
  REDCap choice **code** ("1".."8") to its English label and a fixed
  color, reusing 6 of the app's existing `--series-*` tokens plus one new
  token, **`--series-6`** (light `#a6472e` / dark `#c25a3f`, a rust/brick
  hue - added to both theme blocks in `app.css`, validated colorblind-safe
  via the dataviz skill's `validate_palette.js` alongside the other 7
  series colors). Mapping by the segment's own `code` (not by matching the
  backend's resolved Hindi label text, which the page's existing, unrelated
  `FREQUENCY_LABEL_EN` dictionary still does for the separate "Other Food
  Specified" table only) is the reliable source of truth - the 1-8 code
  convention across every `die_*_freq`/`die_other_freq` field was already
  confirmed live in this file's dietary-intake history (`_DIETARY_RARELY_
  NEVER_CODE = "8"`).
- **New component**: `frontend/src/components/StackedFrequencyBar.tsx` - a
  plain CSS flex bar (not recharts, matching the project's existing
  `ProportionBar`/`SplitBar`/`MonitorBar` convention for simple proportional
  bars), one `<div>` segment per non-zero category sized by its real
  `percent`, a 2px surface gap between segments, a value label shown only
  on segments >=9% wide (avoiding clutter on narrow slivers), and a hover/
  focus-triggered tooltip (CSS-only, `:hover`/`:focus-visible`, so it's
  reachable by keyboard too) showing the food group, category, child
  count, and percent. A food group with zero valid responses renders an
  explicit "No valid responses recorded yet" empty state instead of a
  blank/fabricated bar.
- **`DietaryIntake.tsx` rebuilt**: one shared `FrequencyLegend` (all 8
  categories, including zero-count ones, same fixed order/colors as every
  bar) rendered once above the food-group list rather than repeated per
  bar; each food group is a card with its label, `n = {valid_n} ·
  {missing_n} missing/no response` (missing reported separately, never
  folded into "Rarely/Never"), the stacked bar, and a `DetailDisclosure`-
  wrapped breakdown table (Frequency Category | Children | % of Valid
  Responses, all 8 rows always present, plus a footer row cross-checking
  the valid-response total against the registered cohort). The "Other Food
  Specified" section (separate open-ended item, already distinct from the
  "Other Vegetables"/"Other Fruits" standard food groups) is unchanged.
  Removed imports: `ChartCard`, `HorizontalBarChart`/`compute
  HorizontalBarChartHeight`, `StatusBadge` (all now unused on this page).
- **Food-group aggregation verified, not assumed**: confirmed live via
  `live_field_map.py`'s `DIETARY_EXPORT_FIELDS` that each of the 10
  standard food groups has exactly **one** `die_*_freq` field of its own
  (no multi-item food groups exist on this instrument) - so no aggregation
  rule was needed or invented; each group's bar/table reads that one
  field's own distribution directly.
Verified live against REDCap (213 registered, 155/213 Dietary Intake
complete at time of check): Grains 150/1/2/2/0/0/0/0 (sums to valid_n=155,
percentages 96.8/0.6/1.3/1.3/0/0/0/0 reconcile to ~100%); every one of the
10 bars/tables cross-checked the same way via a live `curl` + the UI's own
expandable table. Frontend `tsc --noEmit` and `npm run build` both
succeed. Verified via headless-browser screenshots in both light and dark
theme at 1440px (zero console errors) and 390px mobile (zero horizontal
overflow, legend wraps cleanly, bars/labels reflow without clipping).

**Denominator switched to the overall cohort (222), label changed to
"Assessment Status" (2026-10-30, `DietaryIntake.tsx` only - frontend
display change, no backend file touched, 192/192 backend tests
unaffected):** per senior instruction, every place on this page that
displayed a count against the live REDCap `total_registered` figure (212
or 213 at various points) now displays it against
`STUDY_ORIGINAL_ENROLLMENT` (222, `lib/studyCohort.ts` - same constant and
precedent as Overview/Health History's "denominate against the enrolled
cohort, not the live active count" rule) instead - same convention as
`percentOf(count, studyDenominator)` used elsewhere in the app, not a new
pattern.
- The secondary completion line was relabeled from "Dietary Intake
  Questionnaires Completed: {completed}/{total_registered}" to
  **"Assessment Status: {completed}/222"**.
- Each food group's "n = {valid_n} · {missing} missing/no response" line
  and its breakdown table's footer rows ("Valid responses (denominator)" /
  "Missing / no response") now compute `missing` locally as
  `222 - valid_n` (not the backend's own `missing_n`, which is still
  `total_registered - valid_n` internally) and their percentages via
  `percentOf(count, 222)` - so `valid_n + missing` always sums to exactly
  222 on this page. `item.missing_n`/`item.percent_valid` themselves are
  unchanged in the API response, simply no longer read for display here.
- "Other Food Specified"'s summary line ("N/total registered children
  specified...") now reads `{otherFood.valid_n}/222 (...%)`, recomputed
  locally instead of using `otherFood.total`/`otherFood.percent_valid`
  directly.
- The 100%-stacked-bar segment percentages themselves (each category's
  share of that food group's own `valid_n`) are **unchanged** - they were
  never denominated by `total_registered` in the first place, so this
  instruction doesn't apply to them.
Verified live: a full-page text scan (`body.innerText.match(/\b212\b/)`,
`/\b213\b/`) returned zero matches; "Assessment Status: 157/222" rendered
correctly; Grains' breakdown table footer showed "157 · 70.7% of cohort" /
"65 · 29.3% of cohort" (157+65=222); "Other Food Specified" showed
"1/222 (0.5%)". `tsc --noEmit` clean, `npm run build` succeeds, zero
console errors, zero horizontal overflow at 1440px.

---

## FRONTEND STRUCTURE

**Navigation redesign (2026-09-01, two passes):** the persistent left
sidebar was replaced with a **top navigation bar**
(`frontend/src/components/Layout.tsx`, rewritten; the collapsible-sidebar
mechanic and its ~270 lines of CSS were removed, not preserved as dead
code). A same-day follow-up pass restructured it into two stacked rows - 
brand identity on top, nav centered below - and trimmed the nav items:

```
ICMR Neurodevelopment Study Dashboard
     [ Overview | Registry | Assessments ▾ | Progress ]
```

*(superseded 2026-09-03, fourth pass - see "Navigation simplification" above:
the nav is now exactly `Overview | Registry | Assessments`, no dropdown, no
Progress item. The description below is kept for history/provenance.)*

- Row 1 (`.topnav-header-row`): brand mark/title (left), live-REDCap badge
  (right on desktop), mobile menu button (right, mobile only).
- Row 2 (`.topnav-links`): centered nav - Overview, Registry, Assessments
  dropdown, Progress. **"Exports" was removed as a separate nav item** - it
  pointed at the same `/registry` route as "Registry" already does, so it
  was redundant; there is still no separate exports page/route, and the
  Export Active Cases (Excel/CSV) buttons still live only on the Registry
  page, unchanged.
- "Assessments" is a click-toggle dropdown (closes on outside click, on
  navigation) listing **3** modules: Health & Screening, Physical Activity,
  Screen Time. **Neurodevelopment was deliberately removed from this nav
  list** (information-architecture decision only) - its route
  (`/neurodevelopment`), page component, and backend endpoint are
  completely unchanged and still fully reachable by URL; live-verified
  200 OK after this change. Do not delete or further hide it without being
  asked.

All 8 existing routes/paths are unchanged; only `Layout.tsx` and `app.css`
changed. Below ~900px, row 2 and the live badge hide and the mobile
hamburger menu (`.topnav-mobile-menu`) takes over, listing the same
(now-7-link) set flattened, Assessments as a labeled sub-group. No
horizontal overflow on narrow screens (nav wraps via `flex-wrap: wrap` on
desktop widths where it doesn't yet hit the mobile breakpoint).
**Header consolidation (2026-09-01, third pass):** `Topbar.tsx` (refresh
button, last-updated, theme toggle) moved from floating at the top of
`app-content` (a separate bar above every page's own `PageHeader`) into
`.topnav-header-row` itself, next to the brand and live badge - one
cohesive branded header instead of a page-content bar that felt like a
separate application shell. `Topbar.tsx`'s internal logic is unchanged
(still reads `useRefresh`/`useTheme` the same way); only where it renders
moved, plus its refresh-button label text was wrapped in a
`.refresh-button-label` span (structural only, no behavior change) so it
can be hidden below 900px - at that width the header keeps the refresh and
theme-toggle buttons as icon-only controls (functionality preserved) and
drops the last-updated text and nav links in favor of the hamburger menu.
Brand title truncates with an ellipsis rather than wrapping/overflowing on
very narrow screens.

**Header status-control vertical centering + timestamp contrast (2026-09-10,
CSS-only, no functional change; refined same day - see below):** the live
badge/last-updated/refresh/theme-toggle group in `.topnav-header-row` read
as pinned to the row's top edge. `.last-updated` gained
`color: var(--text-secondary)` (darker than the previous inherited
`--text-muted`) and `font-weight: 600` for stronger contrast against the
white header; the live badge and buttons' own colors/styling are
untouched.

The first attempt at the vertical fix used a `position: relative; top: 2px`
nudge on `.topnav-status`/`.app-topbar`. Measurement showed the group was
already within ~1px of `.topnav-header-row`'s true center (that row's
height is set almost entirely by the 34px theme-toggle button + its own
padding), so a pixel-offset hack was the only way to move it at all - it
didn't survive review. **Refined fix (same day):** real padding
redistributed between the header's two rows instead, with zero pixel
hacks and centering left entirely to the existing `align-items: center`:
`.topnav-header-row`'s padding is now top-biased, `1rem var(--space-6)
0.6rem` (was `0.65rem var(--space-6) 0.5rem`), and `.topnav-links`'
bottom padding was reduced by the exact same amount it grew by, `0.15rem
var(--space-6) 0.2rem` (was `0.15rem var(--space-6) 0.65rem`). Measured
before/after: `.app-topnav`'s total height is unchanged (96.6px both
times, sub-pixel rounding only); the status/control group's content now
sits a real, visible 5.6px lower with balanced padding around it (16px
top / ~10px bottom around the 34px-tall content, vs. the original tight
10.4px/8px); nav-link elements themselves (size, gap, position relative to
each other) are pixel-identical before/after - only the whitespace *below*
the nav-links row (before page content starts) shrank by the same ~7.6px
the status row gained, keeping the header's combined height fixed without
touching link items. `align-items: center` (unchanged, already present on
both rows) does the actual centering, so this holds responsively at any
viewport width, including the icon-only mobile layout below 900px.
Verified with headless-browser screenshots + `getBoundingClientRect()`
measurements before and after. Frontend `tsc --noEmit` and `npm run build`
both succeed; no backend files touched.

The dashboard should look like a polished modern clinical/research analytics dashboard, not a Streamlit/admin template.

**Loading/error state (2026-09-01):** every page that fetches live REDCap
data (Overview, Registry, Demographics, Assessment Progress, and all 4
assessment modules) now uses two small reusable components instead of the
old plain `<p className="loading-text">Loading…</p>` /
`<p className="error-text">...</p>` text:

- `frontend/src/components/StudyDataLoader.tsx` - a compact "study data /
  neural network" loader: an inline SVG hexagon-ring of 6 nodes with a
  looping dash animation tracing the ring (`.study-loader-flow`) and nodes
  that pulse in sequence (staggered `animation-delay`), plus "Loading study
  data" / "Connecting to live REDCap data…" / "Preparing dashboard" text
  (all overridable via props). Occupies only its own vertical space - no
  full-screen takeover. All animation is CSS-only, wrapped in
  `@media (prefers-reduced-motion: no-preference)`, so a reduced-motion
  preference yields a fully static hexagon instead of no loader at all.
  Animation duration is fixed regardless of how long the request takes - 
  deliberately does not escalate/intensify on a slow request.
- `frontend/src/components/DataLoadError.tsx` - the error state, now with a
  **Retry** button (reuses the existing `.refresh-button` style) that
  re-triggers that page's own fetch via a local `retryCount` state included
  in the page's `useEffect` dependency array. This does not call the
  global "Refresh data" REDCap-cache-busting action - it's a plain re-fetch
  of the same (possibly still-cached) data, appropriate for recovering from
  a transient network/request failure.

Old `.loading-text` CSS rule was removed (no longer referenced anywhere).
No REDCap API logic, dashboard calculations, or routes were touched - this
is purely a loading/error UI change, reused identically across all 8 pages
that fetch live data. Verified: frontend `tsc --noEmit` and `npm run build`
both succeed; a temporary local backend + `vite preview` of the production
build served the app with 200 OK and valid HTML. `StudyDataLoader` /
`DataLoadError` were already in place from this pass - a later refinement
pass (same day) reused them unchanged; no loader rework was needed.

**Loading state replaced with one shared full-screen loader (2026-09-11,
supersedes `StudyDataLoader` above - that component and its `.study-loader*`
CSS are deleted, not kept alongside the new one):** every page's in-content
hexagon loader was replaced by a single full-viewport branded loader,
`frontend/src/components/FullScreenLoader.tsx` (`<FullScreenLoader
message="..." />`) - `position: fixed; inset: 0; z-index: 1000` with a
fixed dark-navy background (`#0c1220`, the same navy used by the app's own
dark theme) and a small centered spinner (plain CSS `border-top-color`
rotation, wrapped in `@media (prefers-reduced-motion: no-preference)`) plus
one line of text - no sub-status line, no gradients. Colors are fixed, not
theme-toggled - a consistent branded loading screen regardless of the
user's light/dark preference. Because it's a fixed overlay above the
sticky header (`z-index: 30`), the header/nav are visually fully hidden
while it's shown, without needing to restructure `Layout.tsx`/routing -
they remain mounted underneath but are completely covered.

Every route that previously called `StudyDataLoader` now calls
`FullScreenLoader` with a page-specific message instead, still gated on
the exact same `!data` (or `!overview`) check as before - no artificial
delay, immediate transition once the fetch resolves, existing
`DataLoadError`/retry handling for the error path is completely
unchanged: Overview "Loading ICMR Neurodevelopment Study Dashboard...",
Registry "Loading Registry...", Assessments (hub) "Loading Assessments...",
Demographics "Loading Demographics...", Dietary Intake "Loading Dietary
Intake...", Child Illness History "Loading Child Illness History...",
Physical Activity "Loading Physical Activity...", Screen Time "Loading
Screen Time...", Neurodevelopment "Loading Neurodevelopment...",
Assessment Progress "Loading Assessment Progress...", Assessment Tool
Status "Loading Assessment Tool Status...". Registry's loader was
previously shown *inside* the already-rendered page (below the filter bar,
`{!error && !data && <StudyDataLoader .../>}`) rather than gating the whole
page - it now uses the same early-return pattern as every other route
(`if (!data) return <FullScreenLoader .../>`, moved before the page's own
`return`), so its initial load now also gets the full-screen treatment;
Registry's *existing* inline error banner for a refetch failure after data
has already loaded once (e.g. a failed filter change) is preserved exactly
as before (`{error && <DataLoadError .../>}` further down, unaffected) -
only the true "no data has ever loaded yet" case changed. No REDCap
mapping, API call, calculation, or the global "Refresh data" button's
behavior was touched - this is a loading-UI-only change. Verified via a
network-throttled headless-browser test (every `/api/v1/dashboard/*`
response delayed ~1.5s) that the loader text is exactly correct for fresh
load / Registry / Assessments, the header is visually fully covered during
load, and the page transitions immediately and correctly to full content
the moment data arrives (screenshots confirmed for all three, plus a
normal untouched Registry load showing the Quick Queries/filters/table
rendering correctly right after the loader clears). Frontend `tsc --noEmit`
and `npm run build` both succeed; backend untouched (147/147 tests still
pass).

**FullScreenLoader refined: DNA-strand spinner + translucent overlay for
in-app navigation (2026-09-11, same day):** two changes to `FullScreenLoader
.tsx` only - no other page file touched, no props added (still just
`message`):
- **Spinner**: the plain rotating ring was replaced with a compact
  (56x28px) two-strand "DNA" animation - 6 small dots per strand, blue/cyan
  (`#3fa9f5`) for strand A and pink/magenta (`#e05bb0`) for strand B, each
  dot bobbing vertically with a per-dot `animation-delay` so the row reads
  as a traveling wave rather than synchronized blinking; the two strands
  run in opposite phase so they visibly cross over, like a double helix
  viewed edge-on. Plain solid-color dots, no glow/gradient. Wrapped in
  `@media (prefers-reduced-motion: no-preference)` - a reduced-motion
  preference yields the two static rows of dots instead of no loader.
- **Overlay for in-app navigation**: a new session-lifetime flag
  (`appHasLoadedOnce`, a plain module-level variable in `FullScreenLoader
  .tsx` - not React state, not touching any other file) is set the moment
  a `FullScreenLoader` instance unmounts (i.e. the exact moment its page's
  data has just arrived and real content is about to render). Each new
  `FullScreenLoader` mount reads this flag once (`useRef`) to decide its
  own variant: the very first mount in a browser tab (nothing has ever
  loaded yet) renders fully opaque (`#0c1220`) as before; every later
  mount (a subsequent in-app navigation) adds the `.fullscreen-loader-
  overlay` modifier class instead - `rgba(9, 13, 24, 0.84)` (84% opacity,
  within the requested 80-88% range) plus a 3px backdrop blur, so the
  still-mounted header/nav (and, on a same-page data refresh, whatever of
  the page itself remains) stay dimly recognizable underneath rather than
  being fully hidden. This required no change to `Layout.tsx`, routing, or
  any individual page - the flag is entirely self-contained inside
  `FullScreenLoader.tsx`, satisfying "modify the shared loader only."
Verified via a network-throttled headless-browser test (dashboard API
calls delayed ~1.5s): initial load renders `class="fullscreen-loader"`
(opaque, confirmed via screenshot - solid navy, DNA dots + text only);
navigating to Registry and then Assessments both render `class=
"fullscreen-loader fullscreen-loader-overlay"` with the exact required
text, and the screenshot confirms the header/nav/Back buttons are visibly
present but dimmed/blurred behind the loader, with the DNA spinner and
white text as the clear visual focus; a follow-up screenshot after the
loader detaches confirms the destination page (Assessments hub) renders
its real content immediately, with no stuck or delayed state. No REDCap
mapping, API call, calculation, routing, or "Refresh data" behavior
touched. Frontend `tsc --noEmit` and `npm run build` both succeed; backend
untouched (147/147 tests still pass).

**Content trim for senior-facing readability (2026-09-01, same day):**
removed long implementation/governance-note paragraphs that were rendering
directly in the UI - e.g. Health & Screening's/Screen Time's
`data.notes.scope`, Physical Activity's `data.notes.scores`,
Neurodevelopment's `data.notes.scope`/`data.notes.ssrs_teacher` (dated
approval notes, Excel-export cross-references, field-availability caveats).
The underlying `notes` fields **still exist unchanged in the API
responses** (`backend/app/schemas/dashboard.py`) - only the frontend
`<p className="chart-card-note">{data.notes.x}</p>` lines that rendered
them were removed from `HealthScreening.tsx`, `PhysicalActivity.tsx`,
`ScreenTime.tsx`, `Neurodevelopment.tsx`. Also replaced the raw
full-precision score-range sublabel (e.g. "n=31/212 acquired (14.6%) ·
range 1.1111111111111112–1.5555555555555556") with a concise
"31 participants · 14.6% coverage" in `PhysicalActivity.tsx`'s and
`Neurodevelopment.tsx`'s local `scoreSublabel()` helpers - `percent_valid`
was already rounded server-side; only the unrounded `minimum`/`maximum`
range clause was dropped from display (those raw values are still in the
API response for anyone who needs them, just not shown on this page).
`SectionHeader`/`ChartCard` note props with genuinely interpretive text
(e.g. "DSEQ Q10, among children who completed the instrument") were kept - 
only internal-process/documentation-style paragraphs were removed.
Demographics' short per-chart notes (e.g. explaining Udai Pareek/BG Prasad
are numeric category codes) were left as-is - same day, out of scope for
this pass, and short/attached rather than a standalone long paragraph.

---

## PAGE RESPONSIBILITIES

### Overview

Study-level summary.

**Overview final refinement (2026-09-08 - supersedes the KPI list and section
set below):** the Study Snapshot KPI row was trimmed to exactly two cards - 
**Registered** and **Core REDCap Instruments Completed** (sublabel now reads
"X% of registered - current overall assessment coverage"). The standalone
SSRS Parent/Child/Teacher KPI cards were removed from Snapshot - they
duplicated numbers already shown per-instrument in the Assessment Coverage
table (`all_instrument_coverage` includes ssrs_parent/ssrs_child/ssrs_teacher
rows) and in the cumulative funnel on the still-reachable `/progress` page;
no calculation, field, or API response changed, only which KPI cards render.
A new compact `.snapshot-status-row` (reuses the existing `.live-badge` +
`.last-updated` classes) sits directly under the KPI row showing "Live
REDCap data" + "Last updated HH:MM:SS", sourced from the same `useRefresh()`
context Topbar already uses - this duplicates Topbar's badge only on wide
screens (where Topbar's own badge is visible in the header row) and is the
only place that status is visible below the ~900px breakpoint, where
Topbar's live badge and nav hide. The two former standalone sections "Broad
health signal" and "Broad screen-time signal" were merged into one
**"Current data signals"** section, rendered as a `chart-grid two-col` row
(previously two full-width stacked sections) - same underlying data/links,
just presented side by side; the Child Illness History card now shows only
the single top-ranked condition/indicator (`topReportedItems(..., limit=1)`,
was `limit=5` feeding a short list) since the section's job is one
descriptive signal, not a mini-list - full item-level detail is still
exclusively on `/health-screening`. The "Study Progress" funnel section
(already removed from Overview in an earlier 2026-09-03 pass - see the
REVISION section above) was **not** reintroduced. The Data Collection &
Quality Status panel's "Last refresh" stat was dropped (redundant with the
new Snapshot status row) - it now shows 3 stats instead of 4, and
`.status-stat-grid`'s CSS changed from a fixed `repeat(4, 1fr)` to
`repeat(auto-fit, minmax(170px, 1fr))` so the stat count can change without
a matching CSS edit. `DonutChart`'s height on the Sex Distribution chart was
changed from 168 to 190 to match the adjacent Age Distribution bar chart in
the same `two-col` row (both charts' cards stretch to the row's tallest
card via CSS grid default `align-items: stretch`; mismatched internal chart
heights left visible dead space under the shorter one). Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files were
touched, so backend REDCap mappings/calculations/API contracts are
unchanged - verify this is still true by inspecting `git status` before
trusting it in a future session, per the source-of-truth rule.

**Overview correction (2026-09-08, same day - Assessment Coverage restored
as cards, not a table):** the KPI-trim above made Overview feel too sparse
for senior reviewers, who need to see the study's instruments at a glance.
The 9-row Assessment Coverage **table** (added 2026-09-01, see the restore
bullet below) was replaced with a compact **instrument card grid** - the
same visual card used on the Assessments hub (icon, name, one-line purpose,
`StatusBadge`, `n/N (%)`, a thin proportion bar, and a "View assessment →"
affordance linking to that instrument's page). To avoid duplicating this
card's JSX/status-derivation logic across two pages, it was extracted into
a new shared component, `frontend/src/components/InstrumentCoverageCard.tsx`
(exports `InstrumentCoverageCard`, the `AvailableInstrument` type,
`deriveStatus()`, `STATUS_BADGE_TONE`) - `AssessmentsHub.tsx`'s previously
Hub-local `AvailableInstrumentCard`/`deriveStatus`/`STATUS_BADGE_TONE` were
deleted in favor of importing this shared version (`AssessmentsHub.tsx`'s
own behavior/output is otherwise unchanged - same `GROUPS` data, same
groups/placeholders). `AssessmentsHub.tsx`'s `GROUPS` constant is now
`export`ed so Overview can reuse the same instrument metadata
(name/purpose/route/icon) instead of a second hardcoded copy that could
drift out of sync; Overview computes `OVERVIEW_INSTRUMENTS =
GROUPS.flatMap(g => g.available).filter(i => i.key !== "registration")` - 
all 8 currently-mapped instruments (SES, Child Illness History, DSEQ /
Screen Time, PAQ / Physical Activity, Dietary Intake, SSRS - Parent/Child/
Teacher) **except** Registration/Baseline, which is intentionally excluded
since it's already the "Registered" Snapshot KPI card. The 5
Cognitive/Developmental + Anthropometry placeholder ("Under Development")
instruments are **not** shown on Overview - they remain exclusively on the
Assessments hub, per this correction's explicit instruction not to clutter
Overview with unavailable future instruments. These cards are summary/
coverage only (same `n/N (%)` + status as the table they replaced) - they do
**not** reproduce any instrument's detailed charts/tables, which stay
exclusively on that instrument's own assessment page. Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched.

**Overview Snapshot restored to 4 headline cards (2026-09-08, same day):**
the KPI row is now **Registered, Core REDCap Instruments Completed, DSEQ /
Screen Time, SSRS** - DSEQ uses `overview.dseq_completion.completed`/
`.percent` (the same `InstrumentCompletion` values already used in Current
Data Signals). **SSRS is one card, not three** - a local component in
`Overview.tsx`, `SsrsSummaryCard`, renders Parent/Child/Teacher as compact
rows inside a single card, fed by the same `ssrs_parent_count`/`_percent`,
`ssrs_child_count`/`_percent`, `ssrs_teacher_count`/`_percent` fields the
original (pre-2026-09-08) 5-KPI Snapshot used - no new field, no
recalculation. A row with `count === 0` renders "No data available"
(currently the Teacher row, live) instead of "0/212 (0%)". This is a
coverage-only glance (n/N/% per stage) - it does not reproduce SSRS
item-level analysis, which stays on `/neurodevelopment`. This supersedes
the "trimmed to exactly two cards" wording earlier in this section's
2026-09-08 note above (that note's other points - merged Current Data
Signals, dropped "Last refresh" stat, `DonutChart` height fix - still
stand unchanged). SSRS Parent/Child/Teacher live counts also remain fully
available in the Assessment Coverage instrument cards and on `/progress`.

Current SSRS Child definition: `OverviewResponse.ssrs_child_count` and the
Assessment Coverage `ssrs_child` entry both count unique registered child IDs
with `ssrs_child_complete == "2"`, independently of the six-instrument core
intersection. Progression analysis remains cumulative and still gates the
SSRS Child and SSRS Teacher stages on the core instrument set.

**Study Snapshot visual refinement (2026-09-08, third pass - cards only,
no data change):** the 4 headline cards felt generic, so a dedicated
presentation was built for this row only (the shared `KpiCard.tsx` used
elsewhere - Neurodevelopment, Physical Activity, Demographics - was left
untouched, so this refinement can't affect those pages). New
`frontend/src/components/SnapshotMetricCard.tsx` exports
`SnapshotMetricCard` (Registered/Core/DSEQ - label caption on top, a large
tabular-nums value anchored toward the card's bottom via `margin-top: auto`
so every card's footer lines up, and - where applicable - a colored percent
pill using the card's own tone) and `SnapshotCardShell` (the same frame,
used by `SsrsSummaryCard` to hold the custom Parent/Child/Teacher body).
Each tone (`snapshot-tone-blue/aqua/amber/violet`, one per card) now drives
a **solid-color icon chip** (not just the earlier thin top accent strip,
which is kept but is no longer the only differentiator) - CSS in
`app.css`: `.snapshot-card`, `.snapshot-tone-*`, `.snapshot-card-icon`,
`.snapshot-card-label/value/percent/caption`. The SSRS breakdown now reads
as a designed composition, not plain rows: each rater gets an initial chip
(P/C/T), its own `n/N (%)` (or "No data available"), and a mini
`ProportionBar`, separated by hairline dividers (`.snapshot-ssrs-*` CSS,
replacing the flatter `.kpi-ssrs-*` classes from the prior pass, which were
removed as dead CSS). The long "Core REDCap Instruments Completed = SES,
DSEQ, ..." explanatory paragraph below the KPI row was deleted - that
definition is implicit in the per-instrument Assessment Coverage cards
below, and the paragraph read as a stray footnote rather than dashboard
copy. The Live REDCap / last-updated line (`.snapshot-status-row`) was
made visually secondary (smaller badge/text, reduced opacity) so it reads
as fine print under the now much stronger metric cards, not a peer of
them. No metric label text, field, calculation, denominator, or route
changed - this pass is presentation-only. Frontend `tsc --noEmit` and
`npm run build` both succeed; no backend files touched.

**Study Snapshot compacted (2026-09-08, fourth pass - supersedes the
"solid-color icon chip"/pill/bar styling above):** the third pass above
made the 4 cards too tall and visually empty, so the density was corrected
without removing any information. `SnapshotMetricCard` now renders one
compact block: an icon + normal-case title on one line
(`.snapshot-card-head`/`.snapshot-card-title` - no more all-caps label),
the value directly beneath with a small tight gap (`.snapshot-card-value`,
reduced from `2.15rem`/800-weight to `1.55rem`/750-weight - still clearly
the card's focal point, just not oversized), and one plain line of
supporting `n/N (%)` text (`.snapshot-card-support`, replacing the
`.snapshot-card-percent` pill and the separate `.snapshot-card-caption`
slot - `SnapshotMetricCardProps` now takes a single `support?: string`
instead of `percentLabel?`/`caption?`). The Core/DSEQ cards' support line
now reads the full `n/N (%)` (e.g. "33/212 (15.6%)"), not just the
percent, so the denominator stays visible without a second element.
`SsrsSummaryCard`'s rows dropped the per-rater initial chip and the mini
`ProportionBar` - each row is now one label/value line
(`.snapshot-ssrs-row`), matching the plainer density of the other three
cards; the "No data available" muted-italic treatment for a zero-count row
is unchanged. `.snapshot-card`'s fixed `min-height: 172px` and generous
`space-5`/`space-4` padding were removed in favor of tight `space-3`/
`space-4` padding and natural content height - the row's 4 cards still
end up equal height (CSS grid `align-items: stretch` on `.snapshot-row`,
unchanged), just at a much shorter natural height, so Study Profile now
appears noticeably sooner on the page. The left accent strip and icon
tint (`.snapshot-tone-*` - same 4 tones/colors) are kept but subdued: the
icon chip is smaller (22px, soft tone-tinted background instead of a
solid-fill glow) and the left strip is at 70% opacity - accent/identity is
still visibly present, just not decorative. No metric, field, calculation,
denominator, or route changed - presentation-only. Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched.

**Above-the-fold header tightened (2026-09-08, fifth pass - Overview
only):** the gap between the page header (eyebrow/title/subtitle) and
Study Snapshot was too generous, reading as a landing-page hero instead of
a dashboard. Overview's root `<section>` now carries a `overview-page`
class, and `app.css` adds scoped overrides right after the shared
`.page-header-subtitle` rule: `.overview-page .page-header` margin-bottom
`space-6` (32px) to `space-4` (16px), `.overview-page .page-header-eyebrow`
margin-bottom 12px to 6px, `.overview-page .page-header-subtitle`
margin-top 8px to 3px, and `.overview-page .section-header:first-of-type`
margin-bottom `space-4` to `space-3`. These are scoped to `.overview-page`
rather than edited on the shared `.page-header`/`.section-header` rules,
so every other route's header spacing is unchanged. Title font-size, all
colors, and the four Snapshot metric cards themselves are untouched - this
is spacing-only. `frontend/src/components/PageHeader.tsx` itself was not
modified. Frontend `tsc --noEmit` and `npm run build` both succeed; no
backend files touched.

**Snapshot status row removed + strip layout (2026-09-08, sixth pass -
supersedes the `.snapshot-status-row` references in the 2026-09-08 notes
above):** the "Live REDCap data" / "Last updated" line added under the
Snapshot cards (originally to cover the ~900px-and-below breakpoint where
Topbar's own badge hides) was judged a duplicate of the global header and
removed outright - that status now lives **only** in the global Topbar/
Layout header, on every breakpoint. `Overview.tsx` no longer destructures
`lastUpdated` from `useRefresh()` (still uses `version` to re-fetch on
refresh) and its local `formatTime()` helper was deleted as dead code.
Separately, the 4 Snapshot cards were restructured from a `kpi-row
snapshot-row` CSS grid of 4 independently-boxed `.snapshot-card` cards into
**one cohesive strip**: a single outer frame (`.snapshot-strip` - one
border/shadow/radius) containing 4 equal-width columns
(`.snapshot-strip-item`, replacing the `.snapshot-card` class on both
`SnapshotMetricCard` and `SnapshotCardShell`) separated by a hairline
`border-left` divider instead of a grid gap. Each column keeps its own
tone identity via a thin 2px **top** accent bar (`.snapshot-strip-item::
before`, replacing the old per-card left-edge bar, which read oddly once
cards shared one frame) - `.snapshot-tone-*`/`.snapshot-card-icon`/
`-title`/`-value`/`-support` class names and values are otherwise
unchanged, so this is a container/wrapper change, not a rewrite of the
card content. Below 760px the strip wraps into a 2x2 grid
(`.snapshot-strip-item { flex: 1 1 50%; }` with `nth-child` border rules)
instead of 4 stacked full-width rows. The gap between the strip and the
next section header ("Study profile") was tightened via
`.overview-page .snapshot-strip + .section-header { margin-top: space-5;
}` (24px, down from the shared `.section-header`'s default 44px), scoped
so it affects only the header that immediately follows the Snapshot strip.
No metric, calculation, denominator, field, or route changed - this pass
is layout/DOM-structure and CSS only. Frontend `tsc --noEmit` and
`npm run build` both succeed; no backend files touched.

**Overview restructure (2026-09-01, second pass - analytical layout):**
below the "Study snapshot" KPI row, the page now has four further
sections, each answering a distinct question (no section repeats another's
numbers in more than one additional format):

- **Study Profile** (new) - three compact charts using `OverviewResponse`
  fields that were already being fetched but not charted on this page:
  `sex_distribution` as a donut (new `frontend/src/components/DonutChart.tsx`
   - thin Recharts `Pie`/`Cell` wrapper matching the existing chart
  components' styling conventions; recharts was already a dependency, no
  new chart library added), `age_distribution` as a bar chart (existing
  `CategoryBarChart`, `mode="sequential"`), and
  `udai_pareek_category_distribution` as a horizontal bar chart (existing
  `HorizontalBarChart`) - the same data Demographics also charts, shown
  here as a compact population snapshot rather than the detailed page.
- **Assessment Coverage** - (superseded 2026-09-08, see the correction note
  above - now an 8-card `InstrumentCoverageCard` grid, not a table) the
  previous 9-row `CoverageBar` panel (9 large progress bars, visually
  repetitive) was replaced with a **compact table** (reuses the existing
  `.table-card`/`table.data-table` styling from the Registry page - no new
  table component) - one row per instrument:
  Assessment Instrument | Completed | Coverage | Status
  (`StatusBadge` for High/Partial/No Data). Still all **nine** live
  instruments from `all_instrument_coverage`, still each independently
  calculated from its own `*_complete` field - only the presentation
  changed, not the data or calculation. The old subtle
  Registration/Study Assessments/Social Skills Assessments row-grouping was
  dropped (a flat table doesn't need it); `CoverageBar.tsx` itself is
  unchanged and still used by the Assessment Progress page's own
  instrument breakdown (see below).
- **Study Progress** - unchanged: the `Funnel` component only (registered →
  Completed Assessment Set → SSRS Child → SSRS Teacher), reusing
  `ProgressResponse.stages`. (An earlier pass had already removed a
  duplicate 4-card `ProgressStageCard` KPI grid from this page - see prior
  entry below; `ProgressStageCard.tsx` remains intentionally unused in the
  codebase, kept pending an explicit dead-code-cleanup decision.)
- **Data Collection & Quality Status** - the compact `.status-stat-grid`
  panel (total instrument-completions collected, count at High coverage,
  count needing attention) plus the Partial/No-Data flag list. The stat grid
  originally also had a fourth "last refresh" stat - removed 2026-09-08 as
  redundant with the new Snapshot status row (see note above).

Do NOT duplicate detailed demographic analysis here.

Do NOT show the large Module Integration Status section on Overview.

Verified (this pass): backend **113/113** tests pass (unchanged - no
backend files were touched); frontend `tsc --noEmit` and `npm run build`
both succeed. Live-checked against REDCap (212 registered): sex 110
male/102 female/0 unknown, age buckets 0/188/24/0 across 0-4/5-9/10-14/15+,
Udai Pareek categories 3→7, 4→24, 5→1 - all read directly from the live
`/api/v1/dashboard/overview` response. The 9-row coverage table's live
values matched exactly: Registration Form 212/100%/High; SES, DSEQ, Child
Illness History, PAQ-A, Dietary Intake, SSRS Parent each 32/15.09%/Partial;
SSRS Child 17/8.02%/Partial; SSRS Teacher 0/0%/No Data.

**Assessment Progress page:** the duplicate 4-KPI-card row above the funnel
(same numbers as Overview's Snapshot) was removed - the page now opens
directly with the funnel, then the "Completed Assessment Set instruments"
6-row breakdown (unchanged calculation, now also shows `coverage_tier`).

**Assessment module pages (Health & Screening / Physical Activity / Screen
Time):** the standalone "Instrument Completion" `KpiCard` was replaced with
a compact `.module-status-line` (a `StatusBadge` + one line of text) above
each page's real analysis, so the page opens into its actual chart(s)
rather than a one-card preamble. Genuinely distinct KPIs on these pages
(PAQ-A's 3 score summaries, Screen Time's 3 yes/no items) are unchanged.
Neurodevelopment was left as-is - its per-instrument "children with any
data" KPI is a different metric, not a literal completion/tier card, so the
"remove the standalone Instrument Completion KPI" change doesn't apply
there.

#### UI TERMINOLOGY (updated 2026-09-03; originally 2026-09-01)

"Core Assessment Battery" is displayed as **"Core REDCap Instruments
Completed"** (renamed 2026-09-03 from the earlier placeholder "Completed
Assessment Set" - see the 2026-09-03 REVISION section above) in all
user-facing text on the Overview KPI cards, the new Overview footnote, and
the Assessment Progress funnel/stage-instrument-breakdown
(`frontend/src/routes/Overview.tsx`, `frontend/src/routes/AssessmentProgress.tsx`,
and the `ProgressStage.label`/`description` strings built in
`backend/app/services/live_dashboard_service.py::get_progress`/`get_overview`).
This name was chosen because the six-instrument intersection genuinely is a
dashboard-level "core instruments" grouping (it gates the SSRS Child/Teacher
funnel stages) - do not propagate it elsewhere without re-confirming (the
Active Cases Excel/CSV export in `export_service.py` intentionally still
says "Core Assessment Battery" - out of scope for this rename, left
unchanged). The underlying calculation
(all six of SES, DSEQ, Child Illness History, PAQ-A, Dietary Intake, SSRS
Parent complete for the same child - `CORE_BATTERY_COMPLETE_FIELDS`) is
**unchanged**; only the display label moved. Backend field/key names
(`core_assessment_count`, `core_assessment_percent`, stage key
`core_assessment_battery`) were deliberately left as-is - internal
identifiers, not user-facing text.

#### API - Overview instrument data (as of 2026-09-01)

`OverviewResponse` (backend/app/schemas/dashboard.py) carries two distinct
per-instrument breakdowns, both `list[InstrumentCoverage]` (`key`, `label`,
`completed_count`, `percent_of_registered`, and - added 2026-09-01 - 
`coverage_tier: "High"|"Partial"|"No Data"`, computed via the
**already-existing** `module_analytics.coverage_tier()` helper, same ≥50%/
>0%/0% thresholds already used by the 4 assessment-module endpoints and the
Excel export's DATA COVERAGE section - no new calculation logic was
introduced, only reuse):

- `instrument_coverage` - the original 6 Completed-Assessment-Set
  instruments only (SES, DSEQ, Child Illness History, PAQ-A, Dietary
  Intake, SSRS Parent). Still used by the Assessment Progress page's
  "Completed Assessment Set instruments" breakdown - unchanged.
- `all_instrument_coverage` - **new**, all 9 live instruments (adds
  Registration Form, SSRS Child, SSRS Teacher), each computed independently
  via `_all_instrument_coverage()` / `ALL_INSTRUMENTS` in
  `live_field_map.py`. Powers the new Overview "Assessment Instrument
  Coverage" panel. SSRS Child/Teacher here are **raw** independent
  completion counts (not gated by Completed-Assessment-Set membership like
  the cumulative `ssrs_child_count`/`ssrs_teacher_count` progression
  fields) - a deliberate difference from the funnel's cumulative logic,
  since this panel answers "how many completed this instrument on its own,"
  not "how many progressed through the pipeline."

`OverviewResponse` also still carries the standalone `ssrs_parent_count`/
`ssrs_parent_percent` fields (added same rename effort) - independently
computed from `ssrs_parent_complete`, not derived from the Completed
Assessment Set. No longer shown as its own top-level KPI card (see above);
its value is also the `ssrs_parent` row in `all_instrument_coverage`. Both
are computed from the same `_unique_ids_with_complete_field(records,
SSRS_PARENT_COMPLETE_FIELD)` call, so they can never diverge.

Verified: backend **113/113** tests pass, including
`test_overview_all_instrument_coverage_includes_all_nine_instruments`,
`test_overview_all_instrument_coverage_counts_are_independent` (uses fixture
record REC004 - `ssrs_parent_complete="2"` but incomplete Dietary Intake - 
to prove per-instrument counts never collapse into the Completed Assessment
Set aggregate), a zero-completion percent-formula check, and (2026-09-01)
`test_overview_all_instrument_coverage_includes_coverage_tier` +
`test_overview_instrument_coverage_includes_coverage_tier`. Frontend
`tsc --noEmit` and `npm run build` both succeed. Live-checked against
REDCap (212 registered at time of check): Registration Form 212/100%/High,
SES/DSEQ/Child Illness History/PAQ-A/Dietary Intake/SSRS Parent each
32/15.09%/Partial, SSRS Child 17/8.02%/Partial, SSRS Teacher 0/0%/No Data - 
all read directly from the live `/api/v1/dashboard/overview` response, not
asserted from memory. All 8 routes, both export formats (xlsx/csv), and
every dashboard endpoint re-checked with 200 OK against a live local
backend after the navigation/Overview redesign.

### Participants (Registry) - redesigned 2026-09-09 as a study-operations panel

`frontend/src/routes/Registry.tsx` is a **find -> filter -> understand -> act**
operational tool, deliberately distinct from Overview - no cohort KPIs/study
profile/coverage charts are duplicated here.

**Quick Queries** (`Study Operations` panel above the table) - actionable
filters, not KPI cards:
- **Assessment Follow-up** - children who cleared the Core Assessment Battery
  gate but haven't yet cleared SSRS Teacher (`progression_stage` in
  `{Core Assessment Battery, SSRS Child}`) - i.e. eligible/pending for their
  next pipeline stage. Same cumulative definition as the Assessment Progress
  funnel; no clinical/date rule invented (per this feature's explicit "do not
  hardcode a follow-up-window rule" instruction).
- **Incomplete Assessments** - Core Assessment Battery not yet complete
  (`core_battery_complete=false`).
- **Missing Instrument** - pick any of the 9 live instruments; shows
  participants NOT complete on it (`missing_instrument=<key>`).
- **Recent Visits** (renamed from "Follow-up Window" 2026-09-09 - same
  filter, label only) - a generic visit-date range filter
  (`visit_date_from`/`visit_date_to`) on the existing `visit_date` field - a
  user-driven date range, not a hardcoded "+N days" protocol rule.
- **Data Review** - registered children with an incomplete demographic
  profile (missing sex/village/age) - a data-quality flag, not a clinical
  rule.

Quick Queries compose with the normal filters (search/sex/village) and are
mutually exclusive with each other (selecting one clears any other active
quick query) - all sent as query params to the same `/dashboard/registry`
endpoint.

**Visual redesign (2026-09-09, presentation-only - no functional/backend
change):** the 5 quick queries render as large equal-width colored cards
(`.quick-query-grid`/`.quick-query-card`, 5-column grid collapsing to 3/2/1
below 1100/700/480px) - icon chip, title, one-line description, tinted
background matching each query's tone: Needs Follow-up = blue, Incomplete
Assessments = amber, Missing Assessment = green, Recent Visits = violet,
Data Review = coral (`--status-critical`). Selecting a card opens a
dedicated white **Active Query Panel** (`.query-control-panel`) below the
grid - icon/title/explanation header plus a divided control row for the
instrument selector (Incomplete Assessments/Missing Assessment) or date
range (Recent Visits); Needs Follow-up and Data Review show only the
explanation, matching their existing logic (no invented follow-up-window
rule). Page order is unchanged: cards -> active query panel -> Child
ID/Sex/Age/Village filters -> matching count + export -> participant table.
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend files
touched.

**Participant table**: Child ID/Sex/Age/Village plus a compact per-instrument
status view (✓/– dot per instrument: SES, DSEQ, Child Illness History, PAQ-A,
Dietary Intake, SSRS Parent/Child/Teacher) and a pipeline-stage `StatusBadge`
(Registered/Core Assessment Battery/SSRS Child/SSRS Teacher) - no long status
text. Row click opens a slide-over **Participant Detail** panel
(registration, status, visit date, pipeline stage, and the same per-instrument
list) - study-statistics-free, participant-level only.

**Participant Detail panel density fix (2026-09-09, presentation-only - no
functional/backend change):** the panel previously listed the 8 instruments
as a single-column text list, leaving most of the fixed-height side panel
visibly empty. It now has a bordered header (Child ID + Sex/Age/Village),
a "Participant Information" section (Registration/Status/Visit
date/Pipeline stage, unchanged data/fields), a divider, and an "Assessment
Status" section header showing an "N/8 completed" count computed client-side
from the same `instrument_status` map already on `RegistryChild`. The 8
instruments render as a 2-column grid of compact tiles
(`.registry-detail-instrument-grid`/`-tile`), each with the existing
`InstrumentDot` plus a "Completed"/"Not completed" line - a completed tile
gets a tinted green background (`--status-good-bg`) so the grid reads as a
scannable status board rather than a plain list, and naturally fills the
panel width/height instead of leaving blank space below a short list. No
REDCap record-URL action was added - no per-record REDCap web URL is
available anywhere in the API response or frontend config (confirmed via
`RegistryChild`/`config.py`), and the task explicitly disallowed inventing
one; add this only if a real record-URL source is confirmed later. Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched.

**Result count**: shown above the table/export bar as "N matching
participants" whenever any filter/quick query is active, "N registered
participants" otherwise.

**Query-result evidence for instrument-specific queries (2026-09-09,
presentation-only - no backend/filtering/mapping change):** when Incomplete
Assessments has a specific instrument chosen, or Missing Assessment is
active, the result now visibly ties the count to that instrument instead of
a bare number: a tinted `.registry-result-context` banner reads "N
participants with `<Instrument>` not completed" (never "Incomplete" - the
underlying REDCap completion field has no distinct not-started state, so
display wording deliberately says "not completed" everywhere), plus a small
`.active-filter-chip` (e.g. "DSEQ: Not completed"). The matching column in
the participant table (`th`/`td.registry-instrument-col-highlighted`) gets
a tinted background and bottom accent line so the reason those rows appear
is visually obvious - the ✓/– `InstrumentDot` markers themselves are
unchanged. Both the banner and the column highlight reuse the selected
quick query's existing tone color (`quick-query-tone-*` CSS custom
properties already defined for the Quick Query cards), so amber = Incomplete
Assessments, green = Missing Assessment - no new color system introduced.
Follow-up/Recent Visits/Data Review are not single-instrument queries and
intentionally show no column highlight or chip. **"Core Assessment
Battery" was relabeled to "Core Study Assessments"** in every user-facing
string on this page (quick-query descriptions, the query-control-panel
explanation text, the instrument dropdown's "Any ... instrument" option,
and the Stage column/detail-panel pipeline-stage badge via a new
display-only `displayStage()` helper) - the backend's actual
`progression_stage` value and the `progressionStage` query param sent back
to `/dashboard/registry` are untouched (`"Core Assessment Battery"` is
still the literal string the backend returns/expects; only the on-screen
label is remapped). This rename is scoped to Registry only - Overview/
Assessment Progress still say "Core REDCap Instruments Completed" per the
2026-09-03 rename in that section, unchanged. Frontend `tsc --noEmit` and
`npm run build` both succeed; no backend files touched.

**Export scoped to the current view**: both export buttons now read
"Export Active Cases (Excel/CSV)" when unfiltered, or
"Export matching participants (N) (Excel/CSV)" whenever a filter/quick query
is active - the current search/sex/village/quick-query state is passed as
query params to the export endpoints, so the downloaded file always matches
what the table currently shows (still scoped to *active* cases within that
filtered set - the Active Case definition is unchanged).

**Backend additions supporting this** (`RegistryChild` schema, additive only
- no existing field/calculation changed):
- `instrument_status: dict[str, bool]` - per-instrument completion for all 9
  live instruments (same keys as `ALL_INSTRUMENTS`), read straight from each
  instrument's own REDCap completion field.
- `core_battery_complete: bool` - same `CORE_BATTERY_COMPLETE_FIELDS`
  definition used everywhere else.
- `progression_stage` - same cumulative Registered -> Core Assessment
  Battery -> SSRS Child -> SSRS Teacher definition as the funnel.

New shared filter helper `_apply_registry_filters()` in
`live_dashboard_service.py` (search, sex, village, `missing_instrument`,
`core_battery_complete`, `progression_stage` [comma-separated list of exact
stage names], `visit_date_from`/`visit_date_to`, `data_review`) is used by
BOTH `get_registry()` and `get_active_cases_export()`/
`get_active_cases_csv_export()`, so "export the currently filtered result"
can never diverge from what the Registry table shows. New query params
mirrored on `/dashboard/registry`, `/dashboard/export/active-cases`, and
`/dashboard/export/active-cases.csv` in `api/routes/dashboard.py`. No REDCap
mapping, denominator, analytics/scoring calculation, or the Active Case
definition itself changed.

Verified: backend **127/127** tests pass (6 new registry-filter tests in
`test_live_dashboard_service.py`); frontend `tsc --noEmit` and `npm run
build` succeed. Live-checked against REDCap (212 registered, 44 currently
Core Assessment Battery complete): `instrument_status`/`core_battery_complete`/
`progression_stage` all present and correct on live records; `missing_instrument`,
`core_battery_complete`, `progression_stage` (including the comma-separated
form), and `data_review` filters all cross-checked against the live
`/dashboard/overview` counts; filtered Excel/CSV exports confirmed to contain
only the matching row count. UI interaction was not verified in a live
browser this session (no browser-automation tool was available) - verify
visually before relying on this for a demo.

**Assessment Tool Status added to Registry (2026-09-11):** the 10th
instrument (see the "CURRENT REDCAP INSTRUMENTS" section above) is now
part of Registry's table, filtering, participant detail panel, and the
Excel/CSV export.
- **Table**: a compact "ATS" column (`INSTRUMENT_COLUMNS` in `Registry.tsx`
  gained `{ key: "assessment_tool_status", short: "ATS", label:
  "Assessment Tool Status" }`), positioned right before "Stage" - the same
  generic loop that renders every other instrument column, so it reuses
  the exact same `InstrumentDot` ✓/– styling automatically, and is
  automatically included in the "Missing Assessment"/"Incomplete
  Assessments" instrument pickers (both driven by the same array) with no
  extra filter-logic code needed.
- **Backend**: `RegistryChild.instrument_status` is now built from a new
  `REGISTRY_INSTRUMENT_ENTRIES` tuple (`live_field_map.py`) -
  `ALL_INSTRUMENTS` plus `("assessment_tool_status",
  ASSESSMENT_TOOL_STATUS_COMPLETE_FIELD, "Assessment Tool Status")` -
  deliberately a *separate* tuple, not an addition to `ALL_INSTRUMENTS`
  itself, since that constant also feeds Overview's `all_instrument_coverage`
  (the Data Collection & Quality Status stats/flag list) - keeping them
  separate means Overview's instrument count/denominators are completely
  unaffected by this change, per the task's explicit "do not change
  unrelated UI."
- **Participant detail panel**: the generic "Assessment Status" tile grid
  now explicitly excludes `assessment_tool_status` (via a new
  `DETAIL_GRID_INSTRUMENT_COLUMNS` filtered list, so its "N/8 completed"
  count is unchanged) and a **separate** "Assessment Tool Status" section
  was added below it, showing the full label and the **four tests
  separately** - SANGIAN / VWM / DCCS / CD - each derived from that
  child's own raw Done=1/Not Done=2 REDCap codes via a new
  `RegistryChild.assessment_tool_status_detail` field (`dict[str, str]`,
  one of `"done"`/`"not_done"`/`"not_answered"` per test - a status label
  only, no score or denominator). New helpers in `live_dashboard_service
  .py`: `_ats_group_status()` ("done" only when every field in the group is
  answered Done; "not_answered" only when none are answered at all;
  "not_done" for anything else - an explicit Not Done, or a partial
  done/blank mix) and `_assessment_tool_status_detail()` (SANGIAN = all 6
  `SANGIAN_ASSESSMENT_FIELDS`; VWM/DCCS/CD = their own single field each,
  from `VWM_ASSESSMENT_FIELDS`).
- **Export** (`export_service.py`): `ASSESSMENT_INSTRUMENTS` (the CSV's
  `<Instrument> Status` columns, Excel Sheet 1 Group J's per-instrument
  Complete/Not Complete FieldSpecs, Sheet 2's Assessment Status table, and
  the Summary sheet's ASSESSMENT ACQUISITION/DATA COVERAGE tiers - all
  already written generically off this one tuple, no hardcoded column
  counts anywhere) now includes `("assessment_tool_status",
  ASSESSMENT_TOOL_STATUS_COMPLETE_FIELD, "Assessment Tool Status")` as a
  9th entry (comment updated from "8" to "9"). The CSV's mechanically-
  generated column name is "Assessment Tool Status Status" (the existing
  `f"{label} Status"` convention applied to a label that already contains
  the word "Status") - left as-is rather than special-cased, since no
  different column name was specified and every other column follows the
  identical convention. Two existing export tests updated to match:
  `test_csv_header_matches_approved_field_set` (new trailing column) and
  the renamed `test_assessment_instruments_cover_all_nine_non_registration_instruments`
  (was "...eight...").
Tests: 3 new/updated in `test_live_dashboard_service.py`
(`test_ats_group_status_done_not_done_and_not_answered`,
`test_assessment_tool_status_detail_covers_all_four_tests_independently`,
plus an assertion added to the existing `test_registry_instrument_status_and_progression_stage`)
and the 2 export test updates above. Backend: **149/149 tests pass**.
Frontend `tsc --noEmit` and `npm run build` both succeed. Live-verified:
the instrument still has 0/212 completions, so the ATS table column
correctly shows "–" for every child and the slide-over's four tests all
correctly show "Not answered" (never fabricated) - confirmed via
screenshots of both the table and the participant detail panel; the CSV
export's header correctly gained the trailing "Assessment Tool Status
Status" column against a live fetch.

**Village column removed from the main table + Anthropometry Assessment
Form added (2026-09-12):** two final Registry changes, both scoped exactly
as requested.
- **Village column removed from the participant table only**: the `<th>
  Village</th>`/`<td>{child.village}</td>` pair was removed from
  `Registry.tsx`'s main table (`table.registry-data-table`'s `nth-child(4)`
  left-align CSS rule, which targeted that column, was removed with it -
  Child ID/Sex stay left-aligned via `nth-child(1)`/`(2)`, Age stays
  centered as before). Village is otherwise **fully unchanged**: the
  Village filter dropdown (`villageOptions`/`distinctVillages`), the
  backend `village`/`village_name` filter param, the Participant Detail
  slide-over's village line, `RegistryChild.village`, and both Excel/CSV
  exports' Village column are all untouched - this was a display-column
  removal on one table only.
- **Anthropometry Assessment Form - 11th live instrument (see "CURRENT
  REDCAP INSTRUMENTS" above)**: confirmed live 2026-09-12 via the REDCap
  `instrument` API (form `anthropometry_assessment_form`) - brand new,
  0/212 completions, same auto-derived `<form_name>_complete` convention as
  every other instrument (`ANTHROPOMETRY_COMPLETE_FIELD =
  "anthropometry_assessment_form_complete"`, confirmed live). Per
  instruction, only this completion field is used - no individual
  measurement field was mapped or inferred from.
  - **Backend**: added to `REGISTRY_INSTRUMENT_ENTRIES` (`live_field_map.py`)
    as `("anthropometry", ANTHROPOMETRY_COMPLETE_FIELD, "Anthropometry
    Assessment Form")` - same "separate tuple, not `ALL_INSTRUMENTS`"
    precedent as Assessment Tool Status, so Overview's
    `all_instrument_coverage`/Data Collection & Quality Status stats remain
    completely unaffected (live-verified: still exactly the original 9
    keys). Added the completion field to `LIVE_FIELDS`. Also added to
    `export_service.py`'s `ASSESSMENT_INSTRUMENTS` (now 10 entries) as the
    10th non-registration instrument, so the Excel/CSV export's
    per-instrument Complete/Not Complete columns and DATA COVERAGE tiers
    stay consistent with the Registry matrix, same precedent as ATS's own
    addition - all generic, no hardcoded column counts.
  - **Frontend**: `Registry.tsx`'s `INSTRUMENT_COLUMNS` gained `{ key:
    "anthropometry", short: "Anthro", label: "Anthropometry Assessment
    Form" }` as the **final** entry (after `assessment_tool_status`, before
    the Stage column, which is rendered separately) - the same generic
    column loop renders it automatically in the table (`InstrumentDot`
    ✓/–), the Quick Query "Missing Assessment"/"Incomplete Assessments"
    instrument pickers, and (unlike Assessment Tool Status, which is
    excluded via `DETAIL_GRID_INSTRUMENT_COLUMNS`) the Participant Detail
    panel's generic "Assessment Status" tile grid too, since Anthro is a
    simple single Complete/Not-Complete instrument like SES/DSEQ, not a
    four-sub-test breakdown - its "N/8 completed" count on that panel is
    now "N/9" automatically (computed from the array length, not
    hardcoded).
  Final Registry column order: Child ID | Sex | Age | SES | DSEQ | CHH |
  PAQ-C | Diet | SSRS-P | SSRS-C | SSRS-T | ATS | Anthro | Stage.
Tests: `test_assessment_instruments_cover_all_ten_non_registration_instruments`
(renamed/updated from "...nine...") and `test_csv_header_matches_approved_field_set`
(new trailing "Anthropometry Assessment Form Status" column) in
`test_export_service.py`; an `anthropometry` assertion added to the
existing `test_registry_instrument_status_and_progression_stage` in
`test_live_dashboard_service.py`. Backend: **153/153 tests pass**. Frontend
`tsc --noEmit` and `npm run build` both succeed. Live-verified against a
local backend hitting live REDCap: `instrument_status["anthropometry"]` is
`False` for every child (0/212 live completions, correctly not fabricated)
and dynamically present on every registry record; `all_instrument_coverage`
still returns exactly its original 9 keys, confirming Overview is
untouched.

### Assessment Progress

Focus on:

Registered
→ Core Assessment Battery
→ SSRS Child
→ SSRS Teacher

Also show instrument-level completion coverage.

### Demographics & SES

Detailed population analysis.

Use available approved fields such as:

- Sex
- Age
- Village
- Udai Pareek
- BG Prasad
- Per-capita income
- Household size

Do not duplicate this entire analysis on Overview.

**Page redesign (2026-09-11, presentation/layout only - no REDCap data,
field mapping, SES category derivation, age/sex/village/income/household
calculation, denominator, or filter logic changed):** `Demographics.tsx`
was restructured from three equal-width cards + a loose KPI row into a
deliberate layout: **Row 1** (`chart-grid two-col`) Sex Distribution + Age
Distribution; **Row 2** (`chart-grid`, single child so it fills the full
width) Geographic Distribution; **Row 3** (`kpi-row ses-metric-row`) the
two compact SES KPI cards; **Row 4** (`chart-grid two-col`) Udai Pareek SES
Category + BG Prasad Category. `populationAnalytics.ts` (sex/age/village
derivation) and the `/dashboard/demographics` response are both untouched -
only how the same arrays are rendered changed.
- `CategoryBarChart.tsx` gained two **opt-in** props (every other caller -
  Physical Activity, Screen Time, Overview, PAQ-C - omits them and is
  byte-for-byte unchanged): `showPercent` (LabelList shows `"n (%)"` above
  each bar instead of a bare count, reusing the same `percentOf()` helper
  already used for the chart's tooltip) and `yAxisLabel` (an optional
  rotated Y-axis title). Demographics' Sex/Age charts pass both
  (`yAxisLabel="Number of children"`); Sex Distribution's "Unknown"
  zero-count category and Age Distribution's category set are unaffected -
  still whatever `populationAnalytics.ts` returns.
- The Udai Pareek/BG Prasad pair now shares one computed height via the
  existing `computeHorizontalBarChartHeight()` export (same shared-height
  convention already used by Dietary Intake's 10 food-group charts) so the
  two charts line up even though `_ordered_labeled_category_distribution()`
  only includes categories with at least one respondent - one chart having
  3 represented categories and the other 4 no longer produces mismatched
  card heights.
- **Removed the two technical implementation notes** ("Category labels
  (Upper/Upper-middle/...) are parsed from the REDCap calc field's
  `field_note` text" and "Category labels parsed the same way...") that
  were rendering directly on the Udai Pareek/BG Prasad `ChartCard`s - the
  backend `notes.udai_pareek_category`/`notes.bg_prasad_category` fields
  in `DemographicsResponse` still exist unchanged (same precedent as the
  2026-09-01 "Content trim" pass elsewhere in this file); only the frontend
  `note={...}` props reading them were removed, with no replacement text.
- The two SES metric cards (Mean Per-Capita Income / Mean Household Size)
  get the same sharper-corner/compact-padding treatment as the other
  pages' Key Scores rows, via a new scoped rule, `.ses-metric-row
  .kpi-card` (reuses the existing `--radius-control` token) - no other
  `.kpi-card` on the site is affected.
- Village labels, the Top-8-plus-Other logic, `n (%)` end-of-bar labels,
  category ordering, and the shared `HorizontalBarChart`/hover-stability
  fixes (from the earlier global chart-hover fix pass) are all unchanged -
  Geographic Distribution simply renders in a full-width card now instead
  of a cramped third of a three-column row.
Live-verified via a full-page headless-browser screenshot: Sex 110 Male
(51.9%)/102 Female (48.1%)/0 Unknown (row reserved, visible), Age 0/185/27
across 8/9/10 years, Geographic Distribution's 8 named villages + "Other
villages" 78 (36.8%) all readable at full width, SES KPIs "₹2,471 · n=53"
and "5.98 · n=53", Udai Pareek (Middle/Lower-middle/Lower) and BG Prasad
(Upper-middle/Middle/Lower-middle/Lower) both showing real descriptive
labels at matching chart heights, no technical note text visible anywhere.
Backend: 143/143 tests pass (unaffected, no backend file touched).
Frontend `tsc --noEmit` and `npm run build` both succeed.

### Assessment Modules

Health & Screening
Physical Activity
Screen Time
Neurodevelopment

Use actual REDCap instruments/fields when mapped.

Do not claim an instrument does not exist if it exists in PID 196.

**IMPLEMENTED as real analytics (2026-08-26)** - the Active Cases Excel export's "DOMAIN ANALYSIS" section (see EXPORT FEATURE below) was approved as the official V1 analytical specification, and these four pages now render real live data instead of a placeholder. Source of truth for every metric: `backend/app/services/module_analytics.py` - a shared calculation engine used by BOTH these dashboard endpoints and the Excel export's Summary sheet (export_service.py imports its low-level helpers and field-list constants from this module), so the two can never compute different numbers for the same metric. Population = **all registered children** (same convention as Overview/Demographics/Progress), not "Active Cases" (the export's newsletter-specific scope) - only the underlying arithmetic is shared, not the population filter.

- **Health & Screening** (`/api/v1/dashboard/health`, `HealthScreeningResponse`): Child Illness History instrument completion + 11 named-condition Yes-counts (asthma, heart disease, TB, diabetes, thyroid, anaemia, malnutrition, kidney, liver, recurrent infections, other) + 8 general-flag Yes-counts (currently ill, chronic condition, hospitalised, allergy, vision/hearing difficulty, seizures, developmental diagnosis). No other CHH fields (e.g. health rating, fit-for-assessment) are in the approved dashboard analysis - they're exported in the Excel sheet only.
- **Physical Activity** (`/api/v1/dashboard/physical-activity`, `PhysicalActivityResponse`): PAQ-C instrument completion + Item 1/Item 8/Total score summaries (REDCap-calculated fields `paq_item1_score`/`paq_item8_score`/`paq_total_score`; valid N/missing N/mean/min/max, never treating missing as zero) + a 4-bucket Total score distribution.

**PAQ-C Key Scores section (2026-09-10, `PhysicalActivity.tsx` only - no
backend field/schema/calculation change):** a compact 3-card "PAQ-C Key
Scores" `KpiCard` row (reusing the existing `.kpi-row`/`KpiCard` design
language, no new components) was added directly below the Instrument
Completion badge and before the Total score distribution chart, replacing
the page's previous ad-hoc "Item 1/Item 8/Total score" KPI row. Traced
against the live `paq_c` REDCap form's metadata (including each `calc`
field's own formula) before implementing:
- **Final PAQ-C Score** = `total_summary` (`paq_total_score`) - REDCap's
  own calc, `(item1 + q2..q7 + item8)/8`; its field label already says
  "excludes item 9" (REDCap's numbering for the illness/exclusion item,
  `paq_q9_sick`) - the only "final" score field on the instrument, and it
  already satisfies "the exclusion item is not included" with no code
  change needed.
- **Item 9 Score** = `item8_summary` (`paq_item8_score`) - REDCap's own
  calc, the mean of `paq_q8_mon`..`paq_q8_sun` (each on the approved
  None=1/Little=2/Medium=3/Often=4/Very often=5 scale).
- **Daily Activity Score** = the **same** `item8_summary` value. The
  approved spec's own text ("Daily Activity Score: Item 8 scored
  None=1...Very often=5") describes the identical Monday-Sunday scale as
  "Item 9 Score" ("mean of Monday-Sunday scores") - there is no second,
  independently-collected REDCap field for a distinct Daily Activity
  Score anywhere on the live `paq_c` form, so both cards intentionally
  read the same summary rather than inventing a second calculation. This
  is documented in code comments and locked in by a new backend test,
  `test_physical_activity_key_scores_match_approved_paqc_specification`
  in `test_module_analytics.py`.
Each card shows the mean (2 dp), a static "Range 1–5" (the instrument's
fixed theoretical scale, not participant data), and `n=valid/total (%)`.
The former "Item 1 composite score" KPI card was dropped from the visible
row (the underlying `item1_summary` field is unchanged in the API
response, just no longer surfaced as its own KPI here) since it isn't
part of this 3-card approved spec. The Total score distribution chart
itself, its data, and its calculation are unchanged - only the page's
title/subtitle were also corrected from the stale "PAQ-A" to "PAQ-C" for
consistency with the new section (the chart's own "PAQ-A total score"
title text was deliberately left as-is, out of scope for this pass).
Live-verified: `total_summary` mean 2.33 (n=43/212), `item8_summary` mean
2.94 (n=44/212), both within the 1-5 range. Backend: **139/139 tests
pass**. Frontend `tsc --noEmit` and `npm run build` both succeed; verified
visually via a headless-browser screenshot with zero console errors.

**PAQ-C page scoring correction + restructuring (2026-09-10, same day,
supersedes the "PAQ-A total score" chart above):** the Key Scores cards
above were correct, but the page below them still had the old chart
literally titled "PAQ-A total score" with a stale subtitle, no item-level
analysis, and a long implementation-note paragraph exposed to dashboard
users. Fixed per the approved PAQ-C scoring specification (Items 1-9 mean
= Final PAQ-C Score; Item 10 separate/excluded):
- **Field-fetch bug found and fixed**: `paq_q2_pe`..`paq_q7_describe`
  (Items 2-7), `paq_q8_mon`..`paq_q8_sun` (the 7 Monday-Sunday day fields),
  and `paq_q9_sick` (Item 10) were **never added to `LIVE_FIELDS`** - only
  the three calc fields (`paq_item1_score`/`paq_item8_score`/
  `paq_total_score`) were ever fetched from REDCap, so any per-item/
  per-day/Item-10 analysis had zero real data available even though the
  fields exist and are populated live. Added all 14 to `PAQA_EXPORT_FIELDS`
  in `live_field_map.py` (feeds `LIVE_FIELDS`) - confirmed by live-checking
  the `/physical-activity` endpoint before and after: before, `item_scores`
  2-7/`weekly_activity`/`item10_exclusion` all showed `valid_n=0`/`mean:
  null` despite 44/212 completions; after, all populate correctly (e.g.
  Item 2 mean 2.45 n=44, Sunday mean 4.57 n=44, Item 10 1 Yes/43 No n=44).
- New constants in `module_analytics.py`: `PAQC_ITEM_FIELDS` (8 entries,
  Items 1-8 per the approved numbering - Item 8 here is REDCap's own
  `paq_item8_score`, i.e. the Monday-Sunday mean, since the approved spec's
  numbering runs one higher than REDCap's own field labels from this point
  on - documented in a code comment so the discrepancy isn't rediscovered
  each session), `PAQC_WEEKDAY_FIELDS` (the 7 day fields), `PAQC_ITEM10_FIELD`/
  `_LABEL` (`paq_q9_sick`). `build_physical_activity_analysis()` now
  additionally returns `item_scores` (list, one `numeric_summary` per Item
  1-8), `weekly_activity` (list, one `numeric_summary` per weekday), and
  `item10_exclusion` (a `build_condition_indicator()` Yes/No/Don't-know
  breakdown, `asked_n` = PAQ-C completion count - the existing
  denominator-discipline helper, reused as-is, not reimplemented). New
  schemas `ScoredItemSummary`/`WeeklyActivityDay` in `dashboard.py`;
  `PhysicalActivityResponse` gained `item_scores`/`weekly_activity`/
  `item10_exclusion`. 4 new backend tests in `test_module_analytics.py`
  (`test_physical_activity_item_scores_cover_items_1_through_8_...`,
  `test_physical_activity_weekly_activity_covers_all_seven_days`,
  `test_physical_activity_item10_exclusion_is_separately_denominated_...`)
  lock in the field mapping and denominators.
- `PhysicalActivity.tsx`: removed the long `chart-card-note` paragraph
  below the Key Scores cards (implementation/debug commentary, not
  dashboard content - per this task's explicit instruction). Relabeled the
  distribution chart from "PAQ-A total score"/"Mean of items 1-8 (excludes
  item 9)" to **"Final PAQ-C Score Distribution"**/"Final PAQ-C Score" -
  same underlying data (`paq_total_score`, already the mean of the approved
  spec's Items 1-9 excluding Item 10 - no calculation change, label only).
  Added three new sections: **"Items 1-8"** (a `GroupedBarChart` of each
  item's mean score, one series, reusing the shared component - not a new
  chart type), **"Item 9 - Monday-Sunday Activity"** (a `GroupedBarChart` of
  each weekday's mean rating), and **"Item 10"** (`ConditionCompositionChart`
  - the same Yes/No/Don't-know composition bar already used by Child
  Illness History - fed a single-item list, with an explicit subtitle
  stating it is "not included in the Final PAQ-C Score"). No new
  statistical method was introduced - every new number is a direct
  `numeric_summary`/`build_condition_indicator` over an existing field.
- **Stale "PAQ-A" sweep**: `Registry.tsx`'s `INSTRUMENT_COLUMNS` row
  (`short`/`label`) and `ScreenTime.tsx`'s Physical Activity section note
  both said "PAQ-A" referring to the current instrument - corrected to
  "PAQ-C" (the internal `key: "paq_a"` identifiers in `Registry.tsx` and
  `AssessmentsHub.tsx` were left unchanged, per the established
  don't-rename-internal-identifiers precedent from the original rename).
  The Active Cases Excel export's own "PAQ-A" column groups/headers/chart
  titles (`export_service.py`) remain **unchanged** - out of scope, same
  precedent as every other export-vs-dashboard terminology split
  documented elsewhere in this file.
Backend: **142/142 tests pass**. Frontend `tsc --noEmit` and `npm run
build` both succeed. Live-verified against a local backend hitting the
live REDCap project (212 registered, 44/212 PAQ-C complete): Item 2 mean
2.45, Item 3 mean 3.07, Item 4 mean 2.0, Item 5 mean 2.27, Item 6 mean
1.95, Item 7 mean 2.59 (all n=44/212); Monday-Sunday means 2.45/2.55/3.02/
2.43/2.43/3.16/4.57 (all n=44/212); Item 10 1 Yes/43 No (n=44/212,
asked_n=44). No browser-automation tool was available this session, so
pixel-level visual QA of the new charts was **not** performed - verify
visually before treating this as demo-ready.

- **Screen Time** (`/api/v1/dashboard/screen-time`, `ScreenTimeResponse`) - superseded 2026-09-09, see the dedicated section below. DSEQ instrument completion + Q10 "Total Daily Screen Time" distribution + Q9/Q14/Q15 Yes/No items are kept as **secondary/descriptive** fields; the page's primary analysis is now a derived continuous minutes-per-day variable.
- **Neurodevelopment** (`/api/v1/dashboard/neurodevelopment`, `NeurodevelopmentResponse`): SSRS Parent/Child/Teacher, each showing "children with any rating item answered", REDCap completion count, and cohort-level mean-of-per-child-means for the frequency and importance rating scales (same per-child derivation as the Excel export's `<Instrument>: Avg Frequency/Importance Rating` columns, aggregated here with no participant identifiers). Explicitly **not** a validated SSRS composite score. SSRS Teacher (0/212 live completions) shows `valid_n=0`/`mean=null` - computed the same way as Parent/Child, not a special-cased placeholder, so it will populate automatically once real Teacher data exists. The individual SSRS Teacher item ratings (`t43_rating`...`t51_rating`) are **not** part of the approved specification and remain unmapped (see `NEURODEVELOPMENT_STATUS` in `live_field_map.py`).

`backend/app/ingestion/live_field_map.py`'s `HEALTH_SCREENING_STATUS`/`PHYSICAL_ACTIVITY_STATUS`/`SCREEN_TIME_STATUS` ledgers were updated to `available=True` for the metrics now actually computed (documentation correctness only - no dashboard calculation changed); `NEURODEVELOPMENT_STATUS` stays `available=False` since t43-t51 were never approved.

Frontend: `HealthScreening.tsx`/`PhysicalActivity.tsx`/`ScreenTime.tsx`/`Neurodevelopment.tsx` now render real `KpiCard`/`ChartCard`/`CategoryBarChart`/`HorizontalBarChart` components (reused from Demographics/Overview - no new chart components were built) instead of the old `EmptyStateCard` (deleted, no longer used anywhere). Every KPI shows valid-N/missing-N or "of registered" context; a null mean renders as "-" with an explicit "No data acquired (0/N)" sublabel, never a fabricated 0.

Tests: `backend/tests/test_module_analytics.py` (unit tests for every shared calculation) + service-level tests in `test_live_dashboard_service.py` + endpoint tests in `test_dashboard_endpoints.py`. Verified against **live REDCap data**: all 4 endpoints and their pages checked directly against the live API (e.g. Health & Screening 20/212 completed, 1 Anaemia + 1 Liver case; PAQ-A total score mean 2.47 over 19/212; DSEQ Q10 distribution across 20/212; SSRS Parent 20/212 with data, SSRS Teacher correctly 0/212 with null mean) - all cross-checking exactly against the earlier Excel export audit numbers. Backend: **105/105 tests pass**. Frontend build succeeds; both light and dark theme confirmed via headless-browser screenshots with zero console errors.

---

## SCREEN TIME (DSEQ) PAGE - REBUILT 2026-09-09 (senior DSEQ specification)

Scope of this change: **only** `/screen-time` (`frontend/src/routes/ScreenTime.tsx`),
its backend builder (`build_screen_time_analysis` in
`backend/app/services/module_analytics.py`), `ScreenTimeResponse` and its
new nested schemas (`backend/app/schemas/dashboard.py`), and
`LiveDashboardService.get_screen_time()`. Overview, Registry, the other
three assessment pages, and every other backend mapping/calculation are
unchanged.

**PRIMARY RULE (per the senior spec):** average daily screen time is
analysed as a **continuous minutes-per-day variable**, not as the DSEQ Q10
category. DSEQ Q10 stays on the page only as a secondary, purely
descriptive cross-check.

**Field-metadata finding that shapes everything below (confirmed live
2026-09-09 via a direct REDCap `metadata` call for the `dseq` form):**
**every** DSEQ field is a `radio` (4-5 level ordinal band) - there is **no**
raw-minutes text/number field anywhere on the instrument, for screen time
*or* physical activity. Per CLAUDE.md's "never assume a variable exists
without checking metadata" / "if a metric is unavailable, say so" rules,
this ruled out reading a literal minutes value from REDCap; instead each
ordinal *code* (not label text, which has a documented bilingual
slash-splitting quirk elsewhere - see `choice_maps.py`) is converted to the
**midpoint of its band, in minutes** - a standard, transparent
survey-research convention for turning banded categories into an
analysable continuous proxy, not a fabricated per-child value. Every KPI/
chart built on this says "estimated"/"est." - never presented as an exact
duration. The open-ended top band of every field (e.g. "more than 2 hours")
has no REDCap-defined upper bound; its minute value is a documented,
conservative approximation (one half-band-width past the band's lower
bound). All conversion tables/logic live in one place:
`_SCREEN_BAND_MINUTES` / `_TOTAL_SCREEN_BAND_MINUTES` /
`_ACTIVITY_BAND_MINUTES` / `_band_minutes()` / `_weighted_daily_minutes()`
in `module_analytics.py`.

**Primary continuous variable derivation:** per child, `school_day` minutes
= TV-on-a-school-day (`q2_tv_school`) + smartphone/tablet-on-a-school-day
(`q5_phone_school`) band-midpoints; `weekend` minutes = TV-on-a-holiday
(`q3_tv_holiday`) + smartphone/tablet-on-a-holiday (`q6_phone_holiday`).
**Laptop/computer (`q7_laptop_freq`) is deliberately excluded from every
minutes total** - REDCap only captures its weekly-use *frequency*, never a
duration, so there is no genuine variable to convert; inventing one would
violate the "use only variables that actually exist" rule. The primary
"Average Daily Screen Time" = a 5(school-day):2(weekend) weighted average
of those two totals - `(school*5 + weekend*2)/7` - computed **only** when
both sides are valid for that child (a missing side is never imputed as 0,
so it correctly drops that child from this metric's `valid_n` rather than
pulling the average down). The same pattern (weighted 5:2 average, missing
side never zero-filled) is reused for DSEQ's own Section B outdoor-play
items (`q11_outdoor_school`/`q12_outdoor_holiday`) to produce the page's
"Physical Activity" section - this is DSEQ's own outdoor-play question,
**distinct from the separate PAQ-A-based Physical Activity page**, so
nothing is duplicated across pages.

**`ScreenTimeResponse` (new/changed fields):** `missing_count`/
`missing_percent` (instrument-level, `total - completed`); `MinutesSummary`
(`valid_n`/`missing_n`/`total`/`percent_valid`/`mean`/`median`/`minimum`/
`maximum` - median added alongside the existing `numeric_summary` pattern
via a new `minutes_summary()` helper) for `average_daily_summary`,
`school_day_summary`, `weekend_summary`, `difference_summary`,
`physical_activity_school_day_summary`, `physical_activity_weekend_summary`;
`PairedMinutesPoint` lists `school_vs_weekend` and
`physical_activity_school_vs_weekend` (School-Day/Weekend mean+median+
valid_n); `GroupedMinutesPoint` lists `by_age` (8/9/10 years only, per the
spec) and `by_sex` (Male/Female); `DeviceMinutes` list `by_device`
(Television, Smartphone/Tablet, and Laptop/Computer with `mean_minutes:
null`/`valid_n: 0` - never fabricated); `screen_time_distribution_minutes`
and `difference_distribution` (histogram buckets, `CategoryCount`);
`purpose_distribution` (Q13), `supervision_distribution` (Q8, ordinal-
ordered), `household_rules_distribution` + `household_rules_valid_n` (Q9,
now a real Yes/No pair instead of a single Yes-count);
`screen_vs_activity_scatter` (`ScreenActivityPoint` list, one point per
child with **both** a valid weighted screen-time and weighted
physical-activity value - empty, not fabricated, if no child qualifies).
`total_screen_time_distribution` (Q10) and `yes_no_items` (Q9/Q14/Q15) are
kept unchanged as the secondary/descriptive fields.

**Frontend (`ScreenTime.tsx`), infographic-first, in this order:** Screen
Time Summary (6 KPI cards: DSEQ Completed, Average Daily (est.), Median
Daily (est.), School-Day (mean+median), Weekend (mean+median), Missing DSEQ
Data) → School-Day vs Weekend (paired bar of mean/median + the Weekend−
School-Day difference KPI/histogram) → Screen-Time Distribution (histogram
of the estimated minutes, plus Q10's category distribution kept as a
labelled secondary chart) → Screen Time by Demographics (age 8/9/10 and sex
grouped bars) → Screen Use & Supervision (device stacked bar with an
explicit laptop-exclusion note, purpose donut, supervision bar, household-
rules donut) → Physical Activity (DSEQ Section B paired bar + the screen-
vs-activity scatter, both showing an explicit "no data" message instead of
an empty/fake chart when `valid_n` is 0) → the pre-existing Q9/Q14/Q15
Yes/No behavioural-indicator list (unchanged, kept for continuity) →
**Future Cognitive/Developmental Analysis**: 5 static "Under Development"
placeholder cards (Screen Time × SANGIAN/Visual Working Memory/DCCS/Colour
Detection Task/ASER) reusing the Assessments-hub's existing
`.instrument-card`/`.instrument-card-placeholder` styling - no backend
field, no fake numbers, no zero-value charts for these five.

**New shared frontend chart components** (not page-specific, reusable by
any future page): `frontend/src/components/charts/GroupedBarChart.tsx`
(grouped or `stacked` multi-series bar chart, used for the paired School-
Day/Weekend bars, age/sex grouped bars, and the device stacked bar) and
`frontend/src/components/charts/ScreenActivityScatter.tsx` (Recharts
scatter plot for the screen-time-vs-activity comparison). `CategoryBarChart`
(existing) is reused for every histogram (bucket labels + counts) rather
than building a separate histogram component.

Verified against **live REDCap data** (212 registered, 44/212 DSEQ
complete at time of check): average daily 48.2 min (median 45), school-day
mean 45.7/median 45, weekend mean 54.5/median 45, difference mean +8.9 min;
age 9 mean 47.3 (n=40), age 10 mean 57.9 (n=4), no age-8 children currently
(`valid_n: 0`, `mean: null`, not fabricated); sex Male 52.5 (n=25) / Female
42.6 (n=19); device TV 8.3 min / Smartphone 39.9 min / Laptop `null`
(n=0); household rules 23 Yes / 21 No; all denominators cross-check
internally (e.g. age 40+4=44, sex 25+19=44, household 23+21=44, matching
`completed`). Backend: **131/131 tests pass** (127 prior + 4 new -
`_band_minutes`/`_weighted_daily_minutes` unit tests plus one full
`build_screen_time_analysis` integration test covering missing-side
exclusion, by-age/by-sex/by-device denominators, and the scatter filter).
Frontend `tsc --noEmit` and `npm run build` both succeed. A local backend +
`vite` dev server confirmed the live endpoint and the `/screen-time` route
both serve successfully; no browser-automation/screenshot tool was
available this session, so pixel-level visual QA (chart rendering, both
themes) was **not** performed - verify visually before treating this as
demo-ready.

**Refinement pass (2026-09-09, same day):**
- **KPI layout fix**: the 6 Screen Time Summary cards previously used the
  shared `.kpi-row` (`auto-fit, minmax(200px, 1fr)`), which at common
  viewport widths fit 5 columns and left the 6th ("Missing DSEQ Data")
  alone on its own row. New CSS modifier `.kpi-row-balanced-6` (scoped to
  this page only, not a change to `.kpi-row` itself) forces a fixed
  3-column grid (2 even rows of 3), collapsing to 2 then 1 column below
  860px/480px.
- **Average Daily Screen Time KPI reworded** to "Estimated Average Daily
  Screen Time" with sublabel "5:2 school-day/weekend weighted estimate -
  n=X/Y - median Z min", making the derivation method and its estimated
  (not measured) nature explicit in the KPI itself, not just the page
  subtitle. Calculation is unchanged.
- **Weekend − School-Day Difference histogram**: `module_analytics.py`'s
  `_DIFF_MINUTES_BUCKET_EDGES`/`_LABELS` changed from 5 broad, qualitatively
  hand-labelled buckets ("More than 30 min less on weekends", etc.) to 6
  numeric-range bins (`< -60 min`, `-60 to -30 min`, ... `60+ min`) - a
  true histogram of the derived difference rather than manually-labelled
  categories. The underlying calculation (`weekend_total - school_total`
  per child, `bucket_counts()`) and denominators are unchanged; valid n is
  shown in the chart's subtitle.
- **Age/sex sample sizes made permanently visible**: `ScreenTime.tsx`'s
  `groupedToBar()` now folds `n=` into the chart's own group/axis label
  (e.g. "9 years (n=40)", "Male (n=25)") for the by-age and by-sex charts,
  not only in the hover tooltip, so a displayed mean is never shown without
  its denominator alongside it. `pairedToGrouped()` (School-Day/Weekend,
  PA School-Day/Weekend) is unchanged - it already carries n via tooltip
  and its own subtitle/KPI text.
- **Device limitation note tightened** to one concise sentence ("Laptop/
  computer excluded - REDCap records only its weekly-use frequency, not
  duration.") - same fact, less text; no computation change.
- **"Key behavioural indicators" (Q9/Q14/Q15) section removed** from
  `ScreenTime.tsx` - Q9 (household rules) duplicated the already-present
  Household Screen Rules donut in Screen Use & Supervision, and Q14/Q15
  were carried over from the pre-2026-09-09 approved scope rather than
  being part of the senior's DSEQ redesign's required visual list, so per
  this task's explicit instruction the whole section was removed rather
  than partially kept. `data.yes_no_items` remains in `ScreenTimeResponse`
  (backend field/API contract unchanged) - it is simply no longer rendered
  on this page. `ProportionBar` import removed from `ScreenTime.tsx` as it
  has no other use on this page.
- Future Cognitive/Developmental Analysis placeholders (SANGIAN/VWM/DCCS/
  Colour Detection/ASER) are unchanged.
Backend: **131/131 tests pass** (no test asserted the old qualitative diff
labels, so none needed updating). Frontend `tsc --noEmit` and
`npm run build` both succeed. Scope was verified to touch only
`ScreenTime.tsx`, `module_analytics.py`'s difference-bucket constants, and
one new CSS modifier - no REDCap field mapping, Overview, Registry, or
other assessment page was changed.

**Scatter plot fix (2026-09-09, same day):** the "Screen Time vs Physical
Activity" scatter (`frontend/src/components/charts/ScreenActivityScatter.tsx`)
had overlapping/repeating Y-axis text - both axes set a Recharts `unit="
min/day"` (appended to *every* tick, e.g. "40 min/day") **and** a separate
axis-title `label` also saying "(min/day)", so the unit text collided with
the rotated Y-axis title. Fix: removed the `unit` prop from both axes so
ticks render as plain numbers; the single axis-title `label` is the only
place "(min/day)" now appears. Also darkened/regularized the tick and
axis-title text (`var(--text-muted)` → `var(--text-secondary)`, title
weight 600) to match the rest of the page's chart typography - not bold,
just no longer looking faint. Y-axis title/tooltip wording changed from
"Outdoor activity" to "Outdoor play" per this fix's exact wording. No
data, point positions, scale/domain, `n=44`, or chart height/margins
changed - this was a label-rendering fix only. Frontend `tsc --noEmit` and
`npm run build` both succeed; no other DSEQ chart or page touched.

**Weekend − School-Day Difference histogram x-axis label collision fixed
(2026-09-09, same day):** a reported "missing -60 to -30 min bin" turned
out not to be a calculation bug - `module_analytics.py`'s
`_DIFF_MINUTES_BUCKET_EDGES`/`_LABELS` and `bucket_counts()` already
produced all 6 contiguous bins correctly (verified live: counts 1/1/1/29/9/3
summing to `valid_n=44`); the bin was rendering but visually colliding with
its neighbors because `CategoryBarChart`'s default single-line X-axis tick
couldn't fit 6 labels like `"-60 to -30 min"` in this chart's column width,
making one appear to vanish. Fix is frontend-only: `CategoryBarChart.tsx`
gained an **optional** `xTickMaxChars` prop (default unset) - when passed,
X-axis ticks word-wrap via the existing shared `wrapLabel()` helper (same
one `HorizontalBarChart` already uses) into a centered multi-line tick, the
chart's bottom margin/height grow just enough to fit the extra line(s), and
`interval` is forced to 0 so no tick is auto-skipped. Every other
`CategoryBarChart` caller (Demographics, Overview, Physical Activity, and
this page's other three charts using it) omits the prop and is completely
unaffected - same single-line tick, same default height, byte-for-byte
unchanged behavior. Only `ScreenTime.tsx`'s difference-histogram call
passes `xTickMaxChars={9}`. Added a regression test,
`test_difference_distribution_has_six_contiguous_bins_in_order` in
`test_module_analytics.py`, asserting the exact 6 labels/order and that a
value in each bin (including -60 to -30) is counted once and sums to the
input count. Backend: **132/132 tests pass**. Frontend `tsc --noEmit` and
`npm run build` both succeed. No REDCap mapping, calculation, denominator,
or any other DSEQ chart/page changed.

**DSEQ Coding Scores section added (2026-09-10):** a new "DSEQ Coding
Scores" 4-card KPI row was added directly below the Instrument Completion
badge and above "Screen Time Summary" - `build_screen_time_analysis()`'s
existing minutes-based analysis (average/median/school-day/weekend,
weighted 5:2, difference, distribution, age/sex, device, purpose/
supervision/rules distributions, physical activity, scatter, missing-data
logic) is **entirely unchanged**; this is an additive analysis alongside it,
per an approved DSEQ coding specification distinct from the minutes-based
one. Traced against the live `dseq` form's own metadata before
implementing - REDCap's own numeric choice codes on the relevant fields are
already identical to the approved coding scale, so no re-coding is applied,
only reading each field's own stored code:
- **Frequency Score** (range 0-3) - pools every valid response across
  `q1_tv_freq`/`q4_phone_freq`/`q7_laptop_freq` (TV/smartphone/laptop
  weekly-use frequency - confirmed live to share the identical
  Never=0/1-2 days=1/3-5 days=2/6-7 days=3 choice string) into one list and
  reports its `numeric_summary()` - not a per-child average, a pooled
  descriptive statistic across all three same-scale items.
- **Duration Score** (range 0-4) - pools `q2_tv_school`/`q3_tv_holiday`/
  `q5_phone_school`/`q6_phone_holiday` (TV/smartphone school-day+holiday
  duration bands, confirmed identical Does not use/watch=0..>2 hours=4
  choice string). `q11_outdoor_school`/`q12_outdoor_holiday` were
  considered and excluded - they use a *different* 1-4 scale with no
  "Does not use" 0-level and belong to DSEQ Section B (Physical Activity),
  confirmed by the form's own section headers.
- **Supervision Score** (range 0-3) - `q8_supervision` alone (Always=3/
  Often=2/Sometimes=1/Never=0), a single field, so its own
  `numeric_summary()` directly.
- **Household Rules Score** (range 0-1) - `q9_household_rules` alone
  (Yes=1/No=0); the coded-score mean is the proportion of valid respondents
  who answered Yes.
- **No "Yes/No Indicators" card was added** - `q14_school_use` and
  `q15_entertainment_use` are both individually Yes=1/No=0 coded, but
  measure two unrelated constructs (school/homework use vs. entertainment
  use), not two items on one underlying scale; averaging them would produce
  a number with no defensible meaning. This matches the project's own
  existing precedent - `DSEQ_YES_NO_ITEMS` already reports q9/q14/q15 as
  three independent Yes-counts, never one averaged composite. This was
  evaluated and explicitly left out, per instruction not to invent an
  aggregate where none is methodologically defensible - `q14`/`q15` remain
  available individually via the existing `yes_no_items` field.
New constants in `module_analytics.py` (`DSEQ_FREQUENCY_FIELDS`,
`DSEQ_DURATION_FIELDS`, `DSEQ_SUPERVISION_FIELD`,
`DSEQ_HOUSEHOLD_RULES_FIELD`) and a new `_pooled_dseq_coded_score()`
helper; `build_screen_time_analysis()` returns an additional
`coding_scores` dict. New `DseqCodingScores` schema
(`backend/app/schemas/dashboard.py`, reusing the existing `ScoreSummary`
model for each domain - no new per-field schema needed) added to
`ScreenTimeResponse`; wired in `LiveDashboardService.get_screen_time()`.
Frontend: `ScreenTime.tsx` renders the 4 cards using the existing
`KpiCard` component (colored top accent via existing `tone` prop), each
showing the derived value, "Range 0-N", and `n=valid/total (%)` - no
implementation detail, REDCap field name, or long paragraph exposed to
users, matching the polished PAQ-C Key Scores/Dietary Intake visual
language. A new page-scoped CSS rule, `.coding-score-row .kpi-card`
(reuses the existing `--radius-control` token for sharper/subtle corners),
is scoped to only this new row - the existing 6-card "Screen Time Summary"
row below is visually unchanged. Tests: `test_dseq_coding_scores_pooled_and_single_field_domains`
in `test_module_analytics.py` (locks in the field mapping/pooling method
and each domain's denominator) + a `coding_scores` shape assertion added
to the existing `/screen-time` endpoint test. Backend: **143/143 tests
pass**. Frontend `tsc --noEmit` and `npm run build` both succeed.
Live-verified (212 registered, 44/212 DSEQ complete): Frequency mean 0.71
(n=132/636 = 44×3 pooled fields), Duration mean 1.06 (n=176/848 = 44×4),
Supervision mean 1.14 (n=44/212), Household Rules mean 0.52 (n=44/212) -
every completed DSEQ record fully answered every underlying field in each
domain, confirming the pooled denominators are exactly `completed ×
field_count` as designed, not silently diverging from instrument
completion.

---

## CHILD HEALTH HISTORY DASHBOARD - IMPLEMENTED 2026-09-14

Implements the "Child Health History Dashboard Variable Logic" specification
document (supplied by the user, not a repo file) against the live
`child_illness_history` REDCap form - field-by-field confirmed via live
metadata before implementing (`chh_intro` + 60 real fields; every
Q-number in the spec maps 1:1 to a real `chh_*` field, confirmed live
2026-09-14). Scope: **additive only** - `backend/app/services
/module_analytics.py`'s existing `build_health_screening_analysis()`
(`named_conditions`/`general_flags`/`completion`, used by Overview's
`chh_named_conditions`/`chh_general_flags`/`chh_completion`) is
byte-for-byte unchanged; the whole specification is computed under one new
key, `chh`, wired onto the existing `HealthScreeningResponse`/`/health-
screening` page (still titled "Child Illness History" info-badge-wise, page
title updated to "Child Health History"). No new route/endpoint/schema
top-level - reuses the existing Overview card, link, and detail-page
pattern.

**Overview's Child Health History metric card**: already exactly matched
this task's "completion only, numerator/denominator/percent, no health
score, clickable" requirement with **no changes needed** - the Assessment
Coverage grid's `InstrumentCoverageCard` for the `child_illness_history` key
(`Overview.tsx`) is a full-card `<Link>` to `/health-screening` showing only
`completed_count/total_registered (percent)` from the existing
`all_instrument_coverage`, no score. Left untouched, per "do not change
unrelated modules."

**New live fields fetched** (`CHH_DASHBOARD_FIELDS` in `live_field_map.py`,
added to `LIVE_FIELDS`) - none previously fetched at all:
`chh_symptoms_current` (Q2 checkbox), `chh_missed_school_days` (Q6a
integer), `chh_head_injury_treatment` (Q12a radio), `chh_dev_concern` (Q17
checkbox), `chh_hospitalised_times` (Q19a integer), `chh_allergy_type`
(Q22a checkbox), `chh_function_limit` (Q23 checkbox),
`chh_health_affects_today_spec` (Q26a checkbox). Checkbox fields are
requested by their REDCap base name - the API auto-returns every
`<field>___<code>` sub-field once the base name is in `fields[]`.

**Critical live-data finding (REDCap checkbox quirk, fixed before shipping):**
REDCap exports every checkbox `___code` sub-field as `"0"` for **every**
registered child, not just those who reached/completed the instrument -
confirmed live (`chh_symptoms_current___1 = "0"` even for a child whose
`child_illness_history_complete = "0"`, never started). This is unlike
radio fields (which stay genuinely blank `""` for a non-completer,
confirmed live too - e.g. `chh_illness_current` blank for non-completers).
So "any non-blank checkbox sub-field" cannot be used to detect "answered
the parent question" the way it works for radio fields - it would silently
inflate every checkbox denominator to all 212 registered children instead
of the real ~47 completers. Fixed: the three checkbox-driven sections
(current symptoms Q2, developmental concern Q17, functional limitation
Q23) are computed over a `chh_complete_reg` subset (`child_illness_history
_complete == "2"`) instead of the full registered cohort - locked in by
`test_build_health_screening_analysis_chh_checkbox_denominator_uses_
instrument_completion` in `test_module_analytics.py`. Live-verified
before/after: `any_current_symptom.valid_n` was `212` (wrong) before the
fix, `47` (== completed) after.

**Sections implemented** (module_analytics.py `_build_chh_sections()`,
schemas in `dashboard.py` under `ChildHealthHistorySections`, all additive
new Pydantic models prefixed `Chh*`):
- **A Current Health Status**: `currently_ill`/`activity_or_school_affected`
  (`ConditionIndicator`, reusing the existing helper), `any_current_symptom`
  + symptom count distribution (0/1/2/3+) + 9-item symptom prevalence, via
  new `_chh_checkbox_domain_status()` (generic Q2/Q17/Q23 checkbox-domain
  helper: an "any substantive option selected" indicator, per-child
  selected-option count, and each option's own prevalence - denominator is
  always "children who completed the instrument", never a per-field
  "answered" heuristic, per the quirk above).
- **B Recent History of Illness**: `consultation_required`, ordered illness-
  frequency distribution (reuses `ordered_category_counts`), `recurrent
  _illness` (freq=3, via new `_chh_flag_prevalence()`), `missed_school` as a
  genuine 3-way No/Yes/Not-applicable breakdown (new
  `_chh_three_way_breakdown()` - Not applicable never folded into No),
  `school_days_missed_summary` (mean/median/min/max, new
  `_chh_numeric_summary_median()`, only among `missed_school=Yes`).
- **C Major or Chronic Illness**: `diagnosed_condition`, `any_listed
  _condition` (composite over the existing 11 `CHH_NAMED_CONDITIONS`
  fields, new `_chh_composite_indicator()`/`_chh_composite_any_yes()`
  implementing the spec's exact composite rule - yes if any component
  Yes, no only if every component No, otherwise `unknown_or_missing`,
  never classifying an incomplete/Don't-know record as healthy),
  `condition_count_distribution` (0/1/2+), `condition_prevalence` (reuses
  the existing `CHH_NAMED_CONDITIONS`/`named_conditions` computation - not
  duplicated), `unknown_chronic_history_count` (= the composite's own
  `unknown_or_missing_count`, exactly the spec's definition).
- **D Neurological History**: seizure/fainting/CNS-infection/head-injury
  indicators, `treated_head_injury` (conditional on head-injury=Yes),
  `any_neurological_history` composite, concern-count distribution.
  **Not implemented**: `seizure_age_months` - the spec assumes a coded
  `seizure_age_value`/`seizure_age_unit` pair; the live fields
  (`chh_seizures_age_onset`/`chh_seizures_recent_date`) are free text, not
  a coded value+unit pair, so this cannot be derived without guessing at
  free-text parsing.
- **E Vision and Hearing**: vision/glasses/hearing/ear-infection
  indicators, `any_sensory_concern` and `any_vision_indicator` composites.
- **F Developmental and Learning History**: `any_developmental_concern` +
  domain count distribution + 8-domain prevalence (same checkbox-domain
  helper as Q2/Q23), `diagnosed_condition`, `concern_without_diagnosis`
  (any_dev_concern=Yes AND diagnosis=No, among children who answered Q17).
- **G Hospitalisation, Treatment and Allergy**: `ever_hospitalised` +
  `hospitalisation_count_summary` (mean/median, conditional on Yes) +
  `recurrent_hospitalisation` (count>=2 - not gated behind approval, unlike
  Section B's "High school absence", which the spec explicitly marks
  "Proposed... use only after study-team approval" and is **not**
  implemented), `surgery_or_procedure`, `regular_medication`,
  `known_allergy` + `allergy_type_prevalence` (conditional on allergy=Yes,
  new `_chh_conditional_checkbox_prevalence()` - a genuinely different,
  smaller conditional denominator than the Q2/Q17/Q23 "parent-question"
  rule, per the spec's own wording for this item), `major_treatment
  _history` composite (hospitalised/surgery/medicine).
- **H Functional Health Status**: `any_functional_limitation` + functions-
  affected distribution + 8-function prevalence (checkbox-domain helper),
  ordered overall-health distribution (Very good..Very poor),
  `suboptimal_health` (Fair/Poor/Very poor) and `poor_health` (Poor/Very
  poor) via `_chh_flag_prevalence()`.
- **I Assessment-Day Health Status**: `well_for_assessment` as a genuine
  3-way Yes/No/Unsure breakdown (not Yes/No/Don't-know), `condition
  _affecting_performance`, `performance_condition_prevalence` (conditional
  on that field=Yes), `any_assessment_day_concern` (exact spec formula:
  concern if not-well/unsure OR condition-affects-performance; none only if
  well AND no condition), `assessment_decision_distribution` - reads
  **only** the live form's own 3 real REDCap choices (Proceed / Proceed +
  concern / Reschedule) via the existing `ordered_category_counts()`;
  **the spec's proposed 4th category ("Stop assessment and refer for
  medical review") is never shown - it does not exist on the live form,
  and Q27 categories are explicitly not finalized here, per instruction.**
- **Alerts** (spec Section 12, assessment-day-scoped only): 4-category
  cohort counts - No concern (green) / Assessment concern (amber) /
  Assessment deferred (red, = live decision code 3 "Reschedule" only) /
  Missing decision (grey, concern recorded but `chh_assessor_decision`
  blank) - new `_chh_alert_category()`, exact precedence: missing-decision
  checked before deferred before concern before none, so a rescheduled
  record with a recorded decision is never miscounted as "missing." Also
  carries the separate, broader Section 11 `participants_flagged_for
  _review` count (current illness, any neuro history, any functional
  limitation, not-well/unsure, performance concern, or rescheduled - new
  `_chh_participant_flagged()`), independent of the 4-category alert.
- **Data Quality** (spec Section 13): completed/partially-completed
  (REDCap code `"1"`, Unverified)/not-started form counts; checkbox
  None-selected-with-another-option conflicts (Q2/Q17/Q23); Yes-without-
  required-specification counts for every pair explicitly named in the
  spec's own per-section "Validation:" sentences (Q1/Q3/Q4/Q7/Q8k/Q11/
  Q18/Q20/Q19+reason/Q21 name+reason/Q22 type+allergen/Q2a/Q17a); branched-
  field-completed-despite-No counts (Q1/Q3/Q4/Q7); Don't-know/unknown
  counts grouped by section (summed from the section's own already-computed
  indicators/composites); negative numeric entries (school days missed,
  hospitalisation count); health-concern-with-missing-decision (= the
  alert summary's own count); duplicate child-ID records (dataset-wide
  `len(records) - len(registered_records(records))`, not CHH-specific).
  This is the well-defined, directly-computable subset of Section 13's
  checklist - it does not attempt to validate every single Yes/
  specification field pair on the form exhaustively.

**Frontend** (`frontend/src/routes/HealthScreening.tsx`, route
`/health-screening` unchanged): page title changed to "Child Health
History"; the existing named-conditions/general-flags composition charts
are kept exactly as before (untouched), with all 9 new sections added
around/below them in the spec's own "Recommended Dashboard Sequence"
(Section 15) - Overview (alert strip + participants-flagged/completed-forms
KPIs) → Current Health Status → Recent History of Illness → Major/Chronic
Illness → Neurological History → Vision and Hearing → Developmental History
→ Hospitalisation/Treatment/Allergy → Functional Health → Assessment
Readiness → Data Quality. New reusable local components (this page only):
`IndicatorKpi`/`CompositeKpi`/`PrevalenceKpi` (KPI-card wrappers for the
three new indicator shapes, each showing "No data" rather than a fabricated
0 when `valid_n`/`total` is 0), `PrevalenceList`/`ThreeWayList` (reuse the
existing `.response-list`/`ProportionBar` pattern already used by Overview's
health-signal list - not a new chart type), `NumericSummaryCard`,
`AlertStrip` (new `.chh-alert-strip`/`.chh-alert-stat-*` CSS, reusing the
existing `--status-good/-warning/-critical/-neutral` tokens), `DataQuality
Row` (a `DetailDisclosure`-wrapped table per check category). New shared
addition: `StatusBadge` gained a 4th tone, `"critical"` (new `.status-
badge.critical` CSS + `--status-critical-bg` token, light+dark theme,
mirroring the existing `.good`/`.warning` pattern) - every other
`StatusBadge` caller is unaffected (still only passes good/neutral/warning).

**Not implemented, by explicit instruction or genuine field-mapping gap**
(documented in code comments in `module_analytics.py` and here, not
silently omitted): Q27's 4th proposed assessor-decision category (requires
study-team approval, and doesn't exist on the live form); "High school
absence" (>=3 days missed - spec explicitly gates this behind study-team
approval); `seizure_age_months` (spec assumes a coded value+unit pair that
doesn't exist on the live form - the real fields are free text).

Tests: 5 new in `test_module_analytics.py`
(`test_chh_composite_indicator_yes_no_and_unknown_rule`,
`test_chh_checkbox_domain_status_prevalence_and_distribution`,
`test_chh_three_way_breakdown_keeps_not_applicable_distinct`,
`test_chh_alert_category_precedence`,
`test_build_health_screening_analysis_chh_checkbox_denominator_uses_
instrument_completion` - this one is the regression test for the REDCap
checkbox-default-`"0"` quirk above) + a `chh` section-presence assertion
added to the existing `/dashboard/health` endpoint test. Backend:
**158/158 tests pass**. Frontend `tsc --noEmit` and `npm run build` both
succeed. Live-verified against a local backend hitting live REDCap (212
registered, 47/212 CHH complete): every new section returns real,
non-fabricated numbers with correct denominators after the checkbox-quirk
fix (e.g. `any_developmental_concern` 11/47 = 23.4%, matching
`domain_prevalence`'s per-domain counts out of the same 47; `alerts` 47
no-concern/0 elsewhere, `participants_flagged_for_review` 3/212); no
exceptions on a real 0-completion-style field (e.g. `allergy_type
_prevalence` correctly shows `0/0` "No data" state, not a crash, since 0
children currently have `chh_allergy=Yes` live). No browser-automation
tool was available this session, so pixel-level visual QA (chart rendering,
theme, mobile layout) was **not** performed - verify visually before
treating this as demo-ready.

**Chart tooltip overlap fixed (2026-09-15, shared chart-component fix, not
a CHH-page-only patch):** two reported layout bugs on the Child Health
History page - the Illness Frequency chart's hover tooltip covering the
neighboring bar, and content appearing to "collide" near Assessment
Readiness - both traced to the **same root cause**: Recharts' default
`<Tooltip>` positions itself relative to the cursor/hovered data point with
no vertical clamping suited to a short (170-220px) `BarChart`. For a tall
bar, the tooltip rendered at the bar's own height and drifted onto the
adjacent bar (confirmed live via a headless-browser hover test - the
"Illness Frequency (3 months)" tooltip visibly covered the "Once" bar and
its "17" label); for a bar hovered near the baseline, the same unclamped
positioning could plausibly extend the tooltip low enough to reach the
next section's cards. Fixed at the **shared component level** (not per-
chart): `CategoryBarChart.tsx`'s `<Tooltip>` gained `allowEscapeViewBox=
{{x:true,y:true}}` (stop clamping the tooltip inside the chart's own
bounds - the clamping was what pushed it sideways onto neighbors),
`wrapperStyle={{zIndex:20}}`, and `position={{y:-16}}` (pins the tooltip
just above the plot area regardless of which bar/row is hovered, so it
never depends on the hovered bar's own height). `ConditionCompositionChart
.tsx` (the other chart type this page uses, for the top "Reported Health
Conditions"/"...Indicators" charts) got the same `allowEscapeViewBox`/
`wrapperStyle` addition for consistency, without the fixed `position` (its
taller, row-per-item horizontal-bar geometry doesn't exhibit the same acute
squeeze). Both components are shared dashboard-wide (`CategoryBarChart` is
also used by Overview/Demographics/Physical Activity/Screen Time), so this
fix applies everywhere these charts render, not only on this page.
Live-verified via headless-browser hover tests across all 6
`CategoryBarChart` instances on the CHH page (Current Symptoms, Illness
Frequency, Chronic Conditions, Neurological Concern Count, Developmental
Domains, Overall Perceived Health) at 1400px - every hover now floats
clearly above the bars with zero neighbor-bar/label overlap. The
originally-reported "Assessment Readiness" static-layout overlap could not
be reproduced in a non-hover state at 1400/1024/600px widths after the
tooltip fix (`.chart-card`/`.chart-grid`/`.kpi-row` CSS - grid `minmax(0,
1fr)` tracks, default `align-items: stretch`, no absolute positioning -
were all re-audited and are structurally sound); this strongly suggests it
was the same tooltip-overlap symptom, from hovering the "Overall Perceived
Health" chart immediately above that section. No data, calculation, chart
logic, or label changed - `frontend/src/components/CategoryBarChart.tsx`
and `frontend/src/components/charts/ConditionCompositionChart.tsx` are the
only files touched. Frontend `tsc --noEmit` and `npm run build` both
succeed; backend untouched. A `playwright` install was already cached
locally (`C:\Users\<user>\AppData\Local\ms-playwright`) from an earlier
session, invoked via `npx --yes playwright` against a temporary local
dev-server pair (backend :8001, frontend :5173, matching `frontend/.env`) -
not a persistent project dependency, nothing added to `package.json`.

**Page-wide layout and metric-card-hierarchy redesign (2026-09-15):**
two further problems reported on the Child Health History page - KPI cards
reading as "colliding" with the charts below them across every section, and
far too many near-identical `x/47` single-item KPI cards (explicitly
called out: seizures/fainting/CNS infection/head injury each getting their
own card). Both traced to structural, not cosmetic, causes and fixed at the
shared/reusable level, not per-section patches.
- **Root cause of the "collision" reading**: `.kpi-row` carries no
  `margin-bottom` and `.chart-card`/`.table-card` carry no `margin-top` -
  so wherever a `.kpi-row` sat directly above a `.chart-card` within the
  same section (the norm throughout this page), the two rendered flush
  against each other with zero gap, box-shadows nearly touching. Fixed
  with a new shared wrapper, `.chh-section-body` (`display:flex;
  flex-direction:column; gap: var(--space-4)`), plus three scoped overrides
  zeroing out `.chart-card`/`.table-card`/`.chh-alert-strip`/`.detail-
  disclosure`'s own margins **only when they are a direct child of this
  wrapper** - so the wrapper's `gap` is the single source of spacing (no
  doubled margin+gap, no negative margins, no fixed heights - rows size
  purely from content). Every one of the page's 12 sections (Overview
  through Data Quality) now wraps its body in `<div className="chh-
  section-body">`. This is additive CSS (new class + 4 scoped overrides) -
  no other page uses `.chh-section-body`, so nothing else is affected.
- **Card-hierarchy reduction**: added `conditionToPrevalence()` (reshapes a
  full `ConditionIndicator` down to the `{count,total,percent}` shape the
  existing `PrevalenceList` component already renders) so several raw
  Yes/No/Don't-know items can be folded into **one compact grouped list**
  instead of one `KpiCard` each - exact Yes/No/Don't-know/Valid N/Asked N
  detail is never dropped, just moved one click away via the existing
  `DetailDisclosure`+`DetailTable` pattern already used at the top of the
  page (reused as-is, not reinvented). Applied to the three sections that
  had 4+ same-shaped raw indicators each with its own card:
  - **Neurological History** (Section D): seizure/fainting/CNS-infection/
    head-injury collapsed from 4 KPI cards into 1 grouped list (+ exact-
    values disclosure); `any_neurological_history` (composite) and
    `treated_head_injury` (conditional prevalence) kept as the 2 genuinely
    distinct headline KPI cards. 6 cards -> 2 cards + 1 list panel.
  - **Vision and Hearing** (Section E): vision/glasses/hearing/ear-
    infection collapsed the same way; `any_sensory_concern`/`any_vision
    _indicator` composites kept as 2 KPI cards. 6 cards -> 2 cards + 1 list
    panel (this section previously had no chart/list content at all,
    only 6 flush KPI cards).
  - **Hospitalisation, Treatment and Allergy** (Section G):
    ever_hospitalised/surgery/medication/known_allergy collapsed the same
    way, with `recurrent_hospitalisation` (a `ChhPrevalenceItem`, different
    conditional denominator) appended as a 5th list row; `major_treatment
    _history` composite and the hospitalisation-count numeric summary kept
    as 2 KPI cards. 7 cards -> 2 cards + 1 list panel (Allergy Type
    prevalence chart-card unchanged).
  Sections A, B, C, F, H, I, and Data Quality were **not** restructured -
  their existing 2-3 KPI cards each represent genuinely distinct dashboard
  variables the spec itself lists as separate "KPI"-recommended rows (e.g.
  Section A's `curr_ill`/`any_current_symptom`/`ill_affect_7d`), not a
  repeated group of same-shaped raw items, so collapsing them would have
  hidden real information for no hierarchy benefit - only their spacing
  (the `.chh-section-body` wrap) changed.
No REDCap mapping, calculation, denominator, Don't-know/Not-applicable/
missing handling, Q27 finalization, or backend file changed - this was a
frontend-only structural/presentation pass on `HealthScreening.tsx` (and
the new shared `.chh-section-body` CSS). Files changed:
`frontend/src/routes/HealthScreening.tsx`,
`frontend/src/styles/app.css`. Backend: 158/158 tests pass (unaffected, no
backend file touched). Frontend `tsc --noEmit` and `npm run build` both
succeed. Live-verified via the same cached local Playwright install:
re-screenshotted Neurological History, Vision and Hearing, Hospitalisation/
Treatment/Allergy, and Assessment Readiness at 1400px (all sections
consistently spaced, zero overlap, grouped lists render correctly with
real live counts/percentages) and at 600px (Neurological History and
Hospitalisation sections both reflow cleanly to single-column, no
overlap); also verified a `DetailDisclosure` expanding in place pushes
following content down naturally with no clipping/overlap.

**Repetitive x/47 KPI cards replaced with compact grouped-indicator panels
(2026-09-15, same day - supersedes the "collapsed into `PrevalenceList`
chart-card" treatment for Sections D/E/G above; matches a user-supplied
screenshot reference exactly):** a further pass replaced every remaining
row of several small, same-denominator-style `x/47` KPI cards with one
compact rounded panel per subsection - short label + `n/N · pct%` per
indicator, inline, wrapping naturally across one or more rows (flex-wrap,
not CSS grid, so there are never empty trailing slots - same precedent as
`.instrument-grid`). New reusable local component,
`IndicatorGroup({ title, items: ChhPrevalenceItem[] })`, plus new CSS
(`.indicator-group`/`-title`/`-grid`/`-item`/`-item-label`/`-item-value`/
`-empty` in `app.css`, reusing the existing `.chart-card` background/
border/radius/shadow language and the `.section-header h2` uppercase-
caption typography - no new color tokens). Purely a display regrouping -
every count/total/percent rendered is exactly what the existing
`ConditionIndicator`/`ChhPrevalenceItem` fields already carry (via the
existing `conditionToPrevalence()` helper for `ConditionIndicator`
sources); no calculation, denominator, Don't-know/Not-applicable/missing
handling, or REDCap mapping changed.
- **Current Health Status** (Section A): the 3-card `IndicatorKpi` row
  (`currently_ill`/`any_current_symptom`/`activity_or_school_affected`)
  replaced with one `IndicatorGroup` - matches the user's own worked
  example exactly (verified live: "Currently ill 0/47 · 0%", "Any current
  symptom 0/47 · 0%", "Activity/school affected (7 days) 3/47 · 6.4%").
- **Recent History of Illness** (Section B): `consultation_required` +
  `recurrent_illness` folded into one `IndicatorGroup`;
  `school_days_missed_summary` (a mean/median/range numeric summary, not a
  simple n/N%) kept as its own `NumericSummaryCard` in a single-card
  `kpi-row` below the group, per the instruction to keep numeric summaries
  separate.
- **Neurological History** (Section D) / **Vision and Hearing** (Section
  E) / **Hospitalisation, Treatment and Allergy** (Section G): the
  `ChartCard`-wrapped `PrevalenceList` used for the 4 (D/E) or 5 (G)
  same-shaped raw indicators is now an `IndicatorGroup` instead - visually
  more compact (inline rows vs. one progress-bar row each) while keeping
  the exact same items; the paired `DetailDisclosure`+`DetailTable` (exact
  Yes/No/Don't-know/Valid N/Asked N values) is unchanged, just no longer
  nested inside a `ChartCard` wrapper. The genuinely distinct composite/
  conditional-denominator KPI cards above each group
  (`any_neurological_history`, `treated_head_injury`,
  `any_sensory_concern`, `any_vision_indicator`, `major_treatment_history`,
  `hospitalisation_count_summary`) are unchanged. G's separate "Allergy
  Type" prevalence chart-card (a variable-length category distribution, not
  a small fixed set of Yes/No indicators) is unchanged.
- **Functional Health Status** (Section H): the 3-card row
  (`any_functional_limitation`/`suboptimal_health`/`poor_health`) folded
  into one `IndicatorGroup`; the `chart-grid two-col` (Overall Perceived
  Health distribution + Function-Specific Limitation prevalence list) is
  unchanged - both are genuinely multi-item distributions, not a handful of
  flat indicators.
- **Assessment Readiness** (Section I): the 2-card row
  (`condition_affecting_performance` + the manually-built "Any
  Assessment-Day Concern" count/total/percent) folded into one
  `IndicatorGroup`; the `chart-grid two-col` (Well Enough for Assessment
  three-way breakdown + Assessment Decision distribution) and the
  Performance-Affecting Conditions prevalence chart-card are unchanged.
- **Not touched**: Major or Chronic Illness (Section C), Developmental and
  Learning History (Section F), and Data Quality - their existing KPI
  cards are either composites/numeric-summaries (kept separate per
  instruction) or already a proper distribution/chart, not a repeated group
  of same-shaped flat indicators.
Files changed: `frontend/src/routes/HealthScreening.tsx` (new
`IndicatorGroup` component + the 7 section edits above),
`frontend/src/styles/app.css` (new `.indicator-group*` rules). No backend
file touched. Frontend `tsc --noEmit` and `npm run build` both succeed.
Live-verified via the same cached local Playwright install at 1400px
(Current Health Status, Neurological History, Assessment Readiness - all
render as compact bordered panels with correctly wrapped inline rows,
composite KPI cards and charts unaffected, zero overlap) and at 400px
(Hospitalisation/Treatment/Allergy and Current Health Status both reflow
each indicator to its own full-width row, no clipping/overlap). Backend
untouched (158/158 tests unaffected, not re-run since no backend file
changed).

**Page-wide visual-hierarchy consistency pass (2026-09-15, same day -
supersedes the section-by-section `IndicatorGroup` additions above; every
one of the 9 CHH sections now follows one identical template instead of
each having its own ad hoc mix of KPI rows):** the prior pass had only
added a compact grouped panel *alongside* each section's existing KPI
cards, so several sections (most visibly Hospitalisation, Treatment and
Allergy - the example called out) still opened with 1-2 large `x/47` KPI
cards above the new compact panel, and Major or Chronic Illness displayed
one number twice (`unknown_chronic_history_count` as its own standalone
KPI card, when it is defined as - and was already visible via -
`any_listed_condition`'s own composite sublabel). Root cause: there was
no single shared template governing section layout - each section's JSX
independently decided its own card mix, so "compact panel" and "large KPI
card" ended up applied inconsistently section to section.

Fixed by giving every one of the 9 sections the same three-part body,
built from the same two reusable pieces:
1. **`IndicatorGroup`** (the compact panel from the prior pass) always
   comes first and now holds *every* flat or conditionally-denominated
   indicator in the section - including ones that were previously left in
   a separate KPI card because they have their own smaller denominator
   (e.g. Neurological History's `treated_head_injury`, "among those with a
   head injury"; Developmental History's `concern_without_diagnosis`) -
   `IndicatorGroup`'s row format already carries each item's own N, so a
   differing denominator was never a reason to keep it as a separate card.
2. **`.chh-highlight-row`** (new CSS, `app.css`) - a compact, sharper-
   corner/tighter-padding scoped override on `.kpi-card` (same established
   pattern as `.ses-metric-row .kpi-card`/`.coding-score-row .kpi-card`/
   `.physical-activity-page .kpi-card`), applied to a `kpi-row` that now
   holds *only* composite indicators (`CompositeKpi`, which need their own
   "unknown/missing" sublabel) or true numeric summaries (mean/median/
   range) - and only when that metric is genuinely non-duplicative of the
   group above it. This row is visually smaller than the page's ordinary
   `.kpi-row`, so it never again reads as "large cards" beside the compact
   panel.
3. Charts/distributions and the exact-value `DetailDisclosure` come after,
   unchanged in content.
- **Hospitalisation, Treatment and Allergy** (the flagged example): now
  opens with one `IndicatorGroup` (ever hospitalised, surgery, medication,
  known allergy, recurrent hospitalisation - 5 items, unchanged data) and
  ONE compact `.chh-highlight-row` below it (major treatment history
  composite + hospitalisation count numeric summary - both non-duplicative
  of the 5 flat items above), then the exact-values disclosure and the
  Allergy Type chart - no card appears above the group, no metric repeats.
- **Major or Chronic Illness**: `diagnosed_condition` moved into a
  (single-item) `IndicatorGroup`; the standalone "Unknown Chronic History"
  KPI card was **removed outright** - its number was always identical to
  `any_listed_condition`'s own `unknown_or_missing_count`, already shown in
  that composite card's sublabel, so keeping both was showing one number
  twice. Only `any_listed_condition` remains as a `.chh-highlight-row`
  composite card.
- **Neurological History**: `treated_head_injury` moved from its own KPI
  card into the `IndicatorGroup` (now 5 items); `any_neurological_history`
  is the sole remaining `.chh-highlight-row` composite card.
- **Vision and Hearing**: unchanged item set, just reordered so the
  `IndicatorGroup` (4 items) comes before the `any_sensory_concern`/
  `any_vision_indicator` `.chh-highlight-row` pair instead of after.
- **Developmental and Learning History**: `any_developmental_concern`,
  `diagnosed_condition`, and `concern_without_diagnosis` (previously 2 flat
  KPI cards + 1 differently-denominated KPI card) all moved into one
  `IndicatorGroup` - this section now has no separate composite/highlight
  row at all, since none of its remaining metrics need one.
- **Recent History of Illness**: unchanged item set; `school_days_missed_
  summary` (mean/median/range, non-duplicative) moved into a
  `.chh-highlight-row` instead of the page's ordinary `.kpi-row`.
- **Current Health Status / Functional Health Status / Assessment
  Readiness**: already matched the template from the prior pass (a single
  `IndicatorGroup`, no separate KPI row) - unchanged.
`IndicatorKpi`/`PrevalenceKpi` (the two prior per-item KPI-card components)
are now fully unused and were deleted, not left as dead code - every caller
that used them now reads from `IndicatorGroup` instead.
Files changed: `frontend/src/routes/HealthScreening.tsx` (reordered/
consolidated all 9 sections onto the shared template, deleted the two dead
components), `frontend/src/styles/app.css` (new `.chh-highlight-row`
rule). No REDCap mapping, calculation, denominator, Don't-know/Not-
applicable/missing handling, or backend file changed - confirmed by
re-checking `git status` before considering this done. Frontend
`tsc --noEmit` and `npm run build` both succeed. Live-verified via the same
cached local Playwright install at 1400px (all 9 sections screenshotted -
every section now opens with exactly one compact `IndicatorGroup`, at most
one small `.chh-highlight-row` beneath it, no card appears above the group,
no metric duplicated between the group and a highlight card, zero
overlap) and at 390px (Hospitalisation, Treatment and Allergy - the
flagged example - reflows cleanly to one column with no clipping or
overlap). Backend untouched (158/158 tests unaffected, no backend file
changed).

**Highlight cards restored to standard size + two composites promoted out
of their compact panel (2026-09-15, same day - refines, not reverts, the
consistency pass above; the `IndicatorGroup` compact-panel-first structure
and every calculation/denominator are unchanged):** a senior review asked
for genuinely important composite indicators to read as prominent
"highlight cards" again (naming "Any Developmental Concern," "Any
Neurological History," "Suboptimal Health," "Participants Flagged for
Review," and "Completed Forms" as examples) - the prior pass's
`.chh-highlight-row` had shrunk every composite/numeric-summary card to a
tighter, sharper-corner size specifically to avoid reading as "large
cards" next to the compact panel. Since the compact `IndicatorGroup` panel
now always comes first on every section (fixed in the pass above), a
standard-size highlight row after it no longer reads as a heavy card
sitting above/beside the compact content - it reads as a normal "here are
the key figures" row, which is what was wanted.
- **`.chh-highlight-row` CSS rule removed** (`app.css`) and every
  `className="kpi-row chh-highlight-row"` in `HealthScreening.tsx`
  reverted to plain `className="kpi-row"` - so every composite
  (`CompositeKpi`) and numeric-summary (`NumericSummaryCard`) highlight
  card on the page (Recent History of Illness's School Days Missed, Major/
  Chronic Illness's `any_listed_condition`, Neurological History's
  `any_neurological_history`, Vision and Hearing's `any_sensory_concern`/
  `any_vision_indicator`, Hospitalisation's `major_treatment_history`/
  Hospitalisation Count) now renders at the same standard `.kpi-card` size
  as Overview's "Participants Flagged for Review"/"Completed Forms" cards -
  one consistent highlight-card size dashboard-wide, not two competing
  sizes.
- **Two composites promoted out of their `IndicatorGroup` into their own
  highlight card**, per the named examples: **Developmental and Learning
  History**'s `any_developmental_concern` (previously folded into the
  compact panel alongside `diagnosed_condition`/`concern_without_diagnosis`
  - the panel now holds just those 2, with `any_developmental_concern` as
  its own full-width highlight card below) and **Functional Health
  Status**'s `suboptimal_health` (previously folded in alongside
  `any_functional_limitation`/`poor_health` - the panel now holds just
  those 2, with `suboptimal_health` as its own highlight card). Two new,
  narrowly-scoped local components render these - `IndicatorHighlightKpi`
  (a single `ConditionIndicator`, same shape as the deleted `IndicatorKpi`)
  and `PrevalenceHighlightKpi` (a single `ChhPrevalenceItem`, same shape as
  the deleted `PrevalenceKpi`) - reintroduced deliberately narrow (used
  only for these 2 promoted metrics), not a full revert of the prior
  consolidation. `poor_health`/`any_functional_limitation` and
  `diagnosed_condition`/`concern_without_diagnosis` remain in their compact
  panels - only the two explicitly named metrics were promoted.
- Every other section's highlight-card set is unchanged in content (only
  in size, per the CSS revert above): Overview, Major/Chronic Illness,
  Neurological History, Vision and Hearing, Hospitalisation.
No REDCap mapping, calculation, denominator, or backend file changed -
purely a presentation/component-choice change on `HealthScreening.tsx` and
`app.css`. Frontend `tsc --noEmit` and `npm run build` both succeed.
Live-verified via the same cached local Playwright install at 1400px
(Overview, Developmental and Learning History, Functional Health Status
all screenshotted - both promoted composites now render as full-width
standard highlight cards with real live values, e.g. "Any Developmental
Concern 11/47 · 23.4%," "Suboptimal Health 12/47 · 25.5%"; Hospitalisation's
2-card highlight row now renders at standard equal-width/aligned-corner
size) and at 390px (Functional Health Status reflows cleanly to one
column, no overlap, no orphaned row). Backend untouched (158/158 tests
unaffected, no backend file changed).

**Genuine visual-hierarchy redesign (2026-09-15, same day - supersedes the
"card sizing" framing of every pass above; this is the pass that actually
changes what the page looks like, not just how many cards each section
has):** a user audit correctly identified that `.indicator-group`,
`.kpi-card`, and `.chart-card` all shared nearly identical background/
border/radius/shadow, so every prior consolidation pass only changed *card
count*, never *card appearance* - the page still read as one long stack of
same-looking white boxes. Fixed with a real three-tier visual system,
scoped entirely to this page (no shared component's default styling
touched):
- **New `.chh-section-panel` wrapper** - every section's `.chh-section-body`
  (Overview through Assessment Readiness; **Data Quality intentionally
  excluded**, unchanged per instruction) now also carries this class, which
  gives the whole section ONE bordered frame (`--surface-1` background,
  hairline border, `--radius-card-lg`, one padding) - so a section reads as
  one cohesive block, not a stack of independently-boxed cards.
- **Tier 1 - `.indicator-group` restyled from a mini-card-grid to a flat,
  tinted, list-style panel**: `--surface-2` tint (not `--surface-1`), no
  shadow, sharper `--radius-control` corner, each indicator a label/value
  row on a CSS grid separated by a hairline `border-bottom` (was flex-wrap
  chips with no separators) - reads as a compact fact sheet, deliberately
  the quietest tier. Sections D and G (5 items each) now most clearly
  demonstrate this - a proper multi-column list of rows, not a card grid.
- **Tier 2 - `.kpi-card` (untouched)** - since tier 1 is now flat/tinted
  and tier 3 (below) is flattened, the existing shadow + top tone-accent
  bar on `.kpi-card` now genuinely reads as "the prominent tier" by
  contrast, without changing `.kpi-card`'s own CSS at all (it's used
  dashboard-wide, so it was never touched). Holds exactly the named
  composite/numeric highlights: Any Neurological History (D), Any
  Developmental Concern (F, inside its summary panel - see below), Any
  Sensory Concern/Any Vision Indicator (E), Major Treatment History +
  Hospitalisation Count (G), Suboptimal Health (H, inside its summary
  panel), Participants Flagged for Review + Completed Forms (Overview).
- **Tier 3 - `.chart-card` flattened inside `.chh-section-panel`**: `.chart-
  card`'s background/border/shadow/radius/padding are all overridden to
  `none`/`0` **only when it is a direct child (or a `.chart-grid` child) of
  `.chh-section-panel`** - a chart now renders as plain analytical content
  inside the section's one frame, not another identical floating card.
  Consecutive stacked charts get a hairline `border-top` divider instead of
  their own card border; two-column (`chart-grid.two-col`) pairs get a
  vertical `border-left` divider on the second chart above 760px, which
  switches to a horizontal `border-top` divider once the grid collapses to
  one column below 760px (kept in sync with `.chart-grid.two-col`'s own
  breakpoint) - verified live at both 1400px (vertical divider) and 390px
  (horizontal divider, clean single-column stack, no clipping). `.chart-
  card`'s own default styling - used by every other page - is completely
  unchanged; every override is scoped under `.chh-section-panel`.
- **Sections C, F, and H specifically redesigned** (the "weak" sections
  called out in the audit, where a near-empty 1-2-item flat panel sat above
  a separately elevated highlight card and still read as two disconnected
  boxes): new `SectionSummaryPanel` component merges the section's one
  important composite/derived metric and its remaining flat indicators into
  ONE bordered, tone-accented panel - the highlight renders as a header
  line (large tone-colored value + label + sublabel) above a hairline
  divider, with the flat indicator(s) as compact rows below. Reuses the
  exact `kpi-tone-*` CSS custom properties (`--tone-accent`/`--tone-accent-
  soft`) every `KpiCard` already defines (applied via `kpi-tone-${tone}` on
  the wrapper), so the accent-color language matches the highlight-card
  tier exactly, distinguished by a left accent bar instead of `.kpi-card`'s
  top bar. C now combines `diagnosed_condition` + `any_listed_condition`;
  F combines `diagnosed_condition`/`concern_without_diagnosis` +
  `any_developmental_concern`; H combines `any_functional_limitation`/
  `poor_health` + `suboptimal_health`. No value is duplicated between the
  highlight line and the rows below - each metric appears exactly once.
- **Formatter refactor (no calculation change)**: the value/sublabel
  string-building logic previously inlined in `CompositeKpi`/the two
  deleted highlight-Kpi components is now 6 small pure functions
  (`compositeValue`/`compositeSublabel`/`indicatorValue`/
  `indicatorSublabel`/`prevalenceValue`/`prevalenceSublabel`), called both
  by the standalone highlight `KpiCard`s (D, E, G, Overview) and by
  `SectionSummaryPanel` (C, F, H) - so a metric's displayed string can never
  drift between the two rendering paths. `IndicatorHighlightKpi`/
  `PrevalenceHighlightKpi` (added in the prior pass) were deleted - fully
  superseded by `SectionSummaryPanel` at their only two call sites.
No REDCap mapping, calculation, denominator, API contract, or Data Quality
section changed - purely `HealthScreening.tsx` (component restructuring)
and `app.css` (the new `.chh-section-panel`/`.chh-summary-panel` rules and
the restyled `.indicator-group`). Frontend `tsc --noEmit` and `npm run
build` both succeed. Live-verified via the same cached local Playwright
install against real REDCap data: full-page 1400px screenshot confirms
every section (Overview through Assessment Readiness) now renders as one
bordered frame containing a visually distinct flat tinted list, prominent
shadowed highlight card(s), and flattened in-frame charts - a clearly
different rhythm from the prior "stack of identical cards" look; close-up
screenshots of Neurological History and Hospitalisation confirm the
three-tier hierarchy and the two-column chart divider render correctly;
Data Quality confirmed still rendering with its original plain styling
(no frame). 390px screenshots of Recent History of Illness,
Hospitalisation, and Functional Health Status confirm clean single-column
reflow with no overlap, clipping, or orphaned rows. Backend untouched
(158/158 tests unaffected, no backend file changed).

**"Developmental Domains Affected" chart stretch/empty-space bug fixed
(2026-09-15, same day - one-line CSS fix, no data/component change):**
reported as excessive empty space below the bars, a compressed-looking
plot area, an oversized card, and a vertical divider running far past the
actual chart. **Root cause**: `.chart-grid` (the shared grid used
dashboard-wide) relies on CSS Grid's default `align-items: stretch`. On
every other page this is harmless, because each `.chart-card` still has
its own visible border/shadow - a taller sibling just means a taller white
box. The prior same-day visual-hierarchy pass flattened `.chart-card`
*inside* `.chh-section-panel` (removed its border/background), so that
same stretch instead produced bare, unbounded empty space below a short
chart. Measured live before the fix: the "Developmental Domains Affected"
chart-card (title + 190px chart) was stretched to 422px to match its much
taller sibling, "Domain Prevalence" (an 8-row list) - and the two-column
divider rule (`border-left` on the second grid item) inherited that same
stretched height, so it visibly ran well past the chart's own content.
**Fix**: added `.chh-section-panel .chart-grid { align-items: start; }` -
each grid item now sizes to its own content instead of the row's tallest
sibling, consistent with this page's existing "no fixed heights, rows
expand naturally per content" rule. Scoped to `.chh-section-panel` only -
`.chart-grid` on every other page (Overview, Demographics, Screen Time,
etc.) is completely unaffected. No `CategoryBarChart`/`ChartCard` prop,
height, margin, data, calculation, or REDCap mapping was touched - the
190px chart height that was already producing clearly readable bars/
gridlines/labels is unchanged; the container around it just no longer
gets artificially stretched.
- **Confirmed same bug, same fix, on the identically-shaped pairing**:
  Functional Health Status's "Overall Perceived Health" chart (190px)
  next to "Function-Specific Limitation" (an 8-row list) had the exact
  same stretch/divider symptom - now sizes correctly with the same rule
  (no separate CSS needed, since the fix is scoped to `.chh-section-panel
  .chart-grid` broadly, covering every two-column chart pairing on the
  page: B, F, H, I).
Live-verified via the same cached local Playwright install, measuring
actual rendered heights before/after: "Developmental Domains Affected"'s
chart-card went from a stretched 422px (matching its sibling) to its own
natural 244px; screenshots confirm the bars/gridlines/x-axis labels
(0/1/2/3+) render exactly as before (same chart, same data), the empty
space below the bars is gone, and the divider between the two columns now
ends at each column's own real content height. Re-checked "Overall
Perceived Health" with the same result. At 390px, `.chart-grid.two-col`'s
existing breakpoint collapses to one column as before - confirmed no
horizontal overflow (`document.documentElement.scrollWidth <=
clientWidth`) and no leftover stretch artifacts. Data Quality untouched.
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend file
touched.

**Section G (Hospitalisation, Treatment and Allergy) focused visual cleanup
(2026-09-15, same day - scoped to this one section only, no other section
touched):**
- **Duplicate heading removed**: the section's `IndicatorGroup` call was
  passing `title="Hospitalisation, Treatment and Allergy"`, which repeated
  the exact same text the `SectionHeader` immediately above the panel
  already shows - `IndicatorGroup`'s `title` prop is now optional
  (`title?: string`, `HealthScreening.tsx`) and the internal
  `.indicator-group-title` element is only rendered when a title is passed;
  Section G's call now omits it entirely. Every other `IndicatorGroup`
  caller (A, B, D, E, I) still passes its own title and is unaffected -
  this is a per-call opt-out, not a component-wide behavior change.
- **New scoped CSS class, `.chh-hospitalisation-panel`** (added alongside
  `chh-section-body chh-section-panel` on this section's wrapper div only):
  top padding tightened from the shared `--space-5` (24px) to `--space-4`
  (16px) - now that the internal title/divider is gone, less top padding
  is needed before the first indicator row; side/bottom padding and every
  other section's panel padding are unchanged. The same class also scopes
  a `.kpi-card` padding override (`--space-3`/`--space-4` instead of the
  default `--space-4` all around) for the "Major treatment history"/
  "Hospitalisation Count" pair directly below the panel - same established
  pattern as `.ses-metric-row .kpi-card`/`.coding-score-row .kpi-card`
  elsewhere in the app. `.kpi-row`'s own grid (equal-width, stretched to
  equal height, collapsing to one column on narrow screens) was not
  touched, so the two cards remain aligned at equal height on desktop and
  stack cleanly on mobile, exactly as before - just shorter.
No value, calculation, denominator, label, API call, or REDCap mapping
changed - purely the heading/padding presentation described above. Data
Quality and every other section's frame/padding are untouched. Frontend
`tsc --noEmit` and `npm run build` both succeed. Live-verified via the
same cached local Playwright install against real REDCap data: measured
before/after - both KPI cards went from a stretched-but-matched 118px to a
tighter 118px→110px pair (still exactly equal height to each other);
confirmed zero `.indicator-group-title` elements render inside this
section's panel (was 1, duplicating the SectionHeader). Screenshots at
1400px confirm the section now reads as one cohesive block (heading once,
compact flat panel, then the two KPI cards immediately below with no
redundant title bar in between) and at 390px confirm clean single-column
stacking with no horizontal overflow (`document.documentElement.
scrollWidth <= clientWidth`).

**Full compact infographic redesign (2026-10-10) - supersedes every
`IndicatorGroup`/`CompositeKpi`/`SectionSummaryPanel`/`AlertStrip`/
`NumericSummaryCard`/9-section (A-I) layout described above; those React
components and their `.indicator-group*`/`.chh-summary-panel*`/
`.chh-alert-strip*`/`.chh-hospitalisation-panel` CSS no longer exist in
the codebase (deleted, confirmed via grep with no remaining consumer -
do not try to restore or reference them):** `HealthScreening.tsx` was
rewritten from scratch into a short, compact clinical page. Every number
is still read from the exact same `/dashboard/health` response
(`completion`, `named_conditions`, `general_flags`, `chh.*`) - no backend
field, calculation, or denominator changed.

- **Data Quality section removed entirely** from this page (was Section
  13 at the bottom) - that functionality lives only on the dedicated
  `/data-quality` page now, per explicit instruction not to duplicate it
  here. `ChhDataQuality`/`chh.data_quality` is untouched in the API/types,
  simply no longer rendered on this page.
- **Overview** - the module-status-line badge (unchanged) is followed by
  one `.stat-strip` of 4 compact `.stat-block`s (same shared component
  Dashboard/Study Questionnaires already use): Completed CHH Forms
  (`completion`), Current Illness (`chh.current_health.currently_ill`),
  Chronic Conditions (`chh.chronic_illness.any_listed_condition`), and
  Neurological / Developmental History - deliberately shown as **two
  separate existing numbers** (`chh.neurological.any_neurological_history`
  and `chh.developmental.any_developmental_concern`), never merged into a
  single invented composite, per the explicit "do not invent composite
  clinical indicators" instruction.
- **Current Health Snapshot** (Sections A & B) - a two-column
  `chart-grid.two-col` inside one `chh-section-panel`: left column is a
  `DonutChart` of `currently_ill` (Yes/No/Don't know, `valid_n`
  denominator) plus a compact `MiniStatRow` for Activity/School Impact and
  a small `CategoryBarChart` (height 110) for the symptom-count
  distribution; right column is a `MiniStatRow` list of 5 composite/
  indicator percentages (chronic, neurological, sensory, developmental,
  hospitalisation/treatment) - this list itself is the "concise comparison
  chart," since all 5 real percentages sit side by side with their own
  thin `monitor-bar`. No per-symptom bar chart or repeated chart-per-field
  remains.
- **Assessment Readiness** (Section I) - one `DonutChart` of
  `chh.alerts`' 4 mutually-exclusive categories (No Concern/Assessment
  Concern/Assessment Deferred/Missing Decision - confirmed mutually
  exclusive by the backend's own `_chh_alert_category` precedence logic,
  so a single segmented donut is correct here), colored via `DonutChart`'s
  new optional `colors` prop (`var(--status-good/-warning/-critical/
  -neutral)`) instead of its default generic palette - a `MiniStatRow` for
  "Participants Flagged for Review" sits below with an explicit note that
  it is a separate, broader indicator, not a 5th category of the donut.
- **Detailed Indicator Explorer** - one `SectionHeader` + one
  `.chh-explorer` wrapper holding ~12 collapsed-by-default
  `DetailDisclosure` rows (one per domain: named conditions, general
  flags, current symptoms, recent illness, chronic illness, neurological,
  sensory, developmental, hospitalisation, functional health, assessment
  day), each containing small `.data-table`s (new local renderers:
  `ConditionDetailTable`, `CompositeDetailTable`, `PrevalenceDetailTable`,
  `CategoryDetailTable`, `ThreeWayDetailTable`, `NumericDetailTable`) -
  every exact Yes/No/Don't-know/Valid-N/Asked-N value, category
  distribution, three-way breakdown, and numeric summary that used to be a
  standalone chart on the page is still present here, just moved into one
  collapsed reference section instead of being always-visible.
- **`DonutChart.tsx` (shared component) extended, not replaced**: new
  optional `colors?: string[]` prop (falls back to the existing
  `CATEGORICAL_COLORS` palette when omitted) - every other caller
  (Overview's Sex Distribution, etc.) is unaffected.
- **Dark-mode table-text bug found and fixed during this pass**: table
  cells inside `.chh-explorer` inherited a too-dark/low-contrast color in
  dark theme (confirmed via computed-style inspection - no single CSS rule
  was directly responsible; the inherited chain resolved several shades
  darker than the panel's own background). Fixed by explicitly pinning
  `.chh-explorer table.data-table td { color: var(--text-primary); }` /
  `th { color: var(--text-muted); }` - verified before/after via
  `getComputedStyle` (fixed to `rgb(238,241,247)`, the correct dark-theme
  `--text-primary`) and a cropped screenshot of an open disclosure.
Tests: none (frontend-only; no backend file touched, no calculation
changed). Verified: `tsc --noEmit` clean, `npm run build` succeeds.
Live-verified against a local backend hitting live REDCap (212
registered, 102/212 CHH complete at time of check): every Overview KPI,
donut, and MiniStatRow value cross-checked against a fresh `curl` of
`/api/v1/dashboard/health` (e.g. currently ill 8/103 (7.8%), chronic
2/102 (2%), neurological 7/103 (6.8%), developmental 21/102 (20.6%),
alerts 103/103 No Concern, flagged 15/212) - all matched exactly;
screenshots confirmed in both light and dark theme at 1400px and a
390px mobile width (no horizontal overflow); the Detailed Indicator
Explorer's tables were spot-checked open (Major or Chronic Illness,
Hospitalisation/Treatment/Allergy) against the same live payload. No
unresolved field-mapping or denominator question was found during this
pass - every value used was already an existing, approved backend field.

**"Health-History Overview" redesign (2026-10-10, same day - supersedes
the compact-infographic redesign immediately above; the Detailed
Indicator Explorer and the 2 `ConditionCompositionChart` cards it
replaced are gone, superseded by the always-visible disease matrix
below) - built on a full manual data-verification audit of this
instrument against live REDCap, which also surfaced and fixed a genuine
pre-existing backend bug:**

**Bug found and fixed**: none of the Child Illness History `_spec`/
`_reason`/`_name` free-text follow-up fields (e.g. `chh_illness_3mo_spec`,
`chh_chronic_condition_spec`, `chh_medicine_name`) were ever included in
`LIVE_FIELDS` (`live_field_map.py`) - so every "Yes but missing
description" calculation, including the pre-existing (UI-removed but
still-computed) `chh.data_quality.yes_missing_specification`, was silently
comparing a real coded answer against an always-absent field, inflating
every count to nearly the full Yes-count for that question. Confirmed
live before the fix: "Illness requiring consultation (Q4) missing
specification" read **47** (= the entire Q4-Yes count) instead of the
true **1**. Fixed by adding a new `CHH_SPECIFICATION_FIELDS` tuple (14
fields) to `LIVE_FIELDS` - no calculation logic changed, only which
fields are actually fetched from REDCap. `chh_assessor_remarks` (unread
by any calculation) and `chh_seizures_age_onset`/`chh_seizures_recent_date`
(free text, not a coded value+unit pair) were deliberately not added,
consistent with "only fetch fields an actual calculation uses."

**New backend addition** (additive only - every existing `chh.*` field/
calculation is unchanged): `chh.verification_flags`
(`ChhVerificationFlags` schema, `_build_chh_verification_flags()` in
`module_analytics.py`) - narrow, mechanically-defined, reproducible
checks recomputed fresh on every request, never hardcoded:
- `tb_without_chronic_condition_count`/`_ids` - TB (Q8c) coded Yes while
  "any chronic condition" (Q7) is coded No - a generalized version of the
  audit's 09IND210B finding.
- `missing_consultation_description_count`/`_ids` - Q4=Yes with a blank
  Q4a (branching logic `[chh_illness_3mo]='1'` means this is never
  legitimately N/A) - reproduces the audit's 06IND356G finding.
- `checkbox_blank_on_complete` (one entry per Q2/Q17/Q23) - a record
  marked Complete with **not even "None" ticked** on that checkbox. Uses a
  new, dedicated `_chh_checkbox_truly_blank()` helper - deliberately
  **not** the existing `_chh_checkbox_answered()` (used by
  `_chh_checkbox_domain_status()` for every other checkbox calculation on
  this page), since that helper can never return False for this project:
  REDCap exports every checkbox option's `___code` sub-field as `"0"` (not
  blank) for every registered child regardless of completion (the
  documented 2026-09-14 quirk), so "any non-blank sub-field" is never a
  valid "did they actually answer" signal. The new helper checks for any
  code (including the None code) actually being `"1"` instead. Every
  existing checkbox calculation (`any_current_symptom`, etc.) is
  untouched - this is a new, separate, additive check only.
Free-text-vs-code contradictions (the audit's 09IND253B TB/free-text case)
are deliberately **not** automated - reliable free-text parsing can't be
done without guessing, so that category is described qualitatively in the
page copy instead of flagged programmatically. Tests: 3 new in
`test_module_analytics.py` (one per flag type, including a dedicated
regression test for the checkbox-quirk distinction above) + a shape
assertion added to the existing `/dashboard/health` endpoint test.
Backend: **167/167 tests pass** (up from 164).

**Frontend** (`HealthScreening.tsx` fully rewritten again, `DonutChart.tsx`
unchanged from the prior pass, `app.css` additions only):
- **A. Health History at a Glance** - `.stat-strip` 4 blocks: Health Forms
  Completed (`completed/222`, the senior-confirmed `STUDY_ORIGINAL_
  ENROLLMENT` constant from `lib/studyCohort.ts` - footnote separately
  states the live `completed/total_registered` figure too, so the
  222-cohort number and the valid-response/active-cohort number are never
  mixed into one ratio), Current Illness, Chronic Conditions
  (`any_listed_condition` composite - an existing, already-approved
  backend composite, not invented here), and Neurological/Developmental
  History (still two separate real numbers side by side, never merged
  into one fabricated composite, same precedent as the prior pass).
- **B. Current Illness** - two-column: left = one donut (`currently_ill`
  Yes/No/DK) + a ranked compact list of `symptom_prevalence` (not a bar
  chart) with an explicit "may overlap" note; right = `MiniStatRow`s for
  Activity/School Impact and Healthcare Consultation, plus compact
  `InlineStatList`s (new component - label/value rows, no chart) for
  illness frequency and school absence, plus the school-days-missed
  numeric summary as plain text.
- **C. Reported Diseases and Medical History** - the page's primary
  section, per explicit instruction to make actual conditions visible
  rather than hiding them behind broad labels. New always-visible
  `DiseaseMatrixTable` component (not behind a disclosure) - 3 compact
  tables (Chronic Conditions / Neurological and Developmental History /
  Other Medical History), each row an unmodified `ConditionIndicator`
  (Condition | Yes n(%) + a small inline proportion sliver | No | DK |
  Valid N | Asked N). A `.chh-matrix-scroll` wrapper (`overflow-x: auto`)
  keeps these tables from blowing out the page on narrow screens instead
  of clipping or forcing page-level horizontal scroll - found and fixed
  live via a 390px Playwright check during this pass. An explicit note
  clarifies 0-Yes rows are genuine coded No (never a blank mistaken for
  No) and that condition counts are never summed into a fabricated "total
  affected children."
- **D. Hospitalisation and Medication** - `ever_hospitalised` +
  `hospitalisation_count_summary` (mean/median) + `recurrent_
  hospitalisation`, `regular_medication` - explicitly does **not**
  reproduce medicine names/reasons or hospitalisation-reason free text,
  per instruction; a one-line note says these are recorded in REDCap but
  not shown here.
- **E. Developmental Concerns and Overall Health** - new `RankedList`
  component (rank + label + bar + count/%, sorted by count descending) for
  `domain_prevalence`; `domain_count_distribution` shown inline to make
  "multiple concerns per child" visible; a note distinguishes an explicit
  "None" response from the rare literally-blank-checkbox case, **using the
  new `verification_flags.checkbox_blank_on_complete` count directly**
  (e.g. "...excludes 1 record where this checkbox was left entirely blank
  - see Findings to Verify") rather than a vague caveat - a genuine
  distinction made possible by this pass's new backend field, not merely
  asserted. `overall_health_distribution` kept as the one remaining small
  `CategoryBarChart` on the page (Very good → Very poor, `showPercent`).
  The previous pass's separate "Functional Health Status" section
  (`any_functional_limitation`/`poor_health`/`suboptimal_health`/function
  checklist) is **not** on this page any more - out of the new,
  intentionally tighter spec's explicit section list; nothing was deleted
  from the backend/API, it's simply not surfaced here (same "nav-hidden
  but not removed" precedent used throughout this app).
- **F. Assessment Readiness** - per the "one main donut for current
  illness, not a donut for every condition" rule, the prior pass's
  Assessment-Day-Decision donut was replaced with compact lists:
  `ThreeWayInlineList` for `well_for_assessment` (Q25) and an
  `InlineStatList` for `assessment_decision_distribution` (Q27), plus
  `condition_affecting_performance` (Q26) and `performance_condition_
  prevalence` (Q26a) as before - every field used is a real recorded
  readiness/decision field, nothing inferred from a diagnosis/medication/
  symptom.
- **Findings to Verify** - new `FindingsToVerify` component, a single
  collapsed-by-default `DetailDisclosure` driven entirely by `chh.
  verification_flags` (recomputed live, never hardcoded): TB-without-
  chronic-condition, missing-consultation-description, and the 3
  checkbox-blank-on-complete groups, each with its count and record IDs.
  Explicit copy frames these as "verification flags only - not confirmed
  diagnoses or confirmed data-collector errors" and separately notes "this
  application has no per-user access control - record IDs below are
  visible to anyone who can open this page; treat this section as
  internal-use only" (this app genuinely has no auth/access-control layer
  anywhere, so "authorised users only" could not be implemented as a real
  restriction - a fake client-side gate was deliberately not added, since
  it would give false confidence rather than real protection). No child
  names or raw free-text medical histories are reproduced anywhere on the
  page.
- **New shared CSS**: `.chh-inline-list*`, `.chh-matrix-*`, `.chh-ranked-*`,
  `.chh-verify-*` in `app.css`; the prior pass's now-unused `.chh-explorer`
  wrapper rules were left in place only where still referenced (the
  dark-mode table-text-contrast fix pattern was defensively reapplied
  directly on `.chh-matrix-table`, since these tables are no longer nested
  inside a `<details>` the way the fix's original rule targeted).
Tests: 3 new backend tests + 1 endpoint shape assertion (see above); no
frontend tests exist in this project (consistent with every other page).
Verified: `tsc --noEmit` clean, `npm run build` succeeds, backend
**167/167** tests pass. Live-verified against a local backend hitting live
REDCap (212 registered, 102/212 CHH complete, 103 substantively-answered
per the existing 103-vs-102 reconciliation): every KPI, matrix row, and
Findings-to-Verify entry cross-checked against a fresh `curl` of
`/api/v1/dashboard/health` and matched exactly (e.g. TB 1/102, Anaemia
2/103, any developmental concern 21/102 (20.6%), healthcare consultation
47/103 (45.6%) with exactly 1 missing-description flag after the
LIVE_FIELDS fix, 1 record flagged blank on each of Q2/Q17/Q23).
Screenshots confirmed in both themes at 1400px and a 390px mobile width
(zero console errors; zero horizontal page overflow after the matrix-
table-scroll fix). Scope confirmed via `git diff --stat`: only
`HealthScreening.tsx`/`app.css`/`liveDashboard.ts` (frontend) and
`live_field_map.py`/`module_analytics.py`/`dashboard.py`/two test files
(backend) changed - no other route, unrelated dashboard section, or the
separate Data Quality page was touched.

**Findings to Verify refined into a record-grouped view (2026-10-10, same
day - frontend-only, `HealthScreening.tsx`/`app.css` only; `chh.
verification_flags` itself and every detection rule in
`module_analytics.py` are byte-for-byte unchanged):** the flat per-flag-
type list (3 sections, each with its own count and a comma-joined ID list)
was restructured so each **record** appears once, with its own distinct
flags listed underneath - no two distinct flags are ever merged into one
line even when they share a record (verified: 06IND356G correctly shows
4 separate bullet flags, not 1).
- New `flattenFindings()` helper turns `verification_flags` into one row
  per (record, flag) pair - `totalFlags` (flag-instance count) and
  `uniqueRecords` (distinct-record count) are both derived from this same
  flattened list, so they can never drift apart from what's rendered. The
  disclosure's own summary text now reads exactly `"Findings to Verify —
  {N} flag(s) across {M} record(s)"` (correct singular/plural via a new
  `pluralize()` helper), live-verified as `"Findings to Verify — 5 flags
  across 2 records"` against the current live data.
- **Access-control check performed before implementing**: confirmed via a
  codebase-wide search (`login|auth|jwt|session.*user|role`) that this
  application has **no authentication or authorization system anywhere**
  - the only match was an unrelated REDCap-API-token reference in
    `redcap/client.py`. Since there is no real role/session system to
  restrict record IDs to, the section does **not** claim to be secure.
  Instead, a client-side **"Show record IDs" / "Hide record IDs" toggle**
  (plain `useState`, defaults to hidden) controls whether IDs render as
  `••••` or the real ID - explicitly documented in the section's own copy
  as "a display preference only, not a real security boundary... do not
  treat this toggle as access control," since anyone who can open the page
  can already read the IDs directly from the `/dashboard/health` API
  response regardless of this toggle's state.
- Each record's flag line keeps both its description and its REDCap
  field/question name (e.g. "Healthcare consultation (Q4) = Yes with a
  blank required description (Q4a) (chh_illness_3mo_spec)").
- Old `.chh-verify-item*`/`.chh-verify-ids*` CSS (flat-list layout) was
  replaced with `.chh-verify-toggle`/`.chh-verify-records`/`.chh-verify-
  record*`/`.chh-verify-field` (record-grouped layout) - same restrained
  styling (hairline separators, small type, no new cards/charts/colors),
  confirmed via grep to have no other consumer before removing.
- Both verification disclaimer paragraphs were kept (and the access-
  control caveat added as a second, explicit paragraph) - "automated
  screening flags only... require human review; none of them is a
  confirmed data-entry error or a confirmed clinical diagnosis."
Tests: this project has no frontend test suite (consistent with every
other page) - verified instead via (1) a standalone Node script
reproducing the exact `flattenFindings`/grouping/pluralize logic against
the real live-shaped payload (5 flags/2 records; 06IND356G's 4 flags
confirmed distinct, not merged; a synthetic all-empty payload confirmed
0 flags/0 records) and (2) a live Playwright check against the real
backend + dev server: heading text exact match, toggle hides/reveals IDs
correctly (06IND356G/09IND210B), both themes screenshot-verified with
legible contrast, zero console errors. Backend: 167/167 tests pass
(unaffected, no backend file touched this pass - confirmed via `git
diff --stat`).

**Visual-polish UI refactor (2026-10-10, same day - `HealthScreening.tsx`/
`app.css` only; no backend file touched, no calculation/field-mapping
changed):** a pure layout/typography/alignment pass, triggered by a review
that found the disease matrix's columns inconsistent and numbers hard to
read.
- **Disease matrix table** - switched to `table-layout: fixed` with an
  explicit `<colgroup>` (Condition gets the flexible share; Yes is a fixed
  148px column holding the sliver bar + value together, right-aligned; No/
  DK/Valid N/Asked N are fixed 72px columns) instead of the browser's
  `auto` layout, which had left a large empty gap between the condition
  name and the clustered numeric columns. Every numeric column is now
  right-aligned (condition names stay left-aligned); font size raised
  slightly (0.8rem → 0.82rem) for readability.
- **Valid N vs Asked N discrepancy - audited, confirmed as correct
  source-data behaviour, not a bug**: re-verified against the same root
  cause already documented in the 2026-10-10 audit above (record
  06IND361B answered every question but isn't marked Complete in REDCap,
  so Valid N can be 1 higher than Asked N on most rows; one row, TB, is
  the opposite case - one additional Complete form skipped only that
  field). Rather than changing any denominator, this is now explained
  directly on the page: a new lead paragraph above the 3 matrix tables,
  plus a native `title=""` tooltip (dotted-underline "hover for
  definition" affordance) on the Valid N/Asked N column headers and every
  cell in those columns.
- **`.chh-section-panel` radius** reduced from `--radius-card-lg` (18px,
  the generic dashboard-wide card radius) to `--radius-sharp` (3px) -
  scoped to this page's own class, so no other page's cards are affected
  - matches the "0-4px for tables/bars/panels" clinical-aesthetic
  instruction.
- **Assessment Readiness's "large unused lower region"** - traced to
  `performance_condition_prevalence` always being a non-empty array (one
  entry per fixed option label, usually all zero-count) rendering inside
  a full `ChartCard` even with nothing to show. Now renders a single-line
  `chh-matrix-note` instead of a padded, mostly-empty card whenever no
  option actually has a non-zero count (uses `.some(i => i.count > 0)`,
  not `.length > 0`); the real data case (future "X children have a
  performance-affecting condition" state) still renders the full
  `ChartCard` exactly as before.
- **Current Illness donut** reduced from 150px to 124px (component layout
  itself, `.donut-chart`'s flex-row/legend-beside-ring structure, was
  already correct and untouched) - less visually dominant relative to the
  ranked symptom list beneath it.
- Mobile/tablet re-verified after these changes: `.chh-matrix-scroll`'s
  existing contained horizontal scroll (from the earlier redesign pass)
  still correctly keeps the now-wider fixed-width matrix tables from
  blowing out the page - confirmed zero page-level horizontal overflow at
  390px and 820px.
Tests: none (pure CSS/layout/JSX-structure change, no calculation touched
- confirmed via `git diff --stat` showing only the 2 frontend files
changed). Verified: `tsc --noEmit` clean, `npm run build` succeeds,
backend 167/167 unaffected. Live-verified via the same Playwright pattern
against a real backend + dev server: zero console errors at 1400px/820px/
390px in both themes; zero horizontal overflow at any width; a blocked-
API test confirmed the existing error/retry state still renders correctly
(this pass didn't touch `DataLoadError`/`FullScreenLoader`); every other
route (`/`, `/screen-time`, `/study-questionnaires`, `/data-quality`,
`/registry`) spot-checked with zero console errors, confirming the
scoped `.chh-section-panel`/`.chh-matrix-*` CSS changes didn't leak
elsewhere.

**Current Illness section rebuilt, donut removed (2026-10-10, same day -
`HealthScreening.tsx`/`app.css` only; every other section on this page,
all calculations, and `DonutChart.tsx` itself are untouched):**
- **3-KPI row** (Currently Ill / Healthcare Consultation 3 months /
  Activity-School Impact 7 days) now sits at the top of the section,
  reusing the exact `.stat-strip`/`.stat-block` markup the page-level KPI
  row already uses (a new `.chh-illness-kpi-strip` modifier only shrinks
  the value font slightly) - not a new component, per "follow the
  existing design system."
- **Donut removed.** New `ComparisonBars` component (one horizontal,
  square-ended `monitor-bar` per category, bar width = that category's own
  percent of the distribution's `valid_n`) replaces it for two genuinely
  mutually-exclusive distributions, shown as a balanced two-column
  `chart-grid.two-col` row: **Current Illness Status** (Currently ill/Not
  ill/Don't know) and **Illness Frequency (3 months)** (None/Once/Twice/
  Three or more times) - both read the exact same `chh.current_health
  .currently_ill`/`chh.recent_illness.illness_frequency_distribution`
  fields as before, just rendered as bars instead of donut slices or a
  bare numeric list. `ComparisonBars` is deliberately distinct from the
  pre-existing `RankedList` (used below for symptoms): `RankedList` scales
  each bar relative to the list's own max, correct for items that can
  overlap (multi-select symptoms); `ComparisonBars` scales by true percent
  of one shared denominator, correct for mutually-exclusive categories -
  using the wrong one for either data shape would have been misleading.
- **Reported Symptoms** and **School Absence Due to Illness** are now
  their own full-width `ChartCard`s below the two-column row (same
  `RankedList`/`ThreeWayInlineList` + mean/median note as before, just
  promoted out of being squeezed into the old two-card layout).
- **Valid N (103) vs Asked N (102) explained directly in this section
  now too** (previously only explained under "Reported Diseases and
  Medical History") - re-confirmed the same, already-documented root
  cause (one record, 06IND361B, answered every question but isn't
  REDCap-marked Complete) still holds; a new one-line note under the KPI
  row cross-references the fuller explanation lower on the page instead of
  duplicating it. No denominator was changed or hidden.
- `DonutChart` import removed from this file (confirmed via grep: no
  longer used anywhere in `HealthScreening.tsx`; the shared `DonutChart.tsx`
  component itself is untouched and still used elsewhere, e.g. Overview's
  Sex Distribution).
Tests: none (pure UI change, no backend file touched, no calculation
changed - confirmed via `git diff --stat` showing only the 2 frontend
files). Verified: `tsc --noEmit` clean, `npm run build` succeeds, backend
167/167 unaffected. Live-verified via the same Playwright pattern against
a real backend + dev server, both themes, at 1400px and 390px: zero
console errors, zero horizontal overflow, the 3-KPI strip and comparison
bars collapse cleanly on mobile (reusing `.stat-strip`'s existing
responsive breakpoints), the blocked-API error/retry state still renders
correctly, and every other route spot-checked with zero console errors.

**Dashboard-wide content cleanup - verbose explanatory paragraphs removed
(2026-10-10, same day - frontend text/content only; no backend file, data,
or calculation touched):** an audit found several pages had accumulated
long explanatory paragraphs (methodology commentary, repeated REDCap-
live-data/denominator disclaimers, "how to interpret this chart" prose)
from the iterative redesign passes earlier this day. Trimmed throughout to
short labels/subtitles, with genuinely necessary detail moved into a
native `title=""` tooltip instead of staying as page copy - nothing
essential (counts, percentages, Valid N/Asked N/DK/N/A labels, real
findings) was removed, only the prose explaining them.
- **`HealthScreening.tsx`** (heaviest pass): removed the Current-Illness
  section's Valid-N-vs-Asked-N paragraph (explanation moved to a `title`
  tooltip on the "Currently Ill" KPI label, reusing the same
  `VALID_N_TITLE` constant already on the matrix table headers), the
  "Reported Diseases" section's lead paragraph and trailing "0 Yes" caveat
  paragraph (tooltips on the Valid N/Asked N table headers already cover
  this), the Developmental Concerns section's two-sentence "need not sum"
  paragraph (now a single data line), the hospitalisation/medication
  "reasons not reproduced" sentences, and 3 of 3 `FindingsToVerify`
  disclaimer paragraphs (compressed to 2 short lines: one for "automated
  flags, needs human review," one for the no-access-control caveat with
  its fuller detail moved into a `title` tooltip). `SectionHeader` notes
  referencing internal spec lettering ("Section F -", "Section G -",
  "Section I -") were dropped as meaningless to a dashboard user. Dead CSS
  (`.chh-matrix-note-lead`) removed after its only consumer was deleted.
- **`Overview.tsx`**: the Assessment Progress trend panel's redundant
  subtitle (near-duplicate of its own title) removed; the single-month
  explanatory sentence and the two long "timeline unavailable" reason
  sentences shortened to a few words each.
- **`StudyQuestionnaires.tsx`**: page subtitle and 2 domain footnotes
  (SES sub-items, Anthropometry) shortened; raw internal field-name
  mentions removed from one of them.
- **`ScreenTime.tsx`**: page subtitle (two sentences explaining the
  DSEQ-banded-minutes estimation methodology) shortened to one short
  phrase that still flags the values as estimated.
- **`Neurodevelopment.tsx`**: the no-data state's reassurance sentence
  ("this will populate automatically... no value is invented here")
  removed - the data fact alone (0 of N answered) is kept.
- **`DataQuality.tsx`**: a cross-reference footnote sentence (Assessment
  QC → Cross-Form Consistency) removed as non-essential navigation prose.
- **`AssessmentToolStatus.tsx`**: the Valid N definition sentence moved
  to a `title` tooltip on the Valid N column header; a redundant
  "search, filter, and view..." clause (self-evident from the UI
  controls themselves) dropped from a section subtitle.
- **`AssessmentProgress.tsx`**: a subtitle's "see Overview for the
  headline counts" cross-reference clause dropped.
- **`DietaryIntake.tsx`**: a section note exposing the raw REDCap field
  name `die_other_specify` to end users was shortened to plain language
  with no field-name leak.
No REDCap mapping, calculation, denominator, or API response changed in
any of the above - confirmed via `git diff --stat` touching only the
files listed, none of them backend. Verified: `tsc --noEmit` clean,
`npm run build` succeeds (JS bundle shrank slightly, consistent with
removed text); backend 167/167 unaffected (not touched). Live-verified
via the same Playwright pattern against a real backend + dev server, both
themes: zero console errors across `/`, `/health-screening`,
`/study-questionnaires`, `/data-quality`, `/assessment-tool-status`,
`/dietary-intake`, `/screen-time`, `/neurodevelopment`, `/progress`; zero
horizontal overflow; Child Health History's rendered page height dropped
noticeably with no orphaned empty space left behind by the removed
paragraphs (panels re-flowed to their natural, now-shorter content
height, nothing hardcoded to a fixed size).

---

## STUDY ENROLLMENT HEADLINE - 222 vs 212 (2026-09-17)

Overview's Study Snapshot "Total Registered" card now shows **222**
(original/overall enrolled cohort), with a support line reading "212
current/active · 5 migrated · 5 deceased" - **every other count on the
entire dashboard is completely unchanged** and still reads the live,
REDCap-computed `total_registered` (212 at time of writing).

**Why 222 is hardcoded (the one deliberate exception to "never hardcode
participant counts"):** before implementing, the full frontend + backend
was searched for `212`, `222`, `migrated`, `deceased`, `enroll`,
`withdraw`, `original`, `cohort` - confirmed `total_registered` is never a
literal; it is `len(children)` computed fresh from live REDCap registration
records on every request (`live_dashboard_service.py`). There is **no
REDCap field, instrument, or record anywhere** that encodes an original
222-count or a migrated/deceased status - the only status-like field,
`baby_status` (Live/Dead), already governs the unrelated Excel/CSV export's
"Active Case" definition (see ACTIVE CASE DEFINITION above) and has never
fed the main "Registered" count. Since 222/5/5 are senior-confirmed
figures with no REDCap source, and the user explicitly chose "static
configured constant" over inventing a REDCap field or re-auditing metadata
for something that provably isn't there, this was implemented as a
documented, clearly-commented exception rather than left unimplemented or
silently guessed at.

**Implementation** (`frontend/src/routes/Overview.tsx` only - no backend
file touched): three new local constants, `STUDY_ORIGINAL_ENROLLMENT =
222`, `STUDY_MIGRATED_COUNT = 5`, `STUDY_DECEASED_COUNT = 5`, with a code
comment explaining they are NOT REDCap-derived and must be updated by hand
if the senior-confirmed figures ever change - unlike every other number on
this page. Only the Snapshot strip's first card changed: `label` "Registered"
→ "Total Registered", `value` `overview.total_registered` → `STUDY_
ORIGINAL_ENROLLMENT`, `support` "Total study population" → "{live
total_registered} current/active · 5 migrated · 5 deceased" (reuses the
existing `SnapshotMetricCard` component's `support` line - no new card, no
UI expansion, per instruction). The Study Snapshot section's own note text
was also updated ("...Total Registered's enrollment figure is
senior-confirmed, see below") so the section no longer overstates that
*every* headline is live-calculated. `overview.total_registered` itself is
byte-for-byte unchanged and still powers every denominator/percentage/chart
on this page (SES/SSRS coverage, Sex/Age Distribution, the Assessment Tool
Status section) and every other route (Registry, Progress, Assessments hub,
Demographics, the Excel/CSV export, Child Health History) - confirmed via
`git diff --stat` showing only `Overview.tsx` changed for this task, and a
live API check (`/api/v1/dashboard/overview` → `total_registered: 212`,
unchanged).

**Not touched, intentionally**: Registry's "N registered participants"
result-count text (an operational/filtered count, not the headline) and
the Assessments hub's "Total Registered Cases" `InstrumentCoverageCard`
(a registration-form-*completion* coverage metric, `212/212 (100%)`, not
the enrollment headline) - both left reading the live 212, since the task
was scoped to "the main overall record-count KPI/headline" and explicitly
said not to expand the UI or duplicate the second metric elsewhere.

Verified: `tsc --noEmit` clean, `npm run build` succeeds. Live-checked: API
still returns `total_registered: 212`; screenshot confirms the Snapshot
card renders "Total Registered / 222 / 212 current/active · 5 migrated · 5
deceased" while every other Overview figure (SES 67/212, SSRS Parent/Child,
Assessment Tool Status, Sex Distribution "212 REGISTERED", Age Distribution
181/31) remains exactly the live 212-based values. `git diff -- frontend/
src/routes/Overview.tsx` shows the complete, minimal change. Backend
untouched.

---

## LOCAL DEV CORS - PORT 5174 ALLOWED (2026-09-17)

Local dev CORS errors on `/api/v1/dashboard/overview` and
`/api/v1/dashboard/assessment-tool-status` when the frontend ran on
`http://localhost:5174` (Vite's fallback port when 5173 is already taken)
were fixed by widening the **existing** `CORSMiddleware` config - no second
CORS implementation was added.

- **`backend/app/config.py`**: `Settings.cors_allow_origins` default
  changed from `"http://localhost:5173"` to
  `"http://localhost:5173,http://localhost:5174"` (comma-separated, parsed
  by the existing `cors_origins_list` property - unchanged logic). This is
  still explicit origins, not `*` - `app/main.py`'s
  `app.add_middleware(CORSMiddleware, allow_origins=settings.
  cors_origins_list, allow_credentials=True, ...)` is completely untouched,
  since `allow_credentials=True` already made a wildcard origin invalid
  per the CORS spec (browsers reject `*` with credentials) even before
  this fix.
- **`backend/.env`** (local, untracked - not committed): the same
  `CORS_ALLOW_ORIGINS` line updated to include both origins, since this
  file overrides the `config.py` default whenever present and is what was
  actually driving the running local backend.
- **`backend/.env.example`**: same value + a comment explaining Vite's
  5173→5174 fallback behavior, so a fresh local setup gets both ports
  allowed by default without needing this fix rediscovered.

**Root cause of an initial false negative while verifying this fix**: a
stale backend process from an earlier session was still holding port 8001
(confirmed via `netstat -ano | grep 8001` → PID still listening), so a
freshly-started `uvicorn --reload` process failed to bind
(`WinError 10013`) and requests kept silently hitting the old process with
the old CORS origin list - same "stale/zombie backend process" precedent
already documented in the FRONTEND ERROR ISOLATION section above, now also
seen on port 8001, not just 8000. Killed the stale PID and restarted
cleanly before re-verifying.

Verified after a clean restart: `curl` with `Origin: http://localhost:5174`
against both `/dashboard/overview` and `/dashboard/assessment-tool-status`
returns `access-control-allow-origin: http://localhost:5174` (200 OK, both
simple GET and CORS preflight OPTIONS); `Origin: http://localhost:5173`
still returns `access-control-allow-origin: http://localhost:5173`
(unaffected). A headless-browser load of `http://localhost:5174/` against
the live backend rendered Overview fully (Study Snapshot, Assessment Tool
Status, Sex/Age Distribution) with zero console errors. Backend
`test_config.py` (4/4) re-run, unaffected - it constructs its own
`Settings` with an explicit `cors_allow_origins` value, never depends on
the default. Frontend `tsc --noEmit` and `npm run build` both succeed. No
API endpoint, REDCap logic, dashboard calculation, or data-processing code
was touched - this was a CORS-configuration-only change.

---

## OVERVIEW - "CURRENT ACTIVE CASES" INFO BANNER (2026-09-17)

A new, small, static info banner - **"CURRENT ACTIVE CASES: {N}" / "Assessment
and dashboard analysis currently reflects {N} active cases."** - was added to
Overview, directly below the Study Snapshot strip and above Assessment Tool
Status. This did not exist before this pass - a prior request assumed it
already existed ("the banner we just discussed"); a codebase-wide search
found no such element, so the user was asked and confirmed creating a new
banner (not restyling something existing) was the right scope.

- **Data**: both `{N}` occurrences read the same live `overview.
  total_registered` every other figure on this page already uses - not a
  new number, not hardcoded. No calculation, denominator, or the 222/212
  distinction documented in the "STUDY ENROLLMENT HEADLINE" section above
  was touched by this banner - it is a display of the existing live 212,
  same as the Snapshot card's own support line.
- **Visual treatment**: a soft, diffused, **static** glow (no animation)
  using the dashboard's existing blue accent (`--series-1`, the same color
  as the live badge/links/section-header dots) - a slightly brighter
  1px border plus a two-layer `box-shadow` (a tight 1px accent ring + a
  wider soft blur), and a very subtle background tint, all via rgba
  literals matching `--series-1`'s hex (same precedent as `.kpi-tone-*`/
  `.registry-result-context`, which do the same since CSS custom
  properties can't carry alpha without `color-mix()`). A separate
  `:root[data-theme="dark"] .active-cases-banner` override brightens the
  tint/border/glow proportionally for the dark theme's own `--series-1`
  hex, matching the app's existing dark-theme-override pattern. Explicitly
  **not** a `--status-warning`/`--status-critical` tone, so it never reads
  as an alert.
- **New CSS**: `.active-cases-banner`/`-title`/`-text` in `app.css`
  (inserted just before the existing "Assessment Tool Status card" CSS
  block). **New JSX**: a small `<div className="active-cases-banner">`
  block in `Overview.tsx`, between the `.snapshot-strip` and the
  `assessmentToolStatus &&` block. Deliberately not a `KpiCard`/
  `SnapshotMetricCard` - a plain two-line text block, per instruction not
  to make it a large KPI card.
No REDCap mapping, calculation, denominator, API contract, or Data Quality
section changed - purely additive presentation on `Overview.tsx`/`app.css`.
Frontend `tsc --noEmit` and `npm run build` both succeed. Live-verified via
the same cached local Playwright install against real REDCap data at
1400px (light and dark theme) and 390px: banner renders "CURRENT ACTIVE
CASES: 212" / "...212 active cases.", glow is visibly present but subtle
in both themes, text wraps cleanly at 390px with zero horizontal overflow,
and every other Overview figure (Assessment Tool Status, Sex/Age
Distribution, SES) is unaffected.

**Breathing glow animation added (2026-09-17, same day):** the banner's
glow now slowly expands and contracts (~3.6s, `ease-in-out`, infinite) -
the banner itself (position, size, border, text) stays completely
stationary, since only the `box-shadow` property is animated, never
`transform`/`border`/`padding`/`margin`. Two new `@keyframes`
(`active-cases-banner-glow` light, `active-cases-banner-glow-dark`) each
interpolate between the existing resting box-shadow (unchanged, still the
base/fallback value) and a slightly larger-blur/higher-opacity peak, using
the same `--series-1`-matching rgba literals already established - no new
colors. The `animation` itself is declared only inside `@media
(prefers-reduced-motion: no-preference)`, so a reduced-motion preference
leaves the plain static resting glow in place (verified:
`getComputedStyle(...).animationName === "none"` under
`reducedMotion: 'reduce'`, falling back to the unchanged base box-shadow,
not a frozen mid-animation frame). Frontend `tsc --noEmit` and `npm run
build` both succeed. Live-verified via the same cached local Playwright
install: sampled the banner's computed `box-shadow` and
`getBoundingClientRect()` three times across one full cycle - box-shadow
values changed between samples (confirming the animation runs) while `x`/
`y`/`width`/`height` were identical across all three (confirming zero
layout movement); screenshots ~1.8s apart show a visibly wider/softer glow
vs. a tighter/dimmer one with text, border, and position unchanged.

**Light Mode contrast strengthened (2026-09-17, same day - Dark Mode
untouched):** the banner read as "washed out" in Light Mode. Fixed by
raising only the Light-Mode-scoped rgba alpha values in `app.css` (all
still the same `--series-1`-matching blue, no new colors):
- Background: `rgba(42, 120, 214, 0.05)` → `0.12` (clearly visible tint,
  was near-white).
- Border: `rgba(42, 120, 214, 0.35)` → `0.55`.
- Resting glow: `0.08`/`0.14` → `0.12`/`0.22`; breathing peak (in
  `@keyframes active-cases-banner-glow`): `0.12`/`0.2` → `0.22`/`0.32`.
- `.active-cases-banner-text` color: `var(--text-secondary)` (muted
  gray-blue, the reported complaint) → `var(--text-primary)` (near-black,
  high contrast). `.active-cases-banner-title` stays `var(--series-1)`,
  already bold/accent-colored per the original request.
Dark Mode's own `:root[data-theme="dark"] .active-cases-banner` block and
its `active-cases-banner-glow-dark` keyframes are **completely unchanged**
- a new `:root[data-theme="dark"] .active-cases-banner-text { color: var(
--text-secondary); }` override was added specifically so Dark Mode's text
color (which the base-rule change would otherwise have altered too, since
Dark Mode never previously needed its own text-color override) stays
exactly as it was. Frontend `tsc --noEmit` and `npm run build` both
succeed. Live-verified via the same cached local Playwright install
against real REDCap data, reading actual computed styles (not just
screenshots): Light Mode now computes `background: rgba(42, 120, 214,
0.12)`, `border-color: rgba(42, 120, 214, 0.55)`, `title color: rgb(42,
120, 214)`, `text color: rgb(16, 24, 43)`; Dark Mode (toggled live via the
theme button) computes `background: rgba(57, 135, 229, 0.08)`, `border-
color: rgba(57, 135, 229, 0.4)`, `title color: rgb(57, 135, 229)`, `text
color: rgb(169, 178, 198)` - byte-for-byte identical to before this
change, confirming Dark Mode is unaffected. Reduced-motion re-checked:
`animationName: "none"`, falling back to the new (stronger) Light Mode
resting box-shadow. Screenshots confirmed at 1400px and 390px, both
themes - no horizontal overflow either width, banner clearly more
prominent in Light Mode without looking like an alert.

**Dark Mode brought to equal visual prominence (2026-09-17, same day - Light
Mode is the reference, its values untouched):** Dark Mode's alphas were
lower than Light Mode's (background 0.08 vs Light's 0.12, border 0.4 vs
0.55), so the banner read noticeably weaker in Dark Mode despite the prior
pass. Fixed by raising ONLY Dark Mode's `:root[data-theme="dark"] .active-
cases-banner` block and its `active-cases-banner-glow-dark` keyframes -
deliberately to *higher* alpha values than Light Mode's, not copies of
them:
- Background: `rgba(57, 135, 229, 0.08)` → `0.18`.
- Border: `rgba(57, 135, 229, 0.4)` → `0.55` (now matches Light Mode's
  border alpha exactly).
- Resting glow: `0.12`/`0.18` → `0.18`/`0.3`.
- Breathing peak (`@keyframes active-cases-banner-glow-dark`): `0.16`/`0.3`
  → `0.28`/`0.42`.
The higher Dark Mode alpha is intentional, not an oversight: the exact same
alpha value composited over Dark Mode's near-black page background
(`--surface-0` `#0c1220`) reads far more subdued than the same alpha over
Light Mode's white canvas, so matching Light Mode's *alpha numbers* would
NOT have matched its *visual weight* - matching the weight required going
higher. `.active-cases-banner-text`'s Dark Mode override (`--text-
secondary`) and the title's `--series-1` color in both themes were already
correct from the prior pass and are unchanged. No new colors were
introduced in either theme - both still resolve through `--series-1`'s own
per-theme hex (`#2a78d6` light / `#3987e5` dark).
No REDCap mapping, calculation, denominator, API contract, Data Quality
section, or banner wording changed - purely `app.css` alpha-value tuning.
Frontend `tsc --noEmit` and `npm run build` both succeed. Live-verified via
the same cached local Playwright install against real REDCap data, reading
actual computed styles at 1400px and 390px in both themes (toggled live via
the theme button): Light Mode `background: rgba(42,120,214,0.12)`, `border:
rgba(42,120,214,0.55)`; Dark Mode `background: rgba(57,135,229,0.18)`,
`border: rgba(57,135,229,0.55)` - border alpha now identical across themes,
background/glow deliberately stronger in Dark Mode as designed;
`animationName` correctly resolves to `active-cases-banner-glow` (light) /
`active-cases-banner-glow-dark` (dark) with motion enabled, and `"none"`
in both themes under `prefers-reduced-motion: reduce`. Screenshots at both
widths in both themes confirm comparable visual prominence, clean
single-column mobile stacking, and zero horizontal overflow.

---

## DASHBOARD REDESIGN - SECTION 1 (header + KPI row) - complete on
`feature/dashboard_redesign` (2026-09-23, not on `main`; supersedes an
earlier same-day pass on this branch that reused `SnapshotMetricCard` and
was explicitly rejected by the user as "too conservative... mostly changed
labels/values while reusing the old SnapshotMetricCard visual system")

A multi-section frontend-only visual redesign is underway on the
**`feature/dashboard_redesign`** branch - `main` is untouched. Section 1
(Overview's header + top KPI row) is implemented as a genuinely new
"monitoring system" card design, not a reskin of the existing
`SnapshotMetricCard`/`.snapshot-strip` system. Later sections are not yet
started. No REDCap integration, API contract, backend calculation, or
data-fetching logic was touched - presentation-only, and no backend file
was changed (confirmed via `git status --short`/`git diff --stat` - only
`CLAUDE.md` and 4 frontend files touched).

**Header** (`Overview.tsx`, same shared `PageHeader` component, extended
- not replaced): `eyebrow` "Study Monitoring Dashboard", `title` "ICMR
Neurodevelopment Study", `subtitle` "Live study overview and participant
assessment monitoring". `PageHeader.tsx` gained a new optional `right?:
ReactNode` prop (backward-compatible - every other page that omits it
renders exactly as before) wrapped in new `.page-header-row`/
`.page-header-main`/`.page-header-right` CSS (a flex row, `justify-
content: space-between`, wraps on narrow screens); Overview passes the
current dashboard date there, formatted from the **existing** `useRefresh
().lastUpdated` value (the same live-REDCap-fetch timestamp `Topbar.tsx`
already shows as "Last updated: HH:MM:SS") via `.toLocaleDateString("en-
GB", { day: "2-digit", month: "long", year: "numeric" })` - deliberately
a date, not a duplicate of Topbar's own time-of-day text. No new date
source was introduced.

**KPI row - new component, not the old one**: `SnapshotMetricCard.tsx`
was deleted outright (confirmed via grep to have no other consumers) and
replaced by a new, purpose-built `frontend/src/components/
MonitoringKpiCard.tsx` (`icon`, `label`, `value`, `support`, `tone: "blue"
| "teal" | "violet" | "amber"`, optional `percent?: number`). Rendered in
a new `.monitoring-kpi-grid` (CSS grid, 4 equal columns desktop → 2×2 at
≤980px → 1 column at ≤520px, replacing `.snapshot-strip`'s old flex-strip
layout) holding 4 cards, same underlying data sources as the prior pass -
none invented, none recalculated:
- **Total Cohort** - `STUDY_ORIGINAL_ENROLLMENT` (222, the unchanged
  senior-confirmed static constant, see "STUDY ENROLLMENT HEADLINE"
  above), support "Original enrolled cohort". Tone `blue`, no `percent`
  (a plain full-width tone-colored bar, not a fabricated 100%).
- **Current Active Cases** - `overview.total_registered` (live 212),
  support "Current analytical population". Tone `teal`, no `percent`.
- **Assessment Progress** - `assessmentToolStatus.overall_participant.
  done_count`/`.total`/`.percent` (the same existing participant-level
  Assessment Tool Status metric as the prior pass, unchanged calculation),
  value formatted `"N / 212"` (spaced, matching this redesign's mockup).
  Tone `violet`, **real** `percent={...overall_participant.percent}` -
  the bar is genuinely filled to that percentage, not decorative.
- **Core Assessment Completion** - `overview.core_assessment_count`/
  `overview.core_assessment_percent` (unchanged "Core REDCap Instruments
  Completed" six-instrument-intersection metric). Tone `amber`, real
  `percent={overview.core_assessment_percent}`.
Each card: a 34px circular icon chip, an uppercase tone-colored label, a
large tabular-nums value, secondary support text, and a 5px pill progress
bar at the bottom - and, critically, a **soft tone-tinted card surface**
(`background`/`border` resolved through new `--tone-surface`/`--tone-
border`/`--tone-accent`/`--tone-accent-soft` custom properties per tone
class, themselves resolved through the app's existing `--series-1`
(blue)/`--series-3` (teal)/`--series-violet`/`--series-4` (amber) design
tokens via rgba literals - no new colors introduced), not a plain white
card with only a colored icon. A `:hover` lift (`translateY(-2px)` +
stronger shadow + accent-colored border) was added, new for this card
type. **Dark mode is a deliberate second treatment, not an inversion**:
each tone has its own `:root[data-theme="dark"] .monitoring-kpi-tone-*`
override using different (generally higher-opacity) rgba values than
light mode - verified live: light-mode blue card background/border
`rgba(42,120,214,0.06)`/`rgba(42,120,214,0.22)` vs. dark-mode
`rgba(57,135,229,0.1)`/`rgba(57,135,229,0.32)`, and likewise for all
three other tones.
**Removed**: the "Study snapshot" `SectionHeader` (the new grid needs no
extra section label, it sits directly under the page header); the
`.snapshot-strip`/`.snapshot-tone-*`/`.snapshot-card-*`/`.snapshot-ssrs-*`
CSS block (fully dead after the component swap, replaced in place by the
new `.monitoring-kpi-*` rules, not left alongside it); the standalone
"Current Active Cases" info banner and `SsrsSummaryCard`/`SsrsRow`/
`sesCoverage` (removed in the prior, now-superseded pass - unchanged
here, still absent, still correctly non-duplicative with the Assessment
Coverage instrument grid further down the page). The `.active-cases-
banner*` CSS (breathing-glow keyframes) remains in `app.css`, still
unused - flag as dead CSS if a later section doesn't reclaim it.

Verified: `tsc --noEmit` clean; `npm run build` succeeds. Live-verified via
a cached local Playwright install against a real backend (port 8001) and
a live frontend dev server, both themes, at 1400px (desktop, 4-column),
800px (tablet, 2×2), and 390px (mobile, 1-column): zero horizontal
overflow at every width (`scrollWidth === clientWidth`), zero browser
console errors, all 4 card values read live from `overview`/
`assessmentToolStatus` (spot-checked: Total Cohort 222, Current Active
Cases 212, Assessment Progress 12/212 (5.7%), Core Assessment Completion
56/212 (26.42%)), computed `background-color`/`border-color` on every
card confirmed genuinely tone-tinted (not white) in both themes with
distinct light/dark alpha values as designed, header date rendered
correctly ("23 September 2026"). Nothing was committed - working tree
changes only, per instruction. Do not proceed to further Overview
sections (Assessment Tool Status, Study Profile, etc.) under this task -
they are explicitly out of scope and unchanged.

**Global shell redesign - sidebar + header (2026-09-23, same branch, same
day - supersedes the horizontal top-nav shell described earlier in this
file; Section 1's KPI grid above is unchanged, still `MonitoringKpiCard`/
`.monitoring-kpi-grid`):** the former sticky top nav bar (`Overview |
Registry | Assessments` links + a plain brand-text bar) was replaced with
a persistent **left sidebar** + a slimmer **shell header**, per an explicit
follow-up request for "a clearly visible transformation," scoped to the
shell only - no lower page content, calculation, REDCap mapping, or API
contract touched.

- **`frontend/src/components/Sidebar.tsx`** (new) - a ~246px fixed-width
  panel: brand block (icon chip + "ICMR / Neurodevelopment / Study"
  stacked text) at top, then 4 grouped nav sections built from a local
  `SECTIONS` array - **Main** (Dashboard → `/`), **Study** (Participants →
  `/registry`, Assessments → `/assessments`, with `matchAlso` keeping it
  active on `/physical-activity`/`/screen-time`/`/dietary-intake`/
  `/assessment-tool-status`, same "parent section stays highlighted on a
  child route" precedent the old `ASSESSMENT_ROUTES` array used), **Clinical**
  (Health → `/health-screening`, Development → `/neurodevelopment`),
  **Analysis** (Analysis → `/demographics` - previously reachable only via
  the Assessments hub's SES card; now also has a direct sidebar entry, no
  new route). A 5th **System** section renders a static, non-interactive
  "Settings" row (`aria-disabled`, no `NavLink`, no route) - per explicit
  instruction not to fabricate functionality, since no settings page/route
  exists. At the bottom, a **REDCap Live** status chip reuses the exact
  same `useRefresh().error` state the old top nav's live badge never
  actually surfaced - a genuine (if minor) behavior addition using only
  already-existing state, not a new connection mechanism: normally shows a
  green dot / "REDCap Live" / "Connected"; if the last refresh failed, it
  switches to an amber dot / "REDCap Issue" / "Refresh failed" via a new
  `.sidebar-status-warning` modifier class.
- **`frontend/src/components/Layout.tsx`** (rewritten): `.app-shell` is now
  a flex row (`Sidebar` + a `.app-main` column); the column's own `.app-header`
  carries the masthead (eyebrow "Study Monitoring Dashboard" / title "ICMR
  Neurodevelopment Study" / subtitle "Live study overview and participant
  assessment monitoring" - the exact same text Overview's own `PageHeader`
  showed in the prior pass) plus the right-side controls - live badge,
  last-updated date (`lastUpdated.toLocaleDateString(...)`, unchanged
  source), the refresh button, and the theme toggle. These controls'
  logic (`useRefresh()`/`useTheme()`) was inlined directly into `Layout.tsx`
  from the now-deleted `Topbar.tsx` (confirmed via grep to have no other
  consumer) - same behavior, not reimplemented. A hamburger button toggles
  a `mobileOpen` state that adds `.sidebar-open` to `.app-shell` and renders
  a click-to-close `.sidebar-scrim` overlay below ~900px, where the sidebar
  becomes an off-canvas drawer (`position: fixed; transform: translateX(-100%)`,
  slides in on open) instead of the old flattened mobile link list -
  `PageBackNav`/`RouteErrorBoundary` render exactly as before, unaffected.
- **`Overview.tsx`**: its own `<PageHeader eyebrow=... title=... subtitle=.../>`
  call (added in the prior same-day Section 1 pass) was removed - the new
  global shell header now shows this exact text on every page, so keeping
  it would have duplicated the masthead only on Overview. The page now
  opens directly with `.monitoring-kpi-grid`, unchanged from Section 1.
  `PageHeader` import and the no-longer-used `lastUpdated` destructure
  were removed (`PageHeader.tsx` itself, including its optional `right`
  prop added in Section 1, is unchanged and still used by every other
  page's own in-page title).
- **`icons.tsx`**: added `IconSettings` (a plain gear glyph, same `Svg`
  wrapper convention as every other icon in this file) for the sidebar's
  Settings row - no new icon library.
- **CSS** (`app.css`): the entire `.app-topnav`/`.topnav-*`/`.app-topbar*`
  rule set was replaced with `.app-shell`/`.app-sidebar`/`.sidebar-*`/
  `.app-header`/`.app-header-*` - sidebar background is `--surface-2`
  (light: soft neutral `#f5f7fb`, distinct from the page's pure-white
  canvas; dark: already a proper deep navy via the existing theme-token
  redefinition, no extra dark-mode CSS needed for the base surface) with
  one deliberate dark-only addition, a brighter `.sidebar-link.active`
  background (`rgba(57,135,229,0.22)` vs. light mode's `rgba(42,120,214,0.14)`
  fallback), same "higher alpha needed for equal visual weight against a
  dark background" precedent already used for the Active Cases banner
  elsewhere in this file. `.last-updated`/`.refresh-error` were kept
  (still used by the header controls); `.app-topbar`/`.app-topbar-status`/
  `.app-topbar-actions` were deleted as dead CSS now that `Topbar.tsx` is
  gone. The old `@media (max-width: 900px)` top-nav block was replaced with
  a sidebar-off-canvas-drawer block at the same breakpoint.
- **Bug caught during live verification and fixed before completing**: the
  mobile drawer's `.sidebar-scrim` (`z-index: 45`) was initially placed
  *above* `.app-sidebar` (`z-index: 40`), so opening the drawer would have
  visually shown the sidebar but silently intercepted every click on its
  nav links with the scrim underneath a taller z-index - confirmed via
  `document.elementFromPoint()` resolving to `sidebar-scrim` instead of
  `sidebar-link` at a sidebar coordinate. Fixed by raising `.app-sidebar`
  to `z-index: 50` (above the scrim's 45); re-verified
  `elementFromPoint()` now resolves to `sidebar-link` at the same
  coordinate.
No REDCap mapping, calculation, denominator, API contract, or any lower
page section (Assessment Tool Status card, Study Profile charts, Registry
table/filters/export, or any other route's own content) was touched -
confirmed via `git diff --stat` (`Sidebar.tsx`/`MonitoringKpiCard.tsx` new,
`SnapshotMetricCard.tsx`/`Topbar.tsx` deleted, `Layout.tsx`/`PageHeader.tsx`/
`icons.tsx`/`Overview.tsx`/`app.css` modified, no backend file). Verified:
`tsc --noEmit` clean; `npm run build` succeeds. Live-verified via the same
cached local Playwright pattern against a real backend (port 8001) and a
live frontend dev server, both themes, at 1440px (desktop - sidebar +
4-column KPI grid), 800px (tablet - sidebar hidden, hamburger visible,
2×2 KPI grid), and 390px (mobile - 1-column KPI grid, drawer open/closed):
zero horizontal overflow at every width, zero console errors, sidebar
`background-color` confirmed genuinely distinct from the white page canvas
in light mode (`rgb(245,247,251)`) and a proper dark navy in dark mode
(`rgb(26,35,56)`), active-link highlighting correct on both `/` (Dashboard)
and `/registry` (Participants), Registry's own page (Quick Queries, filter
bar, export buttons, participant table with live data) renders completely
unaffected under the new shell. Nothing was committed - working tree
changes only, per instruction. Do not proceed to redesigning any lower
dashboard section under this task, per explicit instruction.

**Section 2 - Assessment Progress monitoring panel (2026-09-23, same
branch, same day - supersedes the `.ats-card`/`.ats-test-col` four-equal-
column strip described in the Section 1/prior "Assessment Tool Status"
history above; the Section 1 sidebar/header/KPI cards themselves are
untouched):** the plain four-column rectangular strip was replaced with a
purpose-built two-column monitoring panel, same underlying data - no new
calculation, no backend/API/REDCap change.

- **`AssessmentToolStatusCard` rewritten** (`Overview.tsx`) - `.ats-panel`
  (one bordered/shadowed container, `--radius-card`, matching Section 1's
  card language) now opens with a subtitle ("Assessment completion across
  the active cohort"), then a `.ats-panel-grid` two-column layout (stacks
  to one column ≤760px): **left** - `.ats-overall-panel`, reusing the
  existing `DonutChart` component (already used for Sex Distribution) fed
  `[{label:"Completed",count:done_count},{label:"Remaining",count:total-
  done_count}]` from `status.overall_participant` - centre shows the
  percent, the donut's own legend rows surface the "Remaining" count as
  genuine extra context the KPI row above doesn't show, not a duplicate of
  it, per instruction; **right** - `.ats-tools-panel`, four
  `.ats-tool-row`s (SANGIAN/VWM/DCCS/CD, unchanged `*_participant`
  done_count/total/percent values), each a tinted icon chip (`IconGraduationCap`/
  `IconBrain`/`IconClipboardCheck`/`IconMonitor`) + label + value/percent on
  one line, a thin progress bar below filled to the real percent. The
  `SectionHeader` title was renamed from "Assessment Tool Status" to
  **"Assessment Progress"** (the `note="Administration status only - not
  outcome data"` disclaimer is unchanged, still present, still literal per
  the explicit "do not label this performance/outcome/score" instruction).
- **Colour reuse, not a new system**: `.ats-tool-row` is given the exact
  same `monitoring-kpi-tone-{blue,teal,violet,amber}` classes Section 1's
  KPI cards already define (custom properties only - `--tone-accent`/
  `--tone-accent-soft`/`--tone-surface`/`--tone-border`, including their
  existing dark-mode overrides) - so the icon chip/percent text/progress
  bar pick up each tool's tone automatically, with **no new colour
  tokens**. Per an explicit design self-correction during this pass: the
  first draft tinted each row's *entire* background with `--tone-surface`,
  which read as "the entire row strongly coloured" - the instruction's own
  called-out anti-pattern. Fixed by giving `.ats-tool-row` a neutral
  `--surface-2` background at rest, with the tone tint appearing only
  `:hover` (also satisfying the separate "subtle hover state" requirement
  in one change) - only the icon chip and the bar/percent text stay
  tone-coloured at rest, matching "tinted icon/background areas rather
  than the entire row strongly coloured" literally.
- **Participant Assessment Status preserved, not rebuilt**: the existing
  `ParticipantAssessmentStatusPanel` component (search/filter/common-
  participants toggle + the full per-child SANGIAN/VWM/DCCS/CD/Status
  table) is unchanged internally - same state, same filtering logic, same
  `.ats-pstatus-*` CSS. Only its toggle button's visible text changed from
  "Participant Assessment Status" to **"View Participant Assessment
  Status"** (matching this task's own example wording) and its placement -
  it now renders as the panel's own full-width footer bar (a new
  `.ats-panel .ats-pstatus { margin: ... }` rule negates `.ats-panel`'s
  padding just for this child, restoring the edge-to-edge bar look it had
  before, with `.ats-panel`'s `overflow: hidden` keeping it clipped to the
  panel's rounded corners).
No REDCap mapping, calculation, denominator, API contract, sidebar, header,
KPI card, or any section below Assessment Progress (Study Profile onward)
was touched - confirmed via `git diff --stat` (only `Overview.tsx` and
`app.css` changed for this pass; `Sidebar.tsx`/`MonitoringKpiCard.tsx`/
`Layout.tsx` untouched since Section 1). Verified: `tsc --noEmit` clean;
`npm run build` succeeds. Live-verified via the same Playwright pattern
against a real backend/live frontend dev server, both themes, at 1440px
(two-column) and 390px (stacked single column): zero horizontal overflow,
zero console errors, all values read live (spot-checked at time of
verification: SANGIAN/VWM 70/212 (33%), DCCS 68/212 (32.1%), CD/Overall
14/212 (6.6%) - moved from the task brief's own 12/212 figures purely from
REDCap data continuing to grow, confirming liveness); clicking "View
Participant Assessment Status" correctly expands the full 212-row table
with working search/filter/common-participants controls, confirming no
regression to that existing functionality. Nothing was committed - working
tree changes only. Do not proceed to Study Profile or any other section
under this task, per explicit instruction.

**Section 3 - Study Profile cohort snapshot (2026-09-23, same branch, same
day - supersedes the three plain `ChartCard`-wrapped charts described in
earlier Overview history above; the sidebar, header, KPI cards, and
Assessment Progress panel from Sections 1-2 are untouched):** the generic
`ChartCard`-wrapped Sex/Age/SES trio was replaced with a purpose-built
"cohort profile" card system - same live `sex_distribution`/
`age_distribution`/`udai_pareek_category_distribution` values, no new
calculation, backend, or API change.

- **New `.profile-grid` (2-col, collapsing to 1 col ≤900px)** replaces the
  old `chart-grid two-col` for the Sex/Age pair; the SES panel stays full
  width below it, unchanged positioning from before.
- **New shared `ProfileCardHeader`** (`Overview.tsx`) - a tone-tinted icon
  chip + uppercase title/subtitle, reusing the exact same
  `monitoring-kpi-tone-{blue,teal,violet,amber}` custom properties Section
  1's KPI cards and Section 2's tool rows already define - no new colour
  tokens introduced for this pass either.
- **`SexDistributionCard`** - the existing `DonutChart` component still
  renders the ring (`sex_distribution`, unchanged data), but its own
  built-in legend is hidden in this card's context only
  (`.profile-sex-ring .donut-legend { display: none; }` - `DonutChart`
  itself and every other page using it are untouched) in favour of a
  bespoke two-column Male/Female stat block below the ring (dot + count +
  percent + mini proportion bar each), matching this task's own mockup.
  Colour mapping is literal: Male → `--series-1` (blue), Female →
  `--series-2` (orange/coral) - already DonutChart's own default first-two
  category colours, so no override was needed.
- **`AgeDistributionCard`** - reuses the existing `CategoryBarChart`
  as-is (`mode="sequential"`, already blue/`--series-1`-family rounded-top
  bars with opacity scaled by count) with `showPercent` newly enabled so
  each bar's label reads "181 (85.4%)" instead of a bare count - only the
  surrounding card chrome (icon header) is new; no age category was added
  or removed, still exactly 8/9/10 years + any non-zero Other/Unknown
  buckets the API already returns.
- **`SesCategoryPanel`** - same `udai_pareek_category_distribution`
  categories/counts, but **re-sorted by count descending** (Lower-middle →
  Middle → Lower) instead of the numeric-code order used elsewhere in the
  app, specifically so the dominant 76% category renders as the first,
  longest bar - a display-only reordering of the same 3 real categories,
  never inventing or hiding one. Built as bespoke proportional rows (not
  the shared `HorizontalBarChart`) so each row shows Category / proportional
  bar / Count / Percent as genuinely separate columns, per this panel's own
  specified table shape - bar width is proportional to the **row's own
  share of the largest category's count** (so the top row reaches 100% of
  the track width), not a percent-of-total fill, making the dominant group
  immediately visible at a glance. Colour is a single restrained hue,
  `--series-violet` (already used elsewhere in the app, e.g. Assessment
  Progress's DCCS tone) - deliberately not a multi-hue "good/bad" spectrum
  across Lower/Middle/Upper, per the explicit instruction not to encode
  socioeconomic hierarchy as good/bad colours.
- **CSS**: new `.profile-card`/`.profile-card-header`/`.profile-card-icon`/
  `.profile-sex-*`/`.profile-ses-*` rules in `app.css`, inserted just
  before the existing `.chart-grid` rules (which remain unchanged and
  still used by every other Overview/page section, e.g. Current Data
  Signals, Assessment Coverage below Study Profile - unaffected). The
  now-fully-unused `HorizontalBarChart` import was removed from
  `Overview.tsx` (confirmed via grep no other usage in this file) - the
  component itself is untouched and still used by Demographics/Dietary
  Intake/other pages.
No REDCap mapping, calculation, denominator, API contract, sidebar, header,
KPI card, Assessment Progress panel, or any section below Study Profile
(Assessment Coverage onward) was touched - confirmed via `git diff --stat`
(only `Overview.tsx`/`app.css` changed for this pass; `Sidebar.tsx`/
`MonitoringKpiCard.tsx`/`Layout.tsx` untouched since Sections 1-2).
Verified: `tsc --noEmit` clean; `npm run build` succeeds. Live-verified via
the same Playwright pattern against a real backend/live frontend dev
server, both themes, at 1440px (2-col), 800px (tablet, still 2-col per
900px breakpoint), and 390px (mobile, fully stacked): zero horizontal
overflow, zero console errors, every displayed value read live and
exactly matching the task's own stated figures at time of verification
(Male 110/51.9%, Female 102/48.1%, 212 total; 9 years 181 (85.4%), 10
years 31 (14.6%), 8 years 0; Lower-middle 57/76%, Middle 17/22.7%, Lower
1/1.3%); donut legend confirmed hidden via computed `display: none`;
sidebar/KPI grid/Assessment Progress panel all confirmed still present and
unchanged on the same page. Nothing was committed - working tree changes
only. Do not proceed to Health, Development, Activity, Anthropometry, or
Participant Monitoring under this task, per explicit instruction.

**Section 3 "dial down the tiles" refinement (2026-09-23, same branch, same
day - supersedes the rounded/shadowed `.profile-card` tile system from the
immediately preceding pass above; sidebar/header/KPI cards/Assessment
Progress untouched, same as before):** a follow-up correction judged the
prior Study Profile redesign "too tile/card/infographic-heavy" and asked
for a sharp, low-ornament research-dashboard look instead. Same live
`sex_distribution`/`age_distribution`/`udai_pareek_category_distribution`
values throughout - no calculation, backend, or API change.

- **Sharp panel language**: `.profile-card` (`--radius-card`/18px,
  `--shadow-card`, generous padding) replaced by `.profile-panel`
  (`--radius-sharp`/3px, `--shadow-xs` only, tighter `--space-3`/`--space-4`
  padding, a plain hairline-bordered head instead of an icon-chip header
  row) - live-verified computed `border-radius: 3px` and a single-layer
  `box-shadow` in both themes.
- **No icon chips**: `ProfileCardHeader` (icon + tone-tinted circular chip)
  was replaced by a plain `ProfilePanelHead` (title + subtitle text only,
  the title's colour still resolved from the existing
  `monitoring-kpi-tone-*` custom properties applied to the panel wrapper -
  colour reused, but no chip/pill/box renders it). `IconCalendar` was
  removed from `Overview.tsx`'s imports as a result (no longer referenced
  anywhere in this file).
- **Sex Distribution**: the donut ring is kept (only two real categories,
  still the efficient read this instruction explicitly asked to preserve),
  but the boxed/bordered `.profile-sex-stat` tiles below it were replaced
  by two plain text columns (`.profile-sex-col`) separated by a single
  vertical hairline, each with a label + small dot, a large count, a
  percent, and a thin 3px rule (not a pill-shaped bar) - no background,
  no border, no radius on the columns themselves.
- **Age Distribution**: the `CategoryBarChart` bar-chart card was removed
  entirely per explicit instruction ("do NOT use a conventional bar-chart
  card") and replaced with a plain 3-column figure table
  (`.profile-age-cols`) - 8/9/10 years as three text columns (uppercase
  label, a large number, a percent), separated by hairlines, each with a
  thin proportional scale rule underneath (not an axis/gridline chart) so
  9 years' dominance (181, 85.4%) is still visually obvious without
  looking like a plotted chart.
- **SES Category**: kept as proportional rows but thinned and flattened -
  the 14px rounded bar-track became a 4px flat rule
  (`.profile-ses-row-rule`), rows are separated by hairlines instead of a
  gap, and category/count/percent are three aligned text columns with the
  rule now visually secondary (matching "the category, count and
  percentage should be more important than the graphic"). **New**: a
  `SesCategoryPanel` `totalRegistered` prop and a `.profile-ses-note` line
  - "`{classified}` of `{totalRegistered}` registered children have an SES
  classification" (live: "75 of 212...") - added directly below the rows so
  the 76%/22.7%/1.3% figures can never be misread as shares of the full
  212-child cohort; `classified` is the same live `udaiData` sum already
  used as the percent denominator, not a new/hardcoded number.
- Colour stayed intentionally sparse and unchanged in hue from the prior
  pass: Male blue (`--series-1`)/Female orange (`--series-2`) on the donut
  and its two columns; Age's scale rules use the panel's own blue tone;
  SES's rule/title use `--series-violet` (via the existing
  `monitoring-kpi-tone-violet` custom properties) - a single restrained
  hue, not a good/bad gradient across categories.
No REDCap mapping, calculation, denominator, API contract, sidebar,
header, KPI card, Assessment Progress panel, or any section below Study
Profile was touched - confirmed via `git diff --stat` (only
`Overview.tsx`/`app.css` changed for this pass). Verified: `tsc --noEmit`
clean; `npm run build` succeeds. Live-verified via the same Playwright
pattern against a real backend/live frontend dev server, both themes, at
1440px and 390px: zero horizontal overflow, zero console errors, every
displayed value matched exactly (212 total; Male 110/51.9%, Female
102/48.1%; 8y 0/0%, 9y 181/85.4%, 10y 31/14.6%; Lower-middle 57/76%,
Middle 17/22.7%, Lower 1/1.3%; SES note "75 of 212..."); computed panel
`border-radius` confirmed 3px in both themes; sidebar/KPI grid/Assessment
Progress panel all confirmed still present and pixel-unchanged. Nothing
was committed - working tree changes only. Do not proceed to any section
below Study Profile under this task, per explicit instruction.

**"Current Data Signals" + "Data Collection & Quality Status" removed
outright (2026-09-23, same branch, same day - a straight removal, not a
redesign; sidebar/header/KPI cards/Assessment Progress/Study Profile all
untouched):** these two sections previously sat between Assessment
Coverage and the end of Overview - a compact Child Illness History "most
reported condition" signal + a DSEQ "dominant screen time" signal, then a
3-stat "Data Collection & Quality Status" panel with Partial/No-Data
instrument flag lists. Per explicit product direction ("these do not
belong on the new main monitoring dashboard... add noise"), both were
deleted completely, with no replacement content - the page now ends at
Assessment Coverage.

- **`Overview.tsx`**: removed both `SectionHeader`/`ChartCard` JSX blocks,
  the `topHealthSignals`/`dseqAnswered`/`dseqDominant` computed values,
  the `partialCoverage`/`noDataCoverage`/`highCoverage`/`totalDataPoints`
  computed values, and the now-fully-orphaned `topReportedItems()` helper
  function (its only caller was the removed Child Illness History signal
  card). Also removed the now-unused imports this left behind:
  `ChartCard`, `ProportionBar`, `Link` (react-router-dom), and the
  `ConditionIndicator` type (all confirmed via grep to have zero remaining
  references anywhere else in this file). `percentOf` stayed - still used
  by Study Profile's own panels.
- **`app.css`**: removed the now-fully-orphaned `.status-stat-grid`/
  `.status-stat-value`/`.status-stat-label`/`.status-flag-list`/
  `.status-flag-row`/`.status-flag-tag`/`.status-flag-tag-warning`/
  `.status-flag-tag-neutral`/`.chart-card-link` rules - each confirmed via
  a codebase-wide grep to have no other consumer (unlike `.response-list`/
  `.response-item`/`.chart-card-note`, which are still actively used by
  `HealthScreening.tsx`/`ScreenTime.tsx`/`Neurodevelopment.tsx`/
  `DietaryIntake.tsx` and were left completely untouched). `ChartCard.tsx`
  and `ProportionBar.tsx` themselves are untouched and still used by other
  pages - only their now-unused imports in `Overview.tsx` were removed.
No REDCap mapping, calculation, denominator, API contract, sidebar,
header, KPI card, Assessment Progress panel, or Study Profile was touched
- confirmed via `git diff --stat` (only `Overview.tsx`/`app.css` changed
for this pass). Verified: `tsc --noEmit` clean; `npm run build` succeeds
(JS bundle shrank slightly, consistent with the removed code). Live-
verified via the same Playwright pattern against a real backend/live
frontend dev server: a full-page screenshot confirms the page now flows
directly from Assessment Coverage to the end with no trailing gap or
blank container; `document.body.innerText` confirmed containing none of
"Current data signals", "Data Collection & Quality Status", "View full
Child Illness History analysis", or "View full Screen Time (DSEQ)
analysis"; zero horizontal overflow; zero console errors; sidebar/KPI
grid/Assessment Progress/Study Profile all confirmed still present and
visually unchanged on the same page. Nothing was committed - working tree
changes only.

---

## DASHBOARD-AS-HUB REDESIGN + STUDY PROGRESS PIPELINE (2026-09-28)

A further round of frontend-only redesign, all on top of the Section 1-3
"monitoring system" work above. No backend/API/REDCap logic was touched at
any point in this round - every number below is read from the same
existing live endpoints (`/dashboard/overview`, `/dashboard/registry`,
`/dashboard/assessment-tool-status`, `/dashboard/health`,
`/dashboard/screen-time`).

**Navigation shell replaced again**: the left `Sidebar.tsx` (Section 1
above) was replaced with a top-tab header (`Layout.tsx` rewritten again -
`Sidebar.tsx` deleted). `HEADER_TABS` is now `Dashboard (/) | DSEQ / Screen
Time (/screen-time) | Child Health History (/health-screening) | Study
Questionnaires (/study-questionnaires) | Data Quality (/data-quality)` -
DSEQ and Child Health History are featured as top-level tabs because
they're the two "Key Study Modules" the redesigned Dashboard links to
prominently; every other route (Registry, Assessments hub, Physical
Activity, Dietary Intake, Neurodevelopment, Demographics, Progress, etc.)
is unchanged and still reachable by direct URL only, same long-standing
"nav-hidden but not deleted" precedent used throughout this app.

**New page - Data Quality** (`frontend/src/routes/DataQuality.tsx`, route
`/data-quality`): a QC/governance page, not a clinical analytics page.
Reads `/dashboard/registry` (`limit=500`) + `/dashboard/assessment-tool-
status` and computes, entirely client-side from real live rows (nothing
invented, no fabricated thresholds): record/ID integrity, cohort
reconciliation, per-instrument completeness (with a pending-child-ID chip
list per instrument), critical-field completeness, cross-form consistency
checks (core-battery-flag vs. per-instrument mismatch, ATS-detail vs.
participant-status mismatch, registered-with-a-visit-but-no-data,
visit-date-missing-despite-progress, future-dated visit date), and a
searchable/filterable "Issues Requiring Review" master table pooling every
flagged row from the checks above.

**New page - Study Questionnaires** (`frontend/src/routes
/StudyQuestionnaires.tsx`, route `/study-questionnaires`): a questionnaire-
domain explorer over 7 real domains (SES, Health/Child Illness History,
DSEQ, PAQ-C/Physical Activity, Anthropometry, Dietary Intake,
Neurodevelopment/SSRS Parent-Child-Teacher), each domain a card with
indicator rows that expand inline on click for detail - deliberately built
using **only** fields already present in the live JSON API responses (an
explicit audit ruled out SES sub-items that exist only in the Excel export
- those were not added here). Layout uses CSS multi-column
(`.sq-domain-columns { column-count: 2 }` + `break-inside: avoid`) rather
than CSS Grid for 6 of the 7 domain cards, specifically because Grid
row-locks every card in a row to the tallest sibling, which left large
dead gaps below shorter cards (e.g. SES) - multi-column packs cards
top-to-bottom per column instead, like masonry. Neurodevelopment (SSRS)
renders as its own full-width `.monitor-section` outside the columns
container, not squeezed into the 2-column masonry.

**Assessment Tool Status page regained its detail table**: `Participant
AssessmentStatusPanel` (search/filter/common-participants-toggle over the
full 212-row SANGIAN/VWM/DCCS/CD table) was moved from `Overview.tsx` into
`AssessmentToolStatus.tsx` itself (own `expanded` state, no longer
controlled by a Dashboard Quick Action) - the feature was relocated, not
deleted, since this detailed per-participant drilldown belongs on its own
dedicated page now that Dashboard itself was trimmed down (see below).

**Dashboard (`Overview.tsx`) redesigned into a "Central Study Information
Hub"** - condensed from a detailed analytics page into an at-a-glance
overview that links out to the dedicated pages above for depth. Kept: the
KPI strip (Total Cohort/Current Active Cases/Assessment Progress/Core
Assessment Completion, unchanged calculation - card order swapped so
"Original Cohort" (`STUDY_ORIGINAL_ENROLLMENT`, extracted to `frontend/src
/lib/studyCohort.ts` with its documented non-REDCap-derived caveat) leads,
migrated/deceased shown as small clinical-toned status chips instead of
plain support text, KPI strip container given a subtle pale `--surface-2`
tint). **Removed** from Dashboard: the detailed Assessment Progress table,
the large Study Profile breakdown, the large Assessment Coverage table,
the Quick Actions list, and repetitive per-instrument completion rows -
none of this data was deleted from the app, it now lives on Study
Questionnaires/Registry/the dedicated assessment pages. **Added**:
- **Key Study Modules** (`.key-module-grid`, 2 equal columns) - two
  featured cards, DSEQ/Screen Time and Child Health History, each showing
  2-3 real live indicators plus a "View Details →" link to its dedicated
  page.
- **Study Progress** (was "Study Flow", renamed again this same pass - see
  below) - the whole pipeline at a glance.
- A compact Assessment Progress section (`.compact-stat-row`s: Overall/
  SANGIAN/VWM/DCCS/CD) with one "View Assessment Details →" link instead
  of the old full clickable table.
- A compact Study Snapshot (plain sex/age/SES one-line stats + a link),
  not a card grid.

**"Study Flow" renamed to "Study Progress" - four iterations the same day,
current state is a plain document-flow layout, not an absolutely-positioned
overlay**: the prior flat row-of-chips-with-arrows design (`.flow-row`/
`.flow-stage`/`.flow-arrow`, all deleted) went through three animation
attempts before a final, explicit layout correction. History, oldest first
(each fully superseded by the next - only the last bullet describes the
current code):
1. An SVG tree (one absolutely-positioned `<svg viewBox="0 0 100 100"
   preserveAspectRatio="none">` overlay drawing a central trunk, two
   horizontal "bus" lines, and 8 branch lines to the core modules) with a
   pulse traveling the trunk via `<circle><animateMotion>`. Rejected: the
   circle rendered as a stretched ellipse under the non-uniform viewBox
   scale, and its motion path crossed the invisible gap through the
   middle of the card row - reported as "a floating green/teal oval/
   bubble."
2. The circle was replaced with two small fixed-size (4x4px) HTML dots
   confined to the two vertical trunk segments. Rejected outright: the
   user did not want any moving dot/circle/object at all.
3. The dots were removed and replaced with two `<span className=
   "pipeline-bus-flow">` HTML overlays positioned on top of the (still
   absolutely-positioned SVG) horizontal bus lines, animating
   `background-position-x` for a scrolling dashed highlight. Rejected as a
   *layout* problem, not an animation one: the user reported the
   connector/animation "overlapping the cards" because the whole
   tree/bus-line system was one giant absolutely-positioned element laid
   over the cards rather than occupying its own dedicated space, and the
   8-module row wasn't a clean, intentional grid.
4. **Current, final layout (supersedes all of the above)** - rebuilt as a
   plain top-to-bottom document-flow hierarchy in `StudyProgressPipeline`
   (`Overview.tsx`), with **no absolutely-positioned element anywhere in
   the component**:
   - `.pipeline-anchor` - a standalone, centered `Registration / Cohort`
     node.
   - `.pipeline-connector` - a small dedicated flex-column element (a 2px
     static vertical line + a CSS-triangle arrowhead) occupying its own
     fixed-height (30px) row in normal flow - it can never overlap a card
     because nothing else shares that row.
   - `.pipeline-core-section` - a clearly bordered box (`border` +
     `--radius-sharp`, `--surface-1` background) containing its own
     heading row (`.pipeline-core-heading`: two short horizontal-rule
     segments flanking an uppercase "Core Data Collection" label) and a
     `.pipeline-core-grid` (CSS Grid, `repeat(4, minmax(0,1fr))` desktop →
     `repeat(2,...)` at ≤900px → `1fr` at ≤480px) holding the 8 **parallel**
     core-module nodes (SES, Child Health History, DSEQ / Screen Time, PAQ
     / Physical Activity, Dietary Intake, SSRS Parent, SSRS Child, SSRS
     Teacher - unchanged `completed_count/total_registered` values from
     `all_instrument_coverage`). Every card is a genuine grid cell with
     consistent dimensions - never an ad hoc flex-wrap row. DSEQ and Child
     Health History remain the two `<Link>`-rendered (`pipeline-node-
     clickable`) cards to their dedicated pages.
   - A second `.pipeline-connector`, then a standalone, centered
     `Assessment Tools` anchor node.
   - **Animation, scoped to exactly one element**: only the two
     `.pipeline-core-heading-line` rule segments (a normal-flow part of
     the heading row, not an overlay) carry the scrolling dashed
     `repeating-linear-gradient`/`background-position-x` animation
     (`pipeline-core-heading-flow`, `1.1s linear infinite`) - the only
     horizontal connector-like element left in this design. Both
     `.pipeline-connector-line` elements (the vertical connectors into and
     out of the Core Data Collection section) are **completely static, by
     design** - a vertical connector never receives the horizontal
     scrolling treatment, per explicit instruction.
   - Dark mode: deep navy page background (unchanged app-wide dark
     surface), `.pipeline-core-section`/`.pipeline-node` use the existing
     lighter `--surface-1`/`--tone-surface` tokens, connector
     lines/arrowheads use a low-opacity slate override, and the heading-
     rule dash pattern switches to a brighter cyan (`#5eead4`) with a
     `drop-shadow` glow - a distinct treatment, not a simple inversion,
     matching the same "higher alpha/brightness for equal visual weight on
     dark" precedent used elsewhere in this file (e.g. the Active Cases
     banner, the former sidebar's dark active-link background).
   - `prefers-reduced-motion: reduce`: the heading-flow animation is only
     declared inside a `no-preference` query, so under `reduce` the rule
     segments render as a static (non-scrolling) dashed line - confirmed
     live via Playwright (`animationName: "none"`, fixed
     `background-position-x: 0%`).
   - `.pipeline-node:hover`/`.pipeline-node-clickable:hover` still lifts
     1px and brightens the border to the card's own tone accent;
     `.pipeline-node-complete` (percent ≥ 100) still gets a tone-colored
     border + soft glow, brighter in dark mode.
   - Responsiveness is now driven entirely by the `.pipeline-core-grid`
     column-count breakpoints above (no SVG/overlay to hide) - verified
     zero card-to-card bounding-box overlap at 1440px (4 cols), 820px
     (2 cols), and 390px (1 col) via a Playwright DOM measurement, not just
     a visual read.
Files touched for this final layout pass: `Overview.tsx` (`PipelineNode`
simplified to drop its now-redundant `variant` prop, new
`PipelineConnector` component, `StudyProgressPipeline` rewritten to the
flow hierarchy above - `coreModuleDefs`/`coreModules` data prep is
unchanged from the earlier passes) and `app.css` (the entire `.pipeline*`
rule block replaced with `.pipeline`/`.pipeline-anchor`/
`.pipeline-connector*`/`.pipeline-node*`/`.pipeline-core-*` - no SVG, no
`vector-effect`, no absolutely-positioned overlay of any kind remains).

Verified for the full 2026-09-28 Study Progress round: `tsc --noEmit`
clean; `npm run build` succeeds. Live-verified via a cached local
Playwright pattern against a real backend + live frontend dev server: zero
console errors, zero horizontal overflow, and zero card-overlap at 1440px
(desktop, 4-column grid), 820px (tablet, 2-column), and 390px (mobile,
1-column); a hover capture (Child Health History node correctly
highlights); a dark-mode capture (distinct connector/heading-rule colors,
not a simple inversion); and a `prefers-reduced-motion: reduce` context
(heading-rule animation confirmed disabled via computed style). Every
displayed value read live from `/dashboard/overview`/`/dashboard
/assessment-tool-status` at time of verification (e.g. SES 83/212, Child
Health History 75/212, DSEQ 81/212, PAQ 73/212, Dietary Intake 72/212,
SSRS Parent 76/212, SSRS Child 78/212, SSRS Teacher 0/212, Assessment
Tools 15/212 - these will keep changing as REDCap data grows, per the
standing "these are live observations, not constants" rule). Nothing was
committed - working tree changes only.

**Dashboard-wide denominator switched to the overall cohort (222) - EVERY
visible number, SSRS consolidated into one module, top KPI strip trimmed
to 3 cards (2026-09-28, two passes same day - senior requirement,
display/denominator change only, no backend or REDCap logic touched):**

*First pass (since corrected/superseded by the second - kept here only for
history) scoped the 222 denominator to the Study Progress pipeline only,
leaving `Current Active Cases`/`Assessment Progress`/`Core Assessment
Completion` (top KPI strip), Key Study Modules' completion badges, the
compact Assessment Progress section, and Study Snapshot's SES coverage
line all still showing `/212`. A follow-up correction made clear the
senior requirement was absolute: **zero visible occurrences of 212
anywhere on the Dashboard**, not just in Study Progress. The second pass
below is the current, final state.*

- **Every displayed number/percent on `Overview.tsx` now uses
  `STUDY_ORIGINAL_ENROLLMENT` (222, `lib/studyCohort.ts` - see "STUDY
  ENROLLMENT HEADLINE" above) as its denominator** - `overview.total_
  registered` (212) is no longer read anywhere on this page at all; the
  local `total` variable that used to hold it was deleted outright (dead
  code once nothing referenced it, `noUnusedLocals` is on in this
  project's `tsconfig.json`). A single `studyDenominator` local
  (`= STUDY_ORIGINAL_ENROLLMENT`) is used everywhere instead: top KPI
  strip (`Current Active Cases` value itself is now `studyDenominator`,
  footnote changed from "Children in analytical population" to "Overall
  study cohort"; `Assessment Progress`/`Core Assessment Completion`
  values and bars), Key Study Modules' DSEQ/Child Health History
  completion badges, the compact Assessment Progress section's 5 rows
  (Overall/SANGIAN/VWM/DCCS/CD), and Study Snapshot's SES coverage line.
  Every percentage the API had computed against 212
  (`assessmentToolStatus.*_participant.percent`, `overview.core_
  assessment_percent`, `sesCoverage.percent_of_registered`) is recomputed
  locally with `percentOf(count, studyDenominator)` instead of used as-is,
  so no 212-denominated percent survives either. Every **numerator**
  (`completed_count`, `done_count`, etc.) is still the real, unmodified
  live REDCap value - only what it's divided/shown against changed. Other
  pages (Registry, Data Quality, the dedicated Assessment Tool Status
  page, Demographics, Screen Time, Child Health History, etc.) are
  completely untouched and still correctly show the real 212 registered/
  active population where that's the relevant figure for their own
  purpose - this change is `Overview.tsx`-only.
- **One deliberate exception, per an explicit senior example ("Registration
  / Cohort → 222/222")**: the Registration/Cohort pipeline node's own
  *count* (not just its denominator) is also `studyDenominator`, not the
  real live registration-form completion count (212) - conceptually this
  node represents whole-cohort enrollment itself, so showing anything
  other than 222/222 (100%) here would have reintroduced a visible "212".
  This is the only node whose numerator was overridden; every other node's
  numerator is still the real live count.
- **SSRS consolidated into one module**: the 3 separate SSRS Parent/Child/
  Teacher grid cards were replaced with a single "SSRS" card showing all
  three as stacked breakdown lines (e.g. `Parent 77/222 (34.7%)` / `Child
  78/222 (35.1%)` / `Teacher 0/222 (0%)`) - `PipelineNodeData` gained an
  optional `breakdown?: { label: string; count: number }[]` field; when
  present, `PipelineNode` renders these stacked lines
  (`.pipeline-node-breakdown`/`-item`) instead of its normal single count/
  total line, each still denominated by `studyDenominator`. The 6 core
  modules are now SES, Child Health History, DSEQ / Screen Time, PAQ /
  Physical Activity, Dietary Intake, and this one consolidated SSRS card -
  `.pipeline-core-grid`'s desktop column count was reduced from `repeat
  (4,...)` to `repeat(3,...)` for a clean 2-row fit of 6 items (was 8);
  the ≤900px/≤480px breakpoints (2-col/1-col) are unchanged.
- **Top KPI strip trimmed**: the "Original Cohort" card (222 + migrated/
  deceased chips) was removed outright from `.stat-strip` - the strip now
  shows exactly Current Active Cases / Assessment Progress / Core
  Assessment Completion, all denominated by 222 (see above).
  `STUDY_MIGRATED_COUNT`/`STUDY_DECEASED_COUNT` were removed from
  `Overview.tsx`'s imports (unused there now) but are unchanged in `lib
  /studyCohort.ts` itself and still used by `DataQuality.tsx`'s cohort-
  reconciliation section.
Tests: none (frontend-only display change, no backend touched). Verified:
`tsc --noEmit` clean; `npm run build` succeeds. Live-verified via the same
cached local Playwright pattern against a real backend + live frontend dev
server: confirmed the live API itself still returns `total_registered:
212` unchanged (`curl` against `/api/v1/dashboard/overview`); a full page-
text scan of the rendered Dashboard (`document.body.innerText.match(/212/
g)`) returned **zero matches**, and a scan of every element's `title`
attribute for "212" also returned zero - not just a visual spot-check.
Confirmed top KPI strip shows exactly 3 labels, all `/222`; every Study
Progress node shows `/222` including `Registration / Cohort 222/222
(100%)`; the SSRS card shows all three Parent/Child/Teacher lines with no
separate SSRS cards elsewhere in the grid; Key Study Modules' two
completion badges show `/222`. Zero console errors; zero horizontal
overflow at 1440px/390px; dark-mode and mobile-stack renders confirmed
visually unchanged in every other respect (connector animation, colors,
layout hierarchy). Nothing was committed - working tree changes only.

**Study Progress card styling - sharp/square progress bars + persistent
per-module colour accents (2026-09-28, same day, styling-only, scoped
exactly to the Study Progress section):** the pipeline-node cards
previously showed only plain text (`SES 83/222 (37.4%)`) with no visual
progress indicator at all, and had no persistent colour identity at rest
(a `--tone-accent` only ever appeared on hover or at 100% completion).
This pass adds both, entirely flat/square - no rounded or pill-shaped UI
anywhere in this section:
- **Thin, sharp progress bars added to every card**: each `PipelineNode`
  (Registration, all 6 core modules, Assessment Tools, and each of the 3
  SSRS breakdown lines individually) now renders the existing shared
  `MonitorBar` component underneath its value - already flat by design
  dashboard-wide (`.monitor-bar { border-radius: 0 }`, confirmed via a live
  computed-style check: `border-radius: 0px` on both the track and its
  fill), so no new rounded-bar risk was introduced. A new scoped rule,
  `.pipeline-node .monitor-bar { width: 100%; margin-top: 5px }`, was
  needed because `.pipeline-node` uses `align-items: flex-start` (so a
  bare block child would otherwise shrink instead of spanning the card).
- **Persistent per-module colour accent**: `.pipeline-node` gained
  `border-top: 3px solid var(--tone-accent, var(--border-hairline))` -
  visible at rest on every card, not just on hover/complete (the existing
  `.pipeline-node-complete` full-border-colour override and `:hover`
  border-colour change are unchanged and layer on top of this). Corner
  radius is unchanged (`--radius-sharp`, 3px, within the requested 0-4px
  range) - confirmed via a live computed-style check.
- **Two new tones added** (`Tone` type extended to `"blue" | "teal" |
  "violet" | "amber" | "cyan" | "pink"`, `Overview.tsx`-local, plus
  matching `.monitor-tone-cyan`/`.monitor-tone-pink` and `.monitor-bar-
  tone-cyan`/`-pink` CSS, light + dark) to satisfy the full requested
  colour set: a new `--series-cyan` root token (`#0e88a3` light / `#22d3ee`
  dark, distinct from both blue and teal) was added since no existing
  token was a genuine cyan; pink reuses the already-defined-but-previously
  page-agnostic `--series-5` (`#e87ba4`/`#d55181`, an existing rose/pink
  token, not new).
- **Tones reassigned per the exact requested mapping**: SES teal/green,
  Child Health History blue (previously teal), DSEQ / Screen Time
  violet/purple (unchanged), PAQ / Physical Activity cyan (previously
  blue), Dietary Intake amber (unchanged), SSRS pink (previously blue,
  applies to all 3 breakdown bars), Assessment Tools cyan (previously
  violet) - shares its hue with PAQ, per the senior's own colour list.
  Registration/Cohort (not named in the requested colour list) keeps its
  existing blue. This tone reassignment and the two new tones are scoped
  to `Overview.tsx`'s `Tone` type/CSS only - the identically-named
  `monitor-tone-teal`/`-violet` classes used by Key Study Modules' DSEQ/
  Child Health cards elsewhere on the page were not touched (still teal/
  violet as before), since the instruction was explicitly "Study Progress
  card styling" only.
No REDCap mapping, calculation, denominator (still 222 throughout, per the
prior pass), API contract, connector-line animation, SSRS consolidation,
or any other Dashboard section was touched - confirmed via `git diff
--stat` (only `Overview.tsx`/`app.css` changed for this pass). Verified:
`tsc --noEmit` clean; `npm run build` succeeds. Live-verified via the same
cached local Playwright pattern against a real backend + live frontend dev
server, both themes and at 1440px/390px: computed styles confirmed
`.pipeline-node`'s `border-radius: 3px` and `.monitor-bar`/`.monitor-bar-
fill`'s `border-radius: 0px` (genuinely square, not a pill); every card's
`border-top-color` confirmed resolving to its assigned tone even at <100%
completion (e.g. SES green, DSEQ purple at rest, not just on hover); the
SSRS card's 3 breakdown lines each render their own bar; zero console
errors; zero horizontal overflow at both widths; mobile single-column
stack confirmed clean with all bars/accents intact. Nothing was committed
- working tree changes only.

**Lower Dashboard sections rebuilt as compact infographics (2026-09-28,
same day - Key Study Modules, Assessment Progress, Study Snapshot; Study
Progress above them explicitly untouched):** these three sections
previously rendered as full-width text-row lists (`.compact-stat-row`,
now dead CSS, removed) that read as generic tables rather than dashboard
infographics. All three were rebuilt to show "more information per visual
area" using only already-fetched live data - no new backend field,
endpoint, or invented composite score (no DSEQ/health/dietary/SSRS score
was created; every number is a value the page already displayed in text
form before this pass).

- **Key Study Modules → two featured infographic cards** (`.featured-
  module-card`, still the existing 2-column `.key-module-grid`, 1-column
  ≤760px): each card is now the whole clickable `<Link>` (was a plain div
  with a separate link at the bottom), led by a small tone-tinted icon chip
  (`IconMonitor` for DSEQ, `IconHeart` for Child Health) and a large
  dominant headline figure (`.featured-module-headline-value`, same
  1.55rem scale as the top KPI strip's `.stat-block-value`) with its
  completion percent beside it and a `MonitorBar` underneath - not the old
  small right-aligned completion badge. DSEQ keeps "Avg daily screen time"
  as plain text (a duration, not a ratio - no bar) and adds a new
  `DualMetricBars` component for "School-day vs Weekend": two bars scaled
  against each other's own magnitude (`value / max(school, weekend, 1)`),
  a genuine visual comparison of the same two numbers already shown as
  text, not two independent 0-100% bars. Child Health's 3 named indicators
  (Current illness / Chronic-neurological / Assessment readiness) each
  gained their own real percent (`ConditionIndicator.percent_yes` or a
  locally computed `percentOf`) and a `MonitorBar` - "Chronic /
  neurological" specifically uses a new `ModuleIndicator` `breakdown` prop
  to show its two already-existing sub-figures (`any_listed_condition`/
  `any_neurological_history`, both real `ChhCompositeIndicator`s) as two
  small bars under one label, instead of concatenating them into one text
  line as before.
- **Assessment Progress → one dominant block + a compact 4-column tool
  grid** (`.assessment-infographic`): "Overall Assessment" is now a single
  visually dominant bordered block (large headline figure + bar + percent,
  matching the featured-module headline scale) instead of just the first
  row in a stack; SANGIAN/VWM/DCCS/CD render as a `.assessment-tool-grid`
  (4 columns desktop → 2 at ≤900px → 1 at ≤480px), each a small bordered
  block with its own tone-tinted icon (`IconGraduationCap`/`IconBrain`/
  `IconClipboardCheck`/`IconMonitor`, same icon-per-tool convention as an
  earlier, since-superseded Overview pass), value, bar, and percent - a
  genuine side-by-side comparison, not 4 stacked full-width rows. "Administration
  status only - not outcome data" and "View Assessment Details →" are
  unchanged.
- **Study Snapshot → 3-column infographic grid** (`.snapshot-infographic-
  grid`, 1-column ≤900px): **Sex Distribution** replaced its plain
  "Male 51.9% · Female 48.1%" text line with a new `SplitBar` component - a
  thin (8px), square-ended two-segment bar sized directly by each sex's
  real percent share (Male blue, Female pink via a new `sexTone()` helper),
  with a small dot-legend underneath; **Age Profile** replaced the single
  "9 years dominant, 84.4%" text line with one `MonitorBar` row per
  non-zero age bucket (from the same existing `age_distribution` array),
  the dominant bucket's label bolded and its bar given a distinct tone
  (`violet` vs `blue`) - the visual highlight is a presentation choice, the
  underlying data/ordering is unchanged; **SES Coverage** got the same
  dominant-headline-figure + bar treatment as the featured module cards.
  "View Demographics →" is unchanged, now sitting below the 3-column grid
  rather than below a single stacked list.
- **Colour/shape discipline maintained throughout**: every new block uses
  the same persistent `border-top: 3px solid var(--tone-accent, ...)`
  accent convention introduced in the immediately preceding styling pass,
  the same `--radius-sharp` (3px) corners, and the same flat `MonitorBar`
  (`border-radius: 0`) - no rounded/pill-shaped element was introduced
  anywhere in this redesign.
Dead CSS removed: `.compact-stat-row`/`-label`/`-value` and its `.monitor-
bar` override (confirmed via grep to have zero remaining consumers
anywhere in `frontend/src`, since both of its only two call sites -
Assessment Progress and Study Snapshot - were rewritten). `ModuleIndicator`
was extended (not replaced) to accept optional `percent`/`tone`/
`breakdown` props - every prior caller's behavior (label + value, no bar)
still works unchanged where those new props are omitted.
Tests: none (frontend-only presentation change, no backend touched, no new
metric). Verified: `tsc --noEmit` clean; `npm run build` succeeds.
Live-verified via the same cached local Playwright pattern against a real
backend + live frontend dev server, both themes, at 1440px (desktop),
900px (tablet breakpoint), and 390px (mobile): zero console errors, zero
horizontal overflow at every width; full-page screenshots confirm the
requested visual rhythm (Featured Modules 2-col → Assessment infographic →
Cohort Snapshot 3-col) renders correctly in both themes and collapses
cleanly to a single mobile column; Study Progress section above these
three confirmed pixel-identical to before (untouched, per instruction).
Nothing was committed - working tree changes only.

**Card colour language corrected - bright top-border strips replaced with
subtle whole-card tinting (2026-09-28, same day, styling-only correction,
no layout/data change):** the immediately preceding two passes (sharp
progress bars + persistent colour accents, then the infographic layout
redesign) had given every module-tone card a bright 3px coloured top
border on an otherwise plain grey/white card - reported as a "white page /
bubble-gum" look, not a clinical dashboard. Fixed at the shared token
level, not per-component:
- **`border-top: 3px solid var(--tone-accent, ...)` removed from all 5
  card rules** that had it (`.pipeline-node` - Study Progress cards,
  `.featured-module-card` - Key Study Modules, `.assessment-overall-block`,
  `.assessment-tool-block`, `.snapshot-block`) - each now uses a single
  uniform 1px border on all 4 sides (via the pre-existing `border: 1px
  solid var(--tone-border, ...)` already on each rule; the old top-only
  override was simply deleted, no new border rule needed).
- **`--tone-surface`/`--tone-border` actually defined for the first time**
  - both existed as CSS custom-property *names* already referenced (with
  a plain-surface fallback) by every card's `background`/`border`
  declarations, but neither was ever assigned a value by any
  `.monitor-tone-*` rule, so every card silently fell back to a flat
  neutral surface and the coloured strip was the *only* place colour
  ever appeared. Each of the 6 tones (`blue`/`teal`/`violet`/`amber`/
  `cyan`/`pink`, light + dark) now sets: `--tone-surface` - a very
  low-alpha tint of the tone's own colour (light: 0.05-0.06 alpha; dark:
  0.09-0.1 alpha, deliberately higher for equal perceptual weight against
  a dark background, same "higher alpha needed on dark" precedent used
  repeatedly elsewhere in this file) - and `--tone-border` - a slightly
  more visible but still low-alpha tint (light: 0.2-0.24; dark: 0.3-0.32)
  for a thin, low-contrast, faintly-coloured border instead of a stark
  neutral hairline. `--tone-accent`/`--tone-accent-soft` (used only by
  small elements - icons, `MonitorBar` fills, link text, and the
  `:hover`/`-complete` states) are completely unchanged.
- **Net effect**: a card's identity now comes from its whole surface being
  a whisper of its own colour (e.g. a very pale blue-slate DSEQ card in
  light mode, a barely-lighter-than-page-background slate-blue card in
  dark mode) with a matching faint border - never a saturated colour
  covering the whole card, never a bright stripe. The KPI strip
  (`.stat-strip`/`.stat-block`) was already built this way from an earlier
  pass (a shared neutral `--surface-2` tint, no per-block colour at all)
  and needed no change - it was never exhibiting the reported issue.
  `.pipeline-node-complete` (100% completion) and `:hover` states are
  unchanged and still apply a stronger, fully-opaque `--tone-accent`
  border - a deliberate, meaningful state highlight, not the default
  resting card style, so it doesn't reintroduce the bubble-gum look.
Tests: none (pure CSS token change, no backend, no data, no layout/JSX
structure change). Verified: `tsc --noEmit` clean; `npm run build`
succeeds. Live-verified via the same cached local Playwright pattern
against a real backend + live frontend dev server, both themes: computed
styles confirmed every affected card's `border-top-width` is now `1px`
(not `3px`) and its `background-color` resolves to a genuinely low-alpha
tinted rgba (e.g. light `.pipeline-node` `rgba(42,120,214,0.05)`, dark
`rgba(57,135,229,0.09)`) rather than a flat neutral surface; full-page
screenshots at 1440px (both themes) and 390px confirm the intended
"clean clinical / muted monitoring interface" look with zero bright
stripes anywhere on the page; zero console errors; zero horizontal
overflow at any width. Nothing was committed - working tree changes only.

**Key Study Modules redesigned into two ring-based infographic panels
(2026-09-28, same day - scoped exactly to Key Study Modules; Study
Progress, Assessment Progress, Study Snapshot, and every other section
untouched):** the two `.featured-module-card`s (DSEQ / Screen Time, Child
Health History) were rebuilt around a real SVG completion ring as the
primary visual, per an explicit reference-image request. Each panel is
still the whole clickable card (`<Link>`, unchanged from the prior
infographic pass) with three zones:
- **Header**: icon chip + title + a short description, now grouped
  together in one `.featured-module-head` (icon left, title+description
  stacked in a div to its right) instead of description sitting below a
  separate headline row.
- **Main infographic area** (`.featured-module-main`, flex row, wraps to a
  centered column ≤560px so the ring and text can never overlap): a new
  `CompletionRing` component (plain SVG, no chart library - a track circle
  + a round-capped progress arc sized by `stroke-dasharray` against the
  circle's own circumference) replaces the old plain headline-number-plus-
  bar. Its center shows the exact same 3 lines the old headline used to
  show as flat text (`count/total`, `percent%`, "Instrument completion") -
  no new figure. Round ring caps are a real chart convention, not "pill-
  shaped UI" (that instruction targets buttons/badges/bars, not an actual
  data visualisation) - progress *bars* elsewhere on the page remain
  flat/square. DSEQ's detail column keeps "Average daily screen time" as a
  plain stat (a duration, not a ratio) above the existing `DualMetricBars`
  School-day/Weekend comparison, unchanged. Child Health's detail column
  is a new "Key Indicators" list - 4 flat rows (Current illness, Chronic /
  neurological, Neurological history, Assessment readiness concern, each
  its own real `ConditionIndicator`/count pair with its own `valid_n`
  denominator, matching the exact per-item numbers the reference spec
  named) via a new `KeyIndicatorRow` component - label/value text on the
  left, a small 34px `compact` `CompletionRing` (no center text, just the
  ring - the exact figure is already printed as text beside it) on the
  right. This supersedes the previous version's "Chronic / neurological"
  breakdown-of-two-sub-figures design - Neurological history is now its
  own independent row rather than nested under Chronic/neurological,
  per the exact 4-row list the reference spec named.
- **Footer**: "View DSEQ →"/"View Child Health →", unchanged - the whole
  card remains the click target.
- **Dead code removed**: `ModuleIndicator` (the label/value/optional-bar/
  optional-breakdown component from the prior pass) is no longer called
  anywhere on this page and was deleted outright, along with its
  now-orphaned `.featured-module-headline*`/`.module-indicator-breakdown*`/
  `.module-indicator-row-sub`/`-sublabel`/`-subvalue` CSS (confirmed via
  grep - `.module-indicator`/`.module-indicator-row`/`-label`/`-value`
  themselves are still used elsewhere - the "Data unavailable" fallback
  text and Study Snapshot's Age Profile rows - and were left alone).
- **Colour/shape discipline maintained**: the ring's progress arc colour
  is the card's own `--tone-accent` (violet for DSEQ, blue for Child
  Health, per-tone for each Key Indicator mini-ring); the card surface/
  border are unchanged from the immediately preceding subtle-tint
  correction (no bright stripe reintroduced); `--radius-sharp` (3px)
  corners are unchanged on the card itself - only the ring, a genuine
  chart element, is round.
- **Bug fixed before considering this done**: the ring center's
  "Instrument completion" label initially overflowed/clipped past the
  ring's edge instead of wrapping to two lines, because `.completion-ring-
  center`'s flex children had no `min-width: 0` (the default flex
  `min-width: auto` prevented wrapping below content width). Fixed with
  `.completion-ring-center > * { min-width: 0; max-width: 100%; }` plus
  slightly more horizontal padding (8px → 14px) - re-verified visually
  that it now wraps cleanly to two lines in both themes.
Tests: none (frontend-only presentation change, no backend touched, no new
metric - every Key Indicator figure is the same `ConditionIndicator`
already fetched by `getHealthScreening()`). Verified: `tsc --noEmit`
clean; `npm run build` succeeds. Live-verified via the same cached local
Playwright pattern against a real backend + live frontend dev server,
both themes, at 1440px (desktop, side-by-side) and 390px (mobile, ring
centered above detail column, single-column card stack): zero console
errors, zero horizontal overflow; screenshots confirm the ring text no
longer clips, both panels' Key Indicator mini-rings render correctly at
low percentages (2-6% live data, correctly shown as thin slivers, not
fabricated), and the DSEQ School-day/Weekend comparison bars are
unchanged. Nothing was committed - working tree changes only.

**Key Study Modules - clean rebuild from a reference image (2026-09-28,
same day, supersedes the ring-based panels above only in *structure*, not
data/values - the underlying donut/ring/comparison design from the
immediately preceding pass was already visually close to target and is
kept, not reworked):** per an explicit instruction to rebuild this one
section "cleanly from scratch rather than continuing to patch," the ad hoc
JSX (two near-duplicate `<Link className="key-module-card featured-module-
card ...">` blocks) was replaced with three reusable components in
`Overview.tsx`, matching the names requested in the brief:
- **`ModuleInfographicCard({ to, tone, icon, title, description,
  footerLabel, children })`** - the shared card shell (header, a
  `children`-supplied main visual area, footer link) so the DSEQ and Child
  Health cards can never structurally drift apart; both call sites now
  differ only in their data/content, not in markup shape.
- **`CompletionDonut({ count, total, tone, size, strokeWidth })`** - the
  large per-card donut with centred `count/total`, `percent%`, and
  "Instrument completion" text (was the non-`compact` branch of the old
  `CompletionRing`).
- **`IndicatorRing({ count, total, tone, size, strokeWidth })`** - the
  small unlabelled ring used once per Key Indicator row (was the `compact`
  branch of the same old component). A shared `ringGeometry()` helper
  computes the SVG stroke-dasharray math once for both.
CSS was renamed to match (`.key-module-grid`/`.key-module-card`/
`.featured-module-*` → `.module-infographic-grid`/`-card`/`-head`/`-icon`/
`-title`/`-description`/`-body`/`-detail`/`-stat*`; `.completion-ring*` →
`.completion-donut*`; a new `.indicator-ring` class) - confirmed via grep
that none of the old class/component names had any other consumer before
removing them, so nothing was left duplicated or orphaned.
**No visual/data change** - this was a structural refactor, not a redesign:
same live `screenTime`/`health` fields, same tones (violet/blue, plus
blue/amber/pink/cyan per Key Indicator row), same `--radius-sharp` (3px)
corners, same thin single tone-tinted border, same whole-card subtle tint
(no colored top-strip, no pill/bubble UI, per the brief's explicit
constraints - all already true from the immediately preceding pass and
preserved here). `React.ReactNode` typing required adding `import type {
ReactNode } from "react"` to `Overview.tsx` - no other import changed.
Tests: none (frontend-only structural refactor, no backend touched, no
data/calculation change). Verified: `tsc --noEmit` clean; `npm run build`
succeeds. Live-verified via the same cached local Playwright pattern
against a real backend (port 8001) + live frontend dev server, both
themes, at 1440px and 390px: zero console errors in either theme; zero
horizontal overflow at 390px; screenshots confirm the DSEQ card (donut
81/222 36.5%, "AVERAGE DAILY SCREEN TIME 57 min (est.)", School-day 52
min / Weekend 69 min comparison bars) and Child Health card (donut 80/222
36%, 4 Key Indicator rows each with its own compact ring) both render
correctly in light and dark themes, matching the requested reference
layout. Nothing was committed - working tree changes only.

**Key Study Modules - pixel-target infographic restyle (2026-09-29,
supersedes the "clean rebuild" component names above - `ModuleInfographicCard`/
`CompletionDonut`/`IndicatorRing`/`ringGeometry` were replaced, not kept
alongside, by the components below; the underlying live data/routing are
still unchanged throughout):** per a detailed mockup-matching brief, the
section was rebuilt again with a real three-zone card layout (tinted
header / donut+divider+detail body / clickable footer bar) instead of the
prior flatter card. Current components in `Overview.tsx`:
- **`DonutRing({ percent, size, strokeWidth, color, trackColor, ariaLabel,
  variant, children })`** - one generic SVG ring for both the large
  per-card donut and the small per-indicator mini-donut. `size`/
  `strokeWidth` are in the ring's own SVG viewBox coordinate space only -
  the actual on-screen box size is controlled entirely by CSS
  (`.kmp-donut-large`/`.kmp-donut-mini`, including responsive media
  queries), so the stroke scales down proportionally with the box instead
  of ever overflowing it or needing a second JS size calculation.
- **`ModuleCompletionDonut({ count, total, label })`** - the large donut
  (count/total, percent, "Instrument completion" centred inside).
- **`IndicatorRow({ icon, label, count, total, tone })`** - one Key
  Indicator row (icon chip, label, bold count, a small mini-donut with its
  own percent on the far right); an optional `tone` overrides the card's
  own accent for just that row via the same `monitor-tone-*` CSS cascade
  (used for the amber "Chronic / neurological" and pink "Neurological
  history" rows).
- **`DayTypeRow({ icon, label, minutes, maxMinutes, tone })`** - one
  "Screen time by day type" row (School-day/Weekend), rendering the
  **existing shared `MonitorBar`** component underneath (thin, rectangular,
  `border-radius: 0` - confirmed live via computed style - never a rounded/
  pill bar), scaled against a configurable minutes ceiling (currently 90).
- **`ModuleCard({ to, tone, icon, title, description, footerIcon,
  footerLabel, children })`** - the shared 3-zone shell. **Colour comes
  entirely from the existing `monitor-tone-*` classes** applied once on
  the card itself (`violet` for DSEQ, `blue` for Child Health) - `--tone-
  accent`/`--tone-surface`/`--tone-border`/`--tone-accent-soft` cascade
  down to every child element (icon chips, the donut's accent color, the
  footer link color, the amber/pink indicator-row overrides), so no new
  colour system or hardcoded hex was introduced; these are the same tone
  tokens (with their existing tuned light/dark alpha values) already used
  by Study Progress/Assessment Progress elsewhere on this page.
New CSS block in `app.css` (`.key-modules-panel`/`.kmp-*`, ~470 lines)
replaced the entire prior `.module-infographic-*`/`.completion-donut*`/
`.indicator-ring`/`.key-indicators-list`/`.key-indicator-*`/`.dual-metric-
bars` rule set (confirmed via grep no other file referenced any of the old
class names before removing them) - `.module-indicator`/`.module-
indicator-row`/`-label`/`-value` were kept as-is (still used by the "No
data"/"Data unavailable" fallback paragraphs and, separately, by Study
Snapshot's Age Profile rows further down this same file). Outer
`.key-modules-panel` is one bordered frame (`--surface-2` background,
`--border-hairline`, `--radius-sharp`) holding the "KEY STUDY MODULES"
title row + the 2-column `.kmp-grid`; each `.kmp-card` has a tinted header
zone (`--tone-surface` background, bottom hairline), a body zone (donut
column | 1px `.kmp-divider` | detail column, stacking vertically with a
horizontal divider under 620px), and a clickable footer bar (`<Link>`,
`:hover`/`:focus-visible` states, icon chip + bold `--tone-accent`-colored
label + a muted chevron pinned right via the label's own `flex: 1`). No
colored top-border strip anywhere; corners are `--radius-sharp` (3px, 0-4px
range); no gradients/glow.
**Stroke-width follow-up (2026-09-29, same day):** the large donut's arc
was reported as too thick/bulky - `strokeWidth` was `40` (viewBox units)
against a `size={320}` viewBox rendered into a `.kmp-donut-large` CSS box
of 190-260px (responsive), yielding an actual on-screen stroke of
~24-33px. Reduced to `strokeWidth={18}` - the SVG's own coordinate system
means the stroke scales with the box, so this now renders ~10.7px (390px
mobile box) to ~14.6px (1440px+ desktop box, confirmed live via
`getComputedStyle` + `getBoundingClientRect` math) - genuinely thin across
every breakpoint, matching the "approximately 10-14px depending on card
size" target. The small mini-donut (`size={54}`, `strokeWidth={7}`,
rendered 1:1 at 54px) was already thin and was left unchanged.
No REDCap mapping, calculation, denominator (still `studyDenominator` =
222 throughout, per the earlier "dashboard-wide denominator" rule), API
contract, routing, or any other Dashboard section was touched - confirmed
via `git diff --stat` (only `Overview.tsx`/`app.css` changed for this
pass). Tests: none (frontend-only presentation change, no backend touched,
no new metric). Verified: `tsc --noEmit` clean; `npm run build` succeeds.
Live-verified via the same cached local Playwright pattern against a real
backend (port 8001) + live frontend dev server, both themes, at 1440px and
390px: zero console errors in either theme; zero horizontal overflow at
390px; computed styles confirmed `.monitor-bar`/`.monitor-bar-fill`
`border-radius: 0px` (genuinely square) and the donut arc's effective
on-screen stroke within the target thin range at both the widest and
narrowest breakpoints; screenshots confirm the DSEQ card (donut 81/222
36.5%, "AVERAGE DAILY SCREEN TIME 57 min (est.)", School-day 52 min /
Weekend 69 min square-ended comparison bars) and Child Health card (donut
80/222 36% - live, not hardcoded - 4 Key Indicator rows each with its own
thin mini-donut) render correctly and equal-height in both light (pale
blue/slate tint, dark navy text) and dark (deep navy/slate, restrained
blue/purple/cyan accents) themes. Nothing was committed - working tree
changes only.

**Assessment Progress panel rebuilt (2026-09-29, supersedes the
`.assessment-infographic`/`.assessment-overall-block`/`.assessment-tool-
grid`/`.assessment-tool-block` compact strip from the 2026-09-28 "Lower
Dashboard infographic redesign" - those classes/components were deleted,
not kept alongside the new ones):** rebuilt into a bordered `.ap-panel`
(matching `.key-modules-panel`'s frame language) with a tinted "Overall
Assessment" band, a two-column trend-chart/bar-chart row, and a clickable
footer link. Data source is unchanged - the same `assessmentToolStatus`
object already fetched via `getAssessmentToolStatus()` in this component's
`useEffect` (`overall_participant`/`sangian_participant`/
`vwm_participant`/`dccs_participant`/`cd_participant`, each
`{done_count, total, percent}`) - no new endpoint, no mock data.
Percentages are recomputed locally as `percentOf(done_count,
studyDenominator)` (222), consistent with this page's existing
"denominator switched to 222 dashboard-wide" rule from 2026-09-28 - the
API's own `.percent` (denominated by the live 212) is not used directly,
same as every other figure on this page.

**Left panel - explicit "no time-series data" decision, not an
omission:** the brief asked for a "cumulative assessments over time" area
chart. Before implementing, `backend/app/ingestion/live_field_map.py`'s
`ASSESSMENT_TOOL_STATUS_ITEM_FIELDS` was inspected - the live REDCap
`assessment_tool_status` instrument has 9 Done/Not-Done radio fields and
one completion flag, **no date/timestamp field of any kind**. The only
date anywhere in the data model is `RegistryChild.visit_date`, which is a
registration/visit date - nowhere defined as an assessment-tool completion
date - so per explicit instruction it was **not** used as a stand-in
(doing so would have mislabeled the chart). The left `.ap-trend-panel`
therefore renders an honest `.ap-trend-unavailable` state (calendar icon +
"Assessment timeline unavailable" + a one-sentence explanation naming
exactly which fields exist and why a real time-series can't be shown) -
no synthetic dates, no fake chart points. If a genuine completion-date
field is ever added to this REDCap instrument, this state should be
replaced with a real cumulative area chart built from it - never a
proxy derived from an unrelated field like `visit_date`.

**Right panel - "Current completion by assessment tool" bar chart**: a
recharts `BarChart` (the project's existing chart library - no new
dependency), one stacked bar per tool: `value` (the real coloured
completed-count segment, per-tool `<Cell>` colours reusing existing design
tokens - `--series-3` teal/SANGIAN, `--series-violet`/VWM, `--series-cyan`/
DCCS, `--series-4` amber/CD, same tone assignments as the prior 4-column
grid) stacked with `remaining` (`studyDenominator - count`, filled
`var(--gridline)`) so every bar reads against a fixed 0-222 y-axis scale
(`YAxis domain={[0, denominator]}`) - the "faint full-height gray track"
from the brief, implemented as a genuine stacked value rather than a
decorative overlay. `ASSESSMENT_TOOL_CONFIG` (`Overview.tsx`) is the one
array driving the tool set, colours, and tones - documented in a code
comment that the 4 entries mirror the backend's 4 fixed participant
fields (not a dynamic list REDCap exposes), so adding a 5th tool would
require a matching backend field first, then one more line here; the
chart/labels/legend all render generically off this array's length. Each
bar gets a custom two-line `ToolBarLabel` (recharts `LabelList` `content`
render prop) positioned just above the real coloured segment's own top (so
label height still correlates with magnitude despite the fixed 222 scale):
bold "count / total" then a tone-coloured "pct%". Hover tooltip reuses the
existing shared `ChartTooltipBox` component, showing exactly Tool /
Completed / Total / Completion % (live-verified: hovering SANGIAN's bar
shows "SANGIAN | Completed 76 | Total 222 | Completion % 34.2%",
byte-for-byte matching `sangian_participant.done_count`/`studyDenominator`).
Bars are perfectly rectangular (`radius={[0,0,0,0]}` on both stacked
`<Bar>`s) - no rounded/pill segments.

**Overall Assessment band**: `.ap-overall-band` (tinted `monitor-tone-blue`
panel) - a 44px icon chip (`IconProgress`, a literal bar-chart glyph) +
"OVERALL ASSESSMENT" label + `{done_count} / {studyDenominator}` on the
left, a flex-growing square-ended `MonitorBar` + the repeated percent on
the right, both from the same `overall_participant.done_count`/
`studyDenominator` values as the tool bars.

**Footer**: `.ap-footer` (icon chip + bold `--series-1`-colored "View
Assessment Details →" link + a muted chevron pinned right via the label's
own `flex: 1`, `:hover`/`:focus-visible` states) - same pattern as
`.kmp-card-footer` on the Key Study Modules panel above it, reimplemented
under its own `.ap-*` class names rather than sharing classes across the
two unrelated panels. Still links to `/assessment-tool-status`, unchanged.

**Bug found and fixed during this pass**: the bottom row's divider
(`.ap-divider`) was a 3rd grid child dropped into a `grid-template-
columns: 1.4fr 1fr` (2-column) grid, which auto-wrapped the tools panel
onto its own row instead of placing it beside the trend panel - confirmed
via `getBoundingClientRect()` showing the divider and tools panel in the
wrong positions before the fix. Fixed by declaring a real 3rd column,
`grid-template-columns: 1.4fr 1px 1fr` - re-verified the ~58%/42% split
and the divider's own geometry (1px wide, spanning the full row height)
render correctly.

No REDCap mapping, calculation, denominator, API contract, routing, or any
other Dashboard section was touched - confirmed via `git diff --stat`
(only `Overview.tsx`/`app.css` changed). Tests: none (frontend-only
presentation change, no backend touched, no new metric, no synthetic
data). Verified: `tsc --noEmit` clean; `npm run build` succeeds.
Live-verified via the same cached local Playwright pattern against a real
backend (port 8001) + live frontend dev server, both themes, at 1440px,
768px, and 375px: zero console errors at every width; zero horizontal
overflow; clean single-column stacking below the 860px breakpoint;
rendered values (76/222 34.2% SANGIAN, 76/222 34.2% VWM, 73/222 32.9%
DCCS, 15/222 6.8% CD, 15/222 6.8% Overall) cross-checked character-for-
character against a fresh `curl` of `/api/v1/dashboard/assessment-tool-
status` before finishing (live: `sangian_participant.done_count=76`,
`vwm_participant.done_count=76`, `dccs_participant.done_count=73`,
`cd_participant.done_count=15`, `overall_participant.done_count=15`, all
`/222` re-derived locally, not the API's own `/212` percent field).
Nothing was committed - working tree changes only.

**"Cumulative assessments recorded over time" - real historical timeline
implemented via the REDCap Logging API (2026-09-29, same day, supersedes
the "Assessment timeline unavailable" placeholder above as the default
state):** the earlier pass correctly determined the `assessment_tool_status`
instrument itself has no date field. Before building anything, a full
read-only investigation was run against the live REDCap project (metadata
export, record export, and - critically - a direct test call to REDCap's
**Logging API**, `content=log`) to determine whether a genuine per-field
completion timestamp exists anywhere else. **It does**: REDCap's own
change-audit trail records a minute-precision timestamp for every field
saved, including SANGIAN/VWM/DCCS/CD's fields - confirmed live (88 relevant
log entries across 76 records, 2026-09-11 to 2026-09-24) and specifically
verified to handle a **real Done -> Not Done reversal** correctly (record
`09IND051B`'s `cd_3` was set Done on 2026-09-23 then reverted to Not Done
on 2026-09-24 - both the log and the live record agree). This is a
genuinely new REDCap data source for this app (previously only
`content=record`/`content=metadata` were ever called) and required backend
additions, not just a frontend change:

- **`RedCapClient.fetch_log(begin_time="2000-01-01 00:00:00")`** (new,
  `backend/app/redcap/client.py`) - `content=log&logtype=record`, same
  retry/error handling as `fetch_records`/`fetch_metadata`. Requires the
  configured API token to additionally have REDCap's separate "Logging"
  export right - if missing/revoked, REDCap returns a non-2xx response and
  this raises `RedCapAPIError` exactly like any other REDCap failure (502
  via the existing shared exception handler in `main.py`) - no special-
  cased handling needed. `begin_time` defaults to a fixed generic epoch
  floor, not a hardcoded project-specific date, so the full log history is
  always returned regardless of when a given project was created.
- **`LiveRedCapRepository.get_log()`** (new) - same 30s-TTL cache/`force`
  convention as `get_metadata`/`get_records`, own `_log`/`_log_fetched_at`
  state.
- **`module_analytics.build_assessment_timeline(log_entries, records)`**
  (new) - the reconstruction logic. `_parse_assessment_timeline_changes()`
  regex-parses the log's informal `"field = 'value'"` `details` text
  (REDCap's own internal audit format, not a structured/versioned API
  field - a malformed/unparseable entry is skipped, never raises),
  filtered to the 9 `ASSESSMENT_TIMELINE_GROUPS` fields
  (SANGIAN = all 6 sub-fields must be Done, matching
  `_assessment_tool_participant_status`'s own "every field in the group"
  rule exactly; VWM/DCCS/CD = their own single field). Events are sorted
  chronologically and swept forward maintaining `current_state[record][field]
  ` = latest known value - **never "ever became Done"** - so a later
  reversal correctly reduces a subsequent month's count. One snapshot is
  taken per calendar month (the state after that month's last event);
  months with zero log activity **forward-fill** the previous month's
  counts rather than being omitted, so the chart's x-axis stays
  continuous. The **final month is cross-checked** against
  `_assessment_tool_participant_status(reg, fields, total)` - the exact
  same function the live `/assessment-tool-status` endpoint uses, computed
  from the same already-fetched `records` - and `reconciled` is False if
  they don't match, per this feature's explicit "do not proceed if it
  doesn't reconcile" requirement. `available` is a separate flag (False
  only when the log had zero parseable relevant changes at all - distinct
  from a REDCap API failure, which rejects the endpoint call entirely
  instead).
- **New schemas** (`AssessmentTimelineMonth`/`AssessmentTimelineReconciliation
  Item`/`AssessmentTimelineResponse` in `dashboard.py`), **new service
  method** (`LiveDashboardService.get_assessment_timeline()`), **new
  endpoint** `GET /api/v1/dashboard/assessment-timeline` (own fetch,
  separate from `/assessment-tool-status` - a Logging-permission failure
  here must not affect that other endpoint or the rest of the dashboard).
- **Tests** (`test_module_analytics.py`, 6 new): no-log-entries ->
  `available=False`; malformed/unparseable log entries are skipped without
  crashing; **the Done -> Not Done reversal case** (mirrors the real
  `09IND051B` finding exactly - asserts the final count is 0, not 1, and
  reconciles); SANGIAN's "all 6 fields" rule; **forward-fill** across a
  month with zero activity (asserts the gap month carries forward, not
  reset to 0, and months stay in strict chronological order); a
  reconciliation-mismatch case (`reconciled=False` when the log implies a
  different state than the live record). Backend: **164/164 tests pass**
  (up from 158).

**Frontend** (`Overview.tsx`, `.ap-trend-panel`'s JSX only - the rest of
the `.ap-panel` from the pass above is unchanged): a new
`AssessmentTimelineChart` component (real recharts `AreaChart`, the
project's existing chart library - no new dependency) renders **only**
when `assessmentTimeline.available && .reconciled && .series.length > 0` -
any other case (fetch failure, permission revoked, reconciliation
mismatch, or zero relevant history) falls back to the pre-existing
"Assessment timeline unavailable" state, now with a slightly more specific
message when the failure is a reconciliation mismatch versus no data at
all. `getAssessmentTimeline()` is fetched as its own independent
`useEffect` call alongside the page's other secondary fetches - a failure
is swallowed (`setAssessmentTimeline(null)`) exactly like
`assessmentToolStatus`'s own established pattern, so it can never break or
block the rest of Overview. 4 `Area` series (SANGIAN teal/`--series-3`,
VWM violet/`--series-violet`, DCCS cyan/`--series-cyan`, CD amber/
`--series-4` - the identical colours the right-panel bar chart already
uses, via the shared `ASSESSMENT_TIMELINE_SERIES` config), each with a
semi-transparent linear-gradient fill (`<defs>`/`<linearGradient>`, fading
from ~28% to ~3% opacity) and a solid 2px stroke line on top. Hover
tooltip (reuses the shared `ChartTooltipBox` component) shows the month
label + all 4 series values **sorted descending**, each value coloured to
match its series. Panel title/copy follow the exact required wording -
**"Cumulative assessments recorded over time"** (not "...over time", to
avoid implying literal assessment dates) plus the API's own `note` field,
**"Based on the date assessment status was recorded in REDCap."**, always
shown beneath the chart - never "assessment date"/"assessed on" anywhere
in the UI. **Bug found and fixed during this pass**: recharts always draws
a per-point dot for a series with only one data point (there's no line
segment to draw instead) even with `dot={false}` - confirmed live via
`getBoundingClientRect()`/SVG inspection, the dot was inheriting the
Area's own faded gradient `fill`, rendering as a barely-visible pale ring.
Fixed by giving `dot`/`activeDot` an explicit solid `fill={s.color}`. A
small additional honest note ("Only one month of recorded history exists
so far...") is shown only when `series.length === 1` (currently true - all
logged ATS activity so far falls within September 2026) - explains the
sparse-looking chart rather than leaving it unexplained; it will stop
rendering automatically once a second month of history exists.

No REDCap mapping, calculation, denominator, existing endpoint's contract,
or the right-panel bar chart/overall band/footer (all built in the
immediately preceding same-day pass, byte-for-byte unchanged) was touched.
Verified: backend **164/164 tests pass**; frontend `tsc --noEmit` clean,
`npm run build` succeeds. Live-verified via the same cached local
Playwright pattern against a real backend (port 8001, `--reload` picked up
the new route automatically) + live frontend dev server, both themes, at
1440px/768px/375px: zero console errors and zero horizontal overflow at
every width; a fresh `curl` of `/api/v1/dashboard/assessment-timeline`
returned `"available": true, "reconciled": true` with `series: [{"month":
"2026-09", "sangian": 76, "vwm": 76, "dccs": 73, "cd": 15}]` and every
`reconciliation.*.matches` `true`; simulated hovering the chart
(`mouse.move` after `scrollIntoViewIfNeeded`, since a raw `element.hover()`
timed out fighting overlapping same-x dots) produced the tooltip text
`"Sept 2026 | SANGIAN 76 | VWM 76 | DCCS 73 | CD 15"` - sorted descending,
matching the live API payload exactly. Nothing was committed - working
tree changes only.

**Single-month visualization - Bar-based attempt tried and explicitly
rejected, corrected to a genuine Area chart (2026-09-29, same day,
chart-rendering-only both times - the underlying `series` data, the
backend, and every other part of the `.ap-panel` are untouched):** with
only one real month of Assessment Tool Status log history, the original
`Area` chart rendered as 4 small, mostly-overlapping dots (SANGIAN/VWM
both = 76 sat on the exact same pixel) - technically correct but
illegible, since recharts' `Area` needs 2+ data points to interpolate a
fill polygon.

*First attempt (superseded - kept here only for history, do not
reintroduce):* rewrote the component around `ComposedChart` and rendered
each tool as a `Bar` (gradient fill + coloured stroke + rounded cap) for
the single-month case. This was explicitly rejected: **"Do NOT use
BarChart, bars, columns, or histogram-style rendering for the left
panel... I need a REAL cumulative AREA/LINE chart"** - a `Bar`/`BarChart`
element is not an `Area`, regardless of how area-like its gradient fill
looks.

**Current, correct implementation:** `AssessmentTimelineChart` uses
**only** `AreaChart`/`Area` - never `Bar`/`BarChart`/`ComposedChart` -
for both states:
- **2+ real months** (automatic, unchanged from the very first pass): each
  tool renders as a genuine interpolated `Area` (thin 2px line + soft
  `0.32 -> 0.03` opacity gradient fill connecting the real points). No
  code branch - this is what happens once a second month of real log
  history exists.
- **Exactly 1 real month** (current live state): an interpolated `Area`
  mathematically cannot form a polygon from one `(x, y)` pair - there is
  no second x-position to draw a shape between, regardless of chart type.
  Rather than fabricate a second/duplicate data point to force one
  (explicitly disallowed), the fill is instead drawn with recharts'
  **`ReferenceArea`** - a companion element rendered inside the *same*
  `<AreaChart>`, given only `x2={<the one real month's label>}` (`x1`
  omitted) so recharts extends the fill from the plot's left edge up to
  that real category position - a real, `y1={0}`-to-`y2={value}` area,
  anchored to the zero baseline, ending exactly at the real data point (a
  standard recharts technique: an unpaired `x1`/`x2` on a `ReferenceArea`
  extends to that side's axis boundary; with only one category on the
  axis, that boundary coincides with the plot edge, so the fill correctly
  spans the whole plot up to the real point without needing a second
  category to exist). The `Area` element itself is *also* still rendered
  for this state (`fill="transparent"`, only the line/dot survive) purely
  to draw the small solid-coloured marker (`dot={{r:3.5, fill:s.color,
  ...}}`) at the real data point, per "keep the actual data point clearly
  marked." **One rejected intermediate attempt**, for the record: giving
  `ReferenceArea` both `x1={month}` AND `x2={month}` (equal values, to try
  to highlight just that one category's own band) rendered **nothing at
  all** (confirmed via direct SVG inspection - recharts silently emits no
  path for a zero-width equal-x1/x2 categorical `ReferenceArea`, contrary
  to some other charting libraries' "highlight one column" convention);
  giving `x1` alone (no `x2`) rendered a fill extending forward from the
  point to the chart's right edge, which read as an area projecting into
  the future (misleading); `x2` alone (no `x1`, the version now in place)
  extends *backward* from the point to the plot's left edge, correctly
  reading as "accumulated history culminating in the one real
  observation" - the standard area-chart convention (area *under* the
  curve up to the current known point).
- **Subtitle changed** to **"Recorded assessment completion status over
  time"** (was "Total children who have completed each assessment tool")
  - per explicit instruction, so the copy doesn't imply the log timestamp
  is a literal assessment date. The panel title itself, "Cumulative
  assessments recorded over time," and the `note` line ("Based on the
  date assessment status was recorded in REDCap.") are unchanged from the
  prior pass.
- Colours are unchanged and already matched the request exactly: SANGIAN
  `--series-3` (green), VWM `--series-violet` (purple), DCCS
  `--series-cyan` (cyan/blue), CD `--series-4` (amber).
- Legend, `YAxis`/`CartesianGrid`, and the hover tooltip (sorted
  descending, colour-matched values, reusing the shared `ChartTooltipBox`)
  are unchanged and shared between both render paths.
No REDCap mapping, calculation, denominator, endpoint, reconciliation
logic, or any other part of the Assessment Progress panel (overall band,
right-panel bar chart, footer) was touched across either attempt -
confirmed via `git diff --stat` (only `Overview.tsx` changed). Tests: none
(pure chart-rendering change, no backend touched, no new/altered data).
Verified: `tsc --noEmit` clean; `npm run build` succeeds. Live-verified via
the same cached Playwright pattern against a real backend + live frontend
dev server, both themes, at 1440px/768px/375px: zero console errors, zero
horizontal overflow; direct SVG inspection confirmed the rendered element
is a `<path class="recharts-reference-area-rect">`/`<path class="recharts-
area-...">` pair (never a `<rect class="recharts-bar...">`); screenshots
confirm a genuine soft translucent filled region rising from the zero
baseline and culminating at the real "Sept 2026" data point, with small
solid dot markers, in both themes; re-verified the hover tooltip still
produces `"Sept 2026 | SANGIAN 76 | VWM 76 | DCCS 73 | CD 15"`, sorted
descending, unchanged throughout every attempt in this pass. Backend
untouched (164/164 tests still pass, not re-run since no backend file
changed). Nothing was committed - working tree changes only.

**Colour/opacity refinement - flat low-opacity fills instead of a gradient,
theme-aware opacity, and a fixed dot-marker rendering bug (2026-09-29, same
day, colour/opacity-only - the AreaChart/Area/ReferenceArea chart TYPE from
the pass above is unchanged, per explicit instruction not to touch it
again):** the area fills, still correct in *type*, read as one blended
gray-teal wash rather than 4 distinguishable colours.

- **Gradient replaced with a flat `fillOpacity`**: the top-heavy
  `<linearGradient>` defs (`0.32 -> 0.03`) were removed entirely - a
  gradient's own higher-opacity band nearest the line was itself
  contributing to the "blended" look once 4 overlapping regions stacked.
  Both `Area` (multi-month case) and `ReferenceArea` (single-month case)
  now use a plain solid `fill={s.color}` + a shared flat `fillOpacity`
  constant, `ASSESSMENT_TIMELINE_FILL_OPACITY = { light: 0.08, dark: 0.05 }`
  - within the requested 0.08-0.15 range at the low end, and read via the
  existing `useTheme()` hook (the same one `Layout.tsx`'s theme toggle
  already uses) so dark mode gets a genuinely lower value, not a copy of
  light mode's number - the app's `--series-*` tokens are already brighter
  in dark mode, so the same opacity there would look heavier, not more
  subtle.
- **Z-order fixed for the single-month `ReferenceArea` fills**: since all 4
  fills share the same x-range and zero baseline (an unavoidable
  consequence of one real month with no second x-position to differentiate
  them - see the "not supported" investigation above), the smaller series
  would otherwise render fully hidden beneath the larger ones' regions.
  Fixed by sorting the fills largest-value-first before rendering (a local
  `[...ASSESSMENT_TIMELINE_SERIES].sort(...)` copy, not a mutation of the
  shared config array), so the smallest series (currently CD) always
  paints last/on top and stays visible.
- **Bug found and fixed**: the per-point dot markers (the primary visual
  differentiator for the single-month case, since there's no line segment
  to draw from only one point) were rendering with `fill-opacity="0"` -
  confirmed via direct SVG attribute inspection - because recharts'
  per-series `dot`/`activeDot` config inherits the parent `Area`'s own
  `fillOpacity` prop when the dot object doesn't explicitly set its own,
  and that prop was intentionally set to `0` on the `Area` itself (to keep
  its own now-redundant fill invisible in the single-month state, where
  `ReferenceArea` supplies the visible fill instead). Fixed by adding an
  explicit `fillOpacity: 1` to both the `dot` and `activeDot` config
  objects - re-verified live (`fill-opacity="1"` on all 4 circles) and
  confirmed visually: each dot now renders as its own fully-opaque,
  correctly-coloured marker (green/violet/cyan/amber), the intended
  primary per-series signal alongside the legend and hover tooltip.
- **Honest limitation, not fixed and not fixable within this constraint
  set**: with exactly one real month, all 4 `ReferenceArea` fills
  geometrically span the *identical* x-range and both start from the same
  zero baseline - the smaller series' entire fill region is a strict
  subset of the larger ones', by definition, regardless of opacity tuning.
  Even at the lowest reasonable opacity this still reads as one softly
  blended, banded region rather than 4 crisply separated colour blocks -
  a mathematical consequence of "share the same baseline, do not stack,
  do not offset x-position," not an implementation shortcoming. The dots,
  legend, and hover tooltip (all independently, correctly per-series
  coloured) are the actual differentiators for this single-month state;
  once a second real month of REDCap log history exists, the chart
  automatically switches to genuine per-series `Area` fills at distinct
  x-positions, which will read as properly separated coloured regions
  with no such limitation.
No REDCap mapping, calculation, denominator, endpoint, chart TYPE, or any
other part of the Assessment Progress panel was touched - confirmed via
`git diff --stat` (only `Overview.tsx` changed for this pass). Tests: none
(pure colour/opacity/rendering-bug fix, no backend touched, no new/altered
data). Verified: `tsc --noEmit` clean; `npm run build` succeeds.
Live-verified via the same cached Playwright pattern against a real
backend + live frontend dev server, both themes, at 1440px/768px/375px:
zero console errors, zero horizontal overflow; re-verified the hover
tooltip still produces `"Sept 2026 | SANGIAN 76 | VWM 76 | DCCS 73 | CD
15"`, sorted descending, unchanged. Backend untouched (164/164 tests still
pass, not re-run since no backend file changed). Nothing was committed -
working tree changes only.

---

## REDCAP LOGGING API - NEW DATA SOURCE (2026-09-29)

In addition to the existing `content=record`/`content=metadata` REDCap
calls, this app can now also call **`content=log`** (REDCap's built-in
change-audit trail) via `RedCapClient.fetch_log()` /
`LiveRedCapRepository.get_log()`. This is currently used for exactly one
purpose: reconstructing the "Cumulative assessments recorded over time"
chart on the Dashboard (see the section above) from Assessment Tool
Status's field-save timestamps, since that instrument has no date field of
its own.

**Requires a separate REDCap permission** ("Logging" export rights on the
API token) from ordinary record/metadata export - confirmed the
currently-configured token has this right (live-tested), but if the token
is ever rotated/rescoped without it, `/api/v1/dashboard/assessment-timeline`
alone will start failing (502) while every other endpoint keeps working
normally - this is a deliberately isolated blast radius, not a shared
dependency.

**What the log actually contains**: one entry per record save -
`timestamp` (minute precision), `username`, `action` (e.g. "Update record
09IND051B"), `record`, and `details` - a REDCap-internal, informal text
string (`"field1 = 'value1', field2 = 'value2', ..."`), not a structured/
versioned field list. Any code parsing `details` must do so defensively
(regex, skip-on-mismatch) - see `module_analytics
._parse_assessment_timeline_changes()` for the established pattern.

**Do not use this for anything requiring a hard real-time or complete
guarantee** - it is REDCap's own audit convenience feature, not a primary
data store; always cross-check derived conclusions against the live record
export (`_assessment_tool_participant_status` or equivalent) the way
`build_assessment_timeline`'s `reconciled` flag already does, and never
present the reconstructed data as authoritative if that check fails.

If a future task wants to extend this pattern to another instrument that
also lacks a date field, reuse `RedCapClient.fetch_log()` /
`LiveRedCapRepository.get_log()` as-is (already generic, not Assessment-
Tool-Status-specific) and write a new, field-set-specific reconstruction
function alongside `build_assessment_timeline` - do not generalize
`build_assessment_timeline` itself into a catch-all without a concrete
second use case in hand.

---

## FRONTEND ERROR ISOLATION (2026-08-26)

**Bug fixed:** all 4 assessment-module routes (`/health-screening`, `/physical-activity`, `/screen-time`, `/neurodevelopment`) white-screened. **Root cause:** those pages destructure/`.map()` the new analytics response shape with no defensive checks (e.g. `data.named_conditions.map(...)`); if the API ever returns something else - the immediate trigger was a stale local backend process still serving the old pre-refactor `UnavailableModule` shape (`available`/`reason`/`unavailable_fields`) on port 8000 - the resulting `TypeError` had no React error boundary anywhere in the tree, so it unmounted the entire app (sidebar and all), not just the broken route.

**Shared fix** (not four per-page patches): `frontend/src/components/RouteErrorBoundary.tsx` (new) - a class-based React error boundary wrapping `<Outlet />` in `frontend/src/components/Layout.tsx`, keyed by `location.pathname` so navigating to a different route automatically clears any tripped error state. A crash in any routed page now shows a contained "Module Unavailable" card (reuses the existing `StatusBadge` component; no data is invented) while the sidebar/topbar/theme stay intact - verified by forcing a malformed API response via Playwright route interception: the broken route showed the fallback, the sidebar remained visible, and navigating to a healthy route recovered cleanly. This protects all routes present and future, not just the four assessment modules. Page components themselves (`HealthScreening.tsx` etc.) were **not** modified - their live-REDCap logic is unchanged.

Small CSS addition in `app.css`: `.route-error-card` / `.route-error-message` (styled consistently with `.chart-card`).

If a module route ever shows this fallback again in local dev, first check for a stale/zombie backend process holding port 8000 from a previous `uvicorn --reload` session (visible via `Get-CimInstance Win32_Process -Filter "Name = 'python.exe'"` even when `Get-NetTCPConnection`'s reported owning PID doesn't resolve via `Get-Process` - the reload parent can be a different, harder-to-see PID than its multiprocessing worker child) - kill it and restart a fresh backend before assuming a code regression.

---

## LIVE DATA BEHAVIOUR

The backend currently uses an in-memory REDCap cache.

Cache TTL is approximately 30 seconds.

The frontend does not automatically poll.

If implementing a refresh feature:

- explicitly fetch current REDCap data
- do not hardcode values
- show loading state
- show last-updated time

---

## UI DESIGN PRINCIPLES

Current design direction:

- polished React analytics dashboard
- clinical/research aesthetic
- clean cards
- refined typography
- subtle shadows/borders
- restrained colors
- responsive layout
- collapsible sidebar
- light/dark theme may be added later

Avoid:

- Streamlit appearance
- generic admin-template appearance
- excessive giant KPI cards
- excessive navigation
- duplicated charts
- unnecessary gradients
- neon colors
- excessive animation

**Global page canvas is pure white (2026-09-09):** the light-theme `body`
rule in `frontend/src/styles/app.css` was changed from a grey/blue-tinted
gradient (`radial-gradient(... rgba(42,120,214,0.07) ...)` over
`--surface-0`/`--surface-0-strong`) to a flat `background: #ffffff`. This is
the single shared rule every page inherits through (`.app-content` has no
background of its own), so all pages - Overview, Registry, Assessments hub,
the 4 assessment detail pages, Demographics, Progress, and the Registry
participant-detail slide-over - now sit on a plain white canvas. Only this
one rule changed: card backgrounds (`--surface-1`/`--surface-2`), Quick
Query tone colors, chart colors, typography, borders, shadows, spacing, and
the top navigation are untouched. `--surface-0`/`--surface-0-strong` remain
defined (still used by the separate `:root[data-theme="dark"] body` rule,
which is unchanged - this was a light-theme-only change). Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched.

**Tinted regions brightened (2026-09-09, same day - palette values only, no
layout/component change):** the white canvas above made the existing pastel
tone tints read as washed out, so the shared alpha values behind every
colored tint were raised slightly (still soft/pastel, not saturated/neon).
Changed only CSS custom-property values in `app.css` - no new classes, no
component/JSX changes, no layout/spacing/typography/functionality change:
- Root status backgrounds (`--status-good-bg`, `--status-warning-bg`,
  `--status-neutral-bg`, light theme `#e6f6e6`/`#fdf1dd`/`#eef0f4` -\>
  `#d9f2d9`/`#fbebc7`/`#e6e9f1`; dark theme alphas raised ~0.16-\>0.2) - these
  feed `StatusBadge` (good/warning/neutral) and the coverage
  `.status-flag-tag-*` chips everywhere they're used (Overview, Registry
  Stage column, Assessments, Assessment Progress), so badge/status
  visibility improved consistently across all three areas from one edit.
- `.quick-query-tone-{blue,green,violet,amber,coral}` (Registry Quick Query
  cards, the active-query panel, `.active-filter-chip`, and
  `.registry-instrument-col-highlighted` table-column tint - all already
  shared off these same classes) - soft-tint alpha raised from ~0.08-0.10 to
  ~0.14-0.18, the "-strong" active-state ring alpha from ~0.24-0.26 to
  ~0.30-0.34 (dark-theme equivalents raised proportionally).
- `.kpi-tone-*` and `.snapshot-tone-*` (Overview KPI/Snapshot cards and
  instrument icon chips) bumped by the same proportion, so the tone system
  stays visually consistent between Overview and Registry rather than only
  fixing Registry in isolation.
Text colors, `--series-*`/`--status-good`/`--status-warning`/
`--status-critical` (the saturated foreground/icon colors), white
`--surface-1` card backgrounds, borders, shadows, and every tone's color
*meaning* (which query/instrument/status maps to which hue) are unchanged.
Frontend `tsc --noEmit` and `npm run build` both succeed; no backend files
touched.

**Global vertical spacing tightened (2026-09-09, same day - shared layout
tokens only, no component/content change):** an earlier pass (2026-09-08)
had tightened the above-the-fold header spacing only on Overview, via a
page-specific `.overview-page` CSS override. This pass promoted those same
tightened values into the shared rules every page already uses, so Registry
and the Assessments hub/detail pages now match Overview instead of only
Overview being compact:
- `.app-content`'s top padding (every route's shared content wrapper in
  `Layout.tsx`) went from a uniform `--space-6`/32px to `calc(--space-6 *
  0.6)` ≈ 19px (~40% reduction) - side/bottom padding unchanged.
- `.page-header` margin-bottom: `--space-6` (32px) -\> `--space-4` (16px).
- `.page-header-eyebrow` margin-bottom: `--space-3` (12px) -\> 6px.
- `.page-header-subtitle` margin-top: `--space-2` (8px) -\> 3px.
- `.section-header:first-of-type` (the first section heading on every
  page, e.g. Registry's "Quick Queries") margin-bottom: `--space-4` (16px)
  -\> `--space-3` (12px).
The now-redundant `.overview-page .page-header`/`-eyebrow`/`-subtitle`/
`.section-header:first-of-type` overrides were removed as dead CSS (their
values are now the shared defaults); `.overview-page
.snapshot-strip + .section-header` was kept as-is since it targets a
structure (`.snapshot-strip`) that only exists on Overview. `PageBackNav`
("Back"/"Back to Home", `frontend/src/components/PageBackNav.tsx` +
`.page-back-nav`/`.back-nav-button` CSS) was **not** touched - it keeps its
existing top-right alignment, size, and styling; it simply sits closer to
the nav now because the shared `.app-content` padding above it shrank, the
same effect every page's content gets. No component internal padding,
Quick Query card sizing, chart/table sizing, or PageHeader/SectionHeader
markup changed - only the shared spacing tokens around them. Frontend
`tsc --noEmit` and `npm run build` both succeed; no backend files touched.

---

## EXPORT FEATURE - IMPLEMENTED (2026-08-26; CSV format, Excel field-audit expansion, and Excel grouped/analytical refinement all added same day)

**"Export Active Cases"** is implemented on the Participants page as two buttons (Excel + CSV), generated dynamically from live REDCap data (no persistence, no mock data).

Two formats are available: an Excel workbook (3 sheets, for the newsletter) and a flat CSV (single sheet, same approved field set). Both are generated fresh from live REDCap on every request - no caching of the export itself (though the underlying record/metadata fetch still goes through the existing 30s `LiveRedCapRepository` cache).

Backend:
- `backend/app/services/export_service.py` - builds both exports from `RegistryChild` + raw records (already produced by `LiveDashboardService`). No new REDCap fields invented.
- `LiveDashboardService.get_active_cases_export()` (xlsx) and `get_active_cases_csv_export()` (csv) in `backend/app/services/live_dashboard_service.py`.
- Endpoints (both support `?refresh=true` like other endpoints), in `backend/app/api/routes/dashboard.py`:
  - `GET /api/v1/dashboard/export/active-cases` → `.xlsx` bytes, `Content-Disposition: attachment; filename="ICMR_Active_Cases_YYYY-MM-DD.xlsx"`.
  - `GET /api/v1/dashboard/export/active-cases.csv` → UTF-8 (with BOM, for Excel) CSV text, `Content-Disposition: attachment; filename="ICMR_Active_Cases_YYYY-MM-DD.csv"`.
- Dependency added: `openpyxl` (in `requirements.txt`, installed in `.venv`). CSV uses only the stdlib `csv` module.

Excel workbook structure (field-audit expansion 2026-08-26, then refined same day into the current grouped/analytical layout):
- **Sheet 1 - Active Cases**: one row per active child, **103 columns** organized into 10 lettered, merged column groups (row 1) with individual field headers below (row 2) - `A. Registration & Demographics`, `B. SES`, `C. DSEQ`, `D. Child Illness History`, `E. PAQ-A`, `F. Dietary Intake`, `G. SSRS Parent`, `H. SSRS Child`, `I. SSRS Teacher`, `J. Assessment / Progression Status`. Header rows are frozen (`freeze_panes = "A3"`, data starts row 3) and AutoFilter is enabled over the field-header row. Values are real typed data, not strings: dates as `date` objects (`yyyy-mm-dd` format), SES/PAQ-A numeric fields as int/float with number formats (`0`, `#,##0`, `0.00`), categorical fields as REDCap choice labels, blank (`None`) when not collected. Driven end-to-end by one ordered list, `ACTIVE_CASES_FIELD_SPECS` in `export_service.py`, which also generates the Data Dictionary sheet - column set and documentation cannot drift apart.
  - Groups B-F are the field-audit fields (SES raw income + 8 Udai Pareek P2-P9 items, 15 DSEQ items, 34 Child Illness History coded fields, 3 PAQ-A calculated scores, 10 Dietary Intake frequency items) - unchanged from the prior expansion.
  - Groups G/H/I (SSRS Parent/Child/Teacher) now show **real per-child derived summaries** instead of a blanket "not mapped" placeholder: `<Instrument>: Items Answered` (e.g. `"20/52"`), `Avg Frequency Rating`, `Avg Importance Rating` - computed by the export as a simple mean of that child's answered rating items (REDCap codes 0/1/2), explicitly documented as *not* a validated SSRS composite score. Raw per-item fields (92 Parent + 68 Child + 72 Teacher) are fetched (`SSRS_PARENT_FREQ_FIELDS` etc. in `live_field_map.py`, all added to `LIVE_FIELDS`) but not exported as individual columns - this was a user decision (recommended option) over exporting all ~160 raw item columns, to keep the sheet readable. SSRS Teacher's columns use the identical computation (not a special case) and currently show `"0/42"` / blank for every child, since 0 Teacher assessments are complete live - this is a real, dynamically-computed result, not a hardcoded placeholder, and will populate automatically once live Teacher data exists.
  - Group J (new): per-child Complete/Not Complete for Registration + all 8 instruments, plus `Core Assessment Battery` (all six core instruments complete) and `Overall Progression Stage` (highest of Registered/Core Assessment Battery/SSRS Child/SSRS Teacher reached - same cumulative definition as the dashboard's Assessment Progress module, reimplemented locally in `export_service.py` to avoid a circular import, not by modifying that module).
- **Sheet 2 - Assessment Status**: one row per active child - Child ID, Registration, the 8 instrument statuses, **plus new `Core Assessment Battery` and `Overall Progression Stage` columns**. Wording standardized to **"Complete" / "Not Complete"** (previously "Incomplete" - this sheet and Sheet 1's Group J only; the CSV export keeps its original "Complete"/"Incomplete" wording, see below). Complete/Not Complete cells get a light green/neutral fill for at-a-glance scanning. AutoFilter enabled.
- **Sheet 3 - Summary**, retitled **"ICMR Neurodevelopment Study - Active Cases Analysis"**, reorganized into six named sections, each computed dynamically from the exported dataset (never hardcoded): **POPULATION** (active/registered counts, sex/age/village distributions), **SES** (Udai Pareek/BG Prasad category distributions + score summaries, per-capita/raw-income distributions, household-size distribution, the 8 additional Pareek items as tables), **ASSESSMENT ACQUISITION** (instrument-wise completed counts with a real numeric percent column), **ASSESSMENT PROGRESSION** (Registered → Core Battery → SSRS Child → SSRS Teacher counts + stage-to-stage conversion percentages, showing "N/A (no cases reached this stage)" rather than a misleading 0% when a denominator is itself zero), **DOMAIN ANALYSIS** (DSEQ/Child Illness History/PAQ-A/Dietary/SSRS summaries, only computed where real data exists), **DATA COVERAGE** (every instrument bucketed into High/Partial/No-Data-Acquired coverage tiers by its live completion percentage - makes low-coverage instruments immediately visible rather than buried in a long list). All count/percent pairs use real numeric cells with a `0.0%` number format (not formatted strings) so they chart correctly. **14 embedded native bar charts**, all referencing live `'Summary'!` cell ranges (verified, e.g. `'Summary'!$B$56:$B$57`), consistent sizing (8×16, gap width 60, value data labels, no legend clutter), skipped automatically when a table's total is zero. The village chart was changed from Top-15 to a readable **Top-10**, with the full ranked list of all villages kept in the table above it.
- **Sheet 4 - Data Dictionary**: columns renamed to match the requested schema exactly - **Export Column, REDCap Variable, Instrument, Description, Data Type, Acquired vs Derived, Missing-Data Interpretation** - documents every Active Cases column (including the new Group J and SSRS derived columns) plus the Assessment Status columns and an "intentionally excluded fields" list (caste/caste-category, `parent_child_id`/`teacher_child_id`, all free-text `*_spec`/`*_comment`/`*_reason`/`*_remarks` fields, the misleadingly-named `parent_complete`/`teacher_complete` descriptive fields, and now also the 232 raw SSRS rating items that are aggregated rather than exported one-per-column).

**Refinement history**:
- **2026-08-26, field-audit expansion**: added real SES/DSEQ/Child-Illness-History/PAQ-A/Dietary-Intake fields per a live-metadata audit (documented in-conversation, not a repo file). SSRS stayed completion-only at this stage.
- **2026-08-26, same day, refinement pass**: regrouped all Active Cases columns into the 10 lettered sections above, added SSRS Parent/Child real per-child derived summaries (user chose "derived average" over "all raw items" or "frequency-only raw items" when asked, to keep the sheet readable and avoid presenting a naive mean as a validated clinical score), added the Group J progression columns, retitled and restructured the Summary sheet into the 6 named sections, added the Data Coverage section, improved chart consistency/count (13→14, Top-15→Top-10 villages), and expanded the Data Dictionary schema. The CSV export and the Active Case definition were explicitly **not** changed in either pass.
- **Known quirk, not fixed** (shared/existing logic, out of scope to change): `app/ingestion/choice_maps.py`'s bilingual-label stripping splits a choice label on the *first* `/`, which truncates any English choice text that itself contains a mid-word slash - e.g. live DSEQ's "1-2 days/week" resolves to "1-2 days". Affects any such field, dashboard or export; documented in a test comment rather than patched.

CSV structure (`build_active_cases_csv` in `export_service.py`): one flat file, one row per active child. Same demographics/SES columns as the workbook's Sheet 1, followed by a `<Instrument> Status` column (Complete/Incomplete) for all 8 non-registration instruments instead of a separate status sheet. Unlike the workbook, unmapped-instrument values are left **blank** (not the "Not available" placeholder text) per this feature's explicit spec. Exact header order is asserted in `test_csv_header_matches_approved_field_set`.

Active-case definition (shared by both export formats): see "ACTIVE CASE DEFINITION" section above (confirmed with user 2026-08-26; re-confirmed unchanged when the CSV export was added).

Frontend (`frontend/src/routes/Registry.tsx`), two buttons side by side in the same `.export-bar` above the filter bar, each with independent loading/success/error state:
- "Export Active Cases (Excel)" → `exportActiveCases()`.
- "Export Active Cases (CSV)" → `exportActiveCasesCsv()`.
- `frontend/src/api/client.ts` - `apiDownload()` blob-download helper (existing `apiGet` is JSON-only), reused by both buttons.
- `frontend/src/api/dashboard.ts` - `exportActiveCases()` and `exportActiveCasesCsv()`.
- Styles in `frontend/src/styles/app.css`: `.export-bar`, `.export-button` (mirrors `.refresh-button`), `.export-success-text`.

Tests: `backend/tests/test_export_service.py` (workbook structure + CSV structure/header/blank-vs-placeholder behavior/active-case filtering) + endpoint tests for both formats in `backend/tests/test_dashboard_endpoints.py`.

Verified against **live REDCap data** (not just fixtures) on 2026-08-26: backend on port 8000, frontend dev server on port 5173, CSV button clicked via a Playwright-driven headless browser at `/registry` - downloaded `ICMR_Active_Cases_2026-08-26.csv` (213 lines = header + 212 active children, matching the live registered count), correct headers, real child IDs/villages/SES values, blanks where not collected, zero `Dead`-status rows, zero browser console errors, success message rendered.

Re-verified against **live REDCap data** after the field-audit expansion (2026-08-26): fetched a fresh `.xlsx` directly from `/api/v1/dashboard/export/active-cases?refresh=true` and inspected it with openpyxl - 4 sheets, 87-column Active Cases sheet with no caste/free-text/redundant-identifier columns present, real values (e.g. household size, income, DSEQ/CHH/PAQ-A/dietary responses) on children with those instruments complete and correctly blank on children without, 13 charts all referencing live `Summary!` cell ranges, Summary counts cross-checking against known live figures (Core Assessment Battery 20, SSRS Child 4, SSRS Teacher 0 - consistent with the CURRENT LIVE DATA OBSERVATION section above), Data Dictionary sheet documenting all 87 columns plus the exclusion list. No stale/hardcoded literals (`2157`, `172`, `122`, `70`, `67`) present in the changed files.

Re-verified again against **live REDCap data** after the refinement pass (2026-08-26): fetched another fresh `.xlsx` (now 103 columns, 4 sheets). Confirmed: grouped header row + frozen panes (`A3`) + AutoFilter all present; real SES/DSEQ/CHH/PAQ-A/Dietary values typed correctly (dates as `datetime`, income/scores as numbers with the right number formats); **SSRS Parent real averages present** for the ~20 live children with data (e.g. Avg Frequency Rating 0.88, 1.17, ...) and **SSRS Child real averages present** for children with Child data, both varying child-to-child (not invented); **SSRS Teacher confirmed 0/42 items answered and blank averages for every one of the 212 active children** (0 live Teacher completions); Group J progression columns correct (e.g. a child with 5/6 core instruments complete correctly shows `Core Assessment Battery = Not Complete`, `Overall Progression Stage = Registered`; a child with SSRS Teacher complete shows stage `SSRS Teacher`); Summary sheet's 6 named sections all present with real dynamic counts, percent cells confirmed to carry the `0.0%` number format (not text); 14 charts, all referencing live `'Summary'!` ranges (spot-checked, e.g. `'Summary'!$B$56:$B$57`); Data Dictionary's 7-column schema matches the request exactly. No stale/hardcoded literals reintroduced (one `70` match was a column-width constant, not a participant count). Backend: **82/82 tests pass**. Frontend `npm run build` succeeds (no frontend changes were needed for this refinement).

---

## ANTHROPOMETRY ASSESSMENT MODULE - IMPLEMENTED 2026-10-21

A full dashboard module (not just a nav label) for the **Anthropometry
Assessment Form** - the 11th live instrument (completion-only since
2026-09-12, see "CURRENT REDCAP INSTRUMENTS" above). Added to the top nav
as its own featured tab, in the exact order requested: **Child Health
History -> Anthropometry Assessment -> Study Questionnaires**
(`frontend/src/components/Layout.tsx`'s `HEADER_TABS`). Route: `/anthropometry`
(`frontend/src/routes/AnthropometryAssessment.tsx`, registered in `App.tsx`).

**Fields confirmed live** via a direct REDCap metadata query filtered to
`form_name == "anthropometry_assessment_form"` (10 fields: 1 descriptive
header - confirms the form's own cohort note "Children Aged 8 to 10 Years"
- plus 9 real fields): `assessment_date` (text/datetime_dmy, raw storage
`"YYYY-MM-DD HH:MM"`), `sex` (radio, 1=Male/2=Female - a field of its own
on this form, distinct from `registration_form`'s `baby_gender`),
`height_cm`, `weight_kg`, `muac_cm`, `head_circumference_cm`,
`waist_circumference_cm`, `hip_circumference_cm` (all text/number),
`remarks` (notes, fetched but never rendered - same "no free-text remarks
exposed" precedent as Child Illness History). All 9 added to
`ANTHROPOMETRY_FIELDS` in `live_field_map.py` and `LIVE_FIELDS`. The
pre-existing `ANTHROPOMETRY_COMPLETE_FIELD`/`REGISTRY_INSTRUMENT_ENTRIES`
Registry/export wiring is unchanged.

**Backend**: `module_analytics.build_anthropometry_analysis()` (reuses
`registered_records`/`complete_count`/`coverage_tier`/`resolve_value`/
`ordered_category_counts`/`compute_age_years`/`parse_date`/`parse_float` -
no parallel calculation engine) + a new `measurement_summary()` helper
(median/IQR/std-dev/mean/min/max + a data-driven 6-bin histogram, never a
clinical threshold) for the 6 continuous measurements. New schemas
(`MeasurementSummary`, `AnthropometryClassificationCard`,
`AnthropometryDemographicBucket`, `AnthropometryDataQuality`,
`AnthropometryChildRow`, `AnthropometryResponse`) in `dashboard.py`;
`LiveDashboardService.get_anthropometry()`; `GET /api/v1/dashboard/anthropometry`.

**Growth/nutritional-status classification - explicitly pending, not
fabricated**: before implementing, the full repository was searched for
any IAP growth-chart PDF or WHO growth-standard reference/threshold data
file - **none exists anywhere in this codebase**. Per the task's own
explicit fallback instruction ("implement the UI with a clear
pending-reference state... do not display a fabricated clinical
classification"), all four classification cards (Stunting, Underweight,
Wasting, Overweight/Obesity) report `status: "pending_reference"` with
`flagged_count`/`denominator` held at `0`/`0` - never an approximated
threshold or a guessed z-score/percentile. The whole live cohort on this
form is aged 8-10 (per the form's own header text), entirely inside IAP
2015's 5-18-year range, so WHO's under-5 standards are not applicable and
are not used. The one real, directly-computed classification-adjacent
metric is **"Insufficient Data for Classification"** - children who have
touched this form but are missing height, weight, sex, or age at
assessment (the minimum inputs any classification would need), computed
fresh from live data via `_anthro_classification_ready()`. Add real
classification logic only once an approved IAP 2015 (and, if ever needed,
WHO) reference table is supplied - do not approximate one from memory.

**Key design decisions**: a record counts as "engaged" with this form if
it has a parseable `assessment_date` OR at least one valid (strictly
positive, numeric) measurement - a stored "0"/negative/non-numeric value
is treated as invalid, never as a real zero measurement. Age at assessment
is computed from `child_dob` (already in `LIVE_FIELDS`) **as of the
assessment date**, never current age. Duplicate-record detection
(`possible_duplicate_ids`) runs over the **raw, pre-dedup** record stream
(a classic/non-repeating REDCap project structurally has one record per
`child_id`, so this is a real integrity check, not a no-op). Per the
task's explicit scope, this module does **not** include repeat-assessment
coverage or longitudinal repeat-measurement analysis.

**Frontend** (`AnthropometryAssessment.tsx`): Cohort Overview KPI row (4
cards - unique children with valid data, total assessment records, latest
assessment date, insufficient-for-classification) -> Growth & Nutritional
Status (5 `KpiCard`s, the 4 pending ones show a "Pending reference"
`StatusBadge` and their reference-standard name instead of a number, plus
an explicit note distinguishing a screening flag from a confirmed
diagnosis) -> 6 measurement cards (`ChartCard` + a compact histogram via
the existing `CategoryBarChart`, median/IQR as the primary figure, mean
+-SD secondary, per the task's explicit "median/IQR primary" instruction)
-> Demographics (sex/age-at-assessment distributions) + a measurement
completeness table -> Data Quality (missing ID/date/measurement/invalid-
value/duplicate counts) -> a filterable (search/classification/age-group/
sex) child-level review table, scrollable with a sticky header, same
pattern as the existing Assessment Tool Status participant table. New
scoped CSS only (`.anthro-*` in `app.css`) - no shared component's default
styling was changed. Reuses `KpiCard`/`ChartCard`/`CategoryBarChart`/
`StatusBadge`/`DetailDisclosure`/`PageHeader`/`SectionHeader` as-is; no new
chart library.

Tests: 9 new in `test_module_analytics.py` (datetime parsing, valid-
measurement validation, field mapping/denominators, insufficient-data
flagging, pending-reference-row shape, median/IQR/histogram, missing-never-
zero, sex/age distributions, invalid-value/duplicate detection) + 1 new
endpoint shape test in `test_dashboard_endpoints.py`. Backend: **177/177
tests pass** (up from 167). Frontend `tsc --noEmit` and `npm run build`
both succeed. Live-verified against a local backend hitting live REDCap
(212 registered, 120/212 complete at time of check): 120 unique children
with valid data, 119 total assessment records (1 record had measurements
but no assessment date), latest assessment `2026-10-10`, 1/120 insufficient
for classification, Male 64/Female 56, age 9 years 98 (81.7%)/10 years 21
(17.5%)/Unknown 1 - all classification cards correctly showed "Pending"
with zero fabricated flags. Verified via a headless-browser pass in both
light and dark themes at 1440px and 390px mobile - zero console errors,
zero horizontal overflow, nav tab renders in the exact requested order.

**Copy cleanup (2026-10-21, same day - UI text only, no calculation/field
change):** a long explanatory paragraph under Growth & Nutritional Status
("Stunting, underweight, wasting, and overweight/obesity classifications
require an approved IAP 2015...") was removed outright, with no
replacement paragraph - the existing per-card "Pending reference"
`StatusBadge` + reference-standard sublabel already concisely communicate
the same fact. The now-orphaned `.anthro-pending-note` CSS rule was
removed with it. The "Insufficient Data for Classification" card is kept
unchanged - it remains a real, directly-computed live count, not a
placeholder. Every other note/subtitle on the page was already a single
short line (not a paragraph) and was left as-is. No backend file touched.
Frontend `tsc --noEmit` and `npm run build` both succeed.

**Growth & Nutritional Status section removed entirely (2026-10-21, same
day - supersedes the "kept unchanged" decision above for the "Insufficient
Data for Classification" card; still UI-only, no backend/calculation/
REDCap change):** a follow-up instruction asked to remove every remaining
visible placeholder-classification element and "IAP 2015 height-for-age"
reference from the page, not just the explanatory paragraph. Removed from
`AnthropometryAssessment.tsx`:
- The entire "Growth & Nutritional Status" `SectionHeader` + its 5-card
  `kpi-row` (Stunting/Underweight/Wasting/Overweight-Obesity, each showing
  "Pending" + a "IAP 2015 <domain>-for-age" sublabel + a "Pending
  reference" badge, plus the live "Insufficient Data for Classification"
  card that sat alongside them in that row).
- The Cohort Overview row's own separate "Insufficient Data for
  Classification" `KpiCard` (the one kept in the prior pass) - removed per
  explicit instruction, even though it was a real, directly-computed live
  value; Cohort Overview is now 3 cards (Unique Children With Valid Data /
  Total Assessment Records / Latest Recorded Assessment), which reflows
  cleanly via the existing auto-fit `.kpi-row` grid with no leftover empty
  space (confirmed via screenshot).
- The Child-Level Review table's "Classification" column (every row only
  ever read "Pending reference" or "Insufficient data" - itself placeholder
  content) and its hover tooltip, which had surfaced `row.reference_standard`
  text (e.g. "IAP 2015 (not yet integrated)") - removed together with the
  classification filter dropdown that drove it (age/sex filters and search
  are unchanged). The table's last column is now BMI (plain arithmetic,
  not a classification) - the shared `.anthro-table thead th:last-child`
  left-align override (previously needed for the text-based Classification
  header) was narrowed to `:first-child` only, so BMI's header correctly
  right-aligns with its numeric column like every other measurement.
- Now-unused `IconClipboardAlert`/`IconFlag` imports, the `CLASSIFICATION_TONE`
  tone map, and the orphaned `.anthro-classification-cell` CSS rule.
`AnthropometryResponse.classifications`/`insufficient_for_classification_count`/
`insufficient_denominator` remain unchanged in the API response (backend
untouched, per instruction not to change calculations/REDCap mappings
unnecessarily) - they are simply no longer rendered anywhere on this page.
Every other section (Measurements, Demographics & Completeness, the
completeness table, Data Quality) is unchanged.
Verified: `tsc --noEmit` clean, `npm run build` succeeds. Live-verified via
a headless-browser check against the running dev server + live REDCap data:
page text contains zero occurrences of "IAP", "Pending", "Insufficient
Data", or "Growth & Nutritional"; zero console errors; zero horizontal
overflow; screenshot confirms the 3-card Cohort Overview row is evenly
balanced with no empty gap and the page flows directly from Cohort
Overview into Measurements.

**Data Quality section removed (2026-10-21, same day - UI-only, no
backend/calculation/REDCap change):** the page's own "Data Quality"
`SectionHeader` + table (Missing Child ID / Missing Assessment Date /
Possible Duplicate Records) and its conditional "Possible duplicate Child
IDs" `DetailDisclosure` were removed from `AnthropometryAssessment.tsx` per
explicit instruction - not to be confused with the separate, unrelated
`/data-quality` page/nav tab, which is untouched. The now-unused
`DetailDisclosure` import and the orphaned `.anthro-dq-card`/`.anthro-dq-value`
CSS rules were removed with it. `AnthropometryResponse.data_quality` is
unchanged in the API response and is still partially used on this page -
`invalid_measurement_counts` still feeds the "Invalid" column of the kept
Measurement Completeness table - only `missing_child_id_count`/
`missing_assessment_date_count`/`possible_duplicate_count`/
`possible_duplicate_ids` are no longer rendered anywhere. Every other
section (Cohort Overview, Measurements, Demographics & Completeness, the
completeness table, Child-Level Review) is unchanged.
Verified: `tsc --noEmit` clean, `npm run build` succeeds. Live-verified via
a headless-browser check against the running dev server + live REDCap
data: page text contains no "Missing Child ID"/"Possible Duplicate" text
(the "Data Quality" text match on the page is only the top-nav tab for the
separate `/data-quality` route); zero console errors; zero horizontal
overflow; full-page screenshot confirms the completeness table now flows
directly into Child-Level Review with no leftover empty space.

**Measurements section refactored for readability (2026-10-21, same day -
layout/chart-formatting only; no backend/calculation/REDCap change):**
- **Layout**: the 6 measurement cards moved from `chart-grid three-col` to
  the existing shared `chart-grid two-col` (already stacks to 1 column at
  <=760px - no new CSS breakpoint needed), in the exact requested order
  (Height, Weight, MUAC, Head, Waist, Hip circumference - unchanged from
  `MEASUREMENT_FIELDS`'s existing order). CSS Grid's default
  `align-items: stretch` already gives every row equal card height with no
  extra rule needed.
- **Bug fixed**: histogram bin labels (e.g. `"114.0–119.4"`) were
  being hard-split mid-number when they exceeded the chart's
  `xTickMaxChars={8}` wrap width, since `wrapLabel()`'s word-wrap has
  nothing to break on inside a dash-joined numeric range (no spaces) - the
  earlier `three-col` screenshot literally showed `"114.0–11"` /
  `"9.4"` on two lines. Fixed with a new, frontend-only
  `formatHistogramBinLabel()` in `AnthropometryAssessment.tsx` that rounds
  each side of the range to a whole number for display only (e.g.
  `"114–119"`) - the API's underlying bin boundaries/counts are
  unchanged, only how the label text is shown. Every shortened label is
  now well under the chart's `xTickMaxChars={10}`, so `wrapLabel()` never
  needs to wrap at all; `xTickMaxChars` is kept (not removed) specifically
  because passing it also sets the shared `CategoryBarChart`'s `interval={0}`,
  guaranteeing all 6 bins stay visible instead of being auto-skipped at
  narrow widths.
- **Chart sizing**: histogram height raised from 120 to 180px (the wider
  2-column card has the horizontal room to support it); each histogram
  gained `yAxisLabel="Children"` so the axis states what it's actually
  counting (same pre-existing `CategoryBarChart` prop already used
  elsewhere, e.g. Screen Time's charts - no new chart logic).
- **Card hierarchy**: the median value now renders in a larger, bolder
  typeface (`.anthro-measurement-stat-value-primary`, 1.1rem/800-weight)
  than the mean +-SD secondary stat (now 0.88rem base / 0.75 opacity on
  the secondary block, down slightly from 0.8) - so Median (IQR) reads as
  the card's primary statistic and Mean +-SD as clearly secondary, per
  instruction; Valid N/completeness remain in the existing compact
  `ChartCard` subtitle, unchanged.
- **Copy cleanup**: the "Measurements" `SectionHeader`'s
  `note="Median (IQR) primary; mean +-SD secondary"` was removed outright
  (no replacement text) - the card's own MEDIAN (IQR)/MEAN +-SD labels and
  the new size hierarchy already communicate this.
- Gridlines, bar colors/radius, the tooltip, and every other
  `CategoryBarChart` behavior are unchanged (shared component, used
  dashboard-wide) - this page passes new prop *values* only
  (`height`, `xTickMaxChars`, `yAxisLabel`), no component code changed.
Verified: `tsc --noEmit` clean, `npm run build` succeeds, backend untouched
(177/177 tests still pass, no backend file changed). Live-verified via a
headless-browser pass against the running dev server + live REDCap data,
both themes, at 1440px (2-column) and 390px (1-column stacked): every
histogram tick now reads as a clean whole-number range with zero mid-word
wrapping (e.g. Height's bins render `114–119`, `119–125`, ...,
`141–147`), zero console errors, zero horizontal overflow at either
width.

**Growth screening implemented - IAP 2015 height/weight/BMI, ages 5-18
(2026-10-22, real classification, not a placeholder):** following up on
the "no validated numeric data available" finding above, the study team
supplied the 8 reference-chart images (WHO under-5, IAP 5-18, Indian
waist-circumference). Direct extraction of the actual cited IAP 2015
source paper (Khadilkar et al., Indian Pediatrics 2015;52(1):47-55,
PMID 25638185, fetched from indianpediatrics.net/jan2015/47.pdf and
parsed page-by-page with `pypdf`) found that paper's own **Tables II-VII
do contain the real published numeric centile tables** (height, weight,
BMI; both sexes; 0.5-year steps, ages 5.0-18.0) - missed in the earlier
pass, which only sampled the first ~500 characters of each page. These
were extracted programmatically (regex over the full extracted text, not
retyped by hand) and cross-verified (27 rows per table, ages exactly
5.0-18.0 in 0.5 steps, spot-checked against the raw extracted text) before
being committed.

- **New `backend/app/services/iap_2015_reference.py`** - the whole-year
  rows (5-18, matching this app's existing whole-year `compute_age_years`
  convention, so no interpolation is introduced) for `IAP_HEIGHT_CM_BOYS`/
  `_GIRLS`, `IAP_WEIGHT_KG_BOYS`/`_GIRLS`, `IAP_BMI_BOYS`/`_GIRLS`
  (3rd/10th/25th/50th/75th/90th/97th height/weight percentiles; 3rd/5th/
  10th/25th/50th/23-adult-equivalent/27-adult-equivalent BMI percentiles -
  the 23/27 values are literal cut-offs straight from the paper's own
  table, not derived), full source attribution in the module docstring,
  plus `classify_iap_height/weight/bmi()` and matching
  `iap_*_eligibility_reason()` functions (return the specific missing-input
  reason, or `None` when eligible). Age range is hard-limited to 5-18
  inclusive - never extrapolated outside it. "3rd percentile = low-end
  screening cut-off" is the paper's own stated convention (its own text:
  "The 3rd percentile was used to define thinness"), applied consistently
  to height/weight too, not an invented threshold.
- **`build_anthropometry_analysis()`** (`module_analytics.py`) now computes
  real `height_screening`/`weight_screening`/`bmi_screening` per engaged
  child - each independently either a real result ("Normal", "Short
  stature", "Low weight-for-age", "Thinness", "Overweight", "Obesity") or
  the literal "Not available" with its own specific reason when that
  classification's own required inputs (the relevant measurement(s), sex,
  age within 5-18) aren't all present - missing data is never silently
  treated as "Normal". `classifications` is now 5 cards, each genuinely
  implemented (no more `status: "pending_reference"` concept) - Short
  Stature, Low Weight-for-Age, Thinness, Overweight, Obesity - each with
  its own correctly-scoped `denominator` (only children with every input
  that specific classification needs).
- **What remains explicitly unavailable, by design, not oversight**:
  - **WHO under-5 standards** - not implemented. This study's entire live
    cohort is aged 8-10 (confirmed via the REDCap form's own header), so
    WHO's 0-5y range would never match any current record; implementing it
    now would be inert code with zero live verification. Revisit if a
    younger cohort is ever added.
  - **Waist circumference** (Khadilkar et al., J Pediatr 2014;164:1358-62)
    - stays purely descriptive. This is a different, paywalled Elsevier
    journal article; its numeric percentile table could not be obtained.
    No classification card, no flagging rule.
  - **MUAC, head circumference, hip circumference** - no validated numeric
    reference was supplied/found for any of these; they remain purely
    descriptive measurement cards only (median/IQR/mean/SD/histogram),
    unchanged.
- **Frontend** (`AnthropometryAssessment.tsx`): new "Growth Screening"
  section (5 `KpiCard`s, `flagged/denominator (percent% flagged)`, one
  short section note "IAP 2015 (ages 5-18) - screening flags, not
  diagnoses" - no long paragraph). The Child-Level Review table gained
  three columns (Height/Weight/BMI Screening) - a flagged result renders
  in a warning color with `cursor: help`; a native `title=""` tooltip shows
  the specific missing-input reason for "Not available" or the reference
  citation for a real result. A new "All screening results" filter matches
  a child flagged on any of the three columns. No "Insufficient Data for
  Classification" placeholder card was reintroduced (per instruction) -
  "Not available" now appears per-measurement, per-row, in the table only,
  never as a standalone headline KPI card.
Tests: `backend/tests/test_iap_2015_reference.py` (new, 11 tests - known
reference points cross-checked against the extracted paper values,
boundary conditions at exactly p3/eq23/eq27, all-6-tables age coverage,
every eligibility-reason branch) + `test_module_analytics.py` (3
rewritten, 1 new - real classification results, per-measurement "Not
available" reasons, and a flagged-case test verifying short
stature/low-weight/thinness/overweight/obesity all compute correctly
against the embedded tables) + `test_dashboard_endpoints.py` (1 updated
for the new classification shape). Backend: **189/189 tests pass** (up
from 177). Frontend `tsc --noEmit` and `npm run build` both succeed.
Live-verified against a local backend hitting live REDCap (212
registered, 120/212 with anthropometry data, 119 IAP-eligible): Short
Stature 9/119 (7.6%), Low Weight-for-Age 12/119 (10.1%), Thinness 5/119
(4.2%), Overweight 1/119 (0.8%), Obesity 0/119 - a spot-checked flagged
child (06IND047B, age 9, height 114.3cm/weight 17.8kg) correctly shows
"Short stature"/"Low weight-for-age" against the age-9-boy IAP table
(p3 height 119.0cm, p3 weight 19.1kg). Verified via headless-browser
screenshots in both themes at 1440px and 390px mobile: zero console
errors, zero horizontal overflow, table correctly scrolls horizontally at
its new wider width (13 columns) rather than overflowing the page.

**Page visually restructured to match a supplied reference mockup (2026-10-22,
same day - layout/presentation only; every calculation, denominator, and
REDCap mapping from the IAP 2015 pass above is unchanged):**

- **New backend aggregate - BMI as a 7th measurement**: `_anthro_bmi(record)`
  (shared helper, also reused by the per-row BMI calculation, replacing a
  duplicate inline formula) + `measurements["bmi"] = measurement_summary
  (bmi_values, total)` in `build_anthropometry_analysis()` - a genuine
  cohort-level median/IQR/mean/SD/histogram aggregate over every child
  with both height and weight valid, computed the exact same way as the
  other six measurements (reusing `measurement_summary()`, no new
  calculation method). `AnthropometryResponse.bmi: MeasurementSummary` is
  additive; `height`/`weight`/`muac`/`head_circumference`/
  `waist_circumference`/`hip_circumference` and every classification/row
  field are byte-for-byte unchanged. BMI has no raw REDCap field of its
  own, so it's intentionally excluded from `data_quality
  .invalid_measurement_counts` - the frontend shows "-" for its Invalid
  column rather than a fabricated count.
- **`KpiCard.tsx` (shared component) gained one opt-in prop**: `progress?:
  { value, total, color }`, rendering the existing shared `ProportionBar`
  between the value and sublabel row - every other caller across the app
  omits it and renders exactly as before.
- **`AnthropometryAssessment.tsx` restructured end-to-end** to match the
  supplied mockup's section order/visual language:
  - **"Cohort at a Glance"**: 4 KPI cards - Children Assessed (now with a
    real progress bar via the new `KpiCard` prop), Assessment Records, and
    two new cards, Median Height and Median Weight (pulled directly from
    the already-fetched `height`/`weight` measurement summaries - no new
    calculation).
  - **"Growth Profile"**: a two-column row replacing the old separate
    completeness table - left is a new "Anthropometric Summary" table (all
    7 measurements - Median (IQR), Mean ± SD, Valid N, a `ProportionBar`+
    percent Completeness column); right is an "Age and Sex Distribution"
    card combining the existing sex donut (now using the shared
    `DonutChart` component, centered count + legend with per-sex
    `ProportionBar`s, matching the mockup) and the existing age-at-
    assessment bar chart, stacked in one card instead of two side-by-side
    `ChartCard`s.
  - **"Growth Screening"**: the 5 classification cards are now a bespoke
    `ScreeningCard` (icon chip, two-line label split from the existing
    backend label string, big flagged/denominator value, percent
    sub-label, a chevron) instead of the shared `KpiCard`, needed for the
    mockup's 2-line title + chevron + a 5th distinct tone (green/red,
    which the shared `KpiTone` type doesn't have) - new
    `.anthro-screening-tone-{blue,violet,amber,green,red}` CSS classes
    resolve through the app's existing `--series-1`/`--series-violet`/
    `--series-4`/`--status-good`/`--status-critical` tokens via
    `color-mix()` (already an established pattern in this file, not a new
    one). **Each card is now clickable** - clicking sets the existing
    `screeningFilter` state to that card's flagged value and smooth-
    scrolls to the Child-Level Review table (a `ref` on its wrapping
    `<div>`), reusing state/filtering logic that already existed - no new
    filtering mechanism.
  - **"Explore Measurements" replaces the old 2-column grid of 6 (now 7)
    separate measurement cards**: a tab bar (one button per measurement,
    including the new BMI) plus a single `MeasurementDetail` panel showing
    only the selected measurement - same median/IQR/mean/SD/histogram
    content as before, just one at a time instead of a dense grid, per the
    mockup's "Explore measurements" section.
  - **"Measurement Completeness"**: unchanged in content (now 7 rows,
    including BMI) but the Completeness column is now a `ProportionBar` +
    percent instead of bare percent text, matching the mockup and the new
    Growth Profile table's own Completeness column.
  - **"Child-Level Review"**: unchanged (search/age/sex/screening-result
    filters, the same 13-column table) - only now reachable via the
    screening cards' scroll-and-filter action in addition to manual use.
- No REDCap mapping, classification rule, denominator, or IAP reference
  value was touched - confirmed via `git diff --stat` (only
  `AnthropometryAssessment.tsx`/`KpiCard.tsx`/`app.css`/
  `types/liveDashboard.ts` on the frontend, plus the additive backend BMI
  aggregate above).
Tests: 1 new backend test (`test_build_anthropometry_analysis_bmi_is_a_
real_aggregate_measurement`) + the existing measurement-key-loop endpoint
test extended to include `"bmi"`. Backend: **190/190 tests pass** (up from
189). Frontend `tsc --noEmit` and `npm run build` both succeed.
Live-verified against a local backend hitting live REDCap, both themes, at
1440px and 390px mobile: zero console errors, zero horizontal overflow at
either width; BMI's live cohort aggregate (median 13.8, IQR 13.2-14.7,
n=120/212) renders correctly in both the new Anthropometric Summary table
and its own Explore-Measurements tab; clicking the "Short Stature" card
correctly scrolled to and filtered the review table to exactly its 9
flagged children (cross-checked against the card's own 9/119 count);
mobile screenshot confirms all new sections (KPI row, Growth Profile
two-column grid, screening card grid, measurement tabs, completeness
table) reflow to a clean single column with no clipping.

**Denominator switched to the overall cohort (222) throughout the page
(2026-10-30, `AnthropometryAssessment.tsx` only - frontend display change,
no backend file touched, 192/192 backend tests unaffected):** per senior
instruction (same rule already applied to Overview/Health History/Dietary
Intake), every place on this page that displayed a count against the live
REDCap `total_registered`/`MeasurementSummary.total` figure (212/213 at
various points) now displays it against `STUDY_ORIGINAL_ENROLLMENT` (222,
`lib/studyCohort.ts`) instead - `percentOf(count, 222)` computed locally
in place of the backend's own `percent_valid`/`missing_n` (which remain
`total_registered`-based internally, unchanged in the API response).
- "Instrument Completion" status badge and the "Children Assessed" KPI
  card (value, progress-bar total, and percent sublabel) now read
  `/222`.
- `MeasurementDetail`'s subtitle (`n=valid/total valid (pct%)`, shown above
  the Explore Measurements histogram) now reads `/222`.
- The Growth Profile "Anthropometric Summary" table's Completeness column
  (`ProportionBar` + percent) is now denominated by 222 for all 7
  measurements.
- The Measurement Completeness table's Missing N is now recomputed locally
  as `222 - valid_n` (not the backend's own `total_registered`-based
  `missing_n`) and its Completeness column denominated by 222, so
  Valid N + Missing N always sums to exactly 222 per row.
- **Not touched, correctly**: the 5 Growth Screening cards' own
  `flagged/denominator` figures (e.g. "10/149") - that denominator is the
  IAP-2015-eligible-children count (`card.denominator`, a genuinely
  different, smaller population than total_registered), not a
  `total_registered`/212/213 value, so this instruction doesn't apply to
  it; left exactly as the backend computes it.
Verified live: a full-page text scan (`body.innerText.match(/\b212\b/)`,
`/\b213\b/`) returned zero matches; "Instrument Completion: 149/222
(67.1%)", "Children Assessed 149/222", Height's Measurement Completeness
row showed "149 / 73 / 67.1%" (149+73=222), MUAC/Head/Waist/Hip showed
"148 / 74 / 66.7%" (148+74=222). `tsc --noEmit` clean, `npm run build`
succeeds, zero console errors, screenshot confirmed at 1440px.

**Study Questionnaires page - same 222 denominator fix (2026-10-30,
`StudyQuestionnaires.tsx` only - frontend display change, no backend file
touched, 192/192 backend tests unaffected):** this page (route
`/study-questionnaires`) had its own separate `const total =
demo.total_registered`/`demographics.total_registered` local variable
(used throughout `buildDomains()` for the SES/DSEQ/Anthropometry rows and
again in the component for the top KPI strip), plus several places reading
a REDCap-instrument-completion object's own `total_registered`/`percent`
directly (`paq.completion`, `dietary.completion`, each SSRS rater's
`s.total_registered`/`s.percent` in `ssrsRow()`) - all of these displayed
the live count (212/213), separate from the Dietary Intake and
Anthropometry pages' own copies of the same bug already fixed above.
Fixed the same way: both `const total = ...` assignments now read
`STUDY_ORIGINAL_ENROLLMENT` (222) directly instead of `total_registered`,
and the PAQ-C/Dietary Intake/SSRS-Parent/SSRS-Child/SSRS-Teacher rows'
`valueText`/`percent`/detail-row percentages were all switched from the
backend's own `total_registered`/`percent` fields to `total`/
`percentOf(count, total)` (recomputed locally, consistent with the rest of
this file's existing `percentOf()` pattern) - including the Dietary Intake
row's per-food-item detail percentages (`it.percent_valid` →
`percentOf(it.valid_n, total)`). **Not touched, correctly**: "Current
Health Concern" and "High Daily Screen Time" on the top KPI strip, and
every `*.valid_n`-denominated percent inside the Health/DSEQ domain rows
(e.g. `currentlyIll.percent_yes`) - these were never `total_registered`-
based in the first place (they're denominated by their own question's
valid-respondent count), so this fix doesn't apply to them.
Verified live: a full-page text scan returned zero `212`/`213` matches;
"Children in Selection: 222", "Udai Pareek Scored: 162/222"; every domain
row (SES, PAQ-C, Anthropometry, Dietary Intake, SSRS Parent/Child/Teacher)
showed `/222` with a correctly recomputed percent (e.g. PAQ-C "157/222
70.7%", SSRS Teacher "94/222 42.3%"). `tsc --noEmit` clean, `npm run
build` succeeds, zero console errors.

**"Instrument Completion" relabeled to "Assessment Status" + same 222
denominator fix swept across every remaining assessment page (2026-10-30,
same day - frontend-only, no backend file touched, 192/192 backend tests
unaffected):** per senior instruction ("wherever you see instrument,
replace it with Assessment Status"), the `"Instrument Completion: X/Y
(Z%)"` `StatusBadge` label - previously fixed only on Dietary Intake/
Anthropometry/Health History - is now **"Assessment Status: X/222"**
everywhere it appears: `HealthScreening.tsx`, `ScreenTime.tsx`,
`PhysicalActivity.tsx`, `AssessmentToolStatus.tsx`,
`AnthropometryAssessment.tsx` (label only - denominator already fixed).
Every other visible `total_registered`-denominated number on these same
pages was swept to `STUDY_ORIGINAL_ENROLLMENT` (222) in the same pass,
not just the badge, since a renamed label next to a stale `/213` would
immediately contradict itself:
- **ScreenTime.tsx**: `summaryOf()` (Estimated/Median Daily sublabels),
  "DSEQ Assessments Completed"/"Missing DSEQ Data" KPI cards (Missing
  recomputed locally as `222 - completed`, not the backend's own
  `total_registered`-based `missing_count`, so the two always sum to
  222), School-Day/Weekend/Difference KPI sublabels, the Screen-Time-
  Distribution chart subtitle, and the Household Screen Rules chart
  subtitle - all switched from `completion.total_registered`/
  `MinutesSummary.total` to `STUDY_ORIGINAL_ENROLLMENT`. **DSEQ Coding
  Scores - handled carefully, not uniformly**: `codingScoreSublabel()`
  gained an opt-in `useStudyCohort` param - Frequency/Duration Score are
  genuinely **pooled** denominators (completed children x field_count,
  e.g. live 474/639 = 213x3, 632/852 = 213x4) and were left reading the
  backend's own `summary.total` unchanged; Supervision/Household Rules
  Score are single-field summaries whose `summary.total` **is** the live
  `total_registered` (confirmed live: both exactly 213), so only those two
  cards pass `useStudyCohort={true}` and now read `/222`. Conflating these
  would have silently corrupted the genuinely pooled Frequency/Duration
  denominators - verified live before/after that `474/639`/`632/852` are
  unchanged while Supervision/Household Rules moved from `158/213` to
  `158/222`.
- **PhysicalActivity.tsx**: the badge, `keyScoreSublabel()` (Final PAQ-C
  Score/Item 9/Daily Activity Score cards - `ScoreSummary.total` here is a
  single-field `numeric_summary()`, genuinely `total_registered`, unlike
  DSEQ's pooled coding scores), the Final PAQ-C Score Distribution chart
  subtitle, and `itemScoresToChart()`/`weeklyActivityToChart()`'s `total`
  field (feeds `ItemScoreBarChart`'s hover-tooltip "Valid N: x/total") -
  all switched to 222.
- **AssessmentToolStatus.tsx**: the badge and `domainSublabel()` (SANGIAN/
  VWM/Overall KPI cards' `AssessmentDomainStatus.total`, confirmed backend-
  side to be `total_registered`) switched to 222. The "Assessment
  Breakdown" table's per-field Valid N/Completion % (`AssessmentToolItemStatus
  .valid_n`/`.completion_percent`) were **not** touched - that denominator
  is "children who answered this specific field" (done+not_done), a
  genuinely different, smaller count, not `total_registered`.
- **StudyQuestionnaires.tsx**: the 3 "Instrument Completion" row names
  (PAQ-C/Anthropometry/Dietary Intake) and the SSRS descriptor
  ("Instrument completion, avg frequency/importance rating") relabeled to
  "Assessment Status"/"Assessment status, ..." (denominators were already
  fixed to 222 in the prior same-day pass).
- **`Overview.tsx`**: the Key Study Modules donut's caption text and
  `aria-label` changed from "Instrument completion" to "Assessment
  status" (the donut's own `count`/`total` values were already
  `studyDenominator`-based from the 2026-09-28 Dashboard redesign,
  unaffected).
- **`AssessmentProgress.tsx`** (route `/progress`, nav-hidden but
  reachable by direct URL) - this page's own `ChartCard`/`SectionHeader`
  titles ("Instrument completion pipeline" -> "Assessment status
  pipeline", "Instrument-level completion" -> "Assessment status by
  instrument") and its two `overview.total_registered` usages (the
  "Core REDCap Instruments Completed - by instrument" subtitle and each
  `CoverageBar`'s `total`/`percent`) were also fixed to 222 - this page
  had never been touched by any of the prior same-day 222-denominator
  passes, since it isn't linked from the current nav. The funnel's own
  `ProgressStage[]` array (from `GET /dashboard/progress`, backend
  unchanged) is remapped locally before rendering: the "Registered"
  stage's `count` is shown as 222 (same "Registration/Cohort node reads
  222/222" precedent as the Dashboard's own Study Progress pipeline) and
  every stage's `percent_of_registered` is recomputed as
  `percentOf(<that stage's own real or 222-overridden count>, 222)` -
  `percent_of_previous_stage` (stage-to-stage, not `total_registered`-
  based) is untouched. **Bug caught and fixed before considering this
  done**: the first version computed `percent_of_registered` from the
  original (pre-override) `stage.count` inside the same object-literal
  spread, which correctly fixed every stage except "Registered" itself -
  that one showed "222 / 95.9% of registered" (213÷222) instead of "222 /
  100%", since the denominator-independent numerator hadn't been
  re-read after its own override. Fixed by computing the (possibly
  overridden) `count` as its own local first, then deriving
  `percent_of_registered` from that same value - re-verified live,
  "Registered" now correctly shows "222 / 100% of registered".
- **Deliberately not touched** (confirmed, not assumed, via live `curl`
  cross-checks before editing): any denominator that is genuinely *not*
  `total_registered` under a different name - DSEQ's pooled Frequency/
  Duration coding scores, Assessment Tool Status's per-field Valid N,
  Registry's "Instrument" filter-dropdown labels (picking which
  instrument to filter by, unrelated to completion counts), the Data
  Quality page's own "Instrument Completeness" section (a distinct QC-
  page concept, not renamed), and every `*.valid_n`-denominated percent
  throughout (e.g. Health History's `currentlyIll.percent_yes`).
Verified live across all 6 affected routes (`/health-screening`,
`/screen-time`, `/physical-activity`, `/assessment-tool-status`,
`/progress`, `/`) plus a regression re-check of the 3 pages fixed earlier
the same day (`/study-questionnaires`, `/dietary-intake`, `/anthropometry`):
a full-page text scan on every route returned **zero** matches for `212`
or `213`, zero occurrences of the literal string "Instrument Completion"
anywhere, and zero browser console errors. `tsc --noEmit` clean, `npm run
build` succeeds. Backend untouched and re-run to confirm (192/192 tests
still pass) - no backend file appears in `git diff --stat` for this
entire pass.

---

## MASTER TRACKER PANEL - PHASE 1 IMPLEMENTED 2026-11-25

A new top-nav tab, **"Master Tracker"**, added as the FIRST tab (before
"Dashboard") in `frontend/src/components/Layout.tsx`'s `HEADER_TABS`, route
`/master-tracker` (`frontend/src/routes/MasterTracker.tsx`, registered in
`App.tsx`). A centralized, child-wise (UID-wise) study tracker: one row per
registered child, one column per study instrument, built entirely from the
existing `/dashboard/registry` endpoint (the same `RegistryChild` data
Registry.tsx/DataQuality.tsx already consume) - no new analytics endpoint,
no mock data.

**Backend (additive only)**: `normalize.py` gained `parse_completion_status()`
- a genuine tri-state read of REDCap's own instrument "Complete?" field code
(0="not_started"/Incomplete, 1="in_progress"/Unverified, 2="complete") - the
same raw codes `parse_complete_flag()` already collapses to a bool, just not
collapsed. `RegistryChild` gained `instrument_status_detail: dict[str, str]`
(keyed the same as the existing boolean `instrument_status`, via
`REGISTRY_INSTRUMENT_ENTRIES`), populated in `live_dashboard_service
.py::_normalize_child()` alongside (not replacing) the existing boolean
field - every existing `instrument_status` consumer (Registry's ✓/– dots,
the Missing Instrument quick query) is untouched. Live-verified: this
project's live data currently has no REDCap "Unverified" (code 1) records
for any instrument (2005 complete / 338 not_started, 0 in_progress) - the
tri-state will populate automatically once any instrument is genuinely
marked Unverified in REDCap, same "will populate automatically" precedent
used elsewhere in this app (e.g. SSRS Teacher). Tests:
`test_parse_completion_status_tri_state` in `test_normalize.py`. Backend:
**225/225 tests pass** (up from 224).

**UI** (`MasterTracker.tsx`): header (title/subtitle, Last Synced timestamp
from the existing `useRefresh().lastUpdated`, an Export button reusing the
existing Active Cases CSV export - `exportActiveCasesCsv()`, the same
established export architecture, not a new one) -> 4 summary KPI cards
(Total Children/Fully Completed/In Progress/Not Started, all computed
client-side from the fetched cohort, never hardcoded) -> search (by UID) +
Test/Assessment filter + Completion Status filter + Reset -> a child x
instrument matrix table (UID, Overall Progress bar, one ✓/⏱/✕ status-dot
column per instrument reusing `Registry.tsx`'s exported `INSTRUMENT_COLUMNS`
so the two pages can never disagree on instrument set/order/labels, an
"AVI Files" column, an Actions/View column) -> a status legend -> a
click-to-open "Child Journey" panel (child info + a per-instrument
Status/Date Initiated/Date of Test/AVI-File-Details/Remarks table).

**Site/Centre filter was intentionally omitted** - this project's live
REDCap metadata has no Site/Centre field anywhere (only `village`, a
different, already-filterable concept used elsewhere in the app) - per the
task's own "only if the field exists in the available data" instruction,
nothing was substituted in as a fake Site/Centre filter.

**Clearly labelled "Pending Integration" placeholders** (never fabricated,
never counted as "Not Started") for every genuinely unavailable
integration, since no per-instrument date or file-tracking field/system
exists anywhere in this codebase: per-instrument "Date Initiated"/"Date of
Test", and "AVI / File Details" (both the table's AVI Files column and the
Child Journey panel's file-details column). The Child Journey panel's own
"Remarks" column shows "—" (genuinely no per-instrument remarks field is
mapped anywhere in this app) rather than a placeholder label, since it is
not an integration gap, just no data to show.

Verified via a headless-browser pass against a local backend (port 8001)
+ live frontend dev server, both themes, at 1440px: zero console errors;
live data confirmed (213 registered at time of check, KPI cards/status
dots/progress bars all reading real live completion data); the Child
Journey drill-down panel renders correctly with real child info and the
per-instrument status table, "Pending Integration" badges correctly shown
for date/file columns; dark theme confirmed legible (no low-contrast
regression). `tsc -b` clean, `npm run build` succeeds.

**Not yet implemented (explicitly out of scope for Phase 1, per the task's
own "start building immediately even if some info isn't accessible yet"
instruction)**: AVI/video-interview file storage integration, per-
instrument test-initiation/completion dates (REDCap has no such field on
any instrument - only one child-level `visit_date`, already shown in the
Child Journey panel), and any Site/Centre concept. Revisit this section
once a real data source for any of these exists - do not guess at one.

**Child Journey UX refinement (2026-11-25, same day):** the Child Journey
panel previously repeated the exact same 10-instrument status matrix
already visible in the Master Tracker table above it - redundant. Redesigned
into a genuine per-child profile; the Master Tracker matrix itself (table,
summary cards, search/filters) is unchanged except that its table container
is now independently scrollable (`max-height`, sticky header), showing
~5 rows at a time regardless of cohort size.

- **New backend endpoint**, `GET /api/v1/dashboard/child/{child_id}/profile`
  (`ChildProfileResponse` schema, `LiveDashboardService.get_child_profile()`,
  `module_analytics.build_child_profile()`) - reuses the existing, already-
  validated Anthropometry (`build_anthropometry_analysis`'s IAP 2015
  screening) and Child Health History (`CHH_NAMED_CONDITIONS`/
  `CHH_GENERAL_FLAGS`) calculations for exactly one child, rather than a
  second/duplicated screening or condition-detection implementation - same
  "do not duplicate screening logic" precedent as the Anthropometry module
  itself. Returns 404 for an unknown child_id (same convention as the
  existing `/ssrs/child/{id}` endpoint). `AnthropometryChildRow` gained an
  additive `measurement_date` field (that child's own `assessment_date`,
  already parsed elsewhere in `build_anthropometry_analysis` but not
  previously exposed per-row) - every other `AnthropometryChildRow`
  consumer (the main `/anthropometry` page's child-review table) is
  unaffected. Tests: `test_build_child_profile_returns_none_for_unknown_child`,
  `test_build_child_profile_merges_health_history_and_anthropometry`,
  `test_build_child_profile_health_history_not_started_is_none_not_false`
  in `test_module_analytics.py` + an endpoint test in
  `test_dashboard_endpoints.py`. Backend: **229/229 tests pass** (up from
  225).
- **`MasterTracker.tsx`'s Child Journey panel rebuilt** around a compact
  profile instead of a second tracking table: (1) a single-row compact
  profile strip (UID, Village/Centre, Age, Sex, Visit Date, Current
  Status); (2) **Growth & Anthropometry** - height/weight/BMI/measurement
  date plus a 3-row screening-result table (Height-for-Age/Weight-for-Age/
  BMI), each tagged exactly one of **"Screening flag detected"** / **"No
  supported flag"** / **"Not assessable"** (never a diagnosis, never a
  guessed classification) - or an explicit "Data unavailable" state if the
  child has no anthropometry engagement at all; (3) **Illness / Health
  History** - a one-line summary (no conditions recorded / one or more
  recorded / not yet assessed - these three states are never conflated)
  with the full named-condition/general-flag table tucked behind a
  `DetailDisclosure`; (4) **Study Journey / Timeline** - Registration/
  Enrolment (`visit_date`), Anthropometry Assessment (`measurement_date`),
  Latest Recorded Study Activity (the later of the two, computed
  client-side, never a fabricated date), and AVI/Video Interview Files +
  Associated Documents/Files, both genuinely unavailable today and shown as
  **"Pending Integration"**; (5) the original 10-row instrument status
  matrix is kept, but only inside a collapsed-by-default `DetailDisclosure`
  titled **"Assessment Status Details (per-instrument status)"** - test
  name + status only (the generic Date Initiated/Date of Test/AVI/Remarks
  placeholder columns from the Phase 1 version were dropped here, since
  they added no new information per-child beyond what Growth &
  Anthropometry/Timeline above already show more specifically). The panel
  lazily fetches `getChildProfile(childId)` on open (own loading/error
  state, reset whenever a different child is selected) - the Master
  Tracker's own already-fetched registry data is reused for everything
  else (instrument status, visit date, demographics), so nothing is
  fetched twice.
- **Master Tracker table**: `.mt-table-wrap` gained `max-height: 290px` +
  `overflow-y: auto` + a sticky `thead` (same `.ats-pstatus-table-wrap`
  convention already used elsewhere in this app) - the table now always
  shows ~5 data rows with the rest reachable by scrolling, independent of
  the page's own scroll; a small "N of M children shown" line was added
  above it so the active search/filter result count is visible without
  needing to scroll the (now-fixed-height) table itself.
Frontend `tsc -b`/`npm run build` succeed. Live-verified via a headless-
browser pass against a local backend (port 8001) + live frontend dev
server, both themes, at 1440px: zero console errors; a known flagged
child (06IND047B, height 114.3cm/weight 17.8kg at age 9/10) correctly
showed "Short stature"/"Low weight-for-age" screening flags and "Normal"
BMI, matching the IAP 2015 reference table exactly (same spot-check
figures already documented in the ANTHROPOMETRY ASSESSMENT MODULE section
above); a not-started child correctly showed "Data unavailable"/"Not yet
assessed"/"Not Available" throughout its profile and timeline, never a
fabricated value; the Master Tracker table scrolled independently showing
exactly 5 rows at a time with a sticky header.

**Child Status added (2026-12-16) - a new Registration Form field,
`baby_status` (same field name already existed for a binary Live/Dead
export-only status, now expanded on the REDCap side to 4 real values: 1=
Live, 2=Dead, 3=Refusal, 4=Migration):**

- **Backend**: `app/ingestion/normalize.py::classify_child_status(value)`
  (new) maps `baby_status`'s raw stored REDCap code - **never** the
  resolved bilingual label text - directly to `"Live"`/`"Dead"`/
  `"Refusal"`/`"Migration"`, or `"Unknown"` for a blank/unrecognised code
  (never silently assumed to be Live). `baby_status` was already in
  `LIVE_FIELDS` (no fetch change needed). `RegistryChild` gained two
  additive fields: `child_status_category: str` (one of the 5 values
  above, always set) and `assessment_eligible: bool` (`True` only when
  `child_status_category == "Live"`) - both computed in
  `live_dashboard_service.py::_normalize_child()`. The pre-existing
  `child_status` field (the resolved label text, e.g. "Live / जीवित" minus
  its Hindi segment) is unchanged and still used as-is by Registry.tsx/
  DataQuality.tsx - this is purely additive, not a replacement. The
  Excel/CSV export's own `_is_active()` active-case definition (not "Dead")
  is unchanged and out of scope for this change.
- **Master Tracker** (`frontend/src/routes/MasterTracker.tsx`): a new
  "Child Status" table column (a tone-coded badge: Live=good/green,
  Dead=critical/red, Refusal/Migration=warning/amber, Unknown=neutral) sits
  right after UID/Child ID; a new Child Status filter dropdown (All
  Statuses/Live/Dead/Refusal/Migration/Unknown) sits alongside the existing
  Test and assessment-Status filters, composes with search and both other
  filters, and is cleared by Reset. A new `.stat-strip` row (reusing the
  same shared component Overview/Health History already use for compact
  counts) shows dynamically-computed Live/Dead/Refusal/Migration/Unknown
  counts across the whole cohort - never hardcoded, computed client-side
  from the already-fetched registry data via a `useMemo`. The Child Journey
  panel's profile strip now shows this same badge (relabelled "Child
  Status", was "Current Status" showing the raw resolved text).
- **Assessment completion KPIs scoped to eligible (Live) children only**:
  "Fully Completed"/"In Progress"/"Not Started" are now computed only over
  children with `assessment_eligible === true` (Dead/Refusal/Migration
  excluded from this denominator; Unknown is never folded into Live or
  counted toward it) - their sublabels now read "X% of N eligible (Live)"
  instead of "% of total", plus a one-line note under the KPI row making
  this explicit. "Total Children" is unchanged and still shows the whole
  registered cohort (all statuses) - a separate, clearly distinct figure
  from the eligible-Live denominator. All children, whatever their status,
  remain fully visible/searchable/clickable in the table when "All
  Statuses" is selected - no record is hidden or deleted; this is a KPI
  denominator change only, not a visibility change. Existing instrument
  completion rules (`instrument_status`/`instrument_status_detail`) are
  completely unchanged - a non-Live child's own per-instrument statuses are
  never altered or marked complete because of their Child Status.
Tests: `test_classify_child_status_maps_all_four_stored_codes`,
`test_classify_child_status_unknown_for_missing_or_unexpected_values` (new,
`test_normalize.py`); `test_registry_child_status_category_mapped_from_stored_redcap_code`
(new, `test_live_dashboard_service.py` - covers all 4 real codes + a blank
"Unknown" case) + an assertion added to the existing registry-resolution
test. Backend: **232/232 tests pass** (up from 229). Frontend `tsc -b`/
`npm run build` succeed. Live-verified against a local backend hitting
live REDCap (214 registered): 209 Live / 4 Refusal / 1 Migration / 0 Dead /
0 Unknown; all 5 validation Child IDs from the task spec matched their
expected status exactly (09IND022G/09IND216G/09IND254B/09IND362B =
Refusal, 09IND264B = Migration); the Child Journey profile endpoint still
returns correctly for a non-Live (Refusal) child, confirming this change
does not break the existing Child Journey/profile functionality.

**Test / Assessment filter replaced with an Excel-style multi-select
(2026-12-16, `MasterTracker.tsx`/`app.css` only - frontend presentation
change, no backend/API/REDCap/completion-logic change):** the old
single-select "All Tests" dropdown was replaced with a checkbox dropdown
(`TestMultiSelectDropdown`) - all 10 instruments listed, Select All/Clear/
Apply actions (selections are staged locally and only committed on Apply,
or discarded on outside-click), multiple tests selectable at once. The
trigger button shows "All Tests" when every instrument is selected, "No
Tests Selected" when none is, otherwise "N Selected". Default selection is
every instrument (same default as the old "All Tests" option).
- **Column visibility**: the main tracker table now renders only the
  selected instruments' columns (`visibleInstrumentColumns`, a `useMemo`
  filter over the existing `INSTRUMENT_COLUMNS`) - UID/Child ID, Child
  Status, Overall Progress, AVI Files and Actions always remain, even when
  zero instruments are selected (confirmed live: 5 columns remain in that
  case). The Child Journey panel's own collapsed "Assessment Status
  Details" matrix is unaffected - it always shows all 10 instruments for
  that one child, regardless of the tracker's column selection.
- **Status filter composition** (`matchesStatusFilter()`): when every
  instrument is selected (the default) or none is, behaves exactly as
  before (overall status across all instruments - byte-for-byte the same
  calculation, `overallState()`/`childCounts()` untouched). For a genuine
  subset, a child matches the Complete/In Progress/Not Started filter if
  **any** of the selected instruments has that status - the two filters
  compose rather than one replacing the other.
- Search (UID), the assessment Status filter (Complete/In Progress/Not
  Started), Child Status filtering, and Reset are all unchanged in
  behaviour - Reset now also restores the multi-select to "every
  instrument selected" and is disabled under the same "nothing to reset"
  condition as before, extended to include this filter.
- No backend file, API contract, REDCap field mapping, or assessment-
  completion calculation was touched for this change.
Verified: frontend `tsc -b`/`npm run build` succeed (backend untouched,
232/232 still passing, not re-run since no backend file changed).
Live-verified via a headless-browser pass against a local backend + live
dev server, both themes: default state shows 15 header columns (5 fixed +
10 instruments); selecting 2 instruments + Apply shows 7 columns and a "2
Selected" trigger label; Clear + Apply shows 5 columns (instrument columns
hidden, UID/Child Status/Overall Progress/AVI Files/Actions retained) and
"No Tests Selected"; Reset restores "All Tests" and 15 columns; Select All
+ Apply also restores "All Tests"; dropdown renders correctly and legibly
in both light and dark themes with zero console errors.

**Registration Form added as a selectable/displayable column (2026-12-16,
`MasterTracker.tsx`/`app.css` only - frontend presentation change, no
backend file touched):** before implementing, the live REDCap instrument
configuration (`REGISTRY_INSTRUMENT_ENTRIES` in
`backend/app/ingestion/live_field_map.py` = `ALL_INSTRUMENTS` +
`assessment_tool_status` + `anthropometry`) was inspected to confirm every
relevant active study form is represented - it already lists exactly the
11 confirmed-live forms CLAUDE.md's "CURRENT REDCAP INSTRUMENTS" section
documents (Registration, SES, DSEQ, Child Illness History, PAQ-C, Dietary
Intake, SSRS Parent/Child/Teacher, Assessment Tool Status, Anthropometry
Assessment Form). `Registry.tsx`'s exported `INSTRUMENT_COLUMNS` (reused by
the multi-select above) covered the other 10 but not Registration Form -
it was the only gap found.
- **New `TRACKER_INSTRUMENT_COLUMNS`** (`MasterTracker.tsx`) =
  `[{key:"registration", short:"Reg", label:"Registration Form"}, ...INSTRUMENT_COLUMNS]`
  - a Master-Tracker-only extension, not an edit to the shared
  `INSTRUMENT_COLUMNS` itself (which also drives Registry.tsx's own table/
  Quick Query instrument pickers - left completely untouched, so this
  change cannot ripple into Registry). The multi-select dropdown's option
  list and the table's `visibleInstrumentColumns` both now read from this
  extended list; `ALL_TEST_KEYS` (11 keys) and the dropdown's "All
  Forms"/"N Selected"/"No Forms Selected" label logic are unaffected
  otherwise. Registration Form's own status column reuses the exact same
  `instrument_status_detail["registration"]` map (already populated
  server-side by the existing `REGISTRY_INSTRUMENT_ENTRIES`-driven
  calculation in `live_dashboard_service.py` - no backend change was
  needed) via the existing `cellStatus()` helper - no new completion
  logic.
- **Assessment-completion calculations deliberately NOT changed**:
  `TOTAL_INSTRUMENTS`, `childCounts()`, `overallState()` still iterate the
  original (un-extended) `INSTRUMENT_COLUMNS` (10 instruments) - Overall
  Progress and the Fully Completed/In Progress/Not Started KPIs are
  byte-for-byte unchanged, since Registration is a prerequisite step, not
  one of the 10 assessment instruments those metrics count. The Child
  Journey panel's own collapsed "Assessment Status Details" matrix is
  likewise unchanged (still the original 10, no Registration row) - out of
  scope for this task.
- **Rename**: the dropdown's trigger-button text changed from "All
  Tests"/"No Tests Selected" to **"All Forms"/"No Forms Selected"**
  (`"N Selected"` unchanged) - text only, no behavior change.
- No form in `REGISTRY_INSTRUMENT_ENTRIES` was found unmappable to tracker
  status - all 11 already have a live completion field and resolve
  correctly via `instrument_status_detail`.
Verified: `tsc -b` clean, `npm run build` succeeds. Live-verified via a
headless-browser pass against a local backend + live frontend dev server,
both themes: the dropdown now lists all 11 forms (Registration Form first,
then the original 10); selecting Registration Form alone shows exactly 6
columns (UID/Child Status/Overall Progress/Reg/AVI Files/Actions) with its
status dots reading real live `registration_form_complete` data; "All
Forms"/"No Forms Selected" render correctly; Reset restores "All Forms"
and all columns; zero console errors in dark mode (one incidental,
non-reproducing 404 in a separate light-mode run, consistent with the
same transient artifact already documented in the pass above - not traced
to this change).

**All three top-level filters converted to the same Excel-style
multi-select pattern (2026-12-16, same day, `MasterTracker.tsx`/`app.css`
only - frontend presentation/filtering change, no backend/API/REDCap
change):** the Assessment Status dropdown (previously a plain `<select>`
with a single Complete/In Progress/Not Started/All choice) and the Child
Status dropdown (previously a plain `<select>` with a single Live/Dead/
Refusal/Migration/Unknown/All Statuses choice) were both replaced with the
same checkbox-based `MultiSelectDropdown` the Forms filter already used -
all three filters are now visually and behaviourally identical (Select
All/Clear/Apply, a trigger button reading "All ...", "N Selected", or "No
... Selected").
- **`TestMultiSelectDropdown` generalized into `MultiSelectDropdown`** -
  takes `options`/`selected`/`onApply`/`allLabel`/`noneLabel`/`ariaLabel`
  props instead of being hardcoded to the Forms list; the Forms dropdown
  now passes `FORM_OPTIONS` (= `TRACKER_INSTRUMENT_COLUMNS` mapped to
  `{key,label}`) explicitly, with no behavior change from before this
  pass. The same component is reused for Assessment Status
  (`STATUS_OPTIONS` = Complete/In Progress/Not Started, `allLabel="All
  Statuses"`) and Child Status (`CHILD_STATUS_DROPDOWN_OPTIONS` =
  Live/Dead/Refusal/Migration/Unknown, `allLabel="All Statuses"` too -
  the two dropdowns intentionally share this label text since each is a
  clearly separate, independently-labelled control in the filter row).
- **State**: `statusFilter`/`childStatusFilter` (single-value, with an
  `"all"` sentinel) were replaced by `selectedStatuses: TrackerStatus[]`/
  `selectedChildStatuses: ChildStatusCategory[]` (arrays), both defaulting
  to every option selected (`ALL_STATUS_KEYS`/`CHILD_STATUS_OPTIONS`) -
  preserving the original unfiltered initial view exactly as before.
- **Filtering logic preserved, generalized to OR-across-selection**: the
  old `matchesStatusFilter()` (single status vs. the Forms selection) is
  now `matchesSingleStatus()` (identical logic, same "all-or-none selected
  forms -> overall status; a genuine forms-subset -> any selected form
  matches" rule, unchanged) plus a new `matchesAnyStatus()` wrapper - every
  status selected (the default) means no filtering at all (matches the old
  single-select's "All" option byte-for-byte); none selected means no
  child can match (standard Excel-filter semantics, consistent with
  Forms' own "Clear -> hide all instrument columns" precedent); a genuine
  subset is an OR across the selected statuses, each evaluated via the
  unchanged `matchesSingleStatus()`. Child Status filtering is a direct
  `selectedChildStatuses.includes(child.child_status_category)` check
  (an array-membership generalization of the old single-value `===`
  check) - the underlying `classify_child_status()`/
  `child_status_category` mapping on the backend is completely untouched.
- **Reset** now restores all three to full selection
  (`ALL_TEST_KEYS`/`ALL_STATUS_KEYS`/`CHILD_STATUS_OPTIONS`) plus clearing
  search - its `disabled` condition was extended to check all three
  selections are full-length, not just the Forms one.
No backend file, API contract, REDCap field mapping, or assessment-
completion calculation was touched - confirmed via `git diff --stat` (only
`MasterTracker.tsx` changed for this pass; `app.css`'s existing
`.mt-test-multiselect*` rules needed no changes, since the same CSS
classes are now shared by all three dropdowns instead of just one).
Verified: `tsc -b` clean, `npm run build` succeeds. Live-verified via a
headless-browser pass against a local backend + live frontend dev server
(214 registered at time of check): default state shows "All Forms"/"All
Statuses"/"All Statuses" and 214/214 children; Assessment Status ->
Complete only shows 164/214; combining that with Child Status -> Live only
still shows 164/214 (consistent, since all 164 Complete children are also
Live); adding a UID search ("06IND") on top narrows further to 84/214,
confirming all three filters and search compose correctly; Child Status ->
Dead+Refusal+Migration+Unknown (Live unchecked) shows exactly 5/214 with
badges reading only "Refusal"/"Migration" (matching the live 4
Refusal/1 Migration/0 Dead/0 Unknown counts already documented in the
Child Status feature above); clearing Child Status entirely shows 0/214
with the existing "No children match the current search/filters." empty
state (no crash, no fabricated rows); Reset restores all three dropdowns
and 214/214; Assessment Status -> Not Started alone combined with Forms ->
SES alone still composes correctly (5/214, 6 header columns); a second
Reset confirms a clean return to the default state. Zero console errors
across every step except one isolated, non-reproducing 404 already
documented as a pre-existing transient artifact in the pass above, not
caused by this change.

---

## SSRS DASHBOARD MODULE - IMPLEMENTED 2026-11-03

A new top-nav tab, **"SSRS"**, between "Anthropometry Assessment" and "Study
Questionnaires" (`frontend/src/components/Layout.tsx`'s `HEADER_TABS`),
route `/ssrs` (`frontend/src/routes/Ssrs.tsx`, `App.tsx`). Built from the
SSRS Parent/Child/Teacher REDCap instruments (already partially mapped for
Neurodevelopment's cohort-level averages - this module is additive, does
not change `build_neurodevelopment_analysis()`/`/dashboard/neurodevelopment`).

**New live fields fetched** (`SSRS_DASHBOARD_FIELDS` in `live_field_map.py`,
added to `LIVE_FIELDS`, 542 total fields, confirmed live - no duplicates,
REDCap accepted the full list): `parent_child_id`/`parent_date`,
`teacher_child_id`/`teacher_date`, `t43_rating`..`t51_rating` (9 Teacher
academic-competence rating fields), and every `p*_comment`/`c*_comment`/
`t*_comment` field (fetched only to compute an item's "has a comment"
count - the free-text content itself is never rendered anywhere, per
explicit instruction not to show comments or child names).

**Field-count discrepancies vs. the task's own stated "data facts" -
verified against live REDCap metadata, not assumed**: Parent's `_imp`
(importance) fields exist only for **p1-p40**, not the full p1-p52 (all 52
items have `_freq`/`_comment`; only 40 have a paired `_imp`). Teacher's
`_imp` fields exist only for **t1-t30**, not t1-t42 (same pattern - all 42
items have `_freq`/`_comment`, only 30 have `_imp`). These match the
*existing* codebase's pre-existing `SSRS_PARENT_IMP_FIELDS`/
`SSRS_TEACHER_IMP_FIELDS` constants exactly (already correct from an
earlier session) - live metadata was trusted over the pasted spec, per
CLAUDE.md's "never assume a variable exists without checking metadata"
rule; nothing was "fixed." Teacher's 9 academic-competence rating fields
are `t43_rating`..`t51_rating` (not a 4-item set). The Child form has no
child-ID or date field of its own (links to a registered child only via
the REDCap record key) and has an unrelated extra field,
`combined_questionnaire`, not used by this feature.

**Backend** (`module_analytics.py`, new section after
`build_neurodevelopment_analysis()`): `parse_ssrs_item_label()`/
`build_ssrs_item_label_map()` (strips Hindi + the "(Frequency)" suffix
from REDCap's bilingual field labels, English-only display text);
`coded_item_segments()` (generic, code-ordered, zero-count-inclusive,
percent-of-valid-responses distribution per item - reused for both the
0=Never/1=Sometimes/2=Very Often frequency scale and the
0=Not Important/1=Important/2=Critical importance scale; returns
`importance: None`, never a fabricated distribution, for the 12 Parent
and 12 Teacher items that have no paired `_imp` field);
`_ssrs_item_responses()`; `_ssrs_teacher_competence()` (the 9
`t43-51_rating` items, 1-5 Lowest10%..Highest10% scale, code-ordered);
`_ssrs_age_band()` (**age at the respondent's own form-date `visit_date`
analogue, not today's age** - computed via the existing
`compute_age_years(dob, as_of=...)`, locked in by a dedicated test);
`_ssrs_completion_by_age_band()`; `_ssrs_id_not_found_count()` (flags a
`parent_child_id`/`teacher_child_id` that, after trim + case-normalize,
doesn't match any registered `child_id` - a real live data-entry typo was
found this way: `teacher_child_id='06IND30G'` vs. the real
`child_id='06IND030G'`); `_ssrs_form_date_missing_count()`;
`_ssrs_required_items_blank_count()`; `_ssrs_data_quality()`;
`_ssrs_filter_base()`/`_ssrs_filter_by_date()`; `build_ssrs_analysis()`
(age band / sex / village / respondent / form-date-range filters - the
form-date filter is **respondent-scoped**: selecting Parent and a date
range filters only by `parent_date`, leaving Child/Teacher data on the
full age/sex/village-filtered population, since Child has no date field
and filtering Teacher by Parent's date field would be meaningless).

**No "screening period" concept exists anywhere in this codebase** - the
task's "form date missing or outside the screening period" check was
implemented as "form date missing" only; "outside the screening period"
was not implementable without fabricating a period definition, and was
explicitly left out rather than guessed at.

**Domain Scores and Respondent Agreement - explicitly not implemented**,
per instruction not to invent clinical scoring: `backend/app/services
/ssrs_scoring_key.py` (new) holds `SSRS_DOMAIN_SCORING_KEY: dict = {}` (an
empty, documented placeholder for a future real scoring key).
`SsrsResponse.domain_scores_available = bool(SSRS_DOMAIN_SCORING_KEY)` is
currently `False`; the frontend renders a disabled "Pending scoring key"
tile for this panel instead of any computed domain score. Populate
`SSRS_DOMAIN_SCORING_KEY` with a real, approved domain-to-item mapping to
activate this panel - no other code change should be needed.

New schemas (`dashboard.py`): `SsrsFrequencySegment`, `SsrsItemDistribution`,
`SsrsItemResponse`, `SsrsTeacherCompetenceItem`, `SsrsInstrumentSummary`,
`SsrsAgeBandCompletion`, `SsrsDataQuality`, `SsrsResponse`. New
`LiveDashboardService.get_ssrs()` (fetches metadata alongside the
standard `_load()`), new `GET /api/v1/dashboard/ssrs` endpoint (standard
`?refresh=true` support, filters as query params).

**Frontend** (`Ssrs.tsx`, new `PercentStackedBar.tsx` reusing the
Dietary-Intake-era `.freq-stacked-*`/`.freq-legend*` CSS classes - already
generically named, not food-specific, confirmed before reusing): filter
bar (age band/sex/village/respondent/form-date-range + Reset) -> 4 KPI
cards (Parent/Child/Teacher `completed/STUDY_ORIGINAL_ENROLLMENT`, "All
Three Forms" n) -> Completion by
Age Band grouped-bar chart + Data Quality Checks table (two-column
`chart-grid`) -> Item Responses (respondent tabs, paired frequency/
importance 100%-stacked bars per item with an "n answered" subtitle -
blanks excluded from every distribution, never counted as 0 - sortable by
Very-Often share, an explicit "No importance data for this question" state
for items with no `_imp` field) -> Teacher Academic Competence table (5
rating bands x 9 items) -> Domain Scores pending tile -> a field-reference
`DetailDisclosure`. KPI/chart denominators use `STUDY_ORIGINAL_ENROLLMENT`
(222), consistent with the dashboard-wide 2026-10-30 denominator rule.
New CSS block in `app.css` (`.ssrs-*`), inserted after Dietary Intake's
`.freq-stacked-*` media query.

Tests: 19 new in `test_module_analytics.py` (label parsing, `coded_item_
segments` zero-count/no-paired-importance handling, `_ssrs_age_band` uses
visit date not today, ID-not-found/form-date-missing/required-blank data
quality counts, respondent-scoped date filtering, and a full
`build_ssrs_analysis` integration test) + 1 endpoint shape/filter test in
`test_dashboard_endpoints.py`. Backend: **211/211 tests pass** (up from
192). Frontend `tsc -b`/`npm run build` succeed (no separate `lint` script
exists in this project). Live-verified via a headless-browser pass against
a local backend + live frontend dev server, both themes, at 1440px and
390px mobile: zero console errors, zero horizontal overflow
(`scrollWidth === clientWidth` at 390px), all 6 wireframe panels render
correctly in both themes, the respondent/form-date filter interaction
correctly narrows displayed data (live: Parent 166, Child 163, Teacher 95,
All Three Forms 93, Data Quality "Child ID not found in registration:
26").

**KPI denominator switched to 222 (2026-11-03, same day):** the 3 form-
completion KPI cards (Parent/Child/Teacher) initially showed
`completed/data.parent.total` etc., where `SsrsInstrumentSummary.total`
is the backend's own live `total_registered` (213) - inconsistent with
the dashboard-wide 2026-10-30 rule that every visible denominator reads
`STUDY_ORIGINAL_ENROLLMENT` (222) instead. Fixed by importing
`STUDY_ORIGINAL_ENROLLMENT` into `Ssrs.tsx` and using it directly in place
of `data.{parent,child,teacher}.total` on those 3 cards - the backend
field itself is unchanged (still used internally for the API's own
percent calculations, just not read for this display). Every other number
on the page (per-item `valid_n`, age-band raw counts, Data Quality counts)
is denominated by something other than `total_registered` and was left
untouched, consistent with the established "only swap genuine
`total_registered` denominators" rule. Live-verified: a full-page text
scan after the fix returned zero matches for `212` or `213` anywhere on
the page; KPI cards now read `166/222`, `163/222`, `95/222`. Frontend
`tsc -b`/`npm run build` succeed; backend untouched.

**Raw domain scoring added to the SSRS tab (2026-11-03, same day - a real
scoring implementation, supersedes the "Domain Scores and Respondent
Agreement / Pending scoring key" tile above, which is now removed):** per
an approved scoring specification, the `/ssrs` page now computes and
displays real raw domain totals - not a placeholder. Scope: additive to
the SSRS module only; no other dashboard page, calculation, or REDCap
mapping touched.

**Scoring rule (single source of truth):** `backend/app/services
/ssrs_scoring.py` (new file, replaces the now-deleted `ssrs_scoring_key.py`
placeholder) defines `SsrsScoreDomain` (respondent, key, label, field
tuple, complete field, min, max, direction text) and the six approved
domains:

| Respondent | Domain | Fields | Range | Direction |
|---|---|---|---|---|
| Parent | Social Skills | p1_freq..p40_freq | 0-80 | higher = stronger social skills |
| Parent | Problem Behaviours | p41_freq..p52_freq | 0-24 | higher = more concerns |
| Child | Social Skills | c1_freq..c34_freq | 0-68 | higher = stronger social skills |
| Teacher | Social Skills | t1_freq..t30_freq | 0-60 | higher = stronger social skills |
| Teacher | Problem Behaviours | t31_freq..t42_freq | 0-24 | higher = more concerns |
| Teacher | Academic/Classroom Competence | t43_rating..t51_rating | 9-45 | higher = stronger classroom functioning |

A domain score is the raw sum of the domain's own coded item values
(frequency 0/1/2; academic rating 1-5) - **importance is never scored, and
no item is reverse-scored**. `SSRS_TEACHER_RATING_FIELDS` (already
`t43_rating..t51_rating`, 9 items) was re-confirmed correct during this
pass via a codebase-wide search for a "7-item"/"t43-t49" assumption -
none was found; the field map was already right from the original SSRS
build.

**Missing-item rule**: a domain is scored only when its form is marked
Complete AND every item in the domain is answered - a partial form is
never summed, and a blank item is never treated as a 0 (locked in by a
dedicated test distinguishing an explicit "0" answer from a genuinely
blank one). New `module_analytics.py` functions: `_ssrs_domain_score_for_
child()` (per-child `{status: "scored"|"not_scored"|"no_form", score,
answered, total}`), `_ssrs_score_histogram()` (fixed-range histogram
spanning the domain's own full possible score, not data-driven min/max),
`_ssrs_domain_summary()` (mean/SD, median/IQR, n_scored/n_forms,
histogram), `_ssrs_mean_by_age_sex()` (Social Skills only, per the
approved spec's own chart titles), `_pearson_correlation()`,
`_ssrs_social_skills_pct_map()` + `_ssrs_agreement()` (Social Skills as %
of each respondent's own maximum, for children scored by both
respondents; draws nothing below n=3), `_ssrs_child_score_rows()` (one row
per child, all six domain cells), `_ssrs_domains_not_scored_count()` (new
`SsrsDataQuality.domains_not_scored_count` field - counts `not_scored`
domain instances only, never a form that was never started).
`build_ssrs_analysis()`'s signature dropped `domain_scores_available:
bool` (no longer meaningful - scores are always real now) and gained
`scores`/`mean_by_age_sex`/`agreement`/`child_scores` in its return dict.

**Child item-level drill-down (new, scoped endpoint)**: clicking a child
in the Child-Level Scores table lazily fetches
`GET /api/v1/dashboard/ssrs/child/{child_id}` (new route, new
`LiveDashboardService.get_ssrs_child_detail()`, new `build_ssrs_child_
detail()`/`_ssrs_child_item_detail()` in `module_analytics.py`) - returns
that one child's real, answered-only frequency/importance labels (Parent/
Child) and rating labels (Teacher), reusing the same per-field choice-map
resolution the rest of the app already uses. Returns 404 for an unknown
child. No comment field is ever read by this endpoint; no child name is
ever shown (Child ID is the only identifier, same precedent as every
other participant-level view in this app).

**New schemas** (`dashboard.py`): `SsrsScoreHistogramBin`,
`SsrsDomainScoreSummary`, `SsrsMeanByAgeSexRow`, `SsrsAgreementPoint`,
`SsrsAgreementResult`, `SsrsChildScoreCell`, `SsrsChildScoreRow`,
`SsrsChildItemAnswer`, `SsrsChildRatingAnswer`, `SsrsChildRespondentDetail`,
`SsrsChildDetailResponse`; `SsrsResponse` gained `scores`/
`mean_by_age_sex`/`agreement`/`child_scores` and lost
`domain_scores_available`; `SsrsDataQuality` gained
`domains_not_scored_count`.

**Frontend** (`Ssrs.tsx` restructured, matching the updated wireframe):
a new "Scores: Raw Domain Totals" panel was added directly below the 4
KPI cards - its own Parent/Child/Teacher respondent switch, 2-3 domain
cards (mean (SD), median (IQR), a `ProportionBar` possible-range
indicator, n scored/n forms, direction text), one histogram per domain
(reuses the existing `CategoryBarChart`), a "Mean Social Skills Score by
Age Group and Sex" `GroupedBarChart`, and a "Respondent Agreement: Social
Skills, % of Maximum" panel with a Parent-vs-Teacher/Parent-vs-Child/
Teacher-vs-Child "Compare" selector and a new `CorrelationScatter` chart
component (`frontend/src/components/charts/CorrelationScatter.tsx`,
modelled on the existing `ScreenActivityScatter`) - shows an explicit "need
at least 3 children" message instead of ever drawing a chart below n=3.
The former "Item Responses" panel was moved below Completion-by-Age-Band/
Data-Quality and wrapped in a collapsed-by-default `DetailDisclosure`
titled "Item detail" - its own content/logic is unchanged. The "Domain
Scores and Respondent Agreement" pending tile was deleted outright and
replaced by a new, real "How Each Score Is Calculated" table (Respondent/
Domain/Items/Range/Direction - Range/Direction read live from the API,
Items text is a small local reference map since the API doesn't expose raw
field-name ranges) plus a new "Child-Level Scores" sortable table (click
any column header to sort; a scored cell shows its number, otherwise "Not
scored: x of N answered" or "No form yet" in muted italic) with a Search
Child ID box and click-to-expand per-row item-level answers (lazy-fetched,
cached per child, reset whenever filters/refresh change). `.ssrs-pending-
tile*` CSS was deleted; new `.ssrs-domain-*`/`.ssrs-compare-row`/`.ssrs-
child-*` CSS added to `app.css`.

**Live bug found and fixed during verification**: `_ssrs_mean_by_age_sex()`
and `_ssrs_child_score_rows()` bucketed/displayed sex using the raw
`resolve_value("baby_gender", ...)` result - this live REDCap project's own
`baby_gender` choice labels are lowercase (`"male"`/`"female"`, confirmed
via a live API response), not `"Male"`/`"Female"`, so the Teacher Mean-
Social-Skills-by-Age-and-Sex chart silently rendered as "no data" despite
95 real scored Teacher forms (the dict bucket key `"Male"` never matched
the actual `"male"` key). Fixed by adding `.title()` to both call sites -
matching the existing precedent already used elsewhere in this file at
`build_screen_time_analysis()`'s own `sex_label` normalization. Re-verified
live after the fix: the chart now renders real bars (e.g. 9 years Male
mean 43.2/n=41, Female mean 48.32/n=38); the Child-Level Scores table's Sex
column now reads "Male"/"Female" consistently.

Tests: 13 new in `test_module_analytics.py` (domain field/range boundaries
including the explicit p40/p41, t30/t31, t42/t43 boundaries; a complete
fully-answered form scores correctly; one skipped item is not_scored; an
explicit "0" answer scores as 0 while a fully-blank domain is no_form,
never conflated; teacher academic 9-45 range; domain summary n_scored/
n_forms/histogram; agreement's n>=3 gate; child score rows' not_scored/
no_form states; domains_not_scored_count; child-detail 404 and real
answered-only item content) + 2 new/updated in `test_dashboard_endpoints.py`
(`/ssrs` shape assertions for `scores`/`agreement`/`child_scores`/
`domains_not_scored_count`; a new `/ssrs/child/{id}` 200+404 test). Backend:
**224/224 tests pass** (up from 211). Frontend `tsc -b`/`npm run build`
succeed. Live-verified against a local backend hitting live REDCap (213
registered, 167/169/95 Parent/Child/Teacher complete at time of check):
Parent Social Skills mean 55.7 (SD 10.2), median 56 (IQR 49-63), 167
scored/167 forms; Teacher Academic Competence mean 28.8 (SD 10.8), range
9-45 confirmed; agreement n=162 (Parent vs Child)/95 (Parent vs
Teacher)/94 (Teacher vs Child), each with a real correlation; Child-Level
Scores table correctly showed real numbers, "Not scored: x of N answered",
and "No form yet" across different real children; clicking a child row
fetched and displayed its real per-item frequency/importance labels (e.g.
"Starts conversations... = Sometimes / Critical") and Teacher ratings (e.g.
"Overall academic performance... = Highest 10%"); `domains_not_scored_
count` showed 3 live. Verified in both light and dark theme at 1440px and
390px mobile - zero console errors, zero horizontal page overflow at
either width. Not independently verified: the `/ssrs/child/{id}` 404 path
was tested against a nonexistent ID string only (no way to confirm REDCap
itself never allocates that ID, though this is already consistent with
every other "unknown record" path elsewhere in this app).

---

## EXISTING VERIFICATION HISTORY

The application has previously been verified with:

- live REDCap connection
- FastAPI endpoints
- React frontend
- browser rendering
- backend tests
- frontend build

Backend test count: **232/232 passing** (see the dated sections above for what each batch of new tests covers - most recently the 2026-12-16 Master Tracker Child Status feature). Frontend `npm run build` succeeds (no `lint` script exists in this project - `npm run build` already runs `tsc -b` + `vite build`).

Do not assume this remains true after changes - run the tests.

---

## WHEN STARTING A NEW CLAUDE CODE SESSION

DO NOT immediately rewrite or redesign the project.

First read this CLAUDE.md.

Then inspect only the files relevant to the user's current instruction.

Do NOT perform a full repository reconstruction unless explicitly requested.

Do NOT modify files merely because you discover something that could be improved.

For every new task:

1. Understand the request.
2. Inspect the relevant existing implementation.
3. Make the smallest appropriate change.
4. Preserve existing working functionality.
5. Run relevant tests/build.
6. Report exactly what changed.

---

## CURRENT WORKING PRINCIPLE

The user prefers:

- concise implementation prompts
- incremental changes
- no unnecessary architecture changes
- no hardcoded data
- live REDCap data
- visual inspection after UI changes
- short reports after implementation

Do not over-engineer.

Do not rebuild working components unnecessarily.

When uncertain about a business definition, STOP and ask rather than guessing.

## CLAUDE.md MAINTENANCE RULE

CLAUDE.md is the living source of project context for future Claude Code sessions.

After ANY meaningful code or functionality change, update CLAUDE.md so it remains synchronized with the actual project.

This applies to both:

### MINOR CHANGES
Examples:
- UI component changes
- styling changes
- new filters
- renamed routes/components
- small API changes
- bug fixes
- dependency changes
- new tests
- changed cache behavior

### MAJOR CHANGES
Examples:
- new dashboard modules
- new REDCap instruments/mappings
- architecture changes
- new API endpoints
- new export functionality
- new authentication/security behavior
- changes to data aggregation logic
- major frontend restructuring

### AFTER EVERY CHANGE

1. Implement the requested change.
2. Run the relevant tests/build/verification.
3. Inspect the actual resulting code.
4. Update CLAUDE.md ONLY with information that has actually changed.
5. Keep existing accurate project context.
6. Remove obsolete information.
7. Never record temporary/debug information.
8. Never record secrets, API tokens, passwords, or `.env` values.

### IMPORTANT

Do not rewrite CLAUDE.md from scratch after every change.

Make a targeted update so the file remains concise and accurate.

Before starting a new task, read CLAUDE.md.

After completing a task, ask:

"Did this change alter the project's architecture, data flow, available functionality, UI structure, mappings, dependencies, testing status, or important implementation rules?"

If YES:
→ update the relevant CLAUDE.md section.

If NO:
→ do not unnecessarily modify CLAUDE.md.

CLAUDE.md must always describe the CURRENT state of the project, not historical states.

When a previous implementation is removed or replaced, update CLAUDE.md accordingly so future sessions do not attempt to restore obsolete behavior.

---

## SOURCE-OF-TRUTH RULE

Never trust an old statement in CLAUDE.md over the actual code.

If CLAUDE.md conflicts with the current implementation:

1. Inspect the actual code.
2. Treat the current working code as authoritative.
3. Correct CLAUDE.md.
4. Continue from the corrected state.

CLAUDE.md is project memory, not a substitute for inspecting relevant code.
