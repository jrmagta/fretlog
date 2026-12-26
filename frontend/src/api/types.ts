export interface Session {
  id: number;
  date: string;
  duration_minutes: number;
  notes: string | null;
  reference_url: string | null;
  created_at: string;
  songs?: Song[];
  techniques?: Technique[];
}

export interface Song {
  id: number;
  title: string;
  artist: string | null;
  album: string | null;
  cover_art_url: string | null;
  reference_url: string | null;
  created_at: string;
}

export interface Technique {
  id: number;
  name: string;
  category: string | null;
  reference_url: string | null;
  created_at: string;
}

export interface SessionsPage {
  data: Session[];
  total: number;
  limit: number;
  offset: number;
}

export interface Stats {
  streak_days: number;
  week_minutes: number;
  month_minutes: number;
}

export interface CreateSessionInput {
  date?: string;
  duration_minutes: number;
  notes?: string;
  reference_url?: string;
  song_ids?: number[];
  technique_ids?: number[];
  retry_key?: string; // used only when creating
}

export interface UpdateSessionInput extends CreateSessionInput {
  date: string;
}

export interface CreateSongInput {
  title: string;
  artist?: string;
  album?: string;
  cover_art_url?: string;
  reference_url?: string;
}

export interface CreateTechniqueInput {
  name: string;
  category?: string;
  reference_url?: string;
}

// A tab holds either pasted text (content) or a link (url), never both
export interface Tab {
  id: number;
  song_id: number;
  name: string;
  content: string | null;
  url: string | null;
  tuning: string | null;
  capo: number | null;
  notes: string | null;
  created_at: string;
}

export interface TabInput {
  name: string;
  content?: string;
  url?: string;
  tuning?: string;
  capo?: number;
  notes?: string;
}
