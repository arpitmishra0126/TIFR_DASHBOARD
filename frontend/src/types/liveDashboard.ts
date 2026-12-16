/**
 * Types for the live REDCap-backed /api/v1/dashboard/* endpoints
 * (backend/app/schemas/dashboard.py). This is the V1 dashboard's actual
 * data contract - REDCap is the source of truth, there is no database.
 */

export interface SexDistribution {
  male: number;
  female: number;
  unknown: number;
}

export interface AgeBucket {
  label: string;
  count: number;
}

export interface CategoryCount {
  code: string;
  count: number;
}

export interface NumericSummary {
  count: number;
  mean: number;
  minimum: number;
  maximum: number;
}

export interface UnavailableModule {
  available: false;
  reason: string;
  unavailable_fields: string[];
}

export type CoverageTier = "High" | "Partial" | "No Data";

export interface InstrumentCoverage {
  key: string;
  label: string;
  completed_count: number;
  percent_of_registered: number;
  coverage_tier: CoverageTier;
}

export interface ConditionIndicator {
  label: string;
  yes_count: number;
  no_count: number;
  dont_know_count: number;
  valid_n: number;
  asked_n: number;
  missing_count: number;
  percent_yes: number;
}

export interface OverviewResponse {
  total_registered: number;
  registration_complete_count: number;
  registration_complete_percent: number;
  core_assessment_count: number;
  core_assessment_percent: number;
  ssrs_parent_count: number;
  ssrs_parent_percent: number;
  ssrs_child_count: number;
  ssrs_child_percent: number;
  ssrs_teacher_count: number;
  ssrs_teacher_percent: number;
  instrument_coverage: InstrumentCoverage[];
  all_instrument_coverage: InstrumentCoverage[];
  sex_distribution: SexDistribution;
  age_distribution: AgeBucket[];
  udai_pareek_category_distribution: CategoryCount[];
  chh_completion: InstrumentCompletion;
  chh_named_conditions: ConditionIndicator[];
  chh_general_flags: ConditionIndicator[];
  dseq_completion: InstrumentCompletion;
  dseq_screen_time_distribution: CategoryCount[];
  modules_pending_integration: string[];
  notes: Record<string, string>;
}

export interface RegistryChild {
  redcap_child_id: string;
  sex: string | null;
  dob: string | null;
  age_years: number | null;
  village: string | null;
  child_status: string | null;
  child_status_category: "Live" | "Dead" | "Refusal" | "Migration" | "Unknown";
  assessment_eligible: boolean;
  visit_date: string | null;
  registration_complete: boolean;
  instrument_status: Record<string, boolean>;
  // Tri-state version of instrument_status (2026-11-25, Master Tracker) -
  // "complete" / "in_progress" (REDCap's own "Unverified" code) /
  // "not_started", read from the same raw completion field codes.
  instrument_status_detail: Record<string, "complete" | "in_progress" | "not_started">;
  // Assessment Tool Status (2026-09-11) - one of "done" / "not_done" /
  // "not_answered" for each of the four separate tests, keyed by
  // "sangian" / "vwm" / "dccs" / "cd". A status label only - no score or
  // denominator.
  assessment_tool_status_detail: Record<string, string>;
  core_battery_complete: boolean;
  progression_stage: "Registered" | "Core Assessment Battery" | "SSRS Child" | "SSRS Teacher";
}

export interface RegistryResponse {
  total: number;
  limit: number;
  offset: number;
  children: RegistryChild[];
  unavailable_fields: string[];
}

export interface DemographicsResponse {
  sex_distribution: SexDistribution;
  age_distribution: AgeBucket[];
  udai_pareek_category_distribution: CategoryCount[];
  bg_prasad_category_distribution: CategoryCount[];
  per_capita_income_summary: NumericSummary | null;
  household_size_summary: NumericSummary | null;
  ses_profile_count: number;
  total_registered: number;
  notes: Record<string, string>;
}

