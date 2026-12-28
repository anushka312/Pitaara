export type CircleType = "family" | "friends" | "direct";
export type CircleMemberStatus = "invited" | "joined";
export type RecapDay =
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";
export type PostKind = "voice" | "text";
export type PostDelivery = "now" | "recap";
export type PostStatus = "draft" | "shared";
export type PostTranslationStatus = "none" | "processing" | "ready" | "unavailable";

export interface UserProfile {
  id: string;
  auth_id: string;
  username: string;
  name: string;
  age: number | null;
  gender: string | null;
  phone: string | null;
  photo_path: string | null;
  language: string;
  style: string;
  speech_pace: number;
  voice_id: string | null;
  voice_consent_at: string | null;
}

export interface Circle {
  id: string;
  name: string | null;
  type: CircleType;
  invite_code: string;
  created_by: string | null;
  recap_day: RecapDay;
  recap_time: string; // HH:MM:SS
  timezone: string;
}

export interface CircleMember {
  circle_id: string;
  user_id: string;
  role: string;
  status: CircleMemberStatus;
  joined_at: string | null;
}

export interface Post {
  id: string;
  circle_id: string;
  sender_id: string;
  reply_to: string | null;
  kind: PostKind;
  audio_path: string | null;
  photo_path: string | null;
  original_text: string | null;
  original_language: string | null;
  delivery: PostDelivery;
  release_at: string | null;
  status: PostStatus;
  translation_status?: PostTranslationStatus | null;
  translation_error?: string | null;
  created_at: string;
}

export interface Translation {
  id: string;
  post_id: string;
  language: string;
  style: string;
  speech_pace: number;
  text: string | null;
  audio_path: string | null;
}

export interface SaveRecord {
  user_id: string;
  post_id: string;
  created_at: string;
}
