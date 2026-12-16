"""Dashboard-facing response schemas for the live REDCap-backed /dashboard/* API.

Every response is truthful to what the configured REDCap API scope actually
provides - see app.ingestion.live_field_map for the field-by-field
availability ledger. Modules with no live source data return an explicit
`available=False` shape rather than an empty-looking populated one.
"""
from pydantic import BaseModel, Field


class SexDistribution(BaseModel):
    male: int
    female: int
    unknown: int


class AgeBucket(BaseModel):
    label: str
    count: int


class CategoryCount(BaseModel):
    code: str
    count: int


class NumericSummary(BaseModel):
    count: int
    mean: float
    minimum: float
    maximum: float


class UnavailableModule(BaseModel):
    """Shape returned by a module with no live data source at all."""

    available: bool = False
    reason: str
    unavailable_fields: list[str]


class InstrumentCoverage(BaseModel):
    key: str
    label: str
    completed_count: int
    percent_of_registered: float
    coverage_tier: str


# --- Overview ---
class OverviewResponse(BaseModel):
    total_registered: int
    registration_complete_count: int
    registration_complete_percent: float
    core_assessment_count: int
    core_assessment_percent: float
    ssrs_parent_count: int
    ssrs_parent_percent: float
    ssrs_child_count: int
    ssrs_child_percent: float
    ssrs_teacher_count: int
    ssrs_teacher_percent: float
    instrument_coverage: list[InstrumentCoverage]
    all_instrument_coverage: list[InstrumentCoverage]
    sex_distribution: SexDistribution
    age_distribution: list[AgeBucket]
    udai_pareek_category_distribution: list[CategoryCount]
    chh_completion: "InstrumentCompletion"
    chh_named_conditions: list["ConditionIndicator"]
    chh_general_flags: list["ConditionIndicator"]
    dseq_completion: "InstrumentCompletion"
    dseq_screen_time_distribution: list[CategoryCount]
    modules_pending_integration: list[str]
    notes: dict[str, str]


# --- Registry ---
class RegistryChild(BaseModel):
    redcap_child_id: str
    sex: str | None
    dob: str | None
    age_years: int | None
    village: str | None
    child_status: str | None
    # Canonical Child Status (Master Tracker, 2026-12-16) - one of "Live" /
    # "Dead" / "Refusal" / "Migration" / "Unknown", mapped directly from the
    # Registration Form's `baby_status` stored REDCap code (1/2/3/4), not
    # from the resolved bilingual label text above. Always one of these 5
    # values - never blank.
    child_status_category: str = "Unknown"
    # True only when child_status_category == "Live" - the eligible
    # denominator for assessment-completion KPIs (Dead/Refusal/Migration are
    # excluded from that denominator; "Unknown" is never treated as Live).
    assessment_eligible: bool = False
    visit_date: str | None
    registration_complete: bool
    # Per-instrument completion (all 9 live REDCap instruments, keyed by the
    # same instrument keys as ALL_INSTRUMENTS/InstrumentCoverage - e.g. "ses",
    # "dseq", "ssrs_child" - plus "assessment_tool_status", the 10th
    # instrument, added 2026-09-11 via REGISTRY_INSTRUMENT_ENTRIES), computed
    # straight from each instrument's own REDCap completion field. Powers the
    # Registry participant x assessment status view and the "Missing
    # Instrument" quick query.
    instrument_status: dict[str, bool] = Field(default_factory=dict)
    # Tri-state version of instrument_status (2026-11-25, Master Tracker) -
    # "complete" / "in_progress" (REDCap's own "Unverified" code) /
    # "not_started", read straight from the same raw completion field codes
    # instrument_status already collapses to a bool. Purely additive - every
    # existing instrument_status consumer (Registry's ✓/– dots, the Missing
    # Instrument quick query) is untouched.
    instrument_status_detail: dict[str, str] = Field(default_factory=dict)
    # Assessment Tool Status per-child detail (2026-09-11) - one of "done" /
    # "not_done" / "not_answered" for each of the four separate tests
    # (sangian/vwm/dccs/cd), derived directly from that child's own raw
    # Done=1/Not Done=2 REDCap codes - "done" only when every field in the
    # test is answered Done, "not_answered" only when none are answered at
    # all, "not_done" otherwise (any explicit Not Done, or a partial mix).
    # No score/denominator is computed here - this is a status label only,
    # for the Registry participant detail panel.
    assessment_tool_status_detail: dict[str, str] = Field(default_factory=dict)
    # All six Core Assessment Battery instruments complete for this child -
    # same CORE_BATTERY_COMPLETE_FIELDS definition used everywhere else.
    core_battery_complete: bool = False
    # Cumulative pipeline position, same definition as the Assessment
    # Progress funnel: Registered -> Core Assessment Battery -> SSRS Child ->
    # SSRS Teacher.
    progression_stage: str = "Registered"


