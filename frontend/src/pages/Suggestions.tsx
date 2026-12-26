import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { songsApi } from '../api/songs';
import { suggestionsApi, type Preferences, type SuggestionContext } from '../api/suggestions';
import { chooseSources, findSuggestions, SongIndex, type Found, type Suggestion } from '../utils/suggest';
import type { Song } from '../api/types';
import './Library.css';
import './Suggestions.css';

// Genre names as iTunes reports them
const GENRES = [
  'Alternative', 'Blues', 'Classical', 'Country', 'Electronic', 'Folk', 'Hip-Hop/Rap', 'Jazz',
  'Latin', 'Metal', 'Pop', 'R&B/Soul', 'Reggae', 'Rock', 'Singer/Songwriter', 'Soundtrack',
];

const SHOWN = 12;

interface FormProps {
  saved: Preferences | null;
  onSave: (preferences: Preferences) => Promise<void>;
  onCancel: () => void;
}

function PreferencesForm({ saved, onSave, onCancel }: FormProps) {
  const [artists, setArtists] = useState(saved?.artists.join('\n') ?? '');
  const [genres, setGenres] = useState(saved?.genres ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(preferences: Preferences) {
    setSaving(true);
    setError(null);
    try {
      await onSave(preferences);
    } catch (err) {
      setError(`Could not save: ${(err as Error).message}`);
      setSaving(false);
    }
  }

  return (
    <form
      className="library-add-form"
      onSubmit={e => {
        e.preventDefault();
        save({ artists: artists.split('\n').map(a => a.trim()).filter(Boolean), genres });
      }}
    >
      <div className="field">
        <label className="field-label" htmlFor="favorite-artists">Favorite artists</label>
        <textarea
          id="favorite-artists"
          className="field-input"
          rows={4}
          placeholder="One artist per line"
          value={artists}
          onChange={e => setArtists(e.target.value)}
        />
      </div>

      <fieldset className="suggestion-genres">
        <legend className="field-label">Favorite genres</legend>
        {GENRES.map(genre => (
          <label key={genre}>
            <input
              type="checkbox"
              checked={genres.includes(genre)}
              onChange={e => setGenres(chosen =>
                e.target.checked ? [...chosen, genre] : chosen.filter(g => g !== genre)
              )}
            />
            {genre}
          </label>
        ))}
      </fieldset>

      {error && <p className="save-error" role="alert">{error}</p>}

      <div className="library-form-actions">
        <button type="submit" className="submit-btn" disabled={saving}>Save</button>
        {saved ? (
          <button type="button" className="cancel-link" onClick={onCancel}>Cancel</button>
        ) : (
          <button type="button" className="cancel-link" disabled={saving} onClick={() => save({ artists: [], genres: [] })}>
            Skip
          </button>
        )}
      </div>
    </form>
  );
}

type Loaded =
  | { status: 'loading' | 'failed' }
  | { status: 'ready'; context: SuggestionContext; library: Song[] };

export default function Suggestions() {
  const [loaded, setLoaded] = useState<Loaded>({ status: 'loading' });
  const [found, setFound] = useState<Found | null>(null);
  const [editing, setEditing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Suggestion | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([suggestionsApi.context(), songsApi.list()])
      .then(([context, library]) => setLoaded({ status: 'ready', context, library }))
      .catch(() => setLoaded({ status: 'failed' }));
  }, []);

  const preferences = loaded.status === 'ready' ? loaded.context.preferences : null;
  const history = loaded.status === 'ready' ? loaded.context.history_artists : undefined;

  // Searches again when the preferences change, not when a pick is added or dismissed
  useEffect(() => {
    if (!preferences || !history) return;
    let stale = false;
    setFound(null);
    findSuggestions(preferences, chooseSources(preferences.artists, history))
      .then(result => { if (!stale) setFound(result); });
    return () => { stale = true; };
  }, [preferences, history, attempt]);

  const library = loaded.status === 'ready' ? loaded.library : undefined;
  const dismissed = loaded.status === 'ready' ? loaded.context.dismissed : undefined;
  const shown = useMemo(() => {
    if (!found || !library || !dismissed) return [];
    const known = new SongIndex([...library, ...dismissed]);
    return found.suggestions.filter(s => !known.has(s.keys)).slice(0, SHOWN);
  }, [found, library, dismissed]);

  async function savePreferences(next: Preferences) {
    const saved = await suggestionsApi.savePreferences(next);
    setLoaded(l => l.status === 'ready' ? { ...l, context: { ...l.context, preferences: saved } } : l);
    setEditing(false);
  }

  async function act(pick: Suggestion, action: () => Promise<void>) {
    setBusy(pick);
    setNotice(null);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(`Could not save: ${(err as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  const add = (pick: Suggestion) => act(pick, async () => {
    const song = await songsApi.create({
      title: pick.title,
      artist: pick.artist,
      album: pick.album ?? undefined,
      cover_art_url: pick.cover_art_url,
    });
    setLoaded(l => l.status === 'ready' ? { ...l, library: [...l.library, song] } : l);
    setNotice(`Added ${pick.title} to your library.`);
  });

  const dismiss = (pick: Suggestion) => act(pick, async () => {
    const song = { title: pick.title, artist: pick.artist };
    await suggestionsApi.dismiss(song);
    setLoaded(l => l.status === 'ready'
      ? { ...l, context: { ...l.context, dismissed: [...l.context.dismissed, song] } }
      : l);
  });

  function results() {
    if (loaded.status !== 'ready') return null;
    if (!loaded.context.preferences) return null;

    if (!found) return <div className="sessions-empty">Searching…</div>;
    if (found.searches === 0) {
      return (
        <p className="sessions-empty" role="status">
          Nothing to go on yet. Add favorite artists or genres in your preferences, or log a
          session with a song that has an artist.
        </p>
      );
    }

    const retry = (
      <button type="button" className="library-add-toggle" onClick={() => setAttempt(a => a + 1)}>
        Try again
      </button>
    );

    if (found.failed === found.searches) {
      return (
        <div className="sessions-empty">
          <p role="status">Could not reach iTunes. Try again in a minute.</p>
          {retry}
        </div>
      );
    }

    return (
      <>
        {found.failed > 0 && <p className="save-error">Some iTunes searches failed. {retry}</p>}
        {shown.length === 0 && (
          <p className="sessions-empty" role="status">
            No new songs found. Try adding more artists or genres.
          </p>
        )}
        <div className="library-list">
          {shown.map(pick => (
            <article
              key={`${pick.artist}\n${pick.title}`}
              className="library-row"
              aria-label={`${pick.title} by ${pick.artist}`}
            >
              <div className="library-row-main">
                <img className="library-thumb" src={pick.thumbnail} alt="" />
                <div className="suggestion-body">
                  <span className="library-primary">{pick.title}</span>
                  <span className="library-secondary">{[pick.artist, pick.album].filter(Boolean).join(' · ')}</span>
                  <span className="suggestion-reason">{pick.reason}</span>
                </div>
                <div className="suggestion-actions">
                  <button type="button" className="library-add-toggle" disabled={busy !== null} onClick={() => add(pick)}>
                    Add to library
                  </button>
                  <button type="button" className="cancel-link" disabled={busy !== null} onClick={() => dismiss(pick)}>
                    Not for me
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="library-page">
      <header className="library-header">
        <Link to="/" className="history-wordmark">
          <span className="wordmark-accent">F</span>RETLOG
        </Link>
        <nav className="library-nav">
          <Link to="/sessions" className="library-nav-link">History</Link>
          <Link to="/songs" className="library-nav-link">Songs</Link>
          <Link to="/techniques" className="library-nav-link">Techniques</Link>
        </nav>
      </header>

      <div className="library-content">
        <div className="library-title-row">
          <h1 className="history-title">Suggestions</h1>
          {preferences && !editing && (
            <button type="button" className="library-add-toggle" onClick={() => setEditing(true)}>
              Edit preferences
            </button>
          )}
        </div>

        {loaded.status === 'loading' && <div className="sessions-empty">Loading…</div>}
        {loaded.status === 'failed' && (
          <p className="save-error" role="alert">Could not load suggestions. Reload the page to try again.</p>
        )}
        {loaded.status === 'ready' && (!preferences || editing) && (
          <PreferencesForm saved={preferences} onSave={savePreferences} onCancel={() => setEditing(false)} />
        )}

        {notice && <p className="suggestion-notice" role="status">{notice}</p>}
        {error && <p className="save-error" role="alert">{error}</p>}
        {results()}
      </div>
    </div>
  );
}
