import { BOARD_STYLES, DEFAULT_SETTINGS, ENGINE_LIMITS, type EngineSettings, type Settings, type Shortcuts } from './types'

const HEX_COLOR = /^#[0-9a-f]{6}$/i

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function shortcuts(value: unknown): Shortcuts {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const result = { ...DEFAULT_SETTINGS.shortcuts }
  for (const action of Object.keys(result) as (keyof Shortcuts)[]) {
    const key = saved[action]
    if (typeof key === 'string' && key.length > 0) result[action] = key
  }
  return result
}

function whole(value: unknown, [min, max]: readonly [number, number], fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback
}

function engine(value: unknown): EngineSettings {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS.engine
  return {
    enabled: bool(saved.enabled, d.enabled),
    lines: whole(saved.lines, ENGINE_LIMITS.lines, d.lines),
    depth: whole(saved.depth, ENGINE_LIMITS.depth, d.depth),
    showLines: bool(saved.showLines, d.showLines),
    evalBar: bool(saved.evalBar, d.evalBar),
    bestMoveArrow: bool(saved.bestMoveArrow, d.bestMoveArrow),
  }
}

/** Turns anything (an old save, a broken save, nothing) into valid Settings.
 *  Missing or wrong values fall back to the defaults, one by one. */
export function normalizeSettings(value: unknown): Settings {
  const saved = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  return {
    theme: oneOf(saved.theme, ['dark', 'light', 'system'] as const, d.theme),
    accent: typeof saved.accent === 'string' && HEX_COLOR.test(saved.accent) ? saved.accent : d.accent,
    boardStyle: oneOf(saved.boardStyle, BOARD_STYLES.map((style) => style.id), d.boardStyle),
    pieces: oneOf(saved.pieces, ['classic', 'modern'] as const, d.pieces),
    coordinates: bool(saved.coordinates, d.coordinates),
    highlights: bool(saved.highlights, d.highlights),
    arrows: bool(saved.arrows, d.arrows),
    puzzleHints: bool(saved.puzzleHints, d.puzzleHints),
    movement: oneOf(saved.movement, ['jump', 'slide'] as const, d.movement),
    sound: bool(saved.sound, d.sound),
    reviewRules: oneOf(saved.reviewRules, ['chesscom', 'lichess'] as const, d.reviewRules),
    showMoveLabels: bool(saved.showMoveLabels, d.showMoveLabels),
    figurineNotation: bool(saved.figurineNotation, d.figurineNotation),
    moveAnimations: bool(saved.moveAnimations, d.moveAnimations),
    shortcuts: shortcuts(saved.shortcuts),
    engine: engine(saved.engine),
  }
}
