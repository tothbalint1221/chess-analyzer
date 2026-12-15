from chess_analyzer.facade import create_game_api


def test_game_api_trains_a_line_longer_than_twenty_moves():
    api = create_game_api()
    assert len(api.openings()) > 100

    line = max((line for line in api.opening("ruy-lopez").lines), key=lambda line: line.move_count)
    assert line.move_count > 20

    start = api.start_training("ruy-lopez", line.id, "white", line.move_count)
    result = None
    for index in range(0, line.move_count, 2):
        result = api.play_move(start.session_id, line.moves[index])
        assert result.correct
    assert result.done
