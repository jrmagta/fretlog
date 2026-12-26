import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from './Dashboard';
import { sessionsApi } from '../api/sessions';
import { songsApi } from '../api/songs';
import { techniquesApi } from '../api/techniques';
import { tabsApi } from '../api/tabs';
import type { Session, Song, Stats, Tab } from '../api/types';
import { localDate } from '../utils/dates';

vi.mock('../api/sessions', () => ({
  sessionsApi: {
    stats: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('../api/songs', () => ({
  songsApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('../api/techniques', () => ({
  techniquesApi: {
    list: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('../api/tabs', () => ({
  tabsApi: { list: vi.fn() },
}));

// ── Shared fixtures ──────────────────────────────────────────────────────────

const mockStats: Stats = { streak_days: 5, week_minutes: 120, month_minutes: 480 };

const mockSession: Session = {
  id: 1,
  date: '2026-04-05',
  duration_minutes: 75,
  notes: 'Scales practice',
  reference_url: null,
  created_at: '2026-04-05T10:00:00.000Z',
  songs: [{ id: 1, title: 'Blackbird', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' }],
  techniques: [{ id: 2, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' }],
};

const emptySessions = { data: [], total: 0, limit: 5, offset: 0 };
const oneSession = { data: [mockSession], total: 1, limit: 5, offset: 0 };

const mockCreate: Session = {
  id: 99, date: '2026-04-06', duration_minutes: 45, notes: null,
  reference_url: null, created_at: '', songs: [], techniques: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  // loadData() fetches songs and techniques alongside stats/sessions — default to empty
  vi.mocked(songsApi.list).mockResolvedValue([]);
  vi.mocked(techniquesApi.list).mockResolvedValue([]);
});

function renderDashboard() {
  return render(<MemoryRouter><Dashboard /></MemoryRouter>);
}

// ── Data loading ─────────────────────────────────────────────────────────────

describe('data loading', () => {
  it('shows loading state on initial render before data arrives', () => {
    vi.mocked(sessionsApi.stats).mockReturnValue(new Promise(() => {}));
    vi.mocked(sessionsApi.list).mockReturnValue(new Promise(() => {}));
    renderDashboard();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('shows stats after data loads', async () => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    renderDashboard();
    await screen.findByText(/no sessions yet/i); // loading done
    // streak_days: 5, week: 120m → '2h', month: 480m → '8h'
    expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2h')).toBeInTheDocument();
    expect(screen.getByText('8h')).toBeInTheDocument();
  });

  it('shows dash placeholders while stats are loading', () => {
    vi.mocked(sessionsApi.stats).mockReturnValue(new Promise(() => {}));
    vi.mocked(sessionsApi.list).mockReturnValue(new Promise(() => {}));
    renderDashboard();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3);
  });

  it('shows empty-state message when sessions list is empty', async () => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    renderDashboard();
    expect(await screen.findByText(/no sessions yet/i)).toBeInTheDocument();
  });
});

// ── Session cards ─────────────────────────────────────────────────────────────

describe('session cards', () => {
  beforeEach(() => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(oneSession);
  });

  it('renders date strip with month and day', async () => {
    renderDashboard();
    expect(await screen.findByText('APR')).toBeInTheDocument();
    // day "5" appears in both streak stat and date strip — just confirm presence
    expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);
  });

  it('renders duration', async () => {
    renderDashboard();
    await screen.findByText('APR');
    expect(screen.getByText('1h 15m')).toBeInTheDocument(); // formatMinutes(75)
  });

  it('renders notes', async () => {
    renderDashboard();
    expect(await screen.findByText('Scales practice')).toBeInTheDocument();
  });

  it('renders song and technique tags', async () => {
    renderDashboard();
    await screen.findByText('Scales practice');
    expect(screen.getByText('Blackbird')).toBeInTheDocument();
    expect(screen.getByText('Fingerpicking')).toBeInTheDocument();
  });
});

// ── Quick log form ────────────────────────────────────────────────────────────

describe('quick log form', () => {
  beforeEach(() => {
    vi.mocked(sessionsApi.stats).mockResolvedValue({ streak_days: 0, week_minutes: 0, month_minutes: 0 });
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
  });

  it('calls sessionsApi.create with the entered values', async () => {
    const today = localDate();
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    await userEvent.type(screen.getByLabelText('Minutes'), '45');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).toHaveBeenCalledWith({
      date: today,
      duration_minutes: 45,
      notes: undefined,
      reference_url: undefined,
      song_ids: [],
      technique_ids: [],
      retry_key: expect.any(String),
    });
  });

  it('resets duration to empty after submit', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    const durationInput = screen.getByLabelText('Minutes');
    await userEvent.type(durationInput, '45');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(durationInput).toHaveValue(null); // number input cleared
  });

  it('does not submit when duration is 0', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    await userEvent.type(screen.getByLabelText('Minutes'), '0');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).not.toHaveBeenCalled();
  });

  it('does not submit when duration field is empty', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).not.toHaveBeenCalled();
  });

  it('shows Saved flash immediately after submit', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    await userEvent.type(screen.getByLabelText('Minutes'), '45');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(screen.getByText(/saved/i)).toBeInTheDocument();
  });
});

// ── Quick log flash timing (fake timers) ─────────────────────────────────────

describe('quick log flash timing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(sessionsApi.stats).mockResolvedValue({ streak_days: 0, week_minutes: 0, month_minutes: 0 });
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('flash disappears after 2.2 seconds', async () => {
    renderDashboard();
    // Flush async data load (mockResolvedValue resolves via microtasks, unaffected by fake timers)
    await act(async () => {});

    act(() => {
      fireEvent.change(screen.getByLabelText('Minutes'), { target: { value: '45' } });
    });
    await act(async () => {
      screen.getByRole('button', { name: /log session/i }).click();
    });

    expect(screen.getByText(/saved/i)).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(2200); });

    expect(screen.queryByText(/saved/i)).not.toBeInTheDocument();
  });
});

// ── Timer (fake timers) ───────────────────────────────────────────────────────

describe('timer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(sessionsApi.stats).mockResolvedValue({ streak_days: 0, week_minutes: 0, month_minutes: 0 });
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows 00:00, Ready, and Start Practice on initial render', () => {
    renderDashboard();
    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start practice/i })).toBeInTheDocument();
  });

  it('shows Practicing and End Session after clicking Start', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    expect(screen.getByText('Practicing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end session/i })).toBeInTheDocument();
  });

  it('advances elapsed display as time passes', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(90_000); }); // 90 seconds
    expect(screen.getByText('01:30')).toBeInTheDocument();
  });

  it('opens overlay when End Session is clicked', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(60_000); });
    await act(async () => {
      screen.getByRole('button', { name: /end session/i }).click();
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save session/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /discard/i })).toBeInTheDocument();
  });

  it('calls sessionsApi.create with duration in minutes when overlay saved', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(90_000); }); // 90s → Math.round(1.5) = 2 minutes
    await act(async () => {
      screen.getByRole('button', { name: /end session/i }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: /save session/i }).click();
    });
    expect(sessionsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ duration_minutes: 2 }),
    );
  });

  it('rounds short sessions up to 1 minute minimum', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(20_000); }); // 20s → Math.round(0.33) = 0 → max(1,0) = 1
    await act(async () => {
      screen.getByRole('button', { name: /end session/i }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: /save session/i }).click();
    });
    expect(sessionsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ duration_minutes: 1 }),
    );
  });

  it('resets display to 00:00 and Ready state after discarding overlay', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(60_000); });
    await act(async () => {
      screen.getByRole('button', { name: /end session/i }).click();
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /discard/i }));
    });
    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start practice/i })).toBeInTheDocument();
  });

  it('shows Saved flash after saving overlay', async () => {
    renderDashboard();
    await act(async () => {
      screen.getByRole('button', { name: /start practice/i }).click();
    });
    act(() => { vi.advanceTimersByTime(60_000); });
    await act(async () => {
      screen.getByRole('button', { name: /end session/i }).click();
    });
    await act(async () => {
      screen.getByRole('button', { name: /save session/i }).click();
    });
    expect(screen.getByText(/saved/i)).toBeInTheDocument();
  });
});

