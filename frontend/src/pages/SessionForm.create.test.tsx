import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SessionForm from './SessionForm';
import { sessionsApi } from '../api/sessions';
import { songsApi } from '../api/songs';
import { techniquesApi } from '../api/techniques';
import type { Session, Song, Technique } from '../api/types';
import { localDate } from '../utils/dates';

vi.mock('../api/sessions', () => ({
  sessionsApi: {
    get: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock('../api/songs', () => ({
  songsApi: { list: vi.fn(), create: vi.fn() },
}));
vi.mock('../api/techniques', () => ({
  techniquesApi: { list: vi.fn(), create: vi.fn() },
}));

// ── Fixtures ─────────────────────────────────────────────────────────────────

const noSongs: Song[] = [];
const noTechniques: Technique[] = [];

const songBlackbird: Song = { id: 1, title: 'Blackbird', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' };

const createdSession: Session = {
  id: 5, date: '2026-04-06', duration_minutes: 45,
  notes: null, reference_url: null, created_at: '', songs: [], techniques: [],
};

function renderCreate() {
  return render(
    <MemoryRouter initialEntries={['/sessions/new']}>
      <Routes>
        <Route path="/sessions/new" element={<SessionForm />} />
        <Route path="/" element={<div data-testid="dashboard" />} />
      </Routes>
    </MemoryRouter>,
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(songsApi.list).mockResolvedValue(noSongs);
  vi.mocked(techniquesApi.list).mockResolvedValue(noTechniques);
  vi.mocked(sessionsApi.create).mockResolvedValue(createdSession);
});

describe('create mode rendering', () => {
  it('shows New Session title', () => {
    renderCreate();
    expect(screen.getByText('New Session')).toBeInTheDocument();
  });

  it('does not show loading state', () => {
    renderCreate();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('loads and renders the songs library', async () => {
    vi.mocked(songsApi.list).mockResolvedValue([songBlackbird]);
    renderCreate();
    // Focus the songs input — library items appear as dropdown options
    const input = await screen.findByPlaceholderText('Add a song…');
    await userEvent.click(input);
    expect(screen.getByRole('option', { name: 'Blackbird' })).toBeInTheDocument();
  });

  it('loads and renders the techniques library', async () => {
    vi.mocked(techniquesApi.list).mockResolvedValue([
      { id: 2, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' },
    ]);
    renderCreate();
    const input = await screen.findByPlaceholderText('Add a technique…');
    await userEvent.click(input);
    expect(screen.getByRole('option', { name: 'Fingerpicking' })).toBeInTheDocument();
  });
});

describe('form submission', () => {
  it('calls sessionsApi.create with entered values', async () => {
    const today = localDate();
    renderCreate();

    await userEvent.type(screen.getByLabelText(/duration/i), '45');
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

  it('navigates to / after successful submit', async () => {
    renderCreate();

    await userEvent.type(screen.getByLabelText(/duration/i), '45');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
  });

  it('does not call sessionsApi.create when duration is 0', async () => {
    renderCreate();

    await userEvent.type(screen.getByLabelText(/duration/i), '0');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).not.toHaveBeenCalled();
  });
});

describe('song attachment', () => {
  it('sends the selected songs with the session', async () => {
    vi.mocked(songsApi.list).mockResolvedValue([songBlackbird]);
    renderCreate();

    // Select Blackbird from the dropdown
    await userEvent.click(await screen.findByPlaceholderText('Add a song…'));
    await userEvent.click(screen.getByRole('option', { name: 'Blackbird' }));
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ song_ids: [songBlackbird.id] }),
    );
  });
});

describe('a failed save', () => {
  it('shows the error, keeps what was entered, and can be retried', async () => {
    vi.mocked(songsApi.list).mockResolvedValue([songBlackbird]);
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    renderCreate();

    await userEvent.click(await screen.findByPlaceholderText('Add a song…'));
    await userEvent.click(screen.getByRole('option', { name: 'Blackbird' }));
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await userEvent.type(screen.getByLabelText(/notes/i), 'Barre chords');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(screen.getByLabelText(/duration/i)).toHaveValue(30);
    expect(screen.getByLabelText(/notes/i)).toHaveValue('Barre chords');
    expect(screen.getByRole('button', { name: 'Remove Blackbird' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(sessionsApi.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ duration_minutes: 30, notes: 'Barre chords', song_ids: [songBlackbird.id] }),
    );
    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
  });
});

describe('retry keys', () => {
  async function submit() {
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));
  }

  it('reuses the key when retrying a changed entry, and uses a new one for a new session', async () => {
    vi.mocked(sessionsApi.create).mockRejectedValueOnce(new Error('offline'));
    const first = renderCreate();
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await submit();
    await userEvent.type(screen.getByLabelText(/notes/i), 'Barre chords');
    await submit();
    first.unmount();

    renderCreate();
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await submit();

    const [failed, retried, next] = vi.mocked(sessionsApi.create).mock.calls.map(([input]) => input);
    expect(failed.retry_key).toEqual(expect.any(String));
    expect(retried).toMatchObject({ notes: 'Barre chords', retry_key: failed.retry_key });
    expect(next.retry_key).toEqual(expect.any(String));
    expect(next.retry_key).not.toBe(failed.retry_key);
  });
});

describe('inline song creation', () => {
  it('creates a new song inline, adds it as a tag, and saves it with the session', async () => {
    const newSong: Song = { id: 10, title: 'Hotel California', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' };
    vi.mocked(songsApi.create).mockResolvedValue(newSong);
    vi.mocked(sessionsApi.create).mockResolvedValue({ ...createdSession, id: 7 });

    renderCreate();

    // Type into the Songs picker input and click the Add option in the dropdown
    await userEvent.type(screen.getByPlaceholderText('Add a song…'), 'Hotel California');
    await userEvent.click(screen.getByRole('option', { name: /add.*hotel california/i }));

    // New song appears as a removable tag (selected)
    expect(await screen.findByRole('button', { name: 'Remove Hotel California' })).toBeInTheDocument();

    // Submit session form
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await userEvent.click(screen.getByRole('button', { name: /log session/i }));

    expect(songsApi.create).toHaveBeenCalledWith({ title: 'Hotel California' });
    expect(sessionsApi.create).toHaveBeenCalledWith(expect.objectContaining({ song_ids: [10] }));
  });
});

describe('a failed library load', () => {
  it.each([
    ['songs', () => vi.mocked(songsApi.list)],
    ['techniques', () => vi.mocked(techniquesApi.list)],
  ])('shows a message when %s fail, and retrying loads the library without losing input', async (_, list) => {
    vi.mocked(songsApi.list).mockResolvedValue([songBlackbird]);
    list().mockRejectedValueOnce(new Error('offline'));
    renderCreate();

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your songs and techniques: offline");
    await userEvent.type(screen.getByLabelText(/duration/i), '30');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/duration/i)).toHaveValue(30);
    await userEvent.click(screen.getByPlaceholderText('Add a song…'));
    expect(screen.getByRole('option', { name: 'Blackbird' })).toBeInTheDocument();
  });
});

describe('a failed inline add', () => {
  it.each([
    ['song', () => vi.mocked(songsApi.create)],
    ['technique', () => vi.mocked(techniquesApi.create)],
  ])('shows a message for a %s and keeps what was typed', async (kind, create) => {
    create().mockRejectedValue(new Error('offline'));
    renderCreate();

    const input = screen.getByPlaceholderText(`Add a ${kind}…`);
    await userEvent.type(input, 'Slide');
    await userEvent.click(screen.getByRole('option', { name: /add.*slide/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(input).toHaveValue('Slide');
  });
});
