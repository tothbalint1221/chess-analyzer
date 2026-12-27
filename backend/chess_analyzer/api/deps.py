from typing import Annotated

from fastapi import Depends, Request

from chess_analyzer.facade import GameApi


def game_api(request: Request) -> GameApi:
    """The one GameApi of the running app, built at startup (see app.py)."""
    return request.app.state.game


Api = Annotated[GameApi, Depends(game_api)]
"""Route parameter type: `def route(game: Api)` gets the app's GameApi."""
