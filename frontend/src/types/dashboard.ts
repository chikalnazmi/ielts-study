export type PeriodRange = "daily" | "weekly" | "monthly";

export interface DailyTarget {
  id: number;
  estudyme_packets: number;
  stimuler_minutes: number;
  grammar_notes: number;
  vocab_words: number;
  updated_at: string;
}

export interface UpdateTargetPayload {
  estudyme_packets: number;
  stimuler_minutes: number;
  grammar_notes: number;
  vocab_words: number;
}

export interface PeriodMetrics {
  estudyme_packets: number;
  stimuler_minutes: number;
  grammar_notes: number;
  vocab_words: number;
  error_insights: number;
}

export interface DashboardSummary {
  range: PeriodRange;
  reference_date: string;
  start_date: string;
  end_date: string;
  metrics: PeriodMetrics;
  today_date: string;
  today_metrics: PeriodMetrics;
  daily_targets: DailyTarget;
}

export type ProgressUnit = "paket" | "menit";

export interface DailyProgressItem {
  id: number;
  progress_log_id: number;
  count: number;
  unit: ProgressUnit;
  activity_name: string;
  created_at: string;
}

export interface DailyProgressLog {
  id: number;
  log_date: string;
  notes: string;
  items: DailyProgressItem[];
  created_at: string;
  updated_at: string;
}

export interface AppendProgressItemPayload {
  count: number;
  unit: ProgressUnit;
  activity_name: string;
}

export interface AppendProgressPayload {
  log_date: string;
  items: AppendProgressItemPayload[];
  notes: string;
}
