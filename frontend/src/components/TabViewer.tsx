import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { Tab } from '../api/types';
import './TabViewer.css';

const FONT_SIZE_KEY = 'fretlog.tabFontSize';
const MIN_FONT_SIZE = 6;
const MAX_FONT_SIZE = 32;
const FONT_STEP = 2;

function savedFontSize(): number {
  const size = Number(localStorage.getItem(FONT_SIZE_KEY));
  return size >= MIN_FONT_SIZE && size <= MAX_FONT_SIZE ? size : 14;
}

// The open tab is in the URL (?tab=ID), so a phone's back button closes it
export function useOpenTab() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  return {
    openTabId: Number(params.get('tab')) || null,
    openTab: (id: number) => setParams({ tab: String(id) }),
    closeTab: () => {
      // 'default' means this is the first page visited, so there's nothing to go back to
      if (location.key === 'default') setParams({}, { replace: true });
      else navigate(-1);
    },
  };
}

// Stops the screen turning off. Browsers offer this only over HTTPS or on localhost.
function useScreenAwake() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let done = false;
    let lock: WakeLockSentinel | undefined;

    async function request() {
      if (document.visibilityState !== 'visible') return;
      try {
        const granted = await navigator.wakeLock.request('screen');
        if (done) granted.release();
        else lock = granted;
      } catch {
        // Refused, for example in battery saver mode. The tab is still readable.
      }
    }

    request();
    // The browser drops the lock whenever the page is hidden
    document.addEventListener('visibilitychange', request);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release();
    };
  }, []);
}

export function tabDetails(tab: Tab): string {
  return [tab.tuning, tab.capo ? `Capo ${tab.capo}` : null, tab.notes].filter(Boolean).join(' · ');
}

interface TabViewerProps {
  tab: Tab;
  songTitle: string;
  elapsed?: string;
  onClose: () => void;
}

export default function TabViewer({ tab, songTitle, elapsed, onClose }: TabViewerProps) {
  const [fontSize, setFontSize] = useState(savedFontSize);
  const closeRef = useRef<HTMLButtonElement>(null);
  const details = tabDetails(tab);

  useScreenAwake();
  useEffect(() => { closeRef.current?.focus(); }, []);

  function resize(step: number) {
    const size = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, fontSize + step));
    setFontSize(size);
    localStorage.setItem(FONT_SIZE_KEY, String(size));
  }

  // Rendered into <body>: the page's stacking contexts would keep it below other content
  return createPortal(
    <div
      className="tab-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`${songTitle}: ${tab.name}`}
      onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
    >
      <header className="tab-viewer-header">
        <button ref={closeRef} className="tab-viewer-btn" onClick={onClose} aria-label="Close tab">×</button>
        <div className="tab-viewer-title">
          <span className="tab-viewer-name">{tab.name}</span>
          <span className="tab-viewer-song">{songTitle}</span>
        </div>
        {elapsed && <span className="tab-viewer-elapsed">{elapsed}</span>}
        <button
          className="tab-viewer-btn"
          onClick={() => resize(-FONT_STEP)}
          disabled={fontSize <= MIN_FONT_SIZE}
          aria-label="Smaller text"
        >
          A−
        </button>
        <button
          className="tab-viewer-btn"
          onClick={() => resize(FONT_STEP)}
          disabled={fontSize >= MAX_FONT_SIZE}
          aria-label="Larger text"
        >
          A+
        </button>
      </header>
      {details && <div className="tab-viewer-details">{details}</div>}
      <pre className="tab-viewer-content" style={{ fontSize }} tabIndex={0}>{tab.content}</pre>
    </div>,
    document.body
  );
}
