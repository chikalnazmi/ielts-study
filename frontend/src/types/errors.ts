export interface ErrorInsightSentence {
  id: number;
  error_insight_id: number;
  sentence: string;
  created_at: string;
}

export interface ErrorInsight {
  id: number;
  log_date: string;
  source_type: "screenshot_ocr" | "text";
  category: string;
  question_text: string;
  user_wrong_answer: string;
  correct_answer: string;
  ai_explanation: string;
  target_pattern: string;
  practice_instruction: string;
  ai_predicted_reason: string;
  is_reason_accurate: boolean;
  user_actual_reason: string;
  personal_takeaway: string;
  ai_provider: string;
  sentences?: ErrorInsightSentence[];
  created_at: string;
  updated_at: string;
}

export interface AnalyzeErrorResult {
  source_type: "screenshot_ocr" | "text";
  question_text: string;
  user_wrong_answer: string;
  correct_answer: string;
  category: string;
  ai_explanation: string;
  target_pattern: string;
  practice_instruction: string;
  ai_predicted_reason: string;
  ai_provider: string;
}

export interface TrendDayPoint {
  date: string;
  count: number;
}

export interface CategoryBreakdownItem {
  category: string;
  count: number;
  percentage: number;
}

export interface ErrorInsightListResponse {
  items: ErrorInsight[];
  counts_by_date: Record<string, number>;
  trend_7_days: TrendDayPoint[];
  category_breakdown: CategoryBreakdownItem[];
}

export interface CreateErrorInsightPayload {
  log_date: string;
  source_type: "screenshot_ocr" | "text";
  category: string;
  question_text: string;
  user_wrong_answer: string;
  correct_answer: string;
  ai_explanation: string;
  target_pattern: string;
  practice_instruction: string;
  ai_predicted_reason: string;
  is_reason_accurate: boolean;
  user_actual_reason: string;
  personal_takeaway: string;
  ai_provider: string;
  sentences: string[];
}

export interface UpdateErrorInsightPayload {
  category?: string;
  question_text?: string;
  user_wrong_answer?: string;
  correct_answer?: string;
  ai_explanation?: string;
  target_pattern?: string;
  practice_instruction?: string;
  ai_predicted_reason?: string;
  is_reason_accurate?: boolean;
  user_actual_reason?: string;
  personal_takeaway?: string;
}

export const ERROR_CATEGORIES = [
  "Tenses",
  "Prepositions",
  "Connectors",
  "Passive Voice",
  "Clauses",
  "Articles & Determiners",
  "Subject-Verb Agreement",
  "Vocabulary",
  "Lainnya",
] as const;
