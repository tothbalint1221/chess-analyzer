from pathlib import Path
from typing import Any

import psycopg
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from chess_analyzer.domain import Repertoire, TrainingResult
from chess_analyzer.storage.profile_store import LOCAL_PROFILE, ProfileStore

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def migrate(connection: psycopg.Connection) -> None:
    """Runs the numbered .sql files that have not run yet, each in its own transaction."""
    with connection.transaction():
        connection.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())"
        )
    done = {row[0] for row in connection.execute("SELECT version FROM schema_migrations")}
    for path in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if path.stem in done:
            continue
        with connection.transaction():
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

    def add_result(self, result: TrainingResult) -> None:
        self._execute(
            """INSERT INTO training_results
               (profile_id, opening_id, line_id, color, start_ply, depth, full_line, mistakes, hints, finished_at)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (self._profile, result.opening_id, result.line_id, result.color, result.start_ply, result.depth,
             result.full, result.mistakes, result.hints, result.finished_at),
        )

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
