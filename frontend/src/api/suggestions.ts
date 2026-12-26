import { api } from './client';

export interface Preferences {
  artists: string[];
  genres: string[];
}

export interface HistoryArtist {
  artist: string;
  last_practiced: string; // YYYY-MM-DD
}

export interface DismissedSong {
  title: string;
  artist: string;
}

export interface SuggestionContext {
  preferences: Preferences | null; // null until the questions are answered or skipped
  history_artists: HistoryArtist[]; // most recently practiced first
  dismissed: DismissedSong[];
}

export const suggestionsApi = {
  context: () => api.get<SuggestionContext>('/suggestions/context'),
  savePreferences: (preferences: Preferences) =>
    api.put<Preferences>('/suggestions/preferences', preferences),
  dismiss: (song: DismissedSong) => api.post<void>('/suggestions/dismissed', song),
};