class RegistryResponse(BaseModel):
    total: int
    limit: int
    offset: int
    children: list[RegistryChild]
    unavailable_fields: list[str]


# --- Demographics & SES ---
class DemographicsResponse(BaseModel):
    sex_distribution: SexDistribution
    age_distribution: list[AgeBucket]
    udai_pareek_category_distribution: list[CategoryCount]
    bg_prasad_category_distribution: list[CategoryCount]
    per_capita_income_summary: NumericSummary | None
    household_size_summary: NumericSummary | None
    ses_profile_count: int
    total_registered: int
    notes: dict[str, str]


# --- Assessment module analytics (Health & Screening / Physical Activity /
# Screen Time / Neurodevelopment) - approved 2026-08-26 analytical
# specification. Population = all registered children (same convention as
# Overview/Demographics/Progress), not just "active" cases. ---
class InstrumentCompletion(BaseModel):
    instrument: str
    completed: int
    total_registered: int
    percent: float
    coverage_tier: str # "High" | "Partial" | "No Data"


class ScoreSummary(BaseModel):
    """valid_n + missing_n always sum to total; missing is never treated as
    zero - mean/minimum/maximum are null when there is no data at all."""

    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean: float | None
    minimum: float | None
    maximum: float | None


class ConditionIndicator(BaseModel):
    """One coded health/history item, fully denominated per the audit's
    denominator rule: `valid_n` (question-level - children who actually
    answered THIS item) is the correct percentage denominator; `asked_n`
    (instrument-level - children who completed the instrument this item
    belongs to) is kept separate and never substituted for it."""

    label: str
    yes_count: int
    no_count: int
    dont_know_count: int
    valid_n: int
    asked_n: int
    missing_count: int
    percent_yes: float


# --- Child Health History Dashboard Variable Logic (2026-09-14) - additive
# section under HealthScreeningResponse.chh. named_conditions/general_flags/
# completion above are unchanged and still used by Overview. ---
class ChhCompositeIndicator(BaseModel):
    """Composite-variable rule (spec Section 1): 1 (yes) if ANY component
    equals Yes; 0 (no) only if EVERY component equals No; otherwise
    unknown/missing - never classifies an incomplete/Don't-know record as
    healthy."""

    label: str
    yes_count: int
    no_count: int
    unknown_or_missing_count: int
    valid_n: int
    total: int
    percent_yes: float


class ChhPrevalenceItem(BaseModel):
    """One item's own count/percent - denominator (`total`) is documented
    per section: either "participants who answered the parent question" or
    a conditional subgroup (e.g. children with allergy_hx = Yes)."""

    label: str
    count: int
    total: int
    percent: float


class ChhNumericSummary(BaseModel):
    valid_n: int
    total: int
    percent_valid: float
    mean: float | None
    median: float | None
    minimum: float | None
    maximum: float | None


class ChhThreeWayBreakdown(BaseModel):
    """A field with a genuine third substantive response category (e.g.
    Q6's Not applicable, Q25's Unsure) - every code keeps its own label,
    never folded into No or Don't-know."""

    counts: dict[str, int]
    valid_n: int
    total: int


class ChhCurrentHealthSection(BaseModel):
    currently_ill: ConditionIndicator
    any_current_symptom: ConditionIndicator
    symptom_count_distribution: list[CategoryCount]
    symptom_prevalence: list[ChhPrevalenceItem]
    activity_or_school_affected: ConditionIndicator


class ChhRecentIllnessSection(BaseModel):
    consultation_required: ConditionIndicator
    illness_frequency_distribution: list[CategoryCount]
    recurrent_illness: ChhPrevalenceItem
    missed_school: ChhThreeWayBreakdown
    school_days_missed_summary: ChhNumericSummary


class ChhChronicIllnessSection(BaseModel):
    diagnosed_condition: ConditionIndicator
    any_listed_condition: ChhCompositeIndicator
    condition_count_distribution: list[CategoryCount]
    condition_prevalence: list[ConditionIndicator]
    unknown_chronic_history_count: int


