export interface VocabNoteSentence {
  id: number;
  vocab_note_id: number;
  sentence: string;
  created_at: string;
}

export interface VocabNote {
  id: number;
  note_date: string;
  word: string;
  part_of_speech: string;
  phonetic: string;
  user_meaning: string;
  ai_meaning_feedback: string;
  ai_provider: string;
  sentences?: VocabNoteSentence[];
  created_at: string;
  updated_at: string;
}

export interface VocabNoteListResponse {
  notes: VocabNote[];
  counts_by_date: Record<string, number>;
}

export interface VocabMeaningCheckResult {
  is_accurate: boolean;
  part_of_speech: string;
  phonetic: string;
  feedback_id: string;
  ai_provider: string;
}

export interface CreateVocabNotePayload {
  note_date: string;
  word: string;
  part_of_speech: string;
  phonetic: string;
  user_meaning: string;
  ai_meaning_feedback: string;
  ai_provider: string;
  sentences: string[];
}
