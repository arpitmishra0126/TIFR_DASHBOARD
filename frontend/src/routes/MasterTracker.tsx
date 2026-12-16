import { useEffect, useMemo, useRef, useState } from "react";

import { exportActiveCasesCsv, getChildProfile, getRegistry } from "../api/dashboard";
import DataLoadError from "../components/DataLoadError";
import DetailDisclosure from "../components/DetailDisclosure";
import FullScreenLoader from "../components/FullScreenLoader";
import { IconClose, IconUsers } from "../components/icons";
import KpiCard from "../components/KpiCard";
import PageHeader from "../components/PageHeader";
import ProportionBar from "../components/ProportionBar";
import { useRefresh } from "../context/RefreshContext";
import type { ChildProfileResponse, RegistryChild } from "../types/liveDashboard";
import { INSTRUMENT_COLUMNS } from "./Registry";

/** Master Tracker - Phase 1 (2026-11-25), UX refined (2026-11-25)
 *
 * A centralized, child-wise (UID-wise) study tracker: one row per registered
 * child, one column per study instrument, built entirely from data already
 * produced by the existing `/dashboard/registry` endpoint (the same
 * `RegistryChild` shape Registry.tsx and DataQuality.tsx already consume) -
 * no mock data, no fabricated counts.
 *
 * Per-instrument completion status uses the real REDCap "Complete?" field
 * code (0=Incomplete/"not_started", 1=Unverified/"in_progress",
 * 2=Complete/"complete" - RegistryChild.instrument_status_detail) - a
 * genuine tri-state already present in the raw REDCap data, not an invented
 * "in progress" heuristic.
 *
 * The Child Journey panel (opened via "View") is deliberately NOT a second
 * copy of this matrix - it is a compact per-child profile (Growth &
 * Anthropometry, Health History, a Study Journey timeline, file status)
 * built from two existing, already-validated calculation engines
 * (build_anthropometry_analysis's IAP 2015 screening, Child Health History's
 * named-condition/general-flag fields) via the new, narrowly-scoped
 * `/dashboard/child/{id}/profile` endpoint - no duplicated screening logic,
 * no second completion definition. The full instrument status matrix is
 * still available there, but only inside a collapsed "Assessment Status
 * Details" disclosure, so it never dominates the profile view.
 *
 * Explicitly NOT available anywhere in this codebase yet, so shown as a
 * clearly labelled "Pending Integration" placeholder rather than guessed:
 * per-instrument initiation/test dates, AVI/audio-video-interview files
 * (count, name, location, upload date), associated documents, and a
 * Site/Centre field (this project has no such field - only `village`, a
 * different concept, which is therefore not substituted in as a fake
 * Site/Centre). "Pending Integration" means the integration itself does not
 * exist yet - it is never shown as, or counted toward, "Not Started".
 */

// Registration Form - the tracker's own additional selectable/displayable
// column (2026-12-16). Deliberately NOT folded into INSTRUMENT_COLUMNS
// itself (which also drives Registry.tsx's table/Quick Query pickers and
// this file's own assessment-completion calculation below) - registration
// is a prerequisite step, not one of the 10 assessment instruments the
// Overall Progress / Fully Completed-In Progress-Not Started KPIs count,
// so adding it here must not change TOTAL_INSTRUMENTS or any completion
// calculation. Its own status reads the exact same `instrument_status_detail`
// map (REGISTRY_INSTRUMENT_ENTRIES on the backend already includes
// "registration", keyed off registration_form_complete) via the existing
// cellStatus() helper below - no new completion logic.
//
// Verified against the live REDCap instrument configuration
// (REGISTRY_INSTRUMENT_ENTRIES = ALL_INSTRUMENTS + assessment_tool_status +
// anthropometry, backend/app/ingestion/live_field_map.py) before adding
// this: that tuple already lists exactly the 11 confirmed-live study forms
// (Registration, SES, DSEQ, Child Illness History, PAQ-C, Dietary Intake,
// SSRS Parent/Child/Teacher, Assessment Tool Status, Anthropometry
// Assessment Form) - the same 11 CLAUDE.md's "CURRENT REDCAP INSTRUMENTS"
// section documents. INSTRUMENT_COLUMNS already covered the other 10;
// Registration Form was the only one missing from this dropdown/table.
const REGISTRATION_COLUMN = { key: "registration", short: "Reg", label: "Registration Form" };
const TRACKER_INSTRUMENT_COLUMNS = [REGISTRATION_COLUMN, ...INSTRUMENT_COLUMNS];

