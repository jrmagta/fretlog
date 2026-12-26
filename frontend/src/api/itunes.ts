export interface CoverArt {
  url: string;       // full size, the one that gets saved
  thumbnail: string;
  album: string | null;
  artist: string | null;
}

export interface SearchResult {
  artworkUrl100?: string;
  collectionName?: string;
  artistName?: string;
  trackName?: string;
  primaryGenreName?: string;
}

// Called straight from the browser: the iTunes Search API needs no key and allows CORS
export async function searchSongs(params: Record<string, string>): Promise<SearchResult[]> {
  const res = await fetch(
    `https://itunes.apple.com/search?${new URLSearchParams({ ...params, entity: 'song' })}`
  );
  if (!res.ok) throw new Error(`iTunes search failed: ${res.status}`);
  const { results }: { results: SearchResult[] } = await res.json();
  return results;
}

export const fullSizeArt = (artworkUrl100: string) => artworkUrl100.replace('100x100bb', '600x600bb');

export async function searchCoverArt(title: string, artist: string): Promise<CoverArt[]> {
  const term = [title, artist].map(s => s.trim()).filter(Boolean).join(' ');
  const results = await searchSongs({ term, limit: '6' });
  return results.flatMap(r => r.artworkUrl100
    ? [{
        url: fullSizeArt(r.artworkUrl100),
        thumbnail: r.artworkUrl100,
        album: r.collectionName ?? null,
        artist: r.artistName ?? null,
      }]
    : []);
}
