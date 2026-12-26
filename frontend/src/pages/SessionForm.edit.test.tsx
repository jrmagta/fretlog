import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import SessionForm from './SessionForm';
import { sessionsApi } from '../api/sessions';
import { songsApi } from '../api/songs';
import { techniquesApi } from '../api/techniques';
import type { Session } from '../api/types';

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

// Session 5: linked to song id=1, technique id=2
const mockSession: Session = {
  id: 5,
  date: '2026-04-05',
  duration_minutes: 45,
  notes: 'Good practice',
  reference_url: null,
  created_at: '',
  songs: [{ id: 1, title: 'Blackbird', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' }],
  techniques: [{ id: 2, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' }],
};

function renderEdit() {
  return render(
    <MemoryRouter initialEntries={['/sessions/5/edit']}>
      <Routes>
        <Route path="/sessions/:id/edit" element={<SessionForm />} />
        <Route path="/" element={<div data-testid="dashboard" />} />
      </Routes>
    </MemoryRouter>,
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sessionsApi.get).mockResolvedValue(mockSession);
  // Library: song 1 (Blackbird, originally linked) + song 3 (Yesterday, not linked)
  vi.mocked(songsApi.list).mockResolvedValue([
    { id: 1, title: 'Blackbird', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' },
    { id: 3, title: 'Yesterday', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' },
  ]);
  // Library: technique 2 (Fingerpicking, originally linked)
  vi.mocked(techniquesApi.list).mockResolvedValue([
    { id: 2, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' },
  ]);
  vi.mocked(sessionsApi.update).mockResolvedValue({ ...mockSession });
});

// ── Loading state ─────────────────────────────────────────────────────────────

describe('loading state', () => {
  it('shows loading indicator while sessionsApi.get is in-flight', () => {
    vi.mocked(sessionsApi.get).mockReturnValue(new Promise(() => {}));
    renderEdit();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
  });

  it('shows Edit Session title once load completes', async () => {
    renderEdit();
    expect(await screen.findByText('Edit Session')).toBeInTheDocument();
  });
});

// ── Pre-population ────────────────────────────────────────────────────────────

describe('pre-population', () => {
  it('fills duration field with session value', async () => {
    renderEdit();
    await screen.findByText('Edit Session');
    expect(screen.getByLabelText(/duration/i)).toHaveValue(45);
  });

  it('fills notes field with session value', async () => {
    renderEdit();
    await screen.findByText('Edit Session');
    expect(screen.getByLabelText(/notes/i)).toHaveValue('Good practice');
  });

  it('marks originally linked song as active', async () => {
    renderEdit();
    await screen.findByText('Edit Session');
    // Blackbird (id=1) is linked — appears as a removable tag
    expect(screen.getByRole('button', { name: 'Remove Blackbird' })).toBeInTheDocument();
  });

  it('does not mark unlinked song as active', async () => {
    renderEdit();
    await screen.findByText('Edit Session');
    // Yesterday (id=3) is not linked — no tag for it
    expect(screen.queryByRole('button', { name: 'Remove Yesterday' })).not.toBeInTheDocument();
  });
});

// ── Submit calls update ───────────────────────────────────────────────────────

describe('form submission', () => {
  it('calls sessionsApi.update (not create) on submit', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ duration_minutes: 45, notes: 'Good practice' }),
    );
    expect(sessionsApi.create).not.toHaveBeenCalled();
  });

  it('navigates to / after successful submit', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
  });
});

// ── linked songs and techniques ───────────────────────────────────────────────────────────

describe('linked songs and techniques', () => {
  it('adds a newly selected song to the original one', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    // Yesterday (id=3) is not linked — focus songs input and select from dropdown
    await userEvent.click(screen.getByPlaceholderText('Add a song…'));
    await userEvent.click(screen.getByRole('option', { name: 'Yesterday' }));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ song_ids: [1, 3], technique_ids: [2] }));
  });

  it('leaves out a deselected song', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    // Blackbird (id=1) is currently linked — remove it via its tag
    await userEvent.click(screen.getByRole('button', { name: 'Remove Blackbird' }));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ song_ids: [], technique_ids: [2] }));
  });

  it('sends the original links when nothing changes', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ song_ids: [1], technique_ids: [2] }));
  });

  it('adds a newly selected technique to the original one', async () => {
    // Add a second technique to the library that is not linked
    vi.mocked(techniquesApi.list).mockResolvedValue([
      { id: 2, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' },
      { id: 4, name: 'Vibrato', category: null, reference_url: null, created_at: '' },
    ]);

    renderEdit();
    await screen.findByText('Edit Session');

    // Vibrato (id=4) is not linked — focus techniques input and select from dropdown
    await userEvent.click(screen.getByPlaceholderText('Add a technique…'));
    await userEvent.click(screen.getByRole('option', { name: 'Vibrato' }));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ song_ids: [1], technique_ids: [2, 4] }));
  });

  it('leaves out a deselected technique', async () => {
    renderEdit();
    await screen.findByText('Edit Session');

    // Fingerpicking (id=2) is currently linked — remove it via its tag
    await userEvent.click(screen.getByRole('button', { name: 'Remove Fingerpicking' }));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({ song_ids: [1], technique_ids: [] }));
  });
});

// ── Failures ──────────────────────────────────────────────────────────────────

describe('failures', () => {
  it('shows a failed save, keeps the edits, and can be retried', async () => {
    vi.mocked(sessionsApi.update).mockRejectedValueOnce(new Error('offline'));
    renderEdit();
    await screen.findByText('Edit Session');

    await userEvent.clear(screen.getByLabelText(/notes/i));
    await userEvent.type(screen.getByLabelText(/notes/i), 'Edited');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Blackbird' }));
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(screen.getByLabelText(/notes/i)).toHaveValue('Edited');

    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenLastCalledWith(5, expect.objectContaining({ notes: 'Edited', song_ids: [] }));
    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
  });

  // Saving replaces the links, so saving a session that never loaded would wipe them
  it('does not allow saving when the session could not be loaded', async () => {
    vi.mocked(sessionsApi.get).mockRejectedValue(new Error('offline'));
    renderEdit();

    expect(await screen.findByRole('alert')).toHaveTextContent('offline');
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });
});

describe('retrying a failed load', () => {
  it('loads the session and saves it with its links', async () => {
    vi.mocked(sessionsApi.get).mockRejectedValueOnce(new Error('offline'));
    renderEdit();

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await userEvent.click(await screen.findByRole('button', { name: /save changes/i }));

    expect(sessionsApi.update).toHaveBeenCalledWith(5, expect.objectContaining({
      duration_minutes: 45, notes: 'Good practice', song_ids: [1], technique_ids: [2],
    }));
  });

  it('also reloads a library that failed along with the session', async () => {
    vi.mocked(sessionsApi.get).mockRejectedValueOnce(new Error('offline'));
    vi.mocked(songsApi.list).mockRejectedValueOnce(new Error('offline'));
    renderEdit();

    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Remove Blackbird' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('retries only the library when the session loaded, keeping edits', async () => {
    vi.mocked(songsApi.list).mockRejectedValueOnce(new Error('offline'));
    renderEdit();
    await screen.findByText('Edit Session');

    await userEvent.clear(screen.getByLabelText(/notes/i));
    await userEvent.type(screen.getByLabelText(/notes/i), 'Edited');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(screen.getByRole('button', { name: 'Remove Blackbird' })).toBeInTheDocument();
    expect(screen.getByLabelText(/notes/i)).toHaveValue('Edited');
    expect(sessionsApi.get).toHaveBeenCalledTimes(1);
  });
});