// --- Assessment module analytics (Health & Screening / Physical Activity /
// Screen Time / Neurodevelopment) - approved 2026-08-26 analytical
// specification. Population = all registered children. ---
export interface InstrumentCompletion {
  instrument: string;
  completed: number;
  total_registered: number;
  percent: number;
  coverage_tier: CoverageTier;
}

export interface ScoreSummary {
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  minimum: number | null;
  maximum: number | null;
}

// --- Child Health History Dashboard Variable Logic (2026-09-14) ---
export interface ChhCompositeIndicator {
  label: string;
  yes_count: number;
  no_count: number;
  unknown_or_missing_count: number;
  valid_n: number;
  total: number;
  percent_yes: number;
}

export interface ChhPrevalenceItem {
  label: string;
  count: number;
  total: number;
  percent: number;
}

export interface ChhNumericSummary {
  valid_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
}

export interface ChhThreeWayBreakdown {
  counts: Record<string, number>;
  valid_n: number;
  total: number;
}

export interface ChhCurrentHealthSection {
  currently_ill: ConditionIndicator;
  any_current_symptom: ConditionIndicator;
  symptom_count_distribution: CategoryCount[];
  symptom_prevalence: ChhPrevalenceItem[];
  activity_or_school_affected: ConditionIndicator;
}

export interface ChhRecentIllnessSection {
  consultation_required: ConditionIndicator;
  illness_frequency_distribution: CategoryCount[];
  recurrent_illness: ChhPrevalenceItem;
  missed_school: ChhThreeWayBreakdown;
  school_days_missed_summary: ChhNumericSummary;
}

export interface ChhChronicIllnessSection {
  diagnosed_condition: ConditionIndicator;
  any_listed_condition: ChhCompositeIndicator;
  condition_count_distribution: CategoryCount[];
  condition_prevalence: ConditionIndicator[];
  unknown_chronic_history_count: number;
}

export interface ChhNeurologicalSection {
  seizure_history: ConditionIndicator;
  fainting_history: ConditionIndicator;
  cns_infection_history: ConditionIndicator;
  head_injury_history: ConditionIndicator;
  treated_head_injury: ChhPrevalenceItem;
  any_neurological_history: ChhCompositeIndicator;
  concern_count_distribution: CategoryCount[];
}

export interface ChhSensorySection {
  vision_difficulty: ConditionIndicator;
  uses_glasses: ConditionIndicator;
  hearing_difficulty: ConditionIndicator;
  recurrent_ear_infection: ConditionIndicator;
  any_sensory_concern: ChhCompositeIndicator;
  any_vision_indicator: ChhCompositeIndicator;
}

export interface ChhDevelopmentalSection {
  any_developmental_concern: ConditionIndicator;
  domain_count_distribution: CategoryCount[];
  domain_prevalence: ChhPrevalenceItem[];
  diagnosed_condition: ConditionIndicator;
  concern_without_diagnosis: ChhPrevalenceItem;
}

export interface ChhHospitalisationSection {
  ever_hospitalised: ConditionIndicator;
  hospitalisation_count_summary: ChhNumericSummary;
  recurrent_hospitalisation: ChhPrevalenceItem;
  surgery_or_procedure: ConditionIndicator;
  regular_medication: ConditionIndicator;
  known_allergy: ConditionIndicator;
  allergy_type_prevalence: ChhPrevalenceItem[];
  major_treatment_history: ChhCompositeIndicator;
}

export interface ChhFunctionalSection {
  any_functional_limitation: ConditionIndicator;
  functions_affected_distribution: CategoryCount[];
  function_prevalence: ChhPrevalenceItem[];
  overall_health_distribution: CategoryCount[];
  suboptimal_health: ChhPrevalenceItem;
  poor_health: ChhPrevalenceItem;
}

export interface ChhAssessmentDaySection {
  well_for_assessment: ChhThreeWayBreakdown;
  condition_affecting_performance: ConditionIndicator;
  performance_condition_prevalence: ChhPrevalenceItem[];
  any_assessment_day_concern_count: number;
  any_assessment_day_concern_total: number;
  any_assessment_day_concern_percent: number;
  assessment_decision_distribution: CategoryCount[];
}

