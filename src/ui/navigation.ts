// The browser's Back and Forward buttons. A drive or practice has an address of its own, so that Back leads to the routes.

import type { GamePhase } from '../game/game'
import type { Page } from './TopBar'

export const PLAY = '#play'

/** A drive cannot be reopened, so its address shows the routes. */
export const pageOf = (hash: string): Page =>
  hash === '#routes' || hash === PLAY ? 'routes' : hash === '#sensors' ? 'sensors' : hash === '#drivers' ? 'drivers' : hash === '#brain' ? 'brain' : 'garage'

/** What the game does when the address changes. After 'pause' the address of the drive has to come back. */
export function answerTo(hash: string, phase: GamePhase): 'show' | 'stay' | 'pause' | 'leave' {
  if (phase === 'start') return 'show'
  if (hash === PLAY) return 'stay'
  return phase === 'driving' || phase === 'graphicsLost' ? 'pause' : 'leave'
}
