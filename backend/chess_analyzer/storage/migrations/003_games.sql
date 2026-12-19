CREATE TABLE games (
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    id text NOT NULL,
    source text NOT NULL,
    url text,
    white text NOT NULL,
    black text NOT NULL,
    white_elo integer,
    black_elo integer,
    result text NOT NULL,
    played_at timestamptz,
    time_class text,
    user_color text,
    opening text,
    start_fen text NOT NULL,
    moves jsonb NOT NULL,
    pgn text NOT NULL,
    imported_at timestamptz NOT NULL,
    PRIMARY KEY (profile_id, id)
);

CREATE INDEX games_newest ON games (profile_id, (coalesce(played_at, imported_at)) DESC, id DESC);
