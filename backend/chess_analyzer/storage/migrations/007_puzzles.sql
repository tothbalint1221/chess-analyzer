-- The puzzle catalog, shared by every profile: Lichess CC0 puzzles (imported once, more come from the
-- Lichess API when a filter runs dry) and later puzzles made from a profile's own games.
CREATE TABLE puzzles (
    id text PRIMARY KEY,
    fen text NOT NULL,
    moves text[] NOT NULL,
    rating integer NOT NULL,
    rating_deviation integer,
    popularity integer,
    plays integer,
    themes text[] NOT NULL DEFAULT '{}',
    source text NOT NULL,
    -- Only for a puzzle made from the profile's own game: whose game, which game, which ply.
    profile_id text REFERENCES profiles (id) ON DELETE CASCADE,
    game_id text,
    ply integer,
    added_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX puzzles_rating ON puzzles (rating);
CREATE INDEX puzzles_themes ON puzzles USING gin (themes);

CREATE TABLE puzzle_attempts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    puzzle_id text NOT NULL REFERENCES puzzles (id),
    solved boolean NOT NULL,
    hinted boolean NOT NULL,
    seconds real NOT NULL,
    rating_before real NOT NULL,
    rating_after real NOT NULL,
    at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX puzzle_attempts_newest ON puzzle_attempts (profile_id, id DESC);
CREATE INDEX puzzle_attempts_puzzle ON puzzle_attempts (profile_id, puzzle_id, id DESC);

CREATE TABLE puzzle_ratings (
    profile_id text PRIMARY KEY REFERENCES profiles (id) ON DELETE CASCADE,
    rating real NOT NULL,
    deviation real NOT NULL,
    volatility real NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
