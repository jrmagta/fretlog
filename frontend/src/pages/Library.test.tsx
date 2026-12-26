import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Library from './Library';
import type { Song } from '../api/types';

const song = (fields: Partial<Song>): Song => ({
  id: 1, title: 'Practice Piece', artist: null, album: null, cover_art_url: null,
  reference_url: null, created_at: '', ...fields,
});

const results = Array.from({ length: 6 }, (_, i) => ({
  artworkUrl100: `https://art.example/${i + 1}/100x100bb.jpg`,
  collectionName: `Album ${i + 1}`,
  artistName: `Artist ${i + 1}`,
  trackName: 'Practice Piece',
}));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Stands in for both the backend and iTunes, so no test reaches the network
function renderLibrary(songs: Song[], itunes: () => Promise<Response> = async () => json({ results })) {
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.startsWith('https://itunes.apple.com/')) return itunes();
    if (!options?.method) return json(songs);
    return json(song(JSON.parse(options.body as string)), options.method === 'POST' ? 201 : 200);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/songs']}>
      <Routes>
        <Route path="/songs" element={<Library type="songs" />} />
        <Route path="/songs/:id" element={<p>Song page</p>} />
      </Routes>
    </MemoryRouter>
  );
  const sent = (method: string) => {
    const call = fetchMock.mock.calls.find(([, options]) => options?.method === method);
    return call && JSON.parse(call[1]!.body as string);
  };
  const searches = () => fetchMock.mock.calls.map(([url]) => url).filter(url => url.includes('itunes'));
  return { sent, searches };
}

afterEach(() => vi.unstubAllGlobals());

const user = userEvent.setup();
const find = () => user.click(screen.getByRole('button', { name: 'Find cover art' }));
const preview = () => screen.queryByRole('img', { name: 'Selected cover art' });
const choices = () => screen.queryAllByRole('button', { name: /^Use cover art/ });

async function openAdd() {
  await user.click(await screen.findByRole('button', { name: '+ Add song' }));
}

describe('Library cover art', () => {
  it('fills art, album and a blank artist from the picked result and saves them', async () => {
    const { sent, searches } = renderLibrary([]);
    await openAdd();
    await user.type(screen.getByPlaceholderText('Song title'), 'Practice Piece');
    await find();

    await screen.findByRole('button', { name: 'Use cover art from Album 1 by Artist 1' });
    expect(choices()).toHaveLength(6);
    const url = new URL(searches()[0]);
    expect(url.origin + url.pathname).toBe('https://itunes.apple.com/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({ term: 'Practice Piece', entity: 'song', limit: '6' });

    await user.click(screen.getByRole('button', { name: 'Use cover art from Album 2 by Artist 2' }));
    expect(preview()).toHaveAttribute('src', 'https://art.example/2/600x600bb.jpg');
    expect(screen.getByPlaceholderText('Album name')).toHaveValue('Album 2');
    expect(screen.getByPlaceholderText('Artist name')).toHaveValue('Artist 2');
    expect(sent('POST')).toBeUndefined();

    await user.click(screen.getByRole('button', { name: 'Add song' }));
    expect(await screen.findByText('Song page')).toBeInTheDocument();
    expect(sent('POST')).toEqual({
      title: 'Practice Piece', artist: 'Artist 2', album: 'Album 2',
      cover_art_url: 'https://art.example/2/600x600bb.jpg',
    });
  });

  it('searches with the artist and keeps it when picking', async () => {
    const { searches } = renderLibrary([]);
    await openAdd();
    await user.type(screen.getByPlaceholderText('Song title'), 'Practice Piece');
    await user.type(screen.getByPlaceholderText('Artist name'), 'Nobody');
    await find();
    await user.click(await screen.findByRole('button', { name: 'Use cover art from Album 1 by Artist 1' }));

    expect(new URL(searches()[0]).searchParams.get('term')).toBe('Practice Piece Nobody');
    expect(screen.getByPlaceholderText('Artist name')).toHaveValue('Nobody');
  });

  it('removes saved art with Clear on the edit form', async () => {
    const { sent } = renderLibrary([
      song({ album: 'Old Album', cover_art_url: 'https://art.example/old.jpg' }),
    ]);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByPlaceholderText('Album name')).toHaveValue('Old Album');
    expect(preview()).toHaveAttribute('src', 'https://art.example/old.jpg');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(preview()).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByRole('button', { name: 'Edit' });
    expect(sent('PUT')).toEqual({ title: 'Practice Piece', album: 'Old Album' });
  });

  it('sets art from the edit form and shows it in the row after saving', async () => {
    renderLibrary([song({ artist: 'Nobody' })]);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await find();
    await user.click(await screen.findByRole('button', { name: 'Use cover art from Album 3 by Artist 3' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await screen.findByRole('button', { name: 'Edit' });
    const row = screen.getByRole('article');
    expect(within(row).getByRole('img', { name: 'Cover art for Practice Piece' }))
      .toHaveAttribute('src', 'https://art.example/3/600x600bb.jpg');
  });

  it.each([
    ['no results', async () => json({ results: [] }), 'No cover art found.'],
    ['an error status', async () => json({}, 503), 'Cover art lookup failed.'],
    ['a network failure', async () => { throw new TypeError('Failed to fetch'); }, 'Cover art lookup failed.'],
  ])('shows a message on %s and still saves the song', async (_name, itunes, message) => {
    const { sent } = renderLibrary([], itunes);
    await openAdd();
    await user.type(screen.getByPlaceholderText('Song title'), 'Practice Piece');
    await find();

    expect(await screen.findByRole('status')).toHaveTextContent(message);
    await user.click(screen.getByRole('button', { name: 'Add song' }));
    expect(await screen.findByText('Song page')).toBeInTheDocument();
    expect(sent('POST')).toEqual({ title: 'Practice Piece' });
  });

  it('shows a thumbnail in a row with art and a placeholder in a row without', async () => {
    renderLibrary([
      song({ id: 1, title: 'Alpha', cover_art_url: 'https://art.example/a.jpg' }),
      song({ id: 2, title: 'Beta' }),
    ]);
    const [alpha, beta] = await screen.findAllByRole('article');

    expect(within(alpha).getByRole('img', { name: 'Cover art for Alpha' }))
      .toHaveAttribute('src', 'https://art.example/a.jpg');
    expect(within(beta).getByRole('img', { name: 'No cover art for Beta' })).not.toHaveAttribute('src');
  });
});
