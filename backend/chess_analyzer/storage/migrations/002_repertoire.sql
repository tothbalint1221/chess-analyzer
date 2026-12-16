CREATE TABLE repertoires (
    profile_id text NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
    id text NOT NULL,
    name text NOT NULL,
    lines jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    PRIMARY KEY (profile_id, id)
);
