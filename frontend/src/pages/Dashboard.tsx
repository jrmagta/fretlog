import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { sessionsApi } from '../api/sessions';
import { songsApi } from '../api/songs';
import { techniquesApi } from '../api/techniques';
import type { Session, Stats, Song, Technique } from '../api/types';
import { localDate, parseDateStrip, formatMinutes, formatElapsed } from '../utils/dates';
import { loadPractice, savePractice } from '../utils/practice';
import { newRetryKey } from '../utils/retryKey';
import LibraryPicker from '../components/LibraryPicker';
import SongTabs from '../components/SongTabs';
import './Dashboard.css';

function secondsSince(startedAt: number): number {
  return Math.floor((Date.now() - startedAt) / 1000);
}

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Shared library data (used by both overlay and quick log)
  const [songs, setSongs] = useState<Song[]>([]);
  const [techniques, setTechniques] = useState<Technique[]>([]);

  // Practice: set from Start Practice until the session is saved or discarded
  const [savedPractice] = useState(loadPractice);
  const [startedAt, setStartedAt] = useState(savedPractice?.startedAt ?? null);
  const [selectedSongIds, setSelectedSongIds] = useState(savedPractice?.songIds ?? []);
  const [elapsed, setElapsed] = useState(startedAt === null ? 0 : secondsSince(startedAt));
  // Kept with the practice, so that retrying its save after a reload cannot add it twice
  const [practiceKey, setPracticeKey] = useState(() => savedPractice?.retryKey ?? newRetryKey());

  // End-session overlay
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [overlayDuration, setOverlayDuration] = useState(0);
  const [overlayDate, setOverlayDate] = useState('');
  const [selectedTechIds, setSelectedTechIds] = useState<number[]>([]);
  const [overlayNotes, setOverlayNotes] = useState('');
  const [overlayRefUrl, setOverlayRefUrl] = useState('');
  const [overlaySaving, setOverlaySaving] = useState(false);
  const [overlayError, setOverlayError] = useState('');

  const timerActive = startedAt !== null && !overlayOpen;

  // Quick log
  const today = localDate();
  const [form, setForm] = useState({
    date: today,
    duration_minutes: '',
    notes: '',
    reference_url: '',
  });
  const [quickSongIds, setQuickSongIds] = useState<number[]>([]);
  const [quickTechIds, setQuickTechIds] = useState<number[]>([]);
  const [quickKey, setQuickKey] = useState(newRetryKey);
  const [submitting, setSubmitting] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [justSaved, setJustSaved] = useState<'timer' | 'form' | null>(null);

  useEffect(() => {
    loadData("Couldn't load your practice data.");
  }, []);

  useEffect(() => {
    if (!timerActive) return;
    const interval = setInterval(() => setElapsed(secondsSince(startedAt!)), 1000);
    return () => clearInterval(interval);
  }, [timerActive, startedAt]);

  useEffect(() => {
    savePractice(startedAt === null ? null : { startedAt, songIds: selectedSongIds, retryKey: practiceKey });
  }, [startedAt, selectedSongIds, practiceKey]);

  // Never throws: a failed refresh after a save must not look like a failed save
  async function loadData(failureMessage: string) {
    try {
      const [statsData, sessionsData, songsData, techniquesData] = await Promise.all([
        sessionsApi.stats(localDate()),
        sessionsApi.list(5, 0),
        songsApi.list(),
        techniquesApi.list(),
      ]);
      setStats(statsData);
      setSessions(sessionsData.data);
      setSongs(songsData);
      setTechniques(techniquesData);
      // A restored practice may name a song since deleted, which the picker cannot show
      setSelectedSongIds(ids => ids.filter(id => songsData.some(s => s.id === id)));
      setLoadError('');
    } catch {
      setLoadError(`${failureMessage} Reload the page to try again.`);
    } finally {
      setLoading(false);
    }
  }

  function flashSaved(source: 'timer' | 'form') {
    setJustSaved(source);
    setTimeout(() => setJustSaved(null), 2200);
  }

  // ── Shared library helpers ─────────────────────────────────────────────

  async function addNewSong(title: string): Promise<Song> {
    const song = await songsApi.create({ title });
    setSongs(prev => [...prev, song].sort((a, b) => a.title.localeCompare(b.title)));
    return song;
  }

  async function addNewTechnique(name: string): Promise<Technique> {
    const tech = await techniquesApi.create({ name });
    setTechniques(prev => [...prev, tech].sort((a, b) => a.name.localeCompare(b.name)));
    return tech;
  }

  // ── Timer ──────────────────────────────────────────────────────────────

  function startTimer() {
    setStartedAt(Date.now());
    setElapsed(0);
  }

  function toggleSong(id: number) {
    setSelectedSongIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  async function createSelectedSong(title: string) {
    const song = await addNewSong(title);
    setSelectedSongIds(prev => [...prev, song.id]);
  }

  function stopTimer() {
    // Counted afresh: phones pause the interval while the screen is off
    const seconds = secondsSince(startedAt!);
    const duration = Math.max(1, Math.round(seconds / 60));
    const date = localDate(new Date(startedAt!));

    setElapsed(seconds);

    setOverlayDuration(duration);
    setOverlayDate(date);
    setOverlayNotes('');
    setOverlayRefUrl('');
    setSelectedTechIds([]);
    setOverlayError('');
    setOverlayOpen(true);
  }

  function resetTimer() {
    setElapsed(0);
    setStartedAt(null);
    setSelectedSongIds([]);
    setPracticeKey(newRetryKey());
  }

  async function handleOverlaySave() {
    setOverlaySaving(true);
    setOverlayError('');
    try {
      await sessionsApi.create({
        date: overlayDate,
        duration_minutes: overlayDuration,
        notes: overlayNotes || undefined,
        reference_url: overlayRefUrl || undefined,
        song_ids: selectedSongIds,
        technique_ids: selectedTechIds,
        retry_key: practiceKey,
      });
    } catch (err) {
      setOverlayError(`Couldn't save the session: ${(err as Error).message}`);
      return;
    } finally {
      setOverlaySaving(false);
    }
    setOverlayOpen(false);
    resetTimer();
    flashSaved('timer');
    await loadData("Saved, but the lists couldn't be refreshed.");
  }

  function handleOverlayDiscard() {
    setOverlayOpen(false);
    resetTimer();
  }

  // ── Quick log ──────────────────────────────────────────────────────────

  async function handleQuickLog(e: React.FormEvent) {
    e.preventDefault();
    const mins = parseInt(form.duration_minutes);
    if (!mins || mins < 1) return;

    setSubmitting(true);
    setQuickError('');
    try {
      await sessionsApi.create({
        date: form.date,
        duration_minutes: mins,
        notes: form.notes || undefined,
        reference_url: form.reference_url || undefined,
        song_ids: quickSongIds,
        technique_ids: quickTechIds,
        retry_key: quickKey,
      });
    } catch (err) {
      setQuickError(`Couldn't save the session: ${(err as Error).message}`);
      return;
    } finally {
      setSubmitting(false);
    }
    setForm({ date: today, duration_minutes: '', notes: '', reference_url: '' });
    setQuickSongIds([]);
    setQuickTechIds([]);
    setQuickKey(newRetryKey());
    flashSaved('form');
    await loadData("Saved, but the lists couldn't be refreshed.");
  }

  // ── Render ─────────────────────────────────────────────────────────────

  return (
    <div className="dashboard">

      {/* ── End-session overlay ── */}
      {overlayOpen && (
        <div className="overlay-backdrop" role="dialog" aria-modal="true" aria-label="End session">
          <div className="overlay-panel">
            <h2 className="overlay-title">End Session</h2>

            <div className="overlay-meta">
              <div className="overlay-meta-item">
                <span className="overlay-meta-label">Duration</span>
                <span className="overlay-meta-value">{formatMinutes(overlayDuration)}</span>
              </div>
              <div className="overlay-meta-item">
                <span className="overlay-meta-label">Date</span>
                <span className="overlay-meta-value">{overlayDate}</span>
              </div>
            </div>

            <LibraryPicker
              heading="Songs"
              items={songs.map(s => ({ id: s.id, label: s.title }))}
              selectedIds={selectedSongIds}
              onToggle={toggleSong}
              onCreate={createSelectedSong}
              createPlaceholder="Add a song…"
            />

            <LibraryPicker
              heading="Techniques"
              items={techniques.map(t => ({ id: t.id, label: t.name }))}
              selectedIds={selectedTechIds}
              onToggle={id => setSelectedTechIds(prev =>
                prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
              )}
              onCreate={async name => {
                const tech = await addNewTechnique(name);
                setSelectedTechIds(prev => [...prev, tech.id]);
              }}
              createPlaceholder="Add a technique…"
            />

            <div className="field overlay-field">
              <label className="field-label" htmlFor="ov-notes">Notes</label>
              <input
                id="ov-notes"
                type="text"
                className="field-input"
                placeholder="What did you work on?"
                value={overlayNotes}
                onChange={e => setOverlayNotes(e.target.value)}
              />
            </div>

            <div className="field overlay-field">
              <label className="field-label" htmlFor="ov-url">Reference URL</label>
              <input
                id="ov-url"
                type="url"
                className="field-input"
                placeholder="https://…"
                value={overlayRefUrl}
                onChange={e => setOverlayRefUrl(e.target.value)}
              />
            </div>

            {overlayError && <div className="save-error" role="alert">{overlayError}</div>}

            <div className="overlay-actions">
              <button
                className="overlay-save-btn"
                onClick={handleOverlaySave}
                disabled={overlaySaving}
              >
                {overlaySaving ? 'Saving…' : 'Save Session'}
              </button>
              <button
                className="overlay-discard-btn"
                onClick={handleOverlayDiscard}
                disabled={overlaySaving}
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Header ── */}
      <header className="dash-header">
        <div className="wordmark">
          <span className="wordmark-accent">F</span>RETLOG
          <div className="wordmark-sub">practice tracker</div>
        </div>

        <div className="stats-cluster">
          <div className="stat-item">
            <div className="stat-value">
              {stats === null ? '—' : stats.streak_days}
              {stats !== null && stats.streak_days > 0 && (
                <span className="streak-pip" aria-hidden>●</span>
              )}
            </div>
            <div className="stat-label">day streak</div>
          </div>

          <div className="stat-divider" aria-hidden />

          <div className="stat-item">
            <div className="stat-value">
              {stats === null ? '—' : formatMinutes(stats.week_minutes)}
            </div>
            <div className="stat-label">this week</div>
          </div>

          <div className="stat-divider" aria-hidden />

          <div className="stat-item">
            <div className="stat-value">
              {stats === null ? '—' : formatMinutes(stats.month_minutes)}
            </div>
            <div className="stat-label">this month</div>
          </div>
        </div>
      </header>

      {/* ── Main grid ── */}
      <div className="main-grid">

        {/* ── Left: Timer + Quick log ── */}
        <aside className="left-panel">

          {/* Timer */}
          <div className={`timer-card${timerActive ? ' timer-active' : ''}`}>
            <div className="timer-state-label">
              {timerActive ? 'Practicing' : 'Ready'}
            </div>
            <div className="timer-display">{formatElapsed(elapsed)}</div>
            <button
              className={`timer-btn ${timerActive ? 'timer-btn-stop' : 'timer-btn-start'}`}
              onClick={timerActive ? stopTimer : startTimer}
            >
              {timerActive ? 'End Session' : 'Start Practice'}
            </button>
            {justSaved === 'timer' && (
              <div className="saved-flash" aria-live="polite">Saved ✦</div>
            )}
          </div>

          {timerActive && (
            <section className="practice-songs" aria-label="Practice songs">
              <LibraryPicker
                heading="Songs to practice"
                items={songs.map(s => ({ id: s.id, label: s.title }))}
                selectedIds={selectedSongIds}
                onToggle={toggleSong}
                onCreate={createSelectedSong}
                createPlaceholder="Pick a song to see its tabs…"
              />
              {songs.filter(s => selectedSongIds.includes(s.id)).map(song => (
                <SongTabs key={song.id} song={song} elapsed={formatElapsed(elapsed)} />
              ))}
            </section>
          )}

          {/* Quick log */}
          <div>
            <h2 className="section-heading">Log manually</h2>
            <form className="quicklog-form" onSubmit={handleQuickLog}>

              <div className="form-row-2">
                <div className="field">
                  <label className="field-label" htmlFor="ql-date">Date</label>
                  <input
                    id="ql-date"
                    type="date"
                    className="field-input"
                    value={form.date}
                    onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                    required
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="ql-dur">Minutes</label>
                  <input
                    id="ql-dur"
                    type="number"
                    className="field-input"
                    placeholder="45"
                    min="1"
                    value={form.duration_minutes}
                    onChange={e => setForm(f => ({ ...f, duration_minutes: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <LibraryPicker
                heading="Songs"
                items={songs.map(s => ({ id: s.id, label: s.title }))}
                selectedIds={quickSongIds}
                onToggle={id => setQuickSongIds(prev =>
                  prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                )}
                onCreate={async title => {
                  const song = await addNewSong(title);
                  setQuickSongIds(prev => [...prev, song.id]);
                }}
                createPlaceholder="Add a song…"
              />

              <LibraryPicker
                heading="Techniques"
                items={techniques.map(t => ({ id: t.id, label: t.name }))}
                selectedIds={quickTechIds}
                onToggle={id => setQuickTechIds(prev =>
                  prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                )}
                onCreate={async name => {
                  const tech = await addNewTechnique(name);
                  setQuickTechIds(prev => [...prev, tech.id]);
                }}
                createPlaceholder="Add a technique…"
              />

              <div className="field">
                <label className="field-label" htmlFor="ql-notes">Notes</label>
                <input
                  id="ql-notes"
                  type="text"
                  className="field-input"
                  placeholder="What did you work on?"
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                />
              </div>

              <div className="field">
                <label className="field-label" htmlFor="ql-url">Reference URL</label>
                <input
                  id="ql-url"
                  type="url"
                  className="field-input"
                  placeholder="https://..."
                  value={form.reference_url}
                  onChange={e => setForm(f => ({ ...f, reference_url: e.target.value }))}
                />
              </div>

              {quickError && <div className="save-error" role="alert">{quickError}</div>}

              <button
                type="submit"
                className={`submit-btn${justSaved === 'form' ? ' btn-saved' : ''}`}
                disabled={submitting}
              >
                {submitting ? 'Saving…' : justSaved === 'form' ? 'Saved ✦' : 'Log Session'}
              </button>

            </form>
          </div>
        </aside>

        {/* ── Right: Recent sessions ── */}
        <section className="sessions-panel">
          <div className="sessions-panel-header">
            <h2 className="section-heading">Recent sessions</h2>
            <Link to="/sessions/new" className="new-session-link">+ New</Link>
          </div>

          {loadError && <div className="save-error" role="alert">{loadError}</div>}

          {loading && (
            <div className="sessions-empty">Loading…</div>
          )}

          {!loading && !loadError && sessions.length === 0 && (
            <div className="sessions-empty">
              No sessions yet — start your first practice above.
            </div>
          )}

          {!loading && sessions.length > 0 && (
            <div className="sessions-list">
              {sessions.map((session, i) => {
                const { month, day } = parseDateStrip(session.date);
                return (
                  <article
                    key={session.id}
                    className="session-card"
                    style={{ animationDelay: `${i * 0.07}s` }}
                  >
                    <div className="session-date-strip">
                      <span className="session-month">{month}</span>
                      <span className="session-day">{day}</span>
                    </div>

                    <div className="session-body">
                      <div className="session-duration">
                        {formatMinutes(session.duration_minutes)}
                      </div>

                      {session.notes && (
                        <div className="session-notes">{session.notes}</div>
                      )}

                      {session.songs && session.songs.length > 0 && (
                        <div className="session-tags">
                          {session.songs.map(s => (
                            <span key={s.id} className="tag tag-song">{s.title}</span>
                          ))}
                        </div>
                      )}

                      {session.techniques && session.techniques.length > 0 && (
                        <div className="session-tags">
                          {session.techniques.map(t => (
                            <span key={t.id} className="tag tag-technique">{t.name}</span>
                          ))}
                        </div>
                      )}

                      {session.reference_url && (
                        <a
                          href={session.reference_url}
                          className="session-ref-link"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          reference ↗
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {!loading && (
            <div className="sessions-panel-footer">
              <Link to="/sessions" className="view-all-link">View all sessions →</Link>
              <div className="library-links">
                <Link to="/songs" className="view-all-link">Songs</Link>
                <span className="library-links-sep">·</span>
                <Link to="/techniques" className="view-all-link">Techniques</Link>
                <span className="library-links-sep">·</span>
                <Link to="/suggestions" className="view-all-link">Suggestions</Link>
              </div>
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