// ── Local dates ───────────────────────────────────────────────────────────────

describe('local dates', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2026-12-23T21:30:00Z')); // 08:30 on the 24th in Sydney
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('defaults the quick log to the local day and asks for stats on that day', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-24');
    expect(sessionsApi.stats).toHaveBeenCalledWith('2026-12-24');
  });

  it('dates a timed session by the local day', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);

    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save Session' }));

    expect(sessionsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ date: '2026-12-24' })
    );
  });
});

// ── Songs and tabs while practising ───────────────────────────────────────────

describe('practising with tabs', () => {
  const song: Song = { id: 7, title: 'Practice Piece', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' };
  const textTab: Tab = {
    id: 3, song_id: 7, name: 'Intro', content: '  Am\ne|--0--|', url: null,
    tuning: null, capo: null, notes: null, created_at: '',
  };
  const linkTab: Tab = { ...textTab, id: 4, name: 'Solo', content: null, url: 'https://example.com/solo' };

  beforeEach(() => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
    vi.mocked(songsApi.list).mockResolvedValue([song]);
    vi.mocked(tabsApi.list).mockResolvedValue([textTab, linkTab]);
  });

  async function startWithSong() {
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByPlaceholderText(/pick a song/i));
    await userEvent.click(screen.getByRole('option', { name: 'Practice Piece' }));
  }

  it('offers songs only while the timer is running', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    expect(screen.queryByPlaceholderText(/pick a song/i)).not.toBeInTheDocument();
  });

  it('opens a text tab over the running timer and closes it again', async () => {
    renderDashboard();
    await startWithSong();
    await userEvent.click(await screen.findByRole('button', { name: 'Intro' }));

    const viewer = screen.getByRole('dialog', { name: 'Practice Piece: Intro' });
    expect(viewer).toHaveTextContent('e|--0--|');
    expect(viewer).toHaveTextContent('00:0');

    await userEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Practicing')).toBeInTheDocument();
  });

  it('opens a link in a new browser tab', async () => {
    renderDashboard();
    await startWithSong();
    const link = await screen.findByRole('link', { name: /solo/i });
    expect(link).toHaveAttribute('href', 'https://example.com/solo');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('saves the practiced song with the session', async () => {
    renderDashboard();
    await startWithSong();
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save Session' }));

    expect(sessionsApi.create).toHaveBeenCalledWith(expect.objectContaining({ song_ids: [7] }));
  });

  it('links to the song page when the song has no tabs', async () => {
    vi.mocked(tabsApi.list).mockResolvedValue([]);
    renderDashboard();
    await startWithSong();
    expect(await screen.findByRole('link', { name: '+ Add tab' })).toHaveAttribute('href', '/songs/7');
  });

  it('says so when tabs cannot be loaded', async () => {
    vi.mocked(tabsApi.list).mockRejectedValue(new Error('offline'));
    renderDashboard();
    await startWithSong();
    expect(await screen.findByText("Couldn't load tabs")).toBeInTheDocument();
  });

  it('keeps the timer and songs after a reload', async () => {
    const start = Date.now();
    const now = vi.spyOn(Date, 'now').mockReturnValue(start);
    try {
      const { unmount } = renderDashboard();
      await startWithSong();
      unmount();

      now.mockReturnValue(start + 10 * 60_000);
      renderDashboard();
      expect(screen.getByText('10:00')).toBeInTheDocument();
      expect(await screen.findByRole('button', { name: 'Intro' })).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save Session' }));
      expect(sessionsApi.create).toHaveBeenCalledWith(expect.objectContaining({ duration_minutes: 10 }));
    } finally {
      now.mockRestore();
    }
  });

  it('forgets the practice once it is discarded', async () => {
    const { unmount } = renderDashboard();
    await startWithSong();
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    unmount();

    renderDashboard();
    expect(screen.getByRole('button', { name: 'Start Practice' })).toBeInTheDocument();
  });

  it('ignores a damaged saved practice', () => {
    localStorage.setItem('fretlog.practice', '{"startedAt":"soon"}');
    renderDashboard();
    expect(screen.getByRole('button', { name: 'Start Practice' })).toBeInTheDocument();
  });
});

