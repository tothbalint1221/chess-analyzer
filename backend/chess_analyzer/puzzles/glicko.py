"""Glicko-2 (Glickman, 2012) for one puzzle at a time: the puzzle is the opponent, solving it is a win."""

import math

from chess_analyzer.domain import PuzzleRating

SCALE = 173.7178
TAU = 0.75
"""How fast the volatility may change; Lichess uses 0.75."""
MIN_DEVIATION = 45.0
"""Lichess keeps a player's deviation at least this, so the rating never freezes."""
MAX_DEVIATION = 350.0
PUZZLE_DEVIATION = 80.0
"""For a puzzle whose deviation is not known (one made from the player's own game)."""
EPSILON = 0.000001


def rate(player: PuzzleRating, puzzle_rating: float, puzzle_deviation: float | None, solved: bool) -> PuzzleRating:
    mu = (player.rating - 1500) / SCALE
    phi = player.deviation / SCALE
    mu_j = (puzzle_rating - 1500) / SCALE
    phi_j = (puzzle_deviation or PUZZLE_DEVIATION) / SCALE
    score = 1.0 if solved else 0.0

    g = 1 / math.sqrt(1 + 3 * phi_j ** 2 / math.pi ** 2)
    expected = 1 / (1 + math.exp(-g * (mu - mu_j)))
    v = 1 / (g ** 2 * expected * (1 - expected))
    delta = v * g * (score - expected)

    volatility = _volatility(phi, player.volatility, v, delta)
    phi_star = math.sqrt(phi ** 2 + volatility ** 2)
    phi_new = 1 / math.sqrt(1 / phi_star ** 2 + 1 / v)
    mu_new = mu + phi_new ** 2 * g * (score - expected)

    deviation = min(max(phi_new * SCALE, MIN_DEVIATION), MAX_DEVIATION)
    return PuzzleRating(mu_new * SCALE + 1500, deviation, volatility)


def _volatility(phi: float, sigma: float, v: float, delta: float) -> float:
    """Step 5 of the paper: the Illinois algorithm finds the new volatility."""
    a = math.log(sigma ** 2)

    def f(x: float) -> float:
        ex = math.exp(x)
        return ex * (delta ** 2 - phi ** 2 - v - ex) / (2 * (phi ** 2 + v + ex) ** 2) - (x - a) / TAU ** 2

    low = a
    if delta ** 2 > phi ** 2 + v:
        high = math.log(delta ** 2 - phi ** 2 - v)
    else:
        k = 1
        while f(a - k * TAU) < 0:
            k += 1
        high = a - k * TAU
    f_low, f_high = f(low), f(high)
    while abs(high - low) > EPSILON:
        c = low + (low - high) * f_low / (f_high - f_low)
        f_c = f(c)
        if f_c * f_high <= 0:
            low, f_low = high, f_high
        else:
            f_low /= 2
        high, f_high = c, f_c
    return math.exp(low / 2)