class ChhNeurologicalSection(BaseModel):
    seizure_history: ConditionIndicator
    fainting_history: ConditionIndicator
    cns_infection_history: ConditionIndicator
    head_injury_history: ConditionIndicator
    treated_head_injury: ChhPrevalenceItem
    any_neurological_history: ChhCompositeIndicator
    concern_count_distribution: list[CategoryCount]


class ChhSensorySection(BaseModel):
    vision_difficulty: ConditionIndicator
    uses_glasses: ConditionIndicator
    hearing_difficulty: ConditionIndicator
    recurrent_ear_infection: ConditionIndicator
    any_sensory_concern: ChhCompositeIndicator
    any_vision_indicator: ChhCompositeIndicator


class ChhDevelopmentalSection(BaseModel):
    any_developmental_concern: ConditionIndicator
    domain_count_distribution: list[CategoryCount]
    domain_prevalence: list[ChhPrevalenceItem]
    diagnosed_condition: ConditionIndicator
    concern_without_diagnosis: ChhPrevalenceItem


class ChhHospitalisationSection(BaseModel):
    ever_hospitalised: ConditionIndicator
    hospitalisation_count_summary: ChhNumericSummary
    recurrent_hospitalisation: ChhPrevalenceItem
    surgery_or_procedure: ConditionIndicator
    regular_medication: ConditionIndicator
    known_allergy: ConditionIndicator
    allergy_type_prevalence: list[ChhPrevalenceItem]
    major_treatment_history: ChhCompositeIndicator


class ChhFunctionalSection(BaseModel):
    any_functional_limitation: ConditionIndicator
    functions_affected_distribution: list[CategoryCount]
    function_prevalence: list[ChhPrevalenceItem]
    overall_health_distribution: list[CategoryCount]
    suboptimal_health: ChhPrevalenceItem
    poor_health: ChhPrevalenceItem


class ChhAssessmentDaySection(BaseModel):
    well_for_assessment: ChhThreeWayBreakdown
    condition_affecting_performance: ConditionIndicator
    performance_condition_prevalence: list[ChhPrevalenceItem]
    any_assessment_day_concern_count: int
    any_assessment_day_concern_total: int
    any_assessment_day_concern_percent: float
    assessment_decision_distribution: list[CategoryCount]


class ChhAlertSummary(BaseModel):
    """Cohort-level counts for the 4 assessment-day alert categories (spec
    Section 12 - green/amber/red/grey). "Assessment deferred" (red) covers
    only the live REDCap form's actual "Reschedule assessment" option - the
    spec's proposed 4th assessor-decision category ("Stop assessment and
    refer for medical review") does not exist on the live form and is never
    counted, per the instruction not to finalize Q27 categories.
    `participants_flagged_for_review` is the separate, broader Section 11
    participant-level review trigger."""

    no_concern_count: int
    assessment_concern_count: int
    assessment_deferred_count: int
    missing_decision_count: int
    total: int
    participants_flagged_for_review: int


class ChhDataQuality(BaseModel):
    completed_forms: int
    partially_completed_forms: int
    not_started_forms: int
    total_registered: int
    checkbox_none_conflicts: dict[str, int]
    yes_missing_specification: dict[str, int]
    branched_field_when_parent_no: dict[str, int]
    dont_know_or_unknown_by_section: dict[str, int]
    negative_numeric_entries: dict[str, int]
    health_concern_decision_missing: int
    duplicate_child_id_records: int


class ChhCheckboxBlankGroup(BaseModel):
    label: str
    field: str
    count: int
    record_ids: list[str]


class ChhVerificationFlags(BaseModel):
    """Narrow, mechanically-defined, reproducible checks for the Child
    Health History page's "Findings to Verify" section (added 2026-10-10,
    following a manual audit of this instrument against live REDCap).
    These are verification flags only - never confirmed diagnoses or
    confirmed data-collector errors - and are recomputed from current data
    on every request, never hardcoded. Free-text-vs-code contradictions
    (e.g. a free-text history that appears to describe a condition
    contradicting its own coded Yes/No answer) are deliberately NOT
    automated here, since reliable free-text parsing cannot be done
    without guessing - those require a human reviewer, not a flag."""

    tb_without_chronic_condition_count: int
    tb_without_chronic_condition_ids: list[str]
    missing_consultation_description_count: int
    missing_consultation_description_ids: list[str]
    checkbox_blank_on_complete: list[ChhCheckboxBlankGroup]
    total_registered: int


