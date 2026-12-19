export type UserRole = "admin" | "user";

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  created_at: string;
  updated_at?: string;
}

export interface AuthSessionResponse {
  token: string;
  user: AuthUser;
}

export interface UserWithStats {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  progress_days: number;
  grammar_notes: number;
  error_insights: number;
  vocab_notes: number;
  created_at: string;
}