export interface ChhAlertSummary {
  no_concern_count: number;
  assessment_concern_count: number;
  assessment_deferred_count: number;
  missing_decision_count: number;
  total: number;
  participants_flagged_for_review: number;
}

export interface ChhDataQuality {
  completed_forms: number;
  partially_completed_forms: number;
  not_started_forms: number;
  total_registered: number;
  checkbox_none_conflicts: Record<string, number>;
  yes_missing_specification: Record<string, number>;
  branched_field_when_parent_no: Record<string, number>;
  dont_know_or_unknown_by_section: Record<string, number>;
  negative_numeric_entries: Record<string, number>;
  health_concern_decision_missing: number;
  duplicate_child_id_records: number;
}

export interface ChhCheckboxBlankGroup {
  label: string;
  field: string;
  count: number;
  record_ids: string[];
}

export interface ChhVerificationFlags {
  tb_without_chronic_condition_count: number;
  tb_without_chronic_condition_ids: string[];
  missing_consultation_description_count: number;
  missing_consultation_description_ids: string[];
  checkbox_blank_on_complete: ChhCheckboxBlankGroup[];
  total_registered: number;
}

export interface ChildHealthHistorySections {
  current_health: ChhCurrentHealthSection;
  recent_illness: ChhRecentIllnessSection;
  chronic_illness: ChhChronicIllnessSection;
  neurological: ChhNeurologicalSection;
  sensory: ChhSensorySection;
  developmental: ChhDevelopmentalSection;
  hospitalisation: ChhHospitalisationSection;
  functional_health: ChhFunctionalSection;
  assessment_day: ChhAssessmentDaySection;
  alerts: ChhAlertSummary;
  data_quality: ChhDataQuality;
  verification_flags: ChhVerificationFlags;
}

export interface HealthScreeningResponse {
  instrument: string;
  completion: InstrumentCompletion;
  named_conditions: ConditionIndicator[];
  general_flags: ConditionIndicator[];
  notes: Record<string, string>;
  chh: ChildHealthHistorySections;
}

export interface ScoredItemSummary {
  key: string;
  label: string;
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  minimum: number | null;
  maximum: number | null;
}

export interface WeeklyActivityDay {
  day: string;
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  minimum: number | null;
  maximum: number | null;
}

export interface PhysicalActivityResponse {
  instrument: string;
  completion: InstrumentCompletion;
  item1_summary: ScoreSummary;
  item8_summary: ScoreSummary;
  total_summary: ScoreSummary;
  total_score_distribution: CategoryCount[];
  item_scores: ScoredItemSummary[];
  weekly_activity: WeeklyActivityDay[];
  item10_exclusion: ConditionIndicator;
  notes: Record<string, string>;
}

export interface MinutesSummary {
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  median: number | null;
  minimum: number | null;
  maximum: number | null;
}

export interface PairedMinutesPoint {
  group: string;
  mean: number | null;
  median: number | null;
  valid_n: number;
}

export interface GroupedMinutesPoint {
  group: string;
  mean: number | null;
  valid_n: number;
}

export interface DeviceMinutes {
  device: string;
  mean_minutes: number | null;
  valid_n: number;
}

export interface ScreenActivityPoint {
  screen_minutes: number;
  activity_minutes: number;
}

export interface DseqCodingScores {
  frequency: ScoreSummary;
  duration: ScoreSummary;
  supervision: ScoreSummary;
  household_rules: ScoreSummary;
}

export interface ScreenTimeResponse {
  instrument: string;
  completion: InstrumentCompletion;
  missing_count: number;
  missing_percent: number;
  coding_scores: DseqCodingScores;

  average_daily_summary: MinutesSummary;
  school_day_summary: MinutesSummary;
  weekend_summary: MinutesSummary;
  difference_summary: MinutesSummary;
  school_vs_weekend: PairedMinutesPoint[];
  screen_time_distribution_minutes: CategoryCount[];
  difference_distribution: CategoryCount[];
  by_age: GroupedMinutesPoint[];
  by_sex: GroupedMinutesPoint[];
  by_device: DeviceMinutes[];