class ChildHealthHistorySections(BaseModel):
    current_health: ChhCurrentHealthSection
    recent_illness: ChhRecentIllnessSection
    chronic_illness: ChhChronicIllnessSection
    neurological: ChhNeurologicalSection
    sensory: ChhSensorySection
    developmental: ChhDevelopmentalSection
    hospitalisation: ChhHospitalisationSection
    functional_health: ChhFunctionalSection
    assessment_day: ChhAssessmentDaySection
    alerts: ChhAlertSummary
    data_quality: ChhDataQuality
    verification_flags: ChhVerificationFlags


class HealthScreeningResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    named_conditions: list[ConditionIndicator]
    general_flags: list[ConditionIndicator]
    notes: dict[str, str]
    chh: ChildHealthHistorySections


class ScoredItemSummary(BaseModel):
    """One PAQ-C item's mean score (1-5 scale). `key`/`label` identify the
    item per the approved PAQ-C scoring specification's numbering, which
    differs from REDCap's own internal field-label numbering for the
    Monday-Sunday mean and the illness/exclusion item - see
    module_analytics.py's PAQC_ITEM_FIELDS docstring."""

    key: str
    label: str
    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean: float | None
    minimum: float | None
    maximum: float | None


class WeeklyActivityDay(BaseModel):
    """One day's mean activity rating - Item 9's Monday-Sunday sub-scores,
    each answered on the approved None=1/Little=2/Medium=3/Often=4/
    Very often=5 scale."""

    day: str
    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean: float | None
    minimum: float | None
    maximum: float | None


class PhysicalActivityResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    item1_summary: ScoreSummary
    item8_summary: ScoreSummary
    total_summary: ScoreSummary
    total_score_distribution: list[CategoryCount]
    item_scores: list[ScoredItemSummary]
    weekly_activity: list[WeeklyActivityDay]
    item10_exclusion: ConditionIndicator
    notes: dict[str, str]


class MinutesSummary(BaseModel):
    """A continuous minutes-per-day metric. Same denominator discipline as
    ScoreSummary (valid_n + missing_n always sum to total; missing is never
    treated as zero), plus median alongside mean - both are "estimated"
    since DSEQ's underlying fields are banded categories converted to their
    band midpoint in minutes, not a raw duration REDCap field."""

    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean: float | None
    median: float | None
    minimum: float | None
    maximum: float | None


class PairedMinutesPoint(BaseModel):
    """One side (School-Day or Weekend) of a paired minutes comparison."""

    group: str
    mean: float | None
    median: float | None
    valid_n: int


class GroupedMinutesPoint(BaseModel):
    """Mean minutes for one demographic group (an age or sex)."""

    group: str
    mean: float | None
    valid_n: int


class DeviceMinutes(BaseModel):
    """Mean estimated daily minutes attributable to one device. valid_n=0
    and mean_minutes=None for a device with no genuine duration field
    (laptop/computer) - never a fabricated zero."""

    device: str
    mean_minutes: float | None
    valid_n: int


class ScreenActivityPoint(BaseModel):
    screen_minutes: float
    activity_minutes: float


class DseqCodingScores(BaseModel):
    """Approved 2026-09-10 DSEQ coding specification, applied to the
    verified applicable REDCap fields (see module_analytics.py's
    DSEQ_FREQUENCY_FIELDS/DSEQ_DURATION_FIELDS docstrings) - each is a
    descriptive pooled/single-field coded-score summary, not a validated
    clinical scale score. No "Yes/No Indicators" field is included here -
    q14_school_use/q15_entertainment_use measure unrelated constructs with
    no defensible combined aggregate (see the same module's DSEQ_YES_NO_ITEMS
    note); they remain available individually via `yes_no_items` above."""

    frequency: ScoreSummary
    duration: ScoreSummary
    supervision: ScoreSummary
    household_rules: ScoreSummary


class ScreenTimeResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    missing_count: int
    missing_percent: float
    coding_scores: DseqCodingScores

    # Primary continuous variable (minutes/day) - see module_analytics
    # .build_screen_time_analysis for the full derivation/estimation notes.
    average_daily_summary: MinutesSummary
    school_day_summary: MinutesSummary
    weekend_summary: MinutesSummary
    difference_summary: MinutesSummary
    school_vs_weekend: list[PairedMinutesPoint]
    screen_time_distribution_minutes: list[CategoryCount]
    difference_distribution: list[CategoryCount]
    by_age: list[GroupedMinutesPoint]
    by_sex: list[GroupedMinutesPoint]
    by_device: list[DeviceMinutes]

    purpose_distribution: list[CategoryCount]
    supervision_distribution: list[CategoryCount]
    household_rules_distribution: list[CategoryCount]
    household_rules_valid_n: int

    physical_activity_school_day_summary: MinutesSummary
    physical_activity_weekend_summary: MinutesSummary
    physical_activity_school_vs_weekend: list[PairedMinutesPoint]
    screen_vs_activity_scatter: list[ScreenActivityPoint]

    # Secondary/descriptive only - never the primary analysis (see PRIMARY
    # RULE in the 2026-09-09 DSEQ specification).
    total_screen_time_distribution: list[CategoryCount]
    yes_no_items: list[CategoryCount]
    notes: dict[str, str]


class SSRSInstrumentSummary(BaseModel):
    instrument: str
    children_with_any_data: int
    total_registered: int
    percent: float
    completed_count: int
    avg_frequency_summary: ScoreSummary
    avg_importance_summary: ScoreSummary


class NeurodevelopmentResponse(BaseModel):
    parent: SSRSInstrumentSummary
    child: SSRSInstrumentSummary
    teacher: SSRSInstrumentSummary
    notes: dict[str, str]


# --- Dietary Intake ---
class DietaryFrequencySegment(BaseModel):
    """One of a food group's 8 frequency categories, in REDCap-choice-code
    order. `percent` is this segment's share of that food group's own
    valid-response total (`DietaryFoodItem.valid_n`), never of the full
    registered cohort - the correct denominator for a 100% stacked bar."""

    code: str
    label: str
    count: int
    percent: float


class DietaryFoodItem(BaseModel):
    field_label: str
    segments: list[DietaryFrequencySegment]
    valid_n: int
    missing_n: int
    percent_valid: float


class OtherFoodEntry(BaseModel):
    """One respondent's freely-specified "other" food item - real REDCap
    text only, never grouped/normalized across respondents."""

    food_name: str
    portion: str | None
    # "recorded" | "not_applicable" (REDCap skip logic - frequency was
    # "rarely/never", so REDCap itself never asked for a portion) |
    # "not_answered" (portion was applicable but genuinely left blank).
    portion_status: str
    frequency: str | None
    # "recorded" | "not_answered".
    frequency_status: str


class OtherFoodSpecifiedSummary(BaseModel):
    valid_n: int
    total: int
    percent_valid: float
    entries: list[OtherFoodEntry]


class DietaryIntakeResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    items: list[DietaryFoodItem]
    other_food_specified: OtherFoodSpecifiedSummary
    notes: dict[str, str]


# --- Assessment Tool Status (10th live instrument) - an administration/
# status tracker (Done/Not Done) for the SANGIAN and VWM-related tools,
# NOT their actual outcome data. ---
class AssessmentToolItemStatus(BaseModel):
    key: str
    label: str
    done_count: int
    not_done_count: int
    valid_n: int
    completion_percent: float


class AssessmentDomainStatus(BaseModel):
    """Per-participant domain summary - `mean_done` is the mean count of
    that domain's fields marked Done per child (0..field_count), among
    children who answered at least one field (`valid_n`); null when no
    child has answered any field in the domain, never a fabricated 0."""

    field_count: int
    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean_done: float | None
    completion_percent: float | None


class AssessmentPooledStatus(BaseModel):
    """Overall status pooled directly from the 9 individual fields' own
    Done/valid-response counts (sum of done_count / sum of valid_n) - a
    genuine field-level completion rate, not a participant-count ratio."""

    done_count: int
    not_done_count: int
    valid_n: int
    completion_percent: float


class AssessmentParticipantStatus(BaseModel):
    """Genuine participant-level status - a child counts as Done only when
    every field in the group (all 6 SANGIAN sub-tests, or the single VWM/
    DCCS/CD field) is answered Done. `total` is always total_registered
    participants, never a sub-test count or a per-field valid_n - this is
    the "completed participants / total registered participants" figure,
    distinct from `sangian`/`vwm`/`overall` (mean-done-per-respondent) and
    `overall_pooled`/`items` (field-response-pooled), which remain
    unchanged for their existing consumers."""

    done_count: int
    total: int
    percent: float