const TOTAL_INSTRUMENTS = INSTRUMENT_COLUMNS.length;

type TrackerStatus = "complete" | "in_progress" | "not_started";

function childCounts(child: RegistryChild): { complete: number; inProgress: number } {
  let complete = 0;
  let inProgress = 0;
  for (const col of INSTRUMENT_COLUMNS) {
    const status = child.instrument_status_detail?.[col.key];
    if (status === "complete") complete += 1;
    else if (status === "in_progress") inProgress += 1;
  }
  return { complete, inProgress };
}

function overallState(child: RegistryChild): TrackerStatus {
  const { complete, inProgress } = childCounts(child);
  if (complete >= TOTAL_INSTRUMENTS) return "complete";
  if (complete === 0 && inProgress === 0) return "not_started";
  return "in_progress";
}

function cellStatus(child: RegistryChild, instrumentKey: string): TrackerStatus {
  return child.instrument_status_detail?.[instrumentKey] ?? "not_started";
}

const STATUS_ICON: Record<TrackerStatus, string> = {
  complete: "✓",
  in_progress: "⏱",
  not_started: "✕",
};

const STATUS_LABEL: Record<TrackerStatus, string> = {
  complete: "Done / Completed",
  in_progress: "In Progress / Partial",
  not_started: "Not Done",
};

function StatusCell({ status }: { status: TrackerStatus }) {
  return (
    <span className={`mt-status-dot mt-status-${status}`} title={STATUS_LABEL[status]} aria-label={STATUS_LABEL[status]}>
      {STATUS_ICON[status]}
    </span>
  );
}

function PendingIntegrationBadge({ label = "Pending Integration" }: { label?: string }) {
  return (
    <span className="mt-pending-badge" title="This data source is not yet connected - not the same as a child's incomplete assessment.">
      {label}
    </span>
  );
}

const STATUS_OPTIONS: { key: TrackerStatus; label: string }[] = [
  { key: "complete", label: "Complete" },
  { key: "in_progress", label: "In Progress" },
  { key: "not_started", label: "Not Started" },
];

const ALL_STATUS_KEYS: TrackerStatus[] = STATUS_OPTIONS.map((opt) => opt.key);

const ALL_TEST_KEYS = TRACKER_INSTRUMENT_COLUMNS.map((col) => col.key);

const FORM_OPTIONS = TRACKER_INSTRUMENT_COLUMNS.map((col) => ({ key: col.key, label: col.label }));

/** Whether a child matches a single Complete/In Progress/Not Started status,
 * given the current Forms multi-selection. When every form is selected (the
 * default) or none is, this is the overall status across all instruments
 * (the original single-select behaviour). For a genuine subset, a child
 * matches if ANY of the selected forms has that status - the two filters
 * compose, they don't replace one another. */
function matchesSingleStatus(child: RegistryChild, status: TrackerStatus, selectedTests: string[]): boolean {
  if (selectedTests.length === 0 || selectedTests.length === ALL_TEST_KEYS.length) {
    return overallState(child) === status;
  }
  return selectedTests.some((key) => cellStatus(child, key) === status);
}

/** Whether a child matches the Assessment Status multi-select. Every status
 * selected (the default) means no filtering at all (matches the old
 * single-select's "All" option); none selected means no child can match
 * (standard Excel-filter semantics - unchecking everything shows nothing);
 * a genuine subset is an OR across the selected statuses. */
function matchesAnyStatus(child: RegistryChild, selectedStatuses: TrackerStatus[], selectedTests: string[]): boolean {
  if (selectedStatuses.length === ALL_STATUS_KEYS.length) return true;
  if (selectedStatuses.length === 0) return false;
  return selectedStatuses.some((status) => matchesSingleStatus(child, status, selectedTests));
}

/** Shared Excel-style multi-select checkbox dropdown, used for all three
 * Master Tracker top-level filters (Forms, Assessment Status, Child
 * Status). Selections are staged locally (`pending`) and only committed via
 * Apply, or discarded on outside-click/reopen - the committed `selected`
 * value (owned by the parent) is what actually drives
 * filtering/column-visibility. */
