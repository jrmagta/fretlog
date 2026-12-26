-- One row at most: there are no user accounts
CREATE TABLE suggestion_preferences (
  id      BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  artists TEXT[] NOT NULL,
  genres  TEXT[] NOT NULL
);

CREATE TABLE dismissed_suggestions (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  artist       TEXT NOT NULL,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX dismissed_suggestions_song_idx ON dismissed_suggestions (lower(title), lower(artist));
