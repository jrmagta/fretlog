// The running practice, kept on the device so that it survives a page reload
export interface Practice {
  startedAt: number; // milliseconds since 1970
  songIds: number[];
  retryKey?: string; // missing from a practice saved by an older version
}

const KEY = 'fretlog.practice';

export function loadPractice(): Practice | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!Number.isFinite(saved?.startedAt) || !Array.isArray(saved.songIds)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function savePractice(practice: Practice | null) {
  if (practice) localStorage.setItem(KEY, JSON.stringify(practice));
  else localStorage.removeItem(KEY);
}