  purpose_distribution: CategoryCount[];
  supervision_distribution: CategoryCount[];
  household_rules_distribution: CategoryCount[];
  household_rules_valid_n: number;

  physical_activity_school_day_summary: MinutesSummary;
  physical_activity_weekend_summary: MinutesSummary;
  physical_activity_school_vs_weekend: PairedMinutesPoint[];
  screen_vs_activity_scatter: ScreenActivityPoint[];

  total_screen_time_distribution: CategoryCount[];
  yes_no_items: CategoryCount[];
  notes: Record<string, string>;
}

export interface SSRSInstrumentSummary {
  instrument: string;
  children_with_any_data: number;
  total_registered: number;
  percent: number;
  completed_count: number;
  avg_frequency_summary: ScoreSummary;
  avg_importance_summary: ScoreSummary;
}

export interface NeurodevelopmentResponse {
  parent: SSRSInstrumentSummary;
  child: SSRSInstrumentSummary;
  teacher: SSRSInstrumentSummary;
  notes: Record<string, string>;
}

export interface DietaryFrequencySegment {
  code: string;
  label: string;
  count: number;
  percent: number;
}

export interface DietaryFoodItem {
  field_label: string;
  segments: DietaryFrequencySegment[];
  valid_n: number;
  missing_n: number;
  percent_valid: number;
}

export interface OtherFoodEntry {
  food_name: string;
  portion: string | null;
  portion_status: "recorded" | "not_applicable" | "not_answered";
  frequency: string | null;
  frequency_status: "recorded" | "not_answered";
}

export interface OtherFoodSpecifiedSummary {
  valid_n: number;
  total: number;
  percent_valid: number;
  entries: OtherFoodEntry[];
}

export interface DietaryIntakeResponse {
  instrument: string;
  completion: InstrumentCompletion;
  items: DietaryFoodItem[];
  other_food_specified: OtherFoodSpecifiedSummary;
  notes: Record<string, string>;
}

export interface AssessmentToolItemStatus {
  key: string;
  label: string;
  done_count: number;
  not_done_count: number;
  valid_n: number;
  completion_percent: number;
}

export interface AssessmentDomainStatus {
  field_count: number;
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean_done: number | null;
  completion_percent: number | null;
}

export interface AssessmentPooledStatus {
  done_count: number;
  not_done_count: number;
  valid_n: number;
  completion_percent: number;
}

export interface AssessmentParticipantStatus {
  done_count: number;
  total: number;
  percent: number;
}

export interface AssessmentToolParticipantStatus {
  child_id: string;
  sangian: boolean;
  vwm: boolean;
  dccs: boolean;
  cd: boolean;
}

export interface AssessmentToolStatusResponse {
  instrument: string;
  completion: InstrumentCompletion;
  sangian: AssessmentDomainStatus;
  vwm: AssessmentDomainStatus;
  overall: AssessmentDomainStatus;
  overall_pooled: AssessmentPooledStatus;
  items: AssessmentToolItemStatus[];
  sangian_participant: AssessmentParticipantStatus;
  vwm_participant: AssessmentParticipantStatus;
  dccs_participant: AssessmentParticipantStatus;
  cd_participant: AssessmentParticipantStatus;
  overall_participant: AssessmentParticipantStatus;
  common_participant_ids: string[];
  participant_statuses: AssessmentToolParticipantStatus[];
}

/** Monthly cumulative Assessment Tool Status "Done" counts, reconstructed
 * from the REDCap Logging API (see `GET /dashboard/assessment-timeline`) -
 * the Assessment Tool Status instrument itself has no completion-date
 * field. `month` is timestamps recorded in REDCap (when a field's value was
 * saved), not when the assessment was actually administered - the UI must
 * label this accordingly, never as "assessment date". */
export interface AssessmentTimelineMonth {
  month: string; // "YYYY-MM"
  sangian: number;
  vwm: number;
  dccs: number;
  cd: number;
}

export interface AssessmentTimelineReconciliationItem {
  timeline: number;
  live: number;
  matches: boolean;
}

