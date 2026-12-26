import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Song from './Song';
import { songsApi } from '../api/songs';
import { tabsApi } from '../api/tabs';
import type { Tab } from '../api/types';

vi.mock('../api/songs', () => ({ songsApi: { get: vi.fn() } }));
vi.mock('../api/tabs', () => ({
  tabsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
}));

const TAB = '    Am\ne|--0--1--|';

const textTab: Tab = {
  id: 3, song_id: 7, name: 'Intro', content: TAB, url: null,
  tuning: 'Drop D', capo: 2, notes: 'Slowly', created_at: '',
};
const linkTab: Tab = {
  id: 4, song_id: 7, name: 'Solo', content: null, url: 'https://example.com/solo',
  tuning: null, capo: null, notes: null, created_at: '',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(songsApi.get).mockResolvedValue({
    id: 7, title: 'Practice Piece', artist: 'Nobody', album: null, cover_art_url: null, reference_url: null, created_at: '',
  });
  vi.mocked(tabsApi.list).mockResolvedValue([textTab, linkTab]);
});

function renderSong(path = '/songs/7') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/songs/:id" element={<Song />} /></Routes>
    </MemoryRouter>
  );
}

describe('Song page', () => {
  it('shows the song with its tabs', async () => {
    renderSong();
    expect(await screen.findByRole('heading', { name: 'Practice Piece' })).toBeInTheDocument();
    expect(screen.getByText('Drop D · Capo 2 · Slowly')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /solo/i })).toHaveAttribute('href', 'https://example.com/solo');
  });

  it('shows an error for a song that does not exist', async () => {
    vi.mocked(songsApi.get).mockRejectedValue(new Error('Song not found'));
    renderSong();
    expect(await screen.findByRole('alert')).toHaveTextContent('Song not found');
  });

  it('adds a text tab with its leading spaces', async () => {
    vi.mocked(tabsApi.create).mockResolvedValue({ ...textTab, id: 5, name: 'Verse' });
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: '+ Add tab' }));
    await userEvent.type(screen.getByLabelText('Name'), 'Verse');
    await userEvent.click(screen.getByLabelText('Tab'));
    await userEvent.paste(TAB);
    await userEvent.type(screen.getByLabelText('Capo'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Save tab' }));

    expect(tabsApi.create).toHaveBeenCalledWith(7, {
      name: 'Verse', content: TAB, url: undefined, tuning: undefined, capo: 0, notes: undefined,
    });
    expect(await screen.findByText('Verse')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save tab' })).not.toBeInTheDocument();
  });

  it('sends only the link after switching from text to link', async () => {
    vi.mocked(tabsApi.update).mockResolvedValue({ ...linkTab, id: 3, name: 'Intro' });
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Intro' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Link' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Link' }), 'https://example.com/intro');
    await userEvent.click(screen.getByRole('button', { name: 'Save tab' }));

    expect(tabsApi.update).toHaveBeenCalledWith(7, 3, expect.objectContaining({
      content: undefined, url: 'https://example.com/intro', capo: 2,
    }));
  });

  it('keeps the form open and shows the reason when saving fails', async () => {
    vi.mocked(tabsApi.update).mockRejectedValue(new Error('Request failed: 500'));
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Intro' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save tab' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Request failed: 500');
    expect(screen.getByLabelText('Tab')).toHaveValue(TAB);
    expect(screen.getByRole('button', { name: 'Save tab' })).toBeEnabled();
  });

  it('deletes a tab only after confirming', async () => {
    vi.mocked(tabsApi.delete).mockResolvedValue(undefined);
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Intro' }));
    expect(tabsApi.delete).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(tabsApi.delete).toHaveBeenCalledWith(7, 3);
    expect(screen.queryByText('Intro')).not.toBeInTheDocument();
  });
});

describe('tab viewer', () => {
  it('opens and closes with Escape', async () => {
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: /^Intro/ }));
    expect(screen.getByRole('dialog', { name: 'Practice Piece: Intro' })).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('can be closed when its address was opened directly', async () => {
    renderSong('/songs/7?tab=3');
    await userEvent.click(await screen.findByRole('button', { name: 'Close tab' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Practice Piece' })).toBeInTheDocument();
  });

  it('remembers the text size', async () => {
    const { unmount } = renderSong('/songs/7?tab=3');
    await userEvent.click(await screen.findByRole('button', { name: 'Larger text' }));
    unmount();

    renderSong('/songs/7?tab=3');
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('pre')).toHaveStyle({ fontSize: '16px' });
  });
});

describe('keeping the screen awake', () => {
  const release = vi.fn();
  const request = vi.fn();

  beforeEach(() => {
    request.mockResolvedValue({ release });
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'wakeLock');
  });

  it('holds the screen only while a tab is open', async () => {
    renderSong();
    await userEvent.click(await screen.findByRole('button', { name: /^Intro/ }));
    expect(request).toHaveBeenCalledWith('screen');
    expect(release).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Close tab' }));
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('asks again when the page comes back into view', async () => {
    renderSong('/songs/7?tab=3');
    await screen.findByRole('dialog');
    expect(request).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('still shows the tab when the browser refuses', async () => {
    request.mockRejectedValue(new Error('NotAllowedError'));
    renderSong('/songs/7?tab=3');
    expect(await screen.findByRole('dialog')).toHaveTextContent('e|--0--1--|');
  });
});
