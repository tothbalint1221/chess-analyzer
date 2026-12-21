from dataclasses import asdict
from datetime import timedelta
from pathlib import Path
from typing import Any

import psycopg
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from chess_analyzer.domain import Game, GameReview, Repertoire, TrainingResult
from chess_analyzer.storage.profile_store import LOCAL_PROFILE, ProfileStore, move_from_json

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"
MIGRATION_LOCK = 4_172_009_311
"""pg_advisory_xact_lock key: two servers starting at once run the migrations one after the other."""


def migrate(connection: psycopg.Connection) -> None:
    """Runs the numbered .sql files that have not run yet, each in its own transaction. Each one first
    takes a transaction lock, so a second server starting at the same time waits and then sees the
    version as done. A transaction lock, unlike a session one, also works behind a pooler (PgBouncer)."""
    with connection.transaction():
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (MIGRATION_LOCK,))
        connection.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        with connection.transaction():
            connection.execute("SELECT pg_advisory_xact_lock(%s)", (MIGRATION_LOCK,))
            if connection.execute("SELECT 1 FROM schema_migrations WHERE version = %s", (path.stem,)).fetchone():
                continue
            connection.execute(path.read_text(encoding="utf-8"))
            connection.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (path.stem,))


class PostgresProfileStore(ProfileStore):
    """The profile in PostgreSQL. Every row carries profile_id, so more profiles can come later.

    Connections come from a small pool that tests each one before handing it out, so a connection
    the server closed (a database restart, or Neon suspending after a few idle minutes) is replaced
    instead of failing the next request. prepare_threshold=None keeps it working behind PgBouncer,
    e.g. Neon's -pooler address."""

    def __init__(self, url: str, profile_id: str = LOCAL_PROFILE) -> None:
        self._profile = profile_id
        self._pool = ConnectionPool(
            url,
            min_size=1,
            max_size=4,
            kwargs={"autocommit": True, "prepare_threshold": None},
            check=ConnectionPool.check_connection,
            open=True,
        )
        with self._pool.connection() as connection:
            migrate(connection)
        self._execute(
            "INSERT INTO profiles (id, name) VALUES (%s, %s) ON CONFLICT (id) DO NOTHING",
            (profile_id, "Local profile"),
        )

    def _execute(self, query: str, params: tuple = ()) -> None:
        with self._pool.connection() as connection:
            connection.execute(query, params)

    def _rows(self, query: str, params: tuple = ()) -> list[tuple]:
        with self._pool.connection() as connection:
            return connection.execute(query, params).fetchall()

    def close(self) -> None:
        self._pool.close()

    def settings(self) -> dict[str, Any] | None:
        rows = self._rows("SELECT settings FROM profiles WHERE id = %s", (self._profile,))
        return rows[0][0] if rows else None

    def save_settings(self, settings: dict[str, Any]) -> None:
        self._execute("UPDATE profiles SET settings = %s WHERE id = %s", (Jsonb(settings), self._profile))

    def favorites(self) -> list[str]:
        rows = self._rows(
            "SELECT key FROM favorites WHERE profile_id = %s ORDER BY created_at, key", (self._profile,)
        )
        return [row[0] for row in rows]

    def add_favorite(self, key: str) -> None:
        self._execute(
            "INSERT INTO favorites (profile_id, key) VALUES (%s, %s) ON CONFLICT DO NOTHING", (self._profile, key)
        )

    def remove_favorite(self, key: str) -> None:
        self._execute("DELETE FROM favorites WHERE profile_id = %s AND key = %s", (self._profile, key))

    RESULT_INSERT = """INSERT INTO training_results
        (profile_id, opening_id, line_id, color, start_ply, depth, full_line, mistakes, hints, finished_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)"""

    def add_result(self, result: TrainingResult) -> None:
        self._execute(self.RESULT_INSERT, self._result_values(result))

    def add_results(self, results: list[TrainingResult]) -> None:
        # One transaction: a copy that stops halfway leaves no results, so running it again adds them all.
        with self._pool.connection() as connection, connection.transaction(), connection.cursor() as cursor:
            cursor.executemany(self.RESULT_INSERT, [self._result_values(result) for result in results])

    def _result_values(self, result: TrainingResult) -> tuple:
        return (self._profile, result.opening_id, result.line_id, result.color, result.start_ply, result.depth,
                result.full, result.mistakes, result.hints, result.finished_at)

    def results(self) -> list[TrainingResult]:
        rows = self._rows(
            """SELECT opening_id, line_id, color, start_ply, depth, full_line, mistakes, hints, finished_at
               FROM training_results WHERE profile_id = %s ORDER BY finished_at""",
            (self._profile,),
        )
        return [TrainingResult(*row) for row in rows]

    def repertoires(self) -> list[Repertoire]:
        rows = self._rows(
            """SELECT id, name, lines, created_at, updated_at FROM repertoires
               WHERE profile_id = %s ORDER BY created_at, id""",
            (self._profile,),
        )
        return [Repertoire(id, name, tuple(tuple(line) for line in lines), created, updated)
                for id, name, lines, created, updated in rows]

    def save_repertoire(self, repertoire: Repertoire) -> None:
        self._execute(
            """INSERT INTO repertoires (profile_id, id, name, lines, created_at, updated_at)
               VALUES (%s, %s, %s, %s, %s, %s)
               ON CONFLICT (profile_id, id) DO UPDATE SET name = EXCLUDED.name, lines = EXCLUDED.lines,
               updated_at = EXCLUDED.updated_at""",
            (self._profile, repertoire.id, repertoire.name, Jsonb([list(line) for line in repertoire.lines]),
             repertoire.created_at, repertoire.updated_at),
        )

    def delete_repertoire(self, repertoire_id: str) -> None:
        self._execute(
            "DELETE FROM repertoires WHERE profile_id = %s AND id = %s", (self._profile, repertoire_id)
        )

    GAME_COLUMNS = """id, source, url, white, black, white_elo, black_elo, result, played_at, time_class,
                      user_color, opening, start_fen, moves, pgn, imported_at, clocks"""

    def games(self, limit: int, offset: int) -> list[Game]:
        rows = self._rows(
            f"""SELECT {self.GAME_COLUMNS} FROM games WHERE profile_id = %s
                ORDER BY coalesce(played_at, imported_at) DESC, id DESC LIMIT %s OFFSET %s""",
            (self._profile, limit, offset),
        )
        return [game_from_row(row) for row in rows]

    def game_count(self) -> int:
        return self._rows("SELECT count(*) FROM games WHERE profile_id = %s", (self._profile,))[0][0]

    def game(self, game_id: str) -> Game | None:
        rows = self._rows(
            f"SELECT {self.GAME_COLUMNS} FROM games WHERE profile_id = %s AND id = %s", (self._profile, game_id)
        )
        return game_from_row(rows[0]) if rows else None

    def add_games(self, games: list[Game]) -> list[str]:
        added = []
        with self._pool.connection() as connection, connection.transaction():
            for game in games:
                row = connection.execute(
                    f"""INSERT INTO games (profile_id, {self.GAME_COLUMNS})
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        ON CONFLICT (profile_id, id) DO UPDATE SET clocks = EXCLUDED.clocks
                        WHERE games.clocks IS NULL AND EXCLUDED.clocks IS NOT NULL
                        RETURNING id, xmax = 0""",
                    (self._profile, game.id, game.source, game.url, game.white, game.black, game.white_elo,
                     game.black_elo, game.result, game.played_at, game.time_class, game.user_color, game.opening,
                     game.start_fen, Jsonb(list(game.moves)), game.pgn, game.imported_at,
                     Jsonb(list(game.clocks)) if game.clocks else None),
                ).fetchone()
                if row and row[1]:
                    added.append(row[0])
        return added


    def review(self, game_id: str) -> GameReview | None:
        rows = self._rows(
            """SELECT game_id, status, depth, rules, moves, accuracy, updated_at FROM game_reviews
               WHERE profile_id = %s AND game_id = %s""",
            (self._profile, game_id),
        )
        if not rows:
            return None
        game_id, status, depth, rules, moves, accuracy, updated_at = rows[0]
        return GameReview(game_id, status, depth, rules, tuple(move_from_json(move) for move in moves),
                          tuple(accuracy) if accuracy else None, updated_at)

    def save_review(self, review: GameReview) -> None:
        self._execute(
            """INSERT INTO game_reviews (profile_id, game_id, status, depth, rules, moves, accuracy, updated_at)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (profile_id, game_id) DO UPDATE SET status = EXCLUDED.status, depth = EXCLUDED.depth,
               rules = EXCLUDED.rules, moves = EXCLUDED.moves, accuracy = EXCLUDED.accuracy,
               updated_at = EXCLUDED.updated_at""",
            self._review_values(review),
        )

    def review_states(self, game_ids: list[str]) -> dict[str, tuple[str, int]]:
        rows = self._rows(
            """SELECT game_id, status, jsonb_array_length(moves) FROM game_reviews
               WHERE profile_id = %s AND game_id = ANY(%s)""",
            (self._profile, game_ids),
        )
        return {game_id: (status, done) for game_id, status, done in rows}

    def claim_review(self, worker: str, lease: timedelta) -> str | None:
        # SKIP LOCKED: two servers claiming at the same moment get different reviews, not the same one.
        rows = self._rows(
            """UPDATE game_reviews SET claimed_by = %(worker)s, claimed_at = now()
               WHERE (profile_id, game_id) = (
                   SELECT r.profile_id, r.game_id FROM game_reviews r
                   JOIN games g ON g.profile_id = r.profile_id AND g.id = r.game_id
                   WHERE r.profile_id = %(profile)s AND r.status IN ('queued', 'running')
                     AND (r.claimed_by IS NULL OR r.claimed_by = %(worker)s OR r.claimed_at < now() - %(lease)s)
                   ORDER BY coalesce(g.played_at, g.imported_at) DESC, g.id DESC
                   LIMIT 1 FOR UPDATE OF r SKIP LOCKED)
               RETURNING game_id""",
            {"worker": worker, "profile": self._profile, "lease": lease},
        )
        return rows[0][0] if rows else None

    def take_review(self, review: GameReview, worker: str) -> None:
        self._execute(
            """INSERT INTO game_reviews
                   (profile_id, game_id, status, depth, rules, moves, accuracy, updated_at, claimed_by, claimed_at)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, now())
               ON CONFLICT (profile_id, game_id) DO UPDATE SET status = EXCLUDED.status, depth = EXCLUDED.depth,
               rules = EXCLUDED.rules, moves = EXCLUDED.moves, accuracy = EXCLUDED.accuracy,
               updated_at = EXCLUDED.updated_at, claimed_by = EXCLUDED.claimed_by, claimed_at = now()""",
            (*self._review_values(review), worker),
        )

    def reclaim_review(self, game_id: str, worker: str) -> None:
        # Only the hold changes, on the row as it is now: moves the old holder saved meanwhile stay,
        # and a review it finished meanwhile is not opened again.
        self._execute(
            """UPDATE game_reviews SET claimed_by = %s, claimed_at = now()
               WHERE profile_id = %s AND game_id = %s AND status IN ('queued', 'running')""",
            (worker, self._profile, game_id),
        )

    def save_claimed(self, review: GameReview, worker: str) -> bool:
        profile, game_id, status, depth, rules, moves, accuracy, updated_at = self._review_values(review)
        rows = self._rows(
            """UPDATE game_reviews SET status = %s, depth = %s, rules = %s, moves = %s, accuracy = %s,
                   updated_at = %s, claimed_at = now()
               WHERE profile_id = %s AND game_id = %s AND claimed_by = %s
               RETURNING game_id""",
            (status, depth, rules, moves, accuracy, updated_at, profile, game_id, worker),
        )
        return bool(rows)

    def _review_values(self, review: GameReview) -> tuple:
        return (self._profile, review.game_id, review.status, review.depth, review.rules,
                Jsonb([asdict(move) for move in review.moves]),
                Jsonb(list(review.accuracy)) if review.accuracy else None, review.updated_at)

    def pending_reviews(self) -> list[str]:
        rows = self._rows(
            "SELECT game_id FROM game_reviews WHERE profile_id = %s AND status IN ('queued', 'running')",
            (self._profile,),
        )
        return [row[0] for row in rows]


def game_from_row(row: tuple) -> Game:
    values = list(row)
    values[13] = tuple(values[13])  # moves
    values[16] = tuple(values[16]) if values[16] is not None else None  # clocks
    return Game(*values)