export interface AssessmentTimelineResponse {
  /** False when the log had no parseable Assessment Tool Status changes at
   * all - distinct from a REDCap API failure, which rejects the fetch
   * entirely instead. */
  available: boolean;
  /** False when the reconstructed timeline's final month does not match
   * the live `/assessment-tool-status` participant counts - the chart must
   * not be rendered in that case (fall back to the "unavailable" state),
   * per the "do not proceed if it doesn't reconcile" requirement. */
  reconciled: boolean;
  series: AssessmentTimelineMonth[];
  reconciliation: Record<string, AssessmentTimelineReconciliationItem>;
  note: string;
}

export interface ProgressStage {
  key: string;
  label: string;
  description: string;
  count: number;
  percent_of_registered: number;
  percent_of_previous_stage: number | null;
}

export interface ProgressResponse {
  total_registered: number;
  stages: ProgressStage[];
}

// --- Anthropometry Assessment (2026-10-21) - see
// module_analytics.build_anthropometry_analysis for the full field mapping
// and the explicit reason no IAP 2015/WHO growth-reference classification
// is fabricated here. ---
export interface MeasurementSummary {
  valid_n: number;
  missing_n: number;
  total: number;
  percent_valid: number;
  mean: number | null;
  std_dev: number | null;
  median: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  minimum: number | null;
  maximum: number | null;
  histogram: CategoryCount[];
}

export interface AnthropometryClassificationCard {
  key: string;
  label: string;
  flagged_count: number;
  denominator: number;
  reference_standard: string;
  note: string;
}

export interface AnthropometryDemographicBucket {
  label: string;
  count: number;
  percent: number;
}

export interface AnthropometryDataQuality {
  missing_child_id_count: number;
  missing_assessment_date_count: number;
  missing_measurement_counts: Record<string, number>;
  invalid_measurement_counts: Record<string, number>;
  possible_duplicate_count: number;
  possible_duplicate_ids: string[];
}

export interface AnthropometryChildRow {
  child_id: string;
  // Added 2026-11-25 for the Master Tracker's Child Journey panel.
  measurement_date: string | null;
  age_at_assessment: number | null;
  sex: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  muac_cm: number | null;
  head_circumference_cm: number | null;
  waist_circumference_cm: number | null;
  hip_circumference_cm: number | null;
  bmi: number | null;
  height_screening: string;
  weight_screening: string;
  bmi_screening: string;
  reference_used: string;
  screening_note: string;
}

export interface AnthropometryResponse {
  instrument: string;
  completion: InstrumentCompletion;
  unique_children_with_valid_data: number;
  total_assessment_records: number;
  latest_assessment_date: string | null;
  classifications: AnthropometryClassificationCard[];
  height: MeasurementSummary;
  weight: MeasurementSummary;
  bmi: MeasurementSummary;
  muac: MeasurementSummary;
  head_circumference: MeasurementSummary;
  waist_circumference: MeasurementSummary;
  hip_circumference: MeasurementSummary;
  sex_distribution: CategoryCount[];
  age_distribution: AnthropometryDemographicBucket[];
  data_quality: AnthropometryDataQuality;
  rows: AnthropometryChildRow[];
  notes: Record<string, string>;
}

// --- SSRS panel (/ssrs) ---
export interface SsrsFrequencySegment {
  code: string;
  label: string;
  count: number;
  percent: number;
}

export interface SsrsItemDistribution {
  segments: SsrsFrequencySegment[];
  valid_n: number;
}

export interface SsrsItemResponse {
  item_key: string;
  label: string;
  frequency: SsrsItemDistribution;
  importance: SsrsItemDistribution | null;
  very_often_percent: number;
}

export interface SsrsTeacherCompetenceItem {
  item_key: string;
  label: string;
  bands: SsrsFrequencySegment[];
  valid_n: number;
}

export interface SsrsInstrumentSummary {
  completed: number;
  total: number;
  label: string;
}

export interface SsrsAgeBandCompletion {
  band: string;
  parent: number;
  child: number;
  teacher: number;
}

