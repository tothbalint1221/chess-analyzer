from chess_analyzer.facade import create_game_api


def test_game_api_plays_a_french_line_end_to_end():
    api = create_game_api()
    assert [opening.id for opening in api.openings()] == ["french"]

    start = api.start_training("french", "winawer", "black", 6)
    assert start.bot_move == "e2e4"

    first = api.play_move(start.session_id, "e7e6")
    assert first.correct and first.bot_move == "d2d4"

    api.play_move(start.session_id, "d7d5")
    last = api.play_move(start.session_id, "f8b4")
    assert last.correct and last.done and last.bot_move is None
