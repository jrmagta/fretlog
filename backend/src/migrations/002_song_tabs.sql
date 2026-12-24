CREATE TABLE song_tabs (
  id         SERIAL PRIMARY KEY,
  song_id    INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  content    TEXT,
  url        TEXT,
  tuning     TEXT,
  capo       INTEGER,
  notes      TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT song_tabs_content_or_url CHECK (num_nonnulls(content, url) = 1)
);

CREATE INDEX song_tabs_song_id_idx ON song_tabs (song_id);
