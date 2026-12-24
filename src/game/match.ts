// One drive with everything around it: who has the wheel, the ghost to race, and the recording for teaching.

import { carById } from '../core/cars'
import type { RawInput } from '../core/controls'
import { createDrive, driveOn, resetCar, stepDrive, totalTime, type Drive, type DriveEvent } from '../core/drive'
import { createDrift, type DriftScore } from '../core/drift'
import { gaveUp, setbacks } from '../core/exam'
import { createRace } from '../core/race'
import { createRecorder, type Refusal, type Taught } from '../core/recording'
import { createStuckWatch } from '../core/stuckWatch'
import type { Input } from '../core/vehicle'
import type { Choice } from './choice'

export type Driver = (d: Drive) => Input
export type MatchOptions = {
  help: boolean
  /** The player's AI. */
  mine: Driver
  /** Who drives the ghost, if there is one. */
  rival: Driver | null
  /** The AI drives alone, from the start. */
  watch: boolean
}
export type Match = {
  drive: Drive
  step(raw: RawInput | Input): DriveEvent | null
  swap(): void
  /** Puts the car back when the player asks for it. */
  reset(): void
  pilot(): 'you' | 'ai'
  drivenBy(): 'you' | 'ai' | 'both'
  /** What the player has scored by sliding. */
  drift(): DriftScore
  ghost(): Drive | null
  gap(): number | null
  /** The AI has the wheel and keeps failing at the same place. */
  aiStuck(): boolean
  over(): boolean
  /** Null until the finish. */
  taught(): Taught | Refusal | null
}

const SAME_PLACE = 50, TRIES = 3

export function createMatch(choice: Choice, { help, mine, rival, watch }: MatchOptions): Match {
  const car = carById(choice.car), drive = createDrive(choice.route, car, help)
  const recorder = createRecorder(), race = createRace(), drift = createDrift()
  let ghost = rival && !watch ? driveOn(drive, car, false) : null
  const ghostStuck = createStuckWatch()
  let pilot: 'you' | 'ai' = watch ? 'ai' : 'you'
  let stuck = createStuckWatch()
  /** Where the AI was put back since it took the wheel. */
  let failedAt: number[] = []
  let tookWheel = false
  /** What the drive had cost when the AI took the wheel. */
  let since = { setbacks: 0, time: 0 }
  let result: Taught | Refusal | null = null
  drive.swapped = watch

  function stepGhost() {
    if (!ghost || ghost.status === 'finished' || gaveUp(ghost)) return
    stepDrive(ghost, rival!(ghost))
    if (ghostStuck.step(ghost)) resetCar(ghost, 'reset')
  }

  const over = () => drive.status === 'finished' || (pilot === 'ai' && gaveUp(drive, since))

  return {
    drive, over,
    step(raw) {
      if (over()) return null
      let event: DriveEvent | null
      if (pilot === 'you') {
        if (!drive.swapped) recorder.before(drive)
        event = stepDrive(drive, raw)
        drift.step(drive, event)
        if (!drive.swapped) recorder.after(drive, event)
      } else {
        event = stepDrive(drive, mine(drive))
        if (stuck.step(drive)) event = resetCar(drive, 'reset')
        if (event && event.kind !== 'finish') failedAt.push(event.s)
      }

      if (ghost && drive.status !== 'waiting') {
        stepGhost()
        race.step(drive, ghost)
        // The results need a real time, so the ghost drives on to its end without being drawn.
        if (drive.status === 'finished') {
          while (ghost.status !== 'finished' && !gaveUp(ghost)) stepGhost()
          race.step(drive, ghost)
        }
      }
      if (drive.status === 'finished') result = recorder.finish(drive)
      return event
    },
    swap() {
      if (over()) return
      pilot = pilot === 'you' ? 'ai' : 'you'
      drive.swapped = tookWheel = true
      // The keyboard steering goes on from what the car is doing now.
      drive.input = { ...drive.applied }
      since = { setbacks: setbacks(drive), time: totalTime(drive) }
      drift.lose()
      ghost = null
      stuck = createStuckWatch()
      failedAt = []
    },
    reset() {
      if (drive.status !== 'driving') return
      const event = resetCar(drive, 'reset')
      drift.lose()
      if (pilot === 'you') recorder.setback(event)
    },
    pilot: () => pilot,
    drivenBy: () => !drive.swapped ? 'you' : watch && !tookWheel ? 'ai' : 'both',
    drift: drift.read,
    ghost: () => ghost,
    gap: () => ghost ? race.gap() : null,
    aiStuck() {
      const last = failedAt.slice(-TRIES), furthest = Math.max(...last)
      return last.length === TRIES && furthest - Math.min(...last) <= SAME_PLACE && drive.place.s <= furthest + SAME_PLACE
    },
    taught: () => result
  }
}
