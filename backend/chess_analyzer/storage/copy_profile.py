"""Copies the local profile (the JSON file plain uvicorn uses) into PostgreSQL, once, when moving to a
shared database:

    python -m chess_analyzer.storage.copy_profile [--from profile.json] [--dry-run]

The target is DATABASE_URL. Nothing in the target is overwritten: only what it lacks is added, so a
run that stopped halfway is simply run again. The source is only read."""

import argparse
import os
import sys
from pathlib import Path

from chess_analyzer.storage.profile_store import ProfileStore

PAGE = 200


def copy_profile(source: ProfileStore, target: ProfileStore, dry_run: bool = False) -> dict[str, int]:
    """Adds to target what it lacks from source. Returns how many of each were (or would be) added."""
    added = {"settings": 0, "favorites": 0, "results": 0, "repertoires": 0, "games": 0, "reviews": 0}

    settings = source.settings()
    if settings is not None and target.settings() is None:
        added["settings"] = 1
        if not dry_run:
            target.save_settings(settings)

    have = set(target.favorites())
    for key in source.favorites():
        if key not in have:
            added["favorites"] += 1
            if not dry_run:
                target.add_favorite(key)

    # Results have no key of their own, so a second run could not tell them apart: only into an empty
    # target, all at once, so a run that stops halfway does not leave some of them behind.
    if not target.results():
        results = source.results()
        added["results"] = len(results)
        if results and not dry_run:
            target.add_results(results)

    have = {repertoire.id for repertoire in target.repertoires()}
    for repertoire in source.repertoires():
        if repertoire.id not in have:
            added["repertoires"] += 1
            if not dry_run:
                target.save_repertoire(repertoire)

    games = [game for offset in range(0, source.game_count(), PAGE) for game in source.games(PAGE, offset)]
    missing = [game for game in games if target.game(game.id) is None]
    added["games"] = len(missing)
    if missing and not dry_run:
        target.add_games(missing)

    for game in games:
        review = source.review(game.id)
        if review is not None and target.review(game.id) is None:
            added["reviews"] += 1
            if not dry_run:
                target.save_review(review)
    return added


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Copy the local JSON profile into DATABASE_URL.")
    parser.add_argument("--from", dest="source", type=Path, help="the profile JSON file (default: as the server uses it)")
    parser.add_argument("--dry-run", action="store_true", help="only count what would be added (the tables are still created if missing)")
    args = parser.parse_args(argv)
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL is not set: there is no database to copy into.", file=sys.stderr)
        return 2

    from chess_analyzer.storage.json_file_store import DEFAULT_PROFILE_FILE, JsonFileProfileStore
    from chess_analyzer.storage.postgres_store import PostgresProfileStore  # needs psycopg only here

    path = args.source or Path(os.environ.get("PROFILE_FILE") or DEFAULT_PROFILE_FILE)
    if not path.exists():
        print(f"No profile at {path}: nothing to copy.", file=sys.stderr)
        return 2
    source = JsonFileProfileStore(path)
    target = PostgresProfileStore(url)
    try:
        added = copy_profile(source, target, args.dry_run)
    finally:
        target.close()
    verb = "Would add" if args.dry_run else "Added"
    print(verb + ": " + ", ".join(f"{name} {count}" for name, count in added.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