class AssessmentToolParticipantStatus(BaseModel):
    """One registered child's Done/Not-Done boolean for each of SANGIAN/
    VWM/DCCS/CD - the identical per-participant "done" predicate behind
    `sangian_participant`/`vwm_participant`/`dccs_participant`/
    `cd_participant` above, exposed per-child. Powers Overview's
    "Participant Assessment Status" search/filter/table only - not a
    second completion definition."""

    child_id: str
    sangian: bool
    vwm: bool
    dccs: bool
    cd: bool


class AssessmentToolStatusResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    sangian: AssessmentDomainStatus
    vwm: AssessmentDomainStatus
    overall: AssessmentDomainStatus
    overall_pooled: AssessmentPooledStatus
    items: list[AssessmentToolItemStatus]
    sangian_participant: AssessmentParticipantStatus
    vwm_participant: AssessmentParticipantStatus
    dccs_participant: AssessmentParticipantStatus
    cd_participant: AssessmentParticipantStatus
    overall_participant: AssessmentParticipantStatus
    # Child IDs Done on all four of SANGIAN/VWM/DCCS/CD (their intersection)
    # - additive, does not feed or alter any of the fields above. Powers
    # Overview's "View common participants" expandable panel only.
    common_participant_ids: list[str] = []
    # Per-child Done/Not-Done booleans for the four tests - additive, same
    # underlying predicate as the fields above. Powers Overview's
    # "Participant Assessment Status" search/filter/table only.
    participant_statuses: list[AssessmentToolParticipantStatus] = []


# --- Assessment Progress timeline (2026-09-29) - reconstructed from the
# REDCap Logging API, since the Assessment Tool Status instrument itself has
# no date field. See module_analytics.build_assessment_timeline for the full
# reconstruction logic (chronological latest-value-wins, Done<->Not Done
# reversal handling, monthly forward-fill, reconciliation against the live
# `/assessment-tool-status` participant counts). ---
class AssessmentTimelineMonth(BaseModel):
    month: str  # "YYYY-MM"
    sangian: int
    vwm: int
    dccs: int
    cd: int


class AssessmentTimelineReconciliationItem(BaseModel):
    """`timeline` = this series' own final-month count; `live` = the same
    "every field in the group Done" count computed fresh from the live
    `/assessment-tool-status` participant-status logic. `matches` must be
    True for the series to be considered trustworthy - see `reconciled` on
    the parent response."""

    timeline: int
    live: int
    matches: bool


class AssessmentTimelineResponse(BaseModel):
    """`available` is False when the REDCap log contained no parseable
    Assessment Tool Status field changes at all (e.g. genuinely nothing
    logged yet) - not the same as a REDCap API failure, which surfaces as an
    HTTP error on this endpoint instead (see `RedCapClient.fetch_log`).
    `reconciled` is False when the reconstructed timeline's final month
    doesn't match the live participant counts - callers must not render the
    chart in that case, per this feature's explicit "do not proceed if it
    doesn't reconcile" requirement; `reconciliation` explains why."""

    available: bool
    reconciled: bool
    series: list[AssessmentTimelineMonth] = []
    reconciliation: dict[str, AssessmentTimelineReconciliationItem] = {}
    note: str = "Based on the date assessment status was recorded in REDCap."


# --- Assessment Progress pipeline ---
class ProgressStage(BaseModel):
    key: str
    label: str
    description: str
    count: int
    percent_of_registered: float
    percent_of_previous_stage: float | None


class ProgressResponse(BaseModel):
    total_registered: int
    stages: list[ProgressStage]


# --- Anthropometry Assessment (2026-10-21) - see
# module_analytics.build_anthropometry_analysis for the full field mapping,
# denominator logic, and the explicit reason no IAP 2015/WHO growth-
# reference classification is fabricated. ---
class MeasurementSummary(BaseModel):
    """One continuous anthropometric measurement (height/weight/MUAC/head,
    waist, hip circumference). Same denominator discipline as ScoreSummary
    (valid_n + missing_n always sum to total; missing is never treated as
    zero). median/q1/q3/iqr/std_dev are null below 2 valid values, where
    they are statistically undefined - never approximated."""

    valid_n: int
    missing_n: int
    total: int
    percent_valid: float
    mean: float | None
    std_dev: float | None
    median: float | None
    q1: float | None
    q3: float | None
    iqr: float | None
    minimum: float | None
    maximum: float | None
    histogram: list[CategoryCount] = []


