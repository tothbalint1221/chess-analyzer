CREATE TABLE game_reviews (
    profile_id text NOT NULL,
    game_id text NOT NULL,
    status text NOT NULL,
    depth integer NOT NULL,
    rules text NOT NULL,
    moves jsonb NOT NULL,
    accuracy jsonb,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (profile_id, game_id),
    FOREIGN KEY (profile_id, game_id) REFERENCES games (profile_id, id) ON DELETE CASCADE
);

CREATE INDEX game_reviews_pending ON game_reviews (profile_id) WHERE status IN ('queued', 'running');