export interface SsrsDataQuality {
  child_id_not_found_count: number;
  form_date_missing_count: number;
  required_items_blank_count: number;
  items_with_comment_count: number;
  domains_not_scored_count: number;
}

export type SsrsRespondent = "parent" | "child" | "teacher";

// --- SSRS raw domain scoring (added 2026-11-03) ---
export interface SsrsScoreHistogramBin {
  label: string;
  count: number;
}

export type SsrsDomainKey = "social_skills" | "problem_behaviours" | "academic_competence";

export interface SsrsDomainScoreSummary {
  domain: string;
  respondent: SsrsRespondent;
  item_count: number;
  minimum: number;
  maximum: number;
  direction: string;
  n_scored: number;
  n_forms: number;
  mean: number | null;
  std_dev: number | null;
  median: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  histogram: SsrsScoreHistogramBin[];
}

export interface SsrsMeanByAgeSexRow {
  band: string;
  male_mean: number | null;
  male_n: number;
  female_mean: number | null;
  female_n: number;
}

export interface SsrsAgreementPoint {
  child_id: string;
  a: number;
  b: number;
}

export interface SsrsAgreementResult {
  n: number;
  correlation: number | null;
  points: SsrsAgreementPoint[];
}

export type SsrsCompare = "parent_vs_teacher" | "parent_vs_child" | "teacher_vs_child";

export type SsrsChildScoreStatus = "scored" | "not_scored" | "no_form";

export interface SsrsChildScoreCell {
  status: SsrsChildScoreStatus;
  score: number | null;
  answered: number;
  total: number;
}

export interface SsrsChildScoreRow {
  child_id: string;
  age_band: string;
  sex: string;
  parent_social: SsrsChildScoreCell;
  parent_problem: SsrsChildScoreCell;
  child_social: SsrsChildScoreCell;
  teacher_social: SsrsChildScoreCell;
  teacher_problem: SsrsChildScoreCell;
  teacher_academic: SsrsChildScoreCell;
}

export interface SsrsChildItemAnswer {
  item_key: string;
  label: string;
  frequency: string | null;
  importance: string | null;
}

export interface SsrsChildRatingAnswer {
  item_key: string;
  label: string;
  rating: string;
}

export interface SsrsChildRespondentDetail {
  items: SsrsChildItemAnswer[];
  ratings: SsrsChildRatingAnswer[];
}

export interface SsrsChildDetailResponse {
  child_id: string;
  parent: SsrsChildRespondentDetail;
  child: SsrsChildRespondentDetail;
  teacher: SsrsChildRespondentDetail;
}

export interface SsrsResponse {
  total_registered: number;
  parent: SsrsInstrumentSummary;
  child: SsrsInstrumentSummary;
  teacher: SsrsInstrumentSummary;
  all_three_complete_count: number;
  completion_by_age_band: SsrsAgeBandCompletion[];
  data_quality: SsrsDataQuality;
  item_responses: Record<SsrsRespondent, SsrsItemResponse[]>;
  teacher_competence: SsrsTeacherCompetenceItem[];
  scores: Record<SsrsRespondent, Partial<Record<SsrsDomainKey, SsrsDomainScoreSummary>>>;
  mean_by_age_sex: Record<SsrsRespondent, SsrsMeanByAgeSexRow[]>;
  agreement: Record<SsrsCompare, SsrsAgreementResult>;
  child_scores: SsrsChildScoreRow[];
}

// --- Child profile (Master Tracker's Child Journey panel, 2026-11-25) ---
export interface ChhConditionValue {
  label: string;
  value: string;
}

export interface ChildHealthHistorySnapshot {
  completion_status: "complete" | "in_progress" | "not_started";
  any_named_condition: boolean | null;
  any_general_flag: boolean | null;
  named_conditions: ChhConditionValue[];
  general_flags: ChhConditionValue[];
}

export interface ChildProfileResponse {
  child_id: string;
  health_history: ChildHealthHistorySnapshot;
  anthropometry: AnthropometryChildRow | null;
}