class AnthropometryClassificationCard(BaseModel):
    """One real, implemented growth/nutritional-status screening category,
    backed by the validated IAP 2015 numeric reference tables
    (app.services.iap_2015_reference) - a screening flag only, never a
    confirmed diagnosis. `denominator` is the count of engaged children
    who had every input this specific classification needs (the relevant
    measurement(s), sex, and an age within the reference's 5-18y range) -
    children missing an input are excluded from the denominator, never
    counted as "normal". A classification with no validated reference
    (e.g. waist circumference, MUAC) simply has no card here at all."""

    key: str
    label: str
    flagged_count: int
    denominator: int
    reference_standard: str
    note: str


class AnthropometryDemographicBucket(BaseModel):
    label: str
    count: int
    percent: float


class AnthropometryDataQuality(BaseModel):
    missing_child_id_count: int
    missing_assessment_date_count: int
    missing_measurement_counts: dict[str, int]
    invalid_measurement_counts: dict[str, int]
    possible_duplicate_count: int
    possible_duplicate_ids: list[str] = []


class AnthropometryChildRow(BaseModel):
    """One row of the child-level review table. `height_screening`/
    `weight_screening`/`bmi_screening` are each independently either a real
    IAP 2015 classification result (e.g. "Short stature", "Normal",
    "Overweight") or the literal "Not available" when that specific
    classification's own required inputs weren't all present - never a
    fabricated result. `bmi` is plain arithmetic (weight_kg / height_m^2),
    not itself a classification. `screening_note` explains any
    "Not available" result(s) concisely (e.g. "Height: Missing sex")."""

    child_id: str
    # Added 2026-11-25 for the Child Journey profile panel (Master Tracker) -
    # this child's own assessment_date, already fetched/parsed elsewhere in
    # this module (age-at-assessment derivation) but not previously exposed
    # per-row. Purely additive - every existing consumer of this schema is
    # unaffected.
    measurement_date: str | None
    age_at_assessment: int | None
    sex: str | None
    height_cm: float | None
    weight_kg: float | None
    muac_cm: float | None
    head_circumference_cm: float | None
    waist_circumference_cm: float | None
    hip_circumference_cm: float | None
    bmi: float | None
    height_screening: str
    weight_screening: str
    bmi_screening: str
    reference_used: str
    screening_note: str


class AnthropometryResponse(BaseModel):
    instrument: str
    completion: InstrumentCompletion
    unique_children_with_valid_data: int
    total_assessment_records: int
    latest_assessment_date: str | None
    classifications: list[AnthropometryClassificationCard]
    height: MeasurementSummary
    weight: MeasurementSummary
    bmi: MeasurementSummary
    muac: MeasurementSummary
    head_circumference: MeasurementSummary
    waist_circumference: MeasurementSummary
    hip_circumference: MeasurementSummary
    sex_distribution: list[CategoryCount]
    age_distribution: list[AnthropometryDemographicBucket]
    data_quality: AnthropometryDataQuality
    rows: list[AnthropometryChildRow]
    notes: dict[str, str]


# --- Child profile (Master Tracker's Child Journey panel, 2026-11-25) ---
class ChhConditionValue(BaseModel):
    label: str
    value: str


class ChildHealthHistorySnapshot(BaseModel):
    """completion_status is one of "complete"/"in_progress"/"not_started"
    (same tri-state as RegistryChild.instrument_status_detail).
    any_named_condition/any_general_flag are True/False once at least one
    of that group's fields is answered for this child, or None when none
    of them are answered yet - "not assessable", never guessed as False."""

    completion_status: str
    any_named_condition: bool | None
    any_general_flag: bool | None
    named_conditions: list[ChhConditionValue]
    general_flags: list[ChhConditionValue]


class ChildProfileResponse(BaseModel):
    """Single-child supplement to the Master Tracker's Child Journey panel -
    reuses the existing Health Screening/Anthropometry calculations for one
    child, rather than a duplicated/second implementation. `anthropometry`
    is null when this child has no engagement with that instrument at all
    (never a fabricated row)."""

    child_id: str
    health_history: ChildHealthHistorySnapshot
    anthropometry: AnthropometryChildRow | None


