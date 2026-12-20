-- Which server holds a review in progress, so two servers sharing the database never work on the
-- same game. A hold older than the lease (a computer gone to sleep) can be taken over.
ALTER TABLE game_reviews ADD COLUMN claimed_by text;
ALTER TABLE game_reviews ADD COLUMN claimed_at timestamptz;