function MultiSelectDropdown({
  options,
  selected,
  onApply,
  allLabel,
  noneLabel,
  ariaLabel,
}: {
  options: { key: string; label: string }[];
  selected: string[];
  onApply: (keys: string[]) => void;
  allLabel: string;
  noneLabel: string;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string[]>(selected);
  const containerRef = useRef<HTMLDivElement>(null);
  const allKeys = useMemo(() => options.map((opt) => opt.key), [options]);

  useEffect(() => {
    if (!open) return undefined;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  function openDropdown() {
    setPending(selected);
    setOpen((prev) => !prev);
  }

  function toggleOne(key: string) {
    setPending((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const buttonLabel = selected.length === allKeys.length ? allLabel : selected.length === 0 ? noneLabel : `${selected.length} Selected`;

  return (
    <div className="mt-test-multiselect" ref={containerRef}>
      <button
        type="button"
        className="ats-pstatus-select mt-test-multiselect-trigger"
        onClick={openDropdown}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={ariaLabel}
      >
        {buttonLabel}
        <span className="mt-test-multiselect-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="mt-test-multiselect-panel">
          <div className="mt-test-multiselect-actions">
            <button type="button" className="mt-test-multiselect-link" onClick={() => setPending(allKeys)}>
              Select All
            </button>
            <button type="button" className="mt-test-multiselect-link" onClick={() => setPending([])}>
              Clear
            </button>
          </div>
          <ul className="mt-test-multiselect-list">
            {options.map((opt) => (
              <li key={opt.key}>
                <label>
                  <input type="checkbox" checked={pending.includes(opt.key)} onChange={() => toggleOne(opt.key)} />
                  {opt.label}
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-test-multiselect-footer">
            <button
              type="button"
              className="mt-test-multiselect-apply"
              onClick={() => {
                onApply(pending);
                setOpen(false);
              }}
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Registration Form's `baby_status` field, mapped server-side from its
 * stored REDCap code (classify_child_status - 1=Live/2=Dead/3=Refusal/
 * 4=Migration), never from label text. "Unknown" covers a blank or
 * unrecognised code - it is never assumed to be "Live". */
type ChildStatusCategory = RegistryChild["child_status_category"];

const CHILD_STATUS_OPTIONS: ChildStatusCategory[] = ["Live", "Dead", "Refusal", "Migration", "Unknown"];

const CHILD_STATUS_DROPDOWN_OPTIONS = CHILD_STATUS_OPTIONS.map((value) => ({ key: value, label: value }));

const CHILD_STATUS_TONE: Record<ChildStatusCategory, string> = {
  Live: "good",
  Dead: "critical",
  Refusal: "warning",
  Migration: "warning",
  Unknown: "neutral",
};

function ChildStatusBadge({ status }: { status: ChildStatusCategory }) {
  return <span className={`mt-child-status-badge mt-child-status-${CHILD_STATUS_TONE[status]}`}>{status}</span>;
}

// Screening results this cohort's IAP 2015 classification can produce for
// each measurement - anything outside "Normal" is a flagged result. Kept as
// a small display-only lookup, not a second classification implementation -
// the actual classification itself is computed once, server-side, by the
// existing Anthropometry module (build_anthropometry_analysis).
const FLAGGED_SCREENING_RESULTS = new Set([
  "Short stature",
  "Low weight-for-age",
  "Thinness",
  "Overweight",
  "Obesity",
]);

function screeningTone(result: string): "flag" | "normal" | "na" {
  if (result === "Not available") return "na";
  if (FLAGGED_SCREENING_RESULTS.has(result)) return "flag";
  return "normal";
}

function screeningStatusText(result: string): string {
  const tone = screeningTone(result);
  if (tone === "na") return "Not assessable";
  if (tone === "flag") return "Screening flag detected";
  return "No supported flag";
}

function formatDate(value: string | null | undefined): string {
  return value ?? "Not Available";
}

/** The "best known" study-activity date for this child, from the only two
 * genuinely dated events this app currently has - registration/visit and
 * the anthropometry assessment. Never fabricated, never falls back to a
 * per-instrument date (none exists). */
function latestRecordedActivity(visitDate: string | null, measurementDate: string | null | undefined): string | null {
  const dates = [visitDate, measurementDate].filter((d): d is string => !!d);
  if (dates.length === 0) return null;
  return dates.sort().at(-1) ?? null;
}

function ChildJourneyPanel({ child, onClose }: { child: RegistryChild; onClose: () => void }) {
  const { complete } = childCounts(child);
  const [profile, setProfile] = useState<ChildProfileResponse | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    setProfile(null);
    setProfileError(null);
    getChildProfile(child.redcap_child_id)
      .then(setProfile)
      .catch((err: Error) => setProfileError(err.message));
  }, [child.redcap_child_id]);

  const anthro = profile?.anthropometry ?? null;
  const healthHistory = profile?.health_history ?? null;
  const latestActivity = latestRecordedActivity(child.visit_date, anthro?.measurement_date);

  return (
    <div className="mt-journey-panel table-card">
      <div className="mt-journey-header">
        <h3>Child Journey: {child.redcap_child_id}</h3>
        <div className="mt-journey-header-right">
          <span className="mt-journey-progress-pill">
            Overall Progress: {Math.round((complete / TOTAL_INSTRUMENTS) * 100)}% ({complete}/{TOTAL_INSTRUMENTS})
          </span>
          <button type="button" className="mt-journey-close" onClick={onClose} aria-label="Close child journey">
            <IconClose width={14} height={14} />
          </button>
        </div>
      </div>

      <div className="mt-journey-body mt-journey-body-profile">
        {/* 1. Compact child profile */}
        <dl className="mt-journey-info mt-journey-info-compact">
          <div>
            <dt>UID / Child ID</dt>
            <dd>{child.redcap_child_id}</dd>
          </div>
          <div>
            <dt>Village / Centre</dt>
            <dd>{child.village ?? "Not Available"}</dd>
          </div>
          <div>
            <dt>Age</dt>
            <dd>{child.age_years !== null ? `${child.age_years} years` : "Not Available"}</dd>
          </div>
          <div>
            <dt>Sex</dt>
            <dd>{child.sex ?? "Not Available"}</dd>
          </div>
          <div>
            <dt>Visit Date</dt>
            <dd>{child.visit_date ?? "Not Available"}</dd>
          </div>
          <div>
            <dt>Child Status</dt>
            <dd>
              <ChildStatusBadge status={child.child_status_category} />
            </dd>
          </div>
        </dl>

        {profileError && <DataLoadError message={profileError} onRetry={() => setProfile(null)} />}

        {!profile && !profileError && <p className="mt-journey-loading">Loading profile details…</p>}

        {profile && (
          <>
            {/* 2. Growth & Anthropometry - reuses the Anthropometry module's own
                IAP 2015 screening result for this child, never recomputed here. */}
            <section className="mt-journey-section">
              <h4 className="mt-journey-section-title">Growth &amp; Anthropometry</h4>
              {!anthro ? (
                <p className="mt-journey-unavailable">Data unavailable - this child has no recorded Anthropometry Assessment.</p>
              ) : (
                <>
                  <div className="mt-anthro-stats">
                    <div>
                      <span className="mt-anthro-label">Height</span>
                      <span className="mt-anthro-value">{anthro.height_cm !== null ? `${anthro.height_cm} cm` : "Not Available"}</span>
                    </div>
                    <div>
                      <span className="mt-anthro-label">Weight</span>
                      <span className="mt-anthro-value">{anthro.weight_kg !== null ? `${anthro.weight_kg} kg` : "Not Available"}</span>
                    </div>
                    <div>
                      <span className="mt-anthro-label">BMI</span>
                      <span className="mt-anthro-value">{anthro.bmi !== null ? anthro.bmi.toFixed(1) : "Not Available"}</span>
                    </div>
                    <div>
                      <span className="mt-anthro-label">Measurement Date</span>
                      <span className="mt-anthro-value">{formatDate(anthro.measurement_date)}</span>
                    </div>
                  </div>
                  <table className="data-table mt-screening-table">
                    <thead>
                      <tr>
                        <th>Measure</th>
                        <th>Screening Result</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          ["Height-for-Age", anthro.height_screening],
                          ["Weight-for-Age", anthro.weight_screening],
                          ["BMI", anthro.bmi_screening],
                        ] as const
                      ).map(([label, result]) => (
                        <tr key={label}>
                          <td>{label}</td>
                          <td>{result === "Not available" ? "—" : result}</td>
                          <td>
                            <span className={`mt-screening-tag mt-screening-tag-${screeningTone(result)}`}>{screeningStatusText(result)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-journey-footnote">
                    Screening indicators only (reference: {anthro.reference_used}) - not a clinical diagnosis.
                  </p>
                </>
              )}
            </section>

            {/* 3. Illness / Health History - compact summary, detail collapsed. */}
            <section className="mt-journey-section">
              <h4 className="mt-journey-section-title">Illness / Health History</h4>
              {healthHistory && healthHistory.completion_status === "not_started" ? (
                <p className="mt-journey-unavailable">Not yet assessed - Child Illness History has not been started for this child.</p>
              ) : healthHistory ? (
                <>
                  <p className="mt-journey-summary-line">
                    {healthHistory.any_named_condition === null && healthHistory.any_general_flag === null
                      ? "Recorded, but no condition items answered yet."
                      : healthHistory.any_named_condition || healthHistory.any_general_flag
                        ? "One or more health conditions/flags recorded - see details below."
                        : "No health conditions recorded."}
                  </p>
                  <DetailDisclosure summary="Assessment Status Details: Recorded health indicators">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Indicator</th>
                          <th>Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...healthHistory.named_conditions, ...healthHistory.general_flags].map((row) => (
                          <tr key={row.label}>
                            <td>{row.label}</td>
                            <td>{row.value || "Not answered"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DetailDisclosure>
                </>
              ) : (
                <p className="mt-journey-unavailable">Data unavailable.</p>
              )}
            </section>

            {/* 4. Study Journey / Timeline - only genuinely dated events. */}
            <section className="mt-journey-section">
              <h4 className="mt-journey-section-title">Study Journey / Timeline</h4>
              <ul className="mt-timeline">
                <li>
                  <span className="mt-timeline-dot" />
                  <span className="mt-timeline-label">Registration / Enrolment</span>
                  <span className="mt-timeline-date">{formatDate(child.visit_date)}</span>
                </li>
                <li>
                  <span className="mt-timeline-dot" />
                  <span className="mt-timeline-label">Anthropometry Assessment</span>
                  <span className="mt-timeline-date">{formatDate(anthro?.measurement_date)}</span>
                </li>
                <li>
                  <span className="mt-timeline-dot" />
                  <span className="mt-timeline-label">Latest Recorded Study Activity</span>
                  <span className="mt-timeline-date">{formatDate(latestActivity)}</span>
                </li>
                <li>
                  <span className="mt-timeline-dot mt-timeline-dot-pending" />
                  <span className="mt-timeline-label">AVI / Video Interview Files</span>
                  <span className="mt-timeline-date">
                    <PendingIntegrationBadge />
                  </span>
                </li>
                <li>
                  <span className="mt-timeline-dot mt-timeline-dot-pending" />
                  <span className="mt-timeline-label">Associated Documents / Files</span>
                  <span className="mt-timeline-date">
                    <PendingIntegrationBadge />
                  </span>
                </li>
              </ul>
            </section>
          </>
        )}

        {/* 5. Collapsed, non-dominant Assessment Status Details - the full
            per-instrument matrix is already on the Master Tracker table;
            this is a reference copy only, for this one child. */}
        <DetailDisclosure summary="Assessment Status Details (per-instrument status)">
          <table className="data-table mt-journey-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Test / Assessment</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {INSTRUMENT_COLUMNS.map((col, idx) => {
                const status = cellStatus(child, col.key);
                return (
                  <tr key={col.key}>
                    <td>{idx + 1}</td>
                    <td>{col.label}</td>
                    <td>
                      <StatusCell status={status} /> {STATUS_LABEL[status]}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </DetailDisclosure>
      </div>
    </div>
  );
}

export default function MasterTracker() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getRegistry>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const { version, lastUpdated } = useRefresh();

  const [search, setSearch] = useState("");
  // All three top-level filters are Excel-style multi-selects, each
  // defaulting to every option selected - preserving the original,
  // unfiltered initial view.
  const [selectedTests, setSelectedTests] = useState<string[]>(ALL_TEST_KEYS);
  const [selectedStatuses, setSelectedStatuses] = useState<TrackerStatus[]>(ALL_STATUS_KEYS);
  const [selectedChildStatuses, setSelectedChildStatuses] = useState<ChildStatusCategory[]>(CHILD_STATUS_OPTIONS);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    // Fetch the full registered cohort in one page (same limit=500
    // "whole cohort, client-side filtering" precedent already used by the
    // Data Quality page for the same underlying endpoint) - this study's
    // cohort size is well under 500.
    getRegistry({ limit: 500 })
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, [version, retryCount]);

  const children = data?.children ?? [];

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return children.filter((child) => {
      if (needle && !child.redcap_child_id.toLowerCase().includes(needle)) return false;
      if (!selectedChildStatuses.includes(child.child_status_category)) return false;
      if (!matchesAnyStatus(child, selectedStatuses, selectedTests)) return false;
      return true;
    });
  }, [children, search, selectedTests, selectedStatuses, selectedChildStatuses]);

  // Only the selected instruments' columns are shown in the tracker table -
  // Overall Progress/AVI Files/Actions (and UID/Child Status) always stay.
  // If nothing is selected, the instrument columns are simply hidden.
  const visibleInstrumentColumns = useMemo(
    () => TRACKER_INSTRUMENT_COLUMNS.filter((col) => selectedTests.includes(col.key)),
    [selectedTests],
  );

  const summary = useMemo(() => {
    const childStatusCounts: Record<ChildStatusCategory, number> = {
      Live: 0,
      Dead: 0,
      Refusal: 0,
      Migration: 0,
      Unknown: 0,
    };
    // Assessment-completion KPIs are scoped to Live (assessment_eligible)
    // children only, per the Child Status requirement: Dead/Refusal/
    // Migration are excluded from this denominator, and "Unknown" is never
    // silently treated as Live. Every child - whatever their status -
    // remains visible in the table/export; only this KPI denominator
    // changes.
    let eligibleTotal = 0;
    let fullyCompleted = 0;
    let notStarted = 0;
    for (const child of children) {
      childStatusCounts[child.child_status_category] += 1;
      if (!child.assessment_eligible) continue;
      eligibleTotal += 1;
      const state = overallState(child);
      if (state === "complete") fullyCompleted += 1;
      else if (state === "not_started") notStarted += 1;
    }
    const inProgress = eligibleTotal - fullyCompleted - notStarted;
    return { total: children.length, childStatusCounts, eligibleTotal, fullyCompleted, inProgress, notStarted };
  }, [children]);

  const selectedChild = children.find((c) => c.redcap_child_id === selectedChildId) ?? null;

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    try {
      await exportActiveCasesCsv();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  if (error) return <DataLoadError message={error} onRetry={() => setRetryCount((c) => c + 1)} />;
  if (!data) return <FullScreenLoader message="Loading Master Tracker..." />;

  return (
    <section className="master-tracker-page">
      <PageHeader
        eyebrow="Study-Wide Tracking"
        title="Master Tracker"
        subtitle="Child-wise study journey, test completion and file tracking"
        right={
          <div className="mt-header-actions">
            {lastUpdated && (
              <span className="mt-last-synced">
                Last Synced: {lastUpdated.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })},{" "}
                {lastUpdated.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
            <button type="button" className="export-button" onClick={() => void handleExport()} disabled={exporting}>
              {exporting ? "Exporting…" : "Export (CSV)"}
            </button>
          </div>
        }
      />
      {exportError && <p className="refresh-error">Export failed: {exportError}</p>}

      <div className="kpi-row mt-summary-row">
        <KpiCard label="Total Children" value={summary.total} sublabel="All registered children" icon={IconUsers} tone="blue" />
        <KpiCard
          label="Fully Completed"
          value={summary.fullyCompleted}
          sublabel={`${summary.eligibleTotal ? Math.round((summary.fullyCompleted / summary.eligibleTotal) * 100) : 0}% of ${summary.eligibleTotal} eligible (Live)`}
          tone="aqua"
        />
        <KpiCard
          label="In Progress"
          value={summary.inProgress}
          sublabel={`${summary.eligibleTotal ? Math.round((summary.inProgress / summary.eligibleTotal) * 100) : 0}% of ${summary.eligibleTotal} eligible (Live)`}
          tone="amber"
        />
        <KpiCard
          label="Not Started"
          value={summary.notStarted}
          sublabel={`${summary.eligibleTotal ? Math.round((summary.notStarted / summary.eligibleTotal) * 100) : 0}% of ${summary.eligibleTotal} eligible (Live)`}
          tone="neutral"
        />
      </div>
      <p className="mt-eligibility-note">
        Assessment completion KPIs above reflect the {summary.eligibleTotal} assessment-eligible (Live) children only - not the entire
        cohort. Dead, Refusal and Migration children are excluded from this denominator; see Child Status below.
      </p>

      <div className="stat-strip mt-status-strip">
        {CHILD_STATUS_OPTIONS.map((status) => (
          <div className="stat-block" key={status}>
            <span className="stat-block-label">{status}</span>
            <span className="stat-block-value">{summary.childStatusCounts[status]}</span>
          </div>
        ))}
      </div>

      <div className="ats-pstatus-controls mt-filter-row">
        <input
          type="text"
          className="ats-pstatus-search"
          placeholder="Search by UID / Child ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search by UID / Child ID"
        />
        <MultiSelectDropdown
          options={FORM_OPTIONS}
          selected={selectedTests}
          onApply={setSelectedTests}
          allLabel="All Forms"
          noneLabel="No Forms Selected"
          ariaLabel="Forms"
        />
        <MultiSelectDropdown
          options={STATUS_OPTIONS}
          selected={selectedStatuses}
          onApply={(keys) => setSelectedStatuses(keys as TrackerStatus[])}
          allLabel="All Statuses"
          noneLabel="No Statuses Selected"
          ariaLabel="Assessment Status"
        />
        <MultiSelectDropdown
          options={CHILD_STATUS_DROPDOWN_OPTIONS}
          selected={selectedChildStatuses}
          onApply={(keys) => setSelectedChildStatuses(keys as ChildStatusCategory[])}
          allLabel="All Statuses"
          noneLabel="No Statuses Selected"
          ariaLabel="Child Status"
        />
        {/* Site/Centre filter intentionally omitted - this project's REDCap
            data has no Site/Centre field (only `village`, a different,
            already-filterable concept elsewhere in the app). Do not
            substitute village in as a fake Site/Centre filter here. */}
        <button
          type="button"
          className="filter-bar-reset"
          disabled={
            !search &&
            selectedTests.length === ALL_TEST_KEYS.length &&
            selectedStatuses.length === ALL_STATUS_KEYS.length &&
            selectedChildStatuses.length === CHILD_STATUS_OPTIONS.length
          }
          onClick={() => {
            setSearch("");
            setSelectedTests(ALL_TEST_KEYS);
            setSelectedStatuses(ALL_STATUS_KEYS);
            setSelectedChildStatuses(CHILD_STATUS_OPTIONS);
          }}
        >
          Reset
        </button>
      </div>

      <p className="mt-result-count">
        {filtered.length} of {children.length} children shown
      </p>

      <div className="mt-table-wrap table-card">
        <table className="data-table mt-tracker-table">
          <thead>
            <tr>
              <th>UID / Child ID</th>
              <th>Child Status</th>
              <th>Overall Progress</th>
              {visibleInstrumentColumns.map((col) => (
                <th key={col.key} title={col.label}>
                  {col.short}
                </th>
              ))}
              <th>AVI Files</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((child) => {
              const { complete } = childCounts(child);
              return (
                <tr key={child.redcap_child_id} className={child.redcap_child_id === selectedChildId ? "mt-row-selected" : undefined}>
                  <td>
                    <button type="button" className="mt-child-link" onClick={() => setSelectedChildId(child.redcap_child_id)}>
                      {child.redcap_child_id}
                    </button>
                  </td>
                  <td>
                    <ChildStatusBadge status={child.child_status_category} />
                  </td>
                  <td className="mt-progress-cell">
                    <div className="mt-progress-text">
                      {Math.round((complete / TOTAL_INSTRUMENTS) * 100)}% ({complete}/{TOTAL_INSTRUMENTS})
                    </div>
                    <ProportionBar value={complete} total={TOTAL_INSTRUMENTS} />
                  </td>
                  {visibleInstrumentColumns.map((col) => (
                    <td key={col.key} className="mt-status-td">
                      <StatusCell status={cellStatus(child, col.key)} />
                    </td>
                  ))}
                  <td>
                    <PendingIntegrationBadge label="—" />
                  </td>
                  <td>
                    <button type="button" className="mt-view-button" onClick={() => setSelectedChildId(child.redcap_child_id)}>
                      View
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={visibleInstrumentColumns.length + 5} className="mt-empty-row">
                  No children match the current search/filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-legend">
        <span>
          <StatusCell status="complete" /> Done / Completed
        </span>
        <span>
          <StatusCell status="in_progress" /> In Progress / Partial
        </span>
        <span>
          <StatusCell status="not_started" /> Not Done
        </span>
        <span>
          <span className="mt-pending-badge">Pending Integration</span> Data source not yet connected
        </span>
      </div>

      {selectedChild && <ChildJourneyPanel child={selectedChild} onClose={() => setSelectedChildId(null)} />}
    </section>
  );
}
