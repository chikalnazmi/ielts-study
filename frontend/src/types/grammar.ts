export interface GrammarNoteSentence {
  id: number;
  grammar_note_id: number;
  sentence: string;
  created_at: string;
}

export interface GrammarNote {
  id: number;
  note_date: string;
  topic: string;
  source: string;
  user_explanation: string;
  ai_rule_feedback: string;
  ai_provider: string;
  sentences?: GrammarNoteSentence[];
  created_at: string;
  updated_at: string;
}

export interface GrammarNoteListResponse {
  notes: GrammarNote[];
  counts_by_date: Record<string, number>;
}

export interface RuleCheckResult {
  is_accurate: boolean;
  feedback_id: string;
  missing_points: string[];
  ai_provider: string;
}

export interface GuidedSentenceResult {
  is_correct: boolean;
  context_ok: boolean;
  grammar_ok: boolean;
  hint_id: string;
  ai_provider: string;
}

export interface CreateGrammarNotePayload {
  note_date: string;
  topic: string;
  source: string;
  user_explanation: string;
  ai_rule_feedback: string;
  ai_provider: string;
  sentences: string[];
}

export interface GrammarCategory {
  id: number;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
}

export interface GrammarExample {
  id: number;
  topic_id: number;
  is_correct: boolean;
  sentence_en: string;
  translation_id?: string;
  pattern_highlight?: string;
  error_reason?: string;
  sort_order: number;
}

export interface GrammarCommonMistake {
  id: number;
  topic_id: number;
  title: string;
  wrong_pattern: string;
  right_pattern: string;
  explanation_id: string;
  sort_order: number;
}

export interface GrammarPracticeQuestion {
  id: number;
  topic_id: number;
  question_type: string;
  prompt: string;
  options: string[];
  correct_answer: string;
  explanation_id: string;
  sort_order: number;
}

export interface GrammarReferenceTopic {
  id: number;
  category_id: number;
  category?: GrammarCategory;
  slug: string;
  title: string;
  cefr_level: string;
  cefr_is_estimated: boolean;
  source_type: string;
  source_book: string;
  source_unit: string;
  source_pages: string;
  secondary_source_book?: string;
  secondary_source_unit?: string;
  secondary_source_pages?: string;
  learning_order: number;
  simple_explanation: string;
  usage_function: string;
  core_pattern: string;
  recognition_guide: string;
  confusable_comparison?: string;
  ielts_reading_tip?: string;
  ielts_writing_tip?: string;
  examples?: GrammarExample[];
  common_mistakes?: GrammarCommonMistake[];
  questions?: GrammarPracticeQuestion[];
}

export type DailyQuizQuestionType =
  | "fill_blank"
  | "identify_part"
  | "error_spot"
  | "sentence_choice"
  | string;

export interface GrammarDailyQuizQuestion {
  id: number;
  session_id: number;
  sort_order: number;
  question_type: DailyQuizQuestionType;
  prompt_text: string;
  options_json: string[];
  correct_index: number;
  explanation_id: string;
  user_selected_index: number | null;
  is_correct: boolean | null;
  saved_to_error_insight: boolean;
}

export interface GrammarDailyQuizSession {
  id: number;
  user_id: number;
  topic_id: number;
  quiz_date: string;
  round_number: number;
  ai_provider: string;
  score: number;
  total_questions: number;
  is_completed: boolean;
  questions: GrammarDailyQuizQuestion[];
  created_at: string;
  updated_at: string;
}

export interface DailyQuizSessionResponse {
  session: GrammarDailyQuizSession | null;
}

export interface AnswerDailyQuizResponse {
  question: GrammarDailyQuizQuestion;
  session_id: number;
  score: number;
  answered_count: number;
  total_questions: number;
  is_completed: boolean;
}

export interface SaveQuizToErrorResponse {
  question: GrammarDailyQuizQuestion;
  already_saved: boolean;
}
