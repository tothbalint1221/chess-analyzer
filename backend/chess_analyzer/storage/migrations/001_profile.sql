CREATE TABLE profiles (
    id text PRIMARY KEY,
    name text NOT NULL,
    settings jsonb
);

CREATE TABLE favorites (
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    key text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (profile_id, key)
);

CREATE TABLE training_results (
    id bigserial PRIMARY KEY,
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    opening_id text NOT NULL,
    line_id text NOT NULL,
    color text NOT NULL,
    start_ply integer NOT NULL,
    depth integer NOT NULL,
    full_line boolean NOT NULL,
    mistakes integer NOT NULL,
    hints integer NOT NULL,
    finished_at timestamptz NOT NULL
);

CREATE INDEX training_results_profile ON training_results (profile_id, finished_at);