// ── Failures ──────────────────────────────────────────────────────────────────

describe('failures', () => {
  const song: Song = { id: 7, title: 'Practice Piece', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' };

  beforeEach(() => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(sessionsApi.create).mockResolvedValue(mockCreate);
    vi.mocked(songsApi.list).mockResolvedValue([song]);
    vi.mocked(tabsApi.list).mockResolvedValue([]);
  });

  async function fillQuickLog() {
    await screen.findByText(/no sessions yet/i);
    await userEvent.type(screen.getByLabelText('Minutes'), '45');
    await userEvent.type(screen.getByLabelText('Notes'), 'Barre chords');
    await userEvent.click(screen.getByPlaceholderText('Add a song…'));
    await userEvent.click(screen.getByRole('option', { name: 'Practice Piece' }));
  }

  it('shows a failed quick log, keeps what was entered, and can be retried', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    renderDashboard();
    await fillQuickLog();
    await userEvent.click(screen.getByRole('button', { name: 'Log Session' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(screen.getByLabelText('Minutes')).toHaveValue(45);
    expect(screen.getByLabelText('Notes')).toHaveValue('Barre chords');
    expect(screen.getByRole('button', { name: 'Remove Practice Piece' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Log Session' }));

    expect(sessionsApi.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ duration_minutes: 45, notes: 'Barre chords', song_ids: [7] }),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Minutes')).toHaveValue(null);
  });

  it('shows a failed end-session save in the overlay, keeps what was entered, and can be retried', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    const overlay = within(screen.getByRole('dialog', { name: 'End session' }));
    await userEvent.type(overlay.getByLabelText('Notes'), 'Scales');
    await userEvent.click(overlay.getByRole('button', { name: 'Save Session' }));

    expect(await overlay.findByRole('alert')).toHaveTextContent('offline');
    expect(overlay.getByLabelText('Notes')).toHaveValue('Scales');

    await userEvent.click(overlay.getByRole('button', { name: 'Save Session' }));

    expect(sessionsApi.create).toHaveBeenLastCalledWith(expect.objectContaining({ notes: 'Scales' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  const sentInputs = () => vi.mocked(sessionsApi.create).mock.calls.map(([input]) => input);

  it('reuses the retry key when retrying a changed quick log, and uses a new one for the next session', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    renderDashboard();
    await fillQuickLog();
    const submit = () => userEvent.click(screen.getByRole('button', { name: /log session|saved/i }));
    await submit();
    await userEvent.type(screen.getByLabelText('Notes'), ' again');
    await submit();
    await userEvent.type(screen.getByLabelText('Minutes'), '20');
    await submit();

    const [failed, retried, next] = sentInputs();
    expect(failed.retry_key).toEqual(expect.any(String));
    expect(retried).toMatchObject({ notes: 'Barre chords again', retry_key: failed.retry_key });
    expect(next.retry_key).toEqual(expect.any(String));
    expect(next.retry_key).not.toBe(failed.retry_key);
  });

  async function startAndEndPractice() {
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
  }
  const saveOverlay = () => userEvent.click(screen.getByRole('button', { name: 'Save Session' }));

  it('reuses the retry key when retrying a changed end-session save, and uses a new one for the next practice', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await startAndEndPractice();
    await saveOverlay();
    await userEvent.type(within(screen.getByRole('dialog')).getByLabelText('Notes'), 'Scales');
    await saveOverlay();
    await startAndEndPractice();
    await saveOverlay();

    const [failed, retried, next] = sentInputs();
    expect(failed.retry_key).toEqual(expect.any(String));
    expect(retried).toMatchObject({ notes: 'Scales', retry_key: failed.retry_key });
    expect(next.retry_key).toEqual(expect.any(String));
    expect(next.retry_key).not.toBe(failed.retry_key);
  });

  it('reuses the retry key when the page is reloaded before retrying an end-session save', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    const { unmount } = renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await startAndEndPractice();
    await saveOverlay();
    unmount();

    renderDashboard();
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await saveOverlay();

    const [failed, retried] = sentInputs();
    expect(failed.retry_key).toEqual(expect.any(String));
    expect(retried.retry_key).toBe(failed.retry_key);
  });

  it('does not report a failed refresh after a quick log as a failed save', async () => {
    renderDashboard();
    await fillQuickLog();
    vi.mocked(sessionsApi.list).mockRejectedValue(new Error('offline'));
    await userEvent.click(screen.getByRole('button', { name: 'Log Session' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/saved, but/i);
    expect(screen.queryByText(/couldn't save/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Minutes')).toHaveValue(null);
    expect(screen.queryByRole('button', { name: 'Remove Practice Piece' })).not.toBeInTheDocument();
  });

  it('does not report a failed refresh after an end-session save as a failed save', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    vi.mocked(sessionsApi.list).mockRejectedValue(new Error('offline'));
    await userEvent.click(screen.getByRole('button', { name: 'Save Session' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/saved, but/i);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Practice' })).toBeInTheDocument();
  });

  // The picker cannot show a song that is gone, so it could never be deselected
  it('drops a restored practice song that is no longer in the library', async () => {
    localStorage.setItem('fretlog.practice', JSON.stringify({ startedAt: Date.now(), songIds: [7, 8] }));
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save Session' }));

    expect(sessionsApi.create).toHaveBeenCalledWith(expect.objectContaining({ song_ids: [7] }));
  });
});

describe('a failed inline add', () => {
  beforeEach(() => {
    vi.mocked(sessionsApi.stats).mockResolvedValue(mockStats);
    vi.mocked(sessionsApi.list).mockResolvedValue(emptySessions);
    vi.mocked(songsApi.create).mockRejectedValue(new Error('offline'));
    vi.mocked(techniquesApi.create).mockRejectedValue(new Error('offline'));
  });

  async function expectAddToFail(placeholder: string) {
    const input = screen.getByPlaceholderText(placeholder);
    await userEvent.type(input, 'Slide');
    await userEvent.click(screen.getByRole('option', { name: /add.*slide/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(`Couldn't add "Slide": offline`);
    expect(input).toHaveValue('Slide');
  }

  it.each(['Add a song…', 'Add a technique…'])('shows a message in the quick log (%s)', async placeholder => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await expectAddToFail(placeholder);
  });

  it('shows a message in the practice song picker', async () => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await expectAddToFail('Pick a song to see its tabs…');
  });

  it.each(['Add a song…', 'Add a technique…'])('shows a message in the end-session overlay (%s)', async placeholder => {
    renderDashboard();
    await screen.findByText(/no sessions yet/i);
    await userEvent.click(screen.getByRole('button', { name: 'Start Practice' }));
    await userEvent.click(screen.getByRole('button', { name: 'End Session' }));
    const overlay = within(screen.getByRole('dialog'));
    const input = overlay.getByPlaceholderText(placeholder);
    await userEvent.type(input, 'Slide');
    await userEvent.click(overlay.getByRole('option', { name: /add.*slide/i }));
    expect(await overlay.findByRole('alert')).toHaveTextContent('offline');
    expect(input).toHaveValue('Slide');
  });
});
