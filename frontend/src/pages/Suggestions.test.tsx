import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Suggestions from './Suggestions';

const track = (trackName: string, artistName: string, primaryGenreName = 'Rock') => ({
  trackName, artistName, primaryGenreName,
  collectionName: `${trackName} LP`,
  artworkUrl100: `https://art.example/${encodeURIComponent(trackName)}/100x100bb.jpg`,
});

interface World {
  preferences?: { artists: string[]; genres: string[] } | null;
  history?: { artist: string; last_practiced: string }[];
  dismissed?: { title: string; artist: string }[];
  library?: { title: string; artist: string | null }[];
  // Results by search term. 'down' means iTunes fails for every term.
  itunes?: Record<string, ReturnType<typeof track>[]> | 'down';
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Stands in for both the backend and iTunes, so no test reaches the network
function renderPage(world: World) {
  const { preferences = { artists: [], genres: [] }, history = [], dismissed = [], library = [], itunes = {} } = world;
  const writes: { method: string; url: string; body: unknown }[] = [];
  const searches: string[] = [];
  let saved = preferences;
  vi.stubGlobal('fetch', vi.fn(async (url: string, options?: RequestInit) => {
    if (url.startsWith('https://itunes.apple.com/')) {
      const query = new URL(url).searchParams;
      const term = query.get('term')!;
      searches.push(term);
      // Like iTunes, returns no more than the limit, which is 50 when none is asked for
      const limit = Number(query.get('limit') ?? 50);
      return itunes === 'down' ? json({}, 503) : json({ results: (itunes[term] ?? []).slice(0, limit) });
    }
    const method = options?.method ?? 'GET';
    if (method === 'GET') {
      return url === '/api/songs'
        ? json(library)
        : json({ preferences: saved, history_artists: history, dismissed });
    }
    const body = JSON.parse(options!.body as string);
    writes.push({ method, url, body });
    if (url === '/api/suggestions/preferences') { saved = body; return json(body); }
    if (url === '/api/suggestions/dismissed') return new Response(null, { status: 204 });
    return json({ id: 9, ...body }, 201);
  }));
  render(<MemoryRouter><Suggestions /></MemoryRouter>);
  return { writes, searches };
}

afterEach(() => vi.unstubAllGlobals());

const user = userEvent.setup();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const picks = () => screen.queryAllByRole('article').map(a => a.getAttribute('aria-label'));
const pick = (name: string) => screen.findByRole('article', { name });
const likes = (...artists: string[]) => ({ artists, genres: [] });

describe('preference questions', () => {
  it('saves the answers and suggests from them', async () => {
    const { writes } = renderPage({ preferences: null, itunes: { Muse: [track('Starlight', 'Muse')] } });

    await user.type(await screen.findByLabelText('Favorite artists'), 'Muse{Enter}Blur');
    await user.click(screen.getByRole('checkbox', { name: 'Rock' }));
    await user.click(button('Save'));

    await pick('Starlight by Muse');
    expect(writes).toEqual([{
      method: 'PUT', url: '/api/suggestions/preferences', body: { artists: ['Muse', 'Blur'], genres: ['Rock'] },
    }]);
  });

  it('can be skipped', async () => {
    const { writes } = renderPage({
      preferences: null,
      history: [{ artist: 'Blur', last_practiced: '2026-05-01' }],
      itunes: { Blur: [track('Song 2', 'Blur')] },
    });

    await user.click(await screen.findByRole('button', { name: 'Skip' }));

    await pick('Song 2 by Blur');
    expect(writes[0].body).toEqual({ artists: [], genres: [] });
  });

  it('shows the saved answers for editing', async () => {
    renderPage({ preferences: { artists: ['Muse'], genres: ['Jazz'] } });

    await user.click(await screen.findByRole('button', { name: 'Edit preferences' }));

    expect(screen.getByLabelText('Favorite artists')).toHaveValue('Muse');
    expect(screen.getByRole('checkbox', { name: 'Jazz' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Rock' })).not.toBeChecked();
  });
});

describe('suggestions', () => {
  it('mixes favorites with practised artists, most recent first, each with its reason', async () => {
    renderPage({
      preferences: likes('Muse'),
      history: [
        { artist: 'Blur', last_practiced: '2026-05-02' },
        { artist: 'Nirvana', last_practiced: '2026-01-15' },
      ],
      itunes: {
        Muse: [track('Starlight', 'Muse')],
        Blur: [track('Song 2', 'Blur'), track('Beetlebum', 'Blur')],
        Nirvana: [track('Lithium', 'Nirvana'), track('Not Them', 'Nirvana Tribute Band')],
      },
    });

    await pick('Starlight by Muse');
    expect(picks()).toEqual(['Starlight by Muse', 'Song 2 by Blur', 'Lithium by Nirvana', 'Beetlebum by Blur']);
    expect(await pick('Starlight by Muse')).toHaveTextContent('Muse is one of your favorite artists');
    expect(await pick('Song 2 by Blur')).toHaveTextContent('You practiced Blur on 2 May');
  });

  it('finds an artist whose songs come after many by others', async () => {
    const others = Array.from({ length: 30 }, (_, i) => track(`Yes ${i}`, `Someone ${i}`));
    renderPage({ preferences: likes('Yes'), itunes: { Yes: [...others, track('Roundabout', 'Yes')] } });

    await pick('Roundabout by Yes');
    expect(picks()).toEqual(['Roundabout by Yes']);
  });

  it('ranks results in a chosen genre first and says so', async () => {
    renderPage({
      preferences: { artists: ['Muse'], genres: ['Rock'] },
      itunes: { Muse: [track('Quiet', 'Muse', 'Classical'), track('Loud', 'Muse', 'Hard Rock')] },
    });

    await pick('Loud by Muse');
    expect(picks()).toEqual(['Loud by Muse', 'Quiet by Muse']);
    expect(await pick('Loud by Muse')).toHaveTextContent('matches your genre Rock');
    expect(await pick('Quiet by Muse')).not.toHaveTextContent('matches your genre');
  });

  it('searches by genre when there are no artists, keeping only that genre', async () => {
    renderPage({
      preferences: { artists: [], genres: ['Jazz'] },
      itunes: { Jazz: [track('So What', 'Miles Davis', 'Jazz'), track('Jazz', 'Someone', 'Pop')] },
    });

    await pick('So What by Miles Davis');
    expect(picks()).toEqual(['So What by Miles Davis']);
    expect(await pick('So What by Miles Davis')).toHaveTextContent('Matches your genre Jazz');
  });

  // Searching iTunes for these two names finds no songs in the genre
  it.each([
    ['Blues', 'electric blues'],
    ['Alternative', 'alternative rock'],
  ])('searches for %s with a term that finds songs in it', async (genre, term) => {
    const { searches } = renderPage({
      preferences: { artists: [], genres: [genre] },
      itunes: {
        [genre]: [track(genre, 'Someone', 'Pop')],
        [term]: [track('In Genre', 'A Band', genre), track('Out Of Genre', 'A Band', 'Pop')],
      },
    });

    expect(await pick('In Genre by A Band')).toHaveTextContent(`Matches your genre ${genre}`);
    expect(picks()).toEqual(['In Genre by A Band']);
    expect(searches).toEqual([term]);
  });

  it('leaves out library songs, dismissed songs and repeats', async () => {
    renderPage({
      preferences: likes('The Beatles'),
      library: [{ title: 'blackbird', artist: 'Beatles' }, { title: 'Yesterday', artist: null }],
      dismissed: [{ title: 'Help!', artist: 'The Beatles' }],
      itunes: {
        'The Beatles': [
          track('Blackbird (Remastered 2009)', 'The Beatles'),
          track('Yesterday', 'The Beatles'),
          track('Help! - Remastered', 'The Beatles'),
          track('Something', 'The Beatles'),
          track('Something (Remastered)', 'The Beatles'),
        ],
      },
    });

    await pick('Something by The Beatles');
    expect(picks()).toEqual(['Something by The Beatles']);
  });

  it('adds a pick to the library with its title, artist, album and cover art', async () => {
    const { writes } = renderPage({ preferences: likes('Muse'), itunes: { Muse: [track('Starlight', 'Muse')] } });

    await user.click(within(await pick('Starlight by Muse')).getByRole('button', { name: 'Add to library' }));

    expect(await screen.findByText('Added Starlight to your library.')).toBeInTheDocument();
    expect(picks()).toEqual([]);
    expect(writes).toEqual([{
      method: 'POST', url: '/api/songs',
      body: {
        title: 'Starlight', artist: 'Muse', album: 'Starlight LP',
        cover_art_url: 'https://art.example/Starlight/600x600bb.jpg',
      },
    }]);
  });

  it('records Not for me and removes the pick', async () => {
    const { writes } = renderPage({
      preferences: likes('Muse'), itunes: { Muse: [track('Starlight', 'Muse'), track('Uprising', 'Muse')] },
    });

    await user.click(within(await pick('Starlight by Muse')).getByRole('button', { name: 'Not for me' }));

    expect(picks()).toEqual(['Uprising by Muse']);
    expect(writes).toEqual([{
      method: 'POST', url: '/api/suggestions/dismissed', body: { title: 'Starlight', artist: 'Muse' },
    }]);
  });
});

describe('when there is nothing to show', () => {
  it('says so without searching when there are no preferences and no history', async () => {
    const { searches } = renderPage({});
    expect(await screen.findByRole('status')).toHaveTextContent('Nothing to go on yet');
    expect(searches).toEqual([]);
  });

  it('says so when iTunes fails', async () => {
    renderPage({ preferences: likes('Muse'), itunes: 'down' });
    expect(await screen.findByRole('status')).toHaveTextContent('Could not reach iTunes');
    expect(button('Try again')).toBeInTheDocument();
  });

  it('says so when iTunes returns nothing', async () => {
    renderPage({ preferences: likes('Muse') });
    expect(await screen.findByRole('status')).toHaveTextContent('No new songs found');
  });
});
