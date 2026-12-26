import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import History from './History';
import type { Session } from '../api/types';

const session: Session = {
  id: 1, date: '2026-03-14', duration_minutes: 25, notes: null, reference_url: null, created_at: '',
  songs: [
    { id: 1, title: 'Practice Piece', artist: null, album: null, cover_art_url: null, reference_url: null, created_at: '' },
  ],
  techniques: [{ id: 1, name: 'Fingerpicking', category: null, reference_url: null, created_at: '' }],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function renderHistory(detail: () => Promise<Response> = async () => json(session)) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    url.endsWith('/sessions/1') ? detail() : json({ data: [session], total: 1 })
  ));
  render(
    <MemoryRouter>
      <History />
    </MemoryRouter>
  );
  const row = await screen.findByRole('article');
  const toggle = () => userEvent.click(within(row).getByRole('button', { name: /25m/ }));
  // How many times each tag is on screen within the row
  const tagCounts = () => [
    within(row).queryAllByText('Practice Piece').length,
    within(row).queryAllByText('Fingerpicking').length,
  ];
  return { row, toggle, tagCounts };
}

afterEach(() => vi.unstubAllGlobals());

describe('History tags', () => {
  it('shows each tag once when a row is collapsed, expanded and collapsed again', async () => {
    const { row, toggle, tagCounts } = await renderHistory();
    expect(tagCounts()).toEqual([1, 1]);

    await toggle();
    await within(row).findByText('Songs');
    expect(tagCounts()).toEqual([1, 1]);

    await toggle();
    expect(within(row).queryByText('Songs')).toBeNull();
    expect(tagCounts()).toEqual([1, 1]);
  });

  it('keeps the tags on the row while the detail is loading', async () => {
    const { row, toggle, tagCounts } = await renderHistory(() => new Promise<Response>(() => {}));
    await toggle();
    within(row).getByText('Loading…');
    expect(tagCounts()).toEqual([1, 1]);
  });
});
