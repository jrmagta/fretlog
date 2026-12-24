import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { songsApi } from '../api/songs';
import { tabsApi } from '../api/tabs';
import type { Song as SongType, Tab, TabInput } from '../api/types';
import TabForm from '../components/TabForm';
import TabViewer, { tabDetails, useOpenTab } from '../components/TabViewer';
import './Song.css';

export default function Song() {
  const songId = Number(useParams<{ id: string }>().id);

  const [song, setSong] = useState<SongType | null>(null);
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [error, setError] = useState('');

  // The dashboard's "+ Add tab" link asks for the form to be open on arrival
  const addTab = Boolean(useLocation().state?.addTab);
  const [editing, setEditing] = useState<number | 'new' | null>(addTab ? 'new' : null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { openTabId, openTab, closeTab } = useOpenTab();
  const viewing = tabs.find(t => t.id === openTabId && t.content !== null);

  useEffect(() => {
    let current = true;
    Promise.all([songsApi.get(songId), tabsApi.list(songId)])
      .then(([songData, tabList]) => {
        if (!current) return;
        setSong(songData);
        setTabs(tabList);
      })
      .catch(err => { if (current) setError((err as Error).message); });
    return () => { current = false; };
  }, [songId]);

  async function handleAdd(input: TabInput) {
    const tab = await tabsApi.create(songId, input);
    setTabs(prev => [...prev, tab]);
    setEditing(null);
  }

  async function handleUpdate(id: number, input: TabInput) {
    const tab = await tabsApi.update(songId, id, input);
    setTabs(prev => prev.map(t => t.id === id ? tab : t));
    setEditing(null);
  }

  async function handleDelete(id: number) {
    setDeleting(true);
    try {
      await tabsApi.delete(songId, id);
      setTabs(prev => prev.filter(t => t.id !== id));
      setConfirmDeleteId(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="library-page">
      <header className="library-header">
        <Link to="/" className="history-wordmark">
          <span className="wordmark-accent">F</span>RETLOG
        </Link>
        <nav className="library-nav">
          <Link to="/songs" className="library-nav-link">← Songs</Link>
        </nav>
      </header>

      {error && <div className="sessions-empty" role="alert">{error}</div>}
      {!error && !song && <div className="sessions-empty">Loading…</div>}

      {song && (
        <div className="library-content">
          <h1 className="history-title">{song.title}</h1>
          <div className="song-meta">
            {song.artist && <span>{song.artist}</span>}
            {song.reference_url && (
              <a href={song.reference_url} className="session-ref-link" target="_blank" rel="noopener noreferrer">
                reference ↗
              </a>
            )}
          </div>

          <div className="library-title-row">
            <h2 className="section-heading">Tabs</h2>
            {editing !== 'new' && (
              <button className="library-add-toggle" onClick={() => setEditing('new')}>+ Add tab</button>
            )}
          </div>

          {editing === 'new' && (
            <div className="library-add-form">
              <TabForm onSave={handleAdd} onCancel={() => setEditing(null)} />
            </div>
          )}

          {tabs.length === 0 && editing !== 'new' && (
            <div className="sessions-empty">No tabs yet. Paste one in, or add a link.</div>
          )}

          <div className="library-list">
            {tabs.map(tab => (
              <article key={tab.id} className="library-row">
                {editing === tab.id ? (
                  <div className="library-edit-form">
                    <TabForm tab={tab} onSave={input => handleUpdate(tab.id, input)} onCancel={() => setEditing(null)} />
                  </div>
                ) : (
                  <>
                    <div className="library-row-main">
                      {tab.url ? (
                        <a className="song-tab-open" href={tab.url} target="_blank" rel="noopener noreferrer">
                          <span className="library-primary">{tab.name} ↗</span>
                          <span className="library-secondary">{tabDetails(tab)}</span>
                        </a>
                      ) : (
                        <button className="song-tab-open" onClick={() => openTab(tab.id)}>
                          <span className="library-primary">{tab.name}</span>
                          <span className="library-secondary">{tabDetails(tab)}</span>
                        </button>
                      )}
                      <div className="history-actions">
                        <button
                          className="history-action-link"
                          aria-label={`Edit ${tab.name}`}
                          onClick={() => { setConfirmDeleteId(null); setEditing(tab.id); }}
                        >
                          Edit
                        </button>
                        <button
                          className="history-delete-btn"
                          aria-label={`Delete ${tab.name}`}
                          onClick={() => setConfirmDeleteId(confirmDeleteId === tab.id ? null : tab.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    {confirmDeleteId === tab.id && (
                      <div className="history-confirm">
                        <span className="history-confirm-text">Delete "{tab.name}"? This can't be undone.</span>
                        <button className="history-confirm-yes" onClick={() => handleDelete(tab.id)} disabled={deleting}>
                          {deleting ? 'Deleting…' : 'Yes, delete'}
                        </button>
                        <button
                          className="history-confirm-cancel"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={deleting}
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {song && viewing && <TabViewer tab={viewing} songTitle={song.title} onClose={closeTab} />}
    </div>
  );
}
