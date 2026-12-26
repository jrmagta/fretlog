import { fullSizeArt, searchSongs, type SearchResult } from '../api/itunes';
import type { HistoryArtist, Preferences } from '../api/suggestions';

// Each artist is one iTunes request, and Apple limits how many may be made a minute
const MAX_ARTISTS = 10;

export interface Source {
  artist: string;
  favorite: boolean;
  lastPracticed: string | null;
}

export interface Suggestion {
  title: string;
  artist: string;
  album: string | null;
  cover_art_url: string;
  thumbnail: string;
  reason: string;
}

interface SongName {
  title: string;
  artist: string | null;
}

// ── Comparing names ──────────────────────────────────────────────────────────

function fold(text: string) {
  const plain = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return plain || text.trim().toLowerCase();
}

const artistKey = (artist: string) => fold(artist).replace(/^the /, '');

// The whole credit, and each artist in a shared one such as "A & B" or "A feat. B"
const artistKeys = (credit: string) =>
  [credit, ...credit.split(/\s*(?:&|,|\bfeat\.|\bfeaturing\b)\s*/i)].filter(Boolean).map(artistKey);

// iTunes lists releases of one recording as "Song (Remastered 2009)", "Song - Live" and so on
const VERSION = String.raw`\b(?:remaster(?:ed)?|live|version|edit|mix|mono|stereo|demo|bonus|feat)\b`;
const titleKey = (title: string) => fold(
  title
    .replace(new RegExp(String.raw`\s*[([][^)\]]*${VERSION}[^)\]]*[)\]]`, 'gi'), '')
    .replace(new RegExp(String.raw`\s+-\s+.*${VERSION}.*$`, 'i'), '')
);

// A song without an artist, such as one added while logging a session, matches by title
export function isSameSong(known: SongName, pick: { title: string; artist: string }) {
  if (titleKey(known.title) !== titleKey(pick.title)) return false;
  if (!known.artist?.trim()) return true;
  const picked = artistKeys(pick.artist);
  return artistKeys(known.artist).some(k => picked.includes(k));
}

// ── Choosing what to search for ──────────────────────────────────────────────

// Takes turns between favorites and history, so that neither crowds out the other
export function chooseSources(favorites: string[], history: HistoryArtist[]): Source[] {
  const sources = new Map<string, Source>();
  const source = (artist: string) => {
    const key = artistKey(artist);
    const found = sources.get(key) ?? { artist, favorite: false, lastPracticed: null };
    sources.set(key, found);
    return found;
  };
  for (let i = 0; i < Math.max(favorites.length, history.length); i++) {
    if (favorites[i]) source(favorites[i]).favorite = true;
    if (history[i]) source(history[i].artist).lastPracticed ??= history[i].last_practiced;
  }
  return [...sources.values()].slice(0, MAX_ARTISTS);
}

// ── Searching and ranking ────────────────────────────────────────────────────

function practicedOn(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function artistReason({ artist, favorite, lastPracticed }: Source) {
  const practiced = lastPracticed && `practiced ${favorite ? 'them' : artist} on ${practicedOn(lastPracticed)}`;
  if (!favorite) return `You ${practiced}`;
  return `${artist} is one of your favorite artists${practiced ? ` and you ${practiced}` : ''}`;
}

const chosenGenre = (result: SearchResult, genres: string[]) => {
  const found = ` ${fold(result.primaryGenreName ?? '')} `;
  return genres.find(g => found.includes(` ${fold(g)} `));
};

function toSuggestion(r: SearchResult, reason: string): Suggestion[] {
  return r.trackName && r.artistName && r.artworkUrl100
    ? [{
        title: r.trackName,
        artist: r.artistName,
        album: r.collectionName ?? null,
        cover_art_url: fullSizeArt(r.artworkUrl100),
        thumbnail: r.artworkUrl100,
        reason,
      }]
    : [];
}

function unique(suggestions: Suggestion[]) {
  return suggestions.filter((s, i) => !suggestions.slice(0, i).some(earlier => isSameSong(earlier, s)));
}

async function byArtist(source: Source, genres: string[]) {
  const results = await searchSongs({ term: source.artist, attribute: 'artistTerm', limit: '25' });
  const key = artistKey(source.artist);
  return results
    .filter(r => r.artistName && artistKeys(r.artistName).includes(key))
    .flatMap(r => {
      const genre = chosenGenre(r, genres);
      const reason = artistReason(source) + (genre ? `; matches your genre ${genre}` : '');
      return toSuggestion(r, reason).map(suggestion => ({ suggestion, inGenre: Boolean(genre) }));
    });
}

// iTunes cannot search by genre alone, so this searches for the word and keeps the matches
async function byGenre(genre: string) {
  const results = await searchSongs({ term: genre, limit: '200' });
  return results
    .filter(r => chosenGenre(r, [genre]))
    .flatMap(r => toSuggestion(r, `Matches your genre ${genre}`))
    .map(suggestion => ({ suggestion, inGenre: true }));
}

export interface Found {
  suggestions: Suggestion[];
  searches: number;
  failed: number;
}

export async function findSuggestions({ genres }: Preferences, sources: Source[]): Promise<Found> {
  const settled = await Promise.allSettled(
    sources.length > 0 ? sources.map(s => byArtist(s, genres)) : genres.map(byGenre)
  );
  const lists = settled.flatMap(s => s.status === 'fulfilled' ? [s.value] : []);

  // One from each list in turn, in the order the lists were searched
  const turns = [];
  for (let i = 0; lists.some(list => i < list.length); i++) {
    for (const list of lists) if (i < list.length) turns.push(list[i]);
  }
  turns.sort((a, b) => Number(b.inGenre) - Number(a.inGenre)); // stable

  return {
    suggestions: unique(turns.map(t => t.suggestion)),
    searches: settled.length,
    failed: settled.length - lists.length,
  };
}
