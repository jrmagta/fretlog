import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { tabsApi } from '../api/tabs';
import type { Song, Tab } from '../api/types';
import TabViewer, { useOpenTab } from './TabViewer';
import './SongTabs.css';

// One song's tabs, for opening while practising
export default function SongTabs({ song, elapsed }: { song: Song; elapsed: string }) {
  const [tabs, setTabs] = useState<Tab[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { openTabId, openTab, closeTab } = useOpenTab();
  const viewing = tabs?.find(t => t.id === openTabId && t.content !== null);

  useEffect(() => {
    let current = true;
    tabsApi.list(song.id)
      .then(list => { if (current) setTabs(list); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [song.id]);

  return (
    <div className="song-tabs">
      <Link to={`/songs/${song.id}`} className="song-tabs-title">{song.title}</Link>
      {failed && <span className="song-tabs-empty">Couldn't load tabs</span>}
      {tabs?.length === 0 && (
        <span className="song-tabs-empty">
          No tabs yet{' '}
          <Link to={`/songs/${song.id}`} state={{ addTab: true }} className="song-tabs-add">+ Add tab</Link>
        </span>
      )}
      {tabs && tabs.length > 0 && (
        <div className="song-tabs-list">
          {tabs.map(tab => tab.url ? (
            <a key={tab.id} className="song-tabs-item" href={tab.url} target="_blank" rel="noopener noreferrer">
              {tab.name} ↗
            </a>
          ) : (
            <button key={tab.id} type="button" className="song-tabs-item" onClick={() => openTab(tab.id)}>
              {tab.name}
            </button>
          ))}
        </div>
      )}
      {viewing && <TabViewer tab={viewing} songTitle={song.title} elapsed={elapsed} onClose={closeTab} />}
    </div>
  );
}