# --- SSRS panel (/ssrs, added 2026-11-03) ---
class SsrsFrequencySegment(BaseModel):
    code: str
    label: str
    count: int
    percent: float


class SsrsItemDistribution(BaseModel):
    segments: list[SsrsFrequencySegment]
    valid_n: int


class SsrsItemResponse(BaseModel):
    item_key: str
    label: str
    frequency: SsrsItemDistribution
    # None only when this item genuinely has no paired importance field on
    # the live REDCap form (confirmed live - not every frequency item has
    # one) - never a fabricated/empty distribution.
    importance: SsrsItemDistribution | None
    very_often_percent: float


class SsrsTeacherCompetenceItem(BaseModel):
    item_key: str
    label: str
    bands: list[SsrsFrequencySegment]
    valid_n: int


class SsrsInstrumentSummary(BaseModel):
    completed: int
    total: int
    label: str


class SsrsAgeBandCompletion(BaseModel):
    band: str
    parent: int
    child: int
    teacher: int


class SsrsDataQuality(BaseModel):
    child_id_not_found_count: int
    form_date_missing_count: int
    required_items_blank_count: int
    items_with_comment_count: int
    # Count of (child, domain) pairs across the six raw-score domains where
    # the form has some data but not every item was answered - a genuinely
    # partial domain, never a form that was never started at all.
    domains_not_scored_count: int


# --- SSRS raw domain scoring (added 2026-11-03) ---
class SsrsScoreHistogramBin(BaseModel):
    label: str
    count: int


class SsrsDomainScoreSummary(BaseModel):
    domain: str
    respondent: str
    item_count: int
    minimum: int
    maximum: int
    direction: str
    n_scored: int
    n_forms: int
    mean: float | None
    std_dev: float | None
    median: float | None
    q1: float | None
    q3: float | None
    iqr: float | None
    histogram: list[SsrsScoreHistogramBin]


class SsrsMeanByAgeSexRow(BaseModel):
    band: str
    male_mean: float | None
    male_n: int
    female_mean: float | None
    female_n: int


class SsrsAgreementPoint(BaseModel):
    child_id: str
    a: float
    b: float


class SsrsAgreementResult(BaseModel):
    n: int
    correlation: float | None
    points: list[SsrsAgreementPoint]


class SsrsChildScoreCell(BaseModel):
    status: str  # "scored" | "not_scored" | "no_form"
    score: int | None
    answered: int
    total: int


class SsrsChildScoreRow(BaseModel):
    child_id: str
    age_band: str
    sex: str
    parent_social: SsrsChildScoreCell
    parent_problem: SsrsChildScoreCell
    child_social: SsrsChildScoreCell
    teacher_social: SsrsChildScoreCell
    teacher_problem: SsrsChildScoreCell
    teacher_academic: SsrsChildScoreCell


class SsrsChildItemAnswer(BaseModel):
    item_key: str
    label: str
    frequency: str | None
    importance: str | None


class SsrsChildRatingAnswer(BaseModel):
    item_key: str
    label: str
    rating: str


class SsrsChildRespondentDetail(BaseModel):
    items: list[SsrsChildItemAnswer]
    ratings: list[SsrsChildRatingAnswer]


class SsrsChildDetailResponse(BaseModel):
    child_id: str
    parent: SsrsChildRespondentDetail
    child: SsrsChildRespondentDetail
    teacher: SsrsChildRespondentDetail


class SsrsResponse(BaseModel):
    total_registered: int
    parent: SsrsInstrumentSummary
    child: SsrsInstrumentSummary
    teacher: SsrsInstrumentSummary
    all_three_complete_count: int
    completion_by_age_band: list[SsrsAgeBandCompletion]
    data_quality: SsrsDataQuality
    item_responses: dict[str, list[SsrsItemResponse]]
    teacher_competence: list[SsrsTeacherCompetenceItem]
    scores: dict[str, dict[str, SsrsDomainScoreSummary]]
    mean_by_age_sex: dict[str, list[SsrsMeanByAgeSexRow]]
    agreement: dict[str, SsrsAgreementResult]
    child_scores: list[SsrsChildScoreRow]


# OverviewResponse forward-references InstrumentCompletion/ConditionIndicator,
# which are defined later in this file (after the assessment-module section).
OverviewResponse.model_rebuild()
