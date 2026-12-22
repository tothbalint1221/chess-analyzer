-- Puzzles where the player moves first (Polgár, famous games): fen is the player's position, moves[0] the
-- player's move. Lichess puzzles keep the opponent's move first.
ALTER TABLE puzzles ADD COLUMN opponent_first boolean NOT NULL DEFAULT true;

-- Woodpecker sets: a fixed, ordered list of catalog puzzles. A changed set is a new version.
CREATE TABLE woodpecker_sets (
    id text NOT NULL,
    version integer NOT NULL,
    title text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (id, version)
);

CREATE TABLE woodpecker_set_entries (
    set_id text NOT NULL,
    set_version integer NOT NULL,
    position integer NOT NULL,
    puzzle_id text NOT NULL REFERENCES puzzles (id),
    level text NOT NULL,
    PRIMARY KEY (set_id, set_version, position),
    UNIQUE (set_id, set_version, puzzle_id),
    FOREIGN KEY (set_id, set_version) REFERENCES woodpecker_sets (id, version) ON DELETE CASCADE
);

-- A profile's passes through a set. At most one unfinished run per profile.
CREATE TABLE woodpecker_runs (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    set_id text NOT NULL,
    set_version integer NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    end_reason text,
    FOREIGN KEY (set_id, set_version) REFERENCES woodpecker_sets (id, version)
);

CREATE UNIQUE INDEX woodpecker_runs_active ON woodpecker_runs (profile_id) WHERE finished_at IS NULL;
CREATE INDEX woodpecker_runs_newest ON woodpecker_runs (profile_id, id DESC);

CREATE TABLE woodpecker_cycles (
    run_id bigint NOT NULL REFERENCES woodpecker_runs (id) ON DELETE CASCADE,
    number smallint NOT NULL,
    planned_days integer NOT NULL,
    started_at timestamptz NOT NULL,
    finished_at timestamptz,
    PRIMARY KEY (run_id, number)
);

-- One result per puzzle and cycle: a resent result is not counted twice.
CREATE TABLE woodpecker_results (
    run_id bigint NOT NULL,
    cycle smallint NOT NULL,
    puzzle_id text NOT NULL REFERENCES puzzles (id),
    solved boolean NOT NULL,
    hinted boolean NOT NULL,
    seconds real NOT NULL,
    at timestamptz NOT NULL,
    PRIMARY KEY (run_id, cycle, puzzle_id),
    FOREIGN KEY (run_id, cycle) REFERENCES woodpecker_cycles (run_id, number) ON DELETE CASCADE
);
