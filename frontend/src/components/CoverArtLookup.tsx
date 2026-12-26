import { useState } from 'react';
import { searchCoverArt, type CoverArt } from '../api/itunes';
import './CoverArtLookup.css';

interface Props {
  title: string;
  artist: string;
  selected: string;
  onPick: (art: CoverArt) => void;
  onClear: () => void;
}

type Lookup =
  | { status: 'idle' | 'searching' | 'failed' }
  | { status: 'done'; results: CoverArt[] };

export default function CoverArtLookup({ title, artist, selected, onPick, onClear }: Props) {
  const [lookup, setLookup] = useState<Lookup>({ status: 'idle' });

  async function find() {
    setLookup({ status: 'searching' });
    try {
      setLookup({ status: 'done', results: await searchCoverArt(title, artist) });
    } catch {
      setLookup({ status: 'failed' });
    }
  }

  const message =
    lookup.status === 'failed' ? 'Cover art lookup failed.' :
    lookup.status === 'done' && lookup.results.length === 0 ? 'No cover art found.' :
    null;

  return (
    <div className="cover-lookup">
      <div className="cover-lookup-bar">
        {selected && <img className="cover-lookup-preview" src={selected} alt="Selected cover art" />}
        <button
          type="button"
          className="library-add-toggle"
          onClick={find}
          disabled={!title.trim() || lookup.status === 'searching'}
        >
          {lookup.status === 'searching' ? 'Searching…' : 'Find cover art'}
        </button>
        {selected && (
          <button type="button" className="cancel-link" onClick={onClear}>Clear</button>
        )}
      </div>

      {message && <p className="cover-lookup-message" role="status">{message}</p>}

      {lookup.status === 'done' && lookup.results.length > 0 && (
        <div className="cover-lookup-results">
          {lookup.results.map((art, i) => {
            const label = `Use cover art from ${art.album ?? 'unknown album'} by ${art.artist ?? 'unknown artist'}`;
            return (
              <button
                key={i}
                type="button"
                className="cover-lookup-result"
                aria-label={label}
                title={[art.album, art.artist].filter(Boolean).join(' · ')}
                onClick={() => { onPick(art); setLookup({ status: 'idle' }); }}
              >
                <img src={art.thumbnail} alt="" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
