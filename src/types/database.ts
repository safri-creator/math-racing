export type UserRole = "super_admin" | "teacher" | "student";
export type EventStatus = "draft" | "waiting" | "scheduled" | "active" | "paused" | "finished" | "cancelled";
export type Difficulty = "turbo" | "atraksi" | "kecepatan";
export interface Profile {
  id: string; email: string; username: string | null; full_name: string;
  role: UserRole; school_id: string | null; class_name: string | null;
  avatar_url: string | null; created_at: string;
}
export interface RacingEvent {
  id: string; teacher_id: string; title: string; description: string | null;
  code: string; status: EventStatus; starts_at: string | null; ends_at: string | null;
  duration_minutes: number; created_at: string;
}
export interface RaceParticipant {
  id: string; event_id: string; student_id: string; display_name: string;
  score: number; correct_count: number; wrong_count: number; progress: number;
  status: "waiting" | "playing" | "finished" | "disqualified" | "disconnected";
}
