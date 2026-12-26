export interface CoverArt {
  url: string;       // full size, the one that gets saved
  thumbnail: string;
  album: string | null;
  artist: string | null;
}

interface SearchResult {
  artworkUrl100?: string;
  collectionName?: string;
  artistName?: string;
}

// Called straight from the browser: the iTunes Search API needs no key and allows CORS
export async function searchCoverArt(title: string, artist: string): Promise<CoverArt[]> {
  const term = [title, artist].map(s => s.trim()).filter(Boolean).join(' ');
  const res = await fetch(
    `https://itunes.apple.com/search?${new URLSearchParams({ term, entity: 'song', limit: '6' })}`
  );
  if (!res.ok) throw new Error(`iTunes search failed: ${res.status}`);
  const { results }: { results: SearchResult[] } = await res.json();
  return results.flatMap(r => r.artworkUrl100
    ? [{
        url: r.artworkUrl100.replace('100x100bb', '600x600bb'),
        thumbnail: r.artworkUrl100,
        album: r.collectionName ?? null,
        artist: r.artistName ?? null,
      }]
    : []);
}
