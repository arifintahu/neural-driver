// Practice: eight cars drive, and after every 256 decisions the network learns from what worked (PPO).

import type { CarSpec } from './cars'
import { addCopyGradient, joinRecordings } from './copy'
import { createDrive, driveOn, stepDrive, type Drive } from './drive'
import { clamp } from './math'
import { Adam, clipGlobalNorm, randn } from './net'
import { toInput, type Nets } from './pilot'
import {
  ACT_DIM, clampLogStd, computeGAE, logProbOf, policyMean, ppoGrads, RolloutBuffer, sampleAction, type Batch
} from './ppo'
import type { Recording } from './recording'
import type { RouteSpec } from './route'
import { maskInputs, readInputs, type Sensors } from './sensors'
import { createStuckWatch } from './stuckWatch'

/** What practice and tests use. It follows the player's last drive. */
export type Setup = {
  type: RouteSpec['type']
  weather: RouteSpec['weather']
  obstacles: RouteSpec['obstacles']
  car: CarSpec['id']
  sensors: Sensors
}

export const CARS = 8, OWN_CARS = 4
export const UPDATES_PER_LESSON = 10, STEPS_PER_UPDATE = 256
/**
 * Every random action is held for this many steps, 0.1 s. A new one every step would cancel out the
 * one before it, so the AI would never really try to swerve, and would forget how to avoid obstacles.
 */
export const HOLD = 5

/** In steps, so 60 s. */
const LONGEST_ATTEMPT = 3000
/** Slow cars start up to this far further along the road, in metres. */
const MOST_SHIFT = 300
const GAMMA = 0.99, LAMBDA = 0.95
const PPO = { clip: 0.2, valueCoef: 0.5, entCoef: 0.001 }
const PASSES = 6, BATCH = 256, LEARNING_RATE = 3e-4, LARGEST_GRADIENT = 0.5
const VALUE_ONLY_UPDATES = 2
const TAUGHT_SAMPLES = 64
const FADE_LESSONS = 10, LASTING_PULL = 0.2

/**
 * How strongly practice is pulled towards the player's driving. It never fades to zero, because
 * without it the AI forgets how to avoid obstacles.
 */
export const pullAfter = (lessonsSinceTeaching: number, drives: number) =>
  drives === 0 ? 0 : Math.max(LASTING_PULL, 1 - lessonsSinceTeaching / FADE_LESSONS)

export function progressReward(d: Drive, advance: number, steer: number, lastSteer: number, crashed: boolean): number {
  return 0.1 * advance - 0.001 - 0.01 * Math.abs(steer - lastSteer)
    - (Math.abs(d.place.offset) > d.route.half ? 0.02 : 0) - (crashed ? 1 : 0)
}

/** A moving car anywhere up to 500 m before the end of the road, with 20 m clear ahead. */
export function startSomewhere(road: Drive, rng: () => number): Drive {
  let s: number
  do s = 20 + rng() * (road.route.length - 520)
  while (road.obstacles.items.some(o => o.s > s - 5 && o.s < s + 20))
  const offset = -2 + (rng() - 0.5) * 3, turned = (rng() - 0.5) * 0.2
  const shift = road.route.spec.obstacles === 'traffic' ? rng() * MOST_SHIFT : 0
  const d = driveOn(road, road.spec, false, s, offset, turned, shift)
  d.car.u = rng() * 20
  d.status = 'driving'
  return d
}

type Decision = { seen: Float32Array; action: Float32Array; chance: number; expected: number; steer: number; from: number }
type Attempt = {
  d: Drive
  stuck: ReturnType<typeof createStuckWatch>
  steps: number
  lastSteer: number
  discounted: number
  decision: Decision | null
}

export type Practice = {
  /** One step for all cars. True when it is time to learn. */
  step(): boolean
  /** Learns from one batch. True when that was the last one and driving can go on. */
  learn(pull: number): boolean
  cars(): Drive[]
  /** Attempts finished so far. */
  runs(): number
}

/** `vary` picks the road, car and weather of each attempt, for training the ready-made drivers. */
export function createPractice(
  nets: Nets, own: RouteSpec, car: CarSpec, drives: Recording[], rng: () => number, justCopied: boolean,
  sensors: Sensors, vary?: () => Drive
): Practice {
  const { policy, value, logStd } = nets
  const spreadGradient = new Float32Array(ACT_DIM)
  const policyAdam = new Adam([...policy.paramList(), logStd], LEARNING_RATE)
  const valueAdam = new Adam(value.paramList(), LEARNING_RATE)
  const taught = joinRecordings(drives, sensors), normal = () => randn(rng)
  const look = (d: Drive) => maskInputs(readInputs(d), sensors)

  // Building a road is slow, so every car keeps its own. Seeds above a million are never test roads.
  const mine = createDrive(own, car, false)
  const roads = Array.from({ length: CARS }, (_, i) => i < OWN_CARS
    ? mine
    : createDrive({ ...own, seed: 1e6 + Math.floor(rng() * 1e6) }, car, false))
  const begin = (i: number): Attempt =>
    ({ d: startSomewhere(vary ? vary() : roads[i], rng), stuck: createStuckWatch(), steps: 0, lastSteer: 0, discounted: 0, decision: null })
  const cars = roads.map((_, i) => begin(i))

  const rollout = new RolloutBuffer(CARS, STEPS_PER_UPDATE), returns = createSpread()
  const mean = new Float32Array(ACT_DIM)
  let updates = 0, runs = 0
  /** Steps since the last decision. */
  let held = 0
  let batches: Batch[] | null = null

  function decide(i: number): void {
    const car = cars[i], { d } = car, seen = look(d)
    policyMean(policy, seen, mean)
    const action = new Float32Array(ACT_DIM)
    sampleAction(mean, logStd, action, normal)
    car.decision = {
      seen, action, chance: logProbOf(action, mean, logStd), expected: value.forward(seen)[0],
      steer: clamp(action[0], -1, 1), from: d.place.s
    }
  }

  function drive(i: number): void {
    const car = cars[i], { d, decision } = car
    // This attempt began between two decisions, and waits for the next one.
    if (!decision) return
    const { seen, action, chance, expected, steer, from } = decision
    const event = stepDrive(d, toInput(steer, action[1], d.car.u))
    car.steps++

    const finished = event?.kind === 'finish'
    const failed = car.stuck.step(d) || (event !== null && !finished)
    if (!failed && !finished && held < HOLD - 1) return

    const cutShort = !failed && (finished || car.steps >= LONGEST_ATTEMPT)
    const reward = progressReward(d, event ? 0 : d.place.s - from, steer, car.lastSteer, failed)
    car.lastSteer = steer
    car.discounted = GAMMA * car.discounted + reward
    returns.add(car.discounted)
    rollout.push(i, seen, action, chance, expected, reward / (returns.deviation() + 1e-8),
      failed, cutShort, cutShort ? value.forward(look(d))[0] : 0)

    if (failed || cutShort) {
      runs++
      cars[i] = begin(i)
    }
  }

  /** All batches of one update: every sample once per pass, in a new order each time. */
  function prepare(): Batch[] {
    const all = rollout.lanes.flatMap((lane, i) => {
      const { adv, ret } = computeGAE(lane, value.forward(look(cars[i].d))[0], GAMMA, LAMBDA)
      return lane.obs.map((obs, k) => ({ obs, act: lane.act[k], logp: lane.logp[k], adv: adv[k], ret: ret[k] }))
    })
    const out: Batch[] = []
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [all[i], all[j]] = [all[j], all[i]]
      }
      for (let k = 0; k < all.length; k += BATCH) {
        const part = all.slice(k, k + BATCH)
        const average = part.reduce((sum, p) => sum + p.adv, 0) / part.length
        const spread = Math.sqrt(part.reduce((sum, p) => sum + (p.adv - average) ** 2, 0) / part.length) + 1e-8
        out.push({
          obs: part.map(p => p.obs), act: part.map(p => p.act),
          logpOld: Float32Array.from(part, p => p.logp),
          adv: Float32Array.from(part, p => (p.adv - average) / spread),
          ret: Float32Array.from(part, p => p.ret)
        })
      }
    }
    return out.reverse()
  }

  return {
    step() {
      for (let i = 0; i < CARS; i++) {
        if (held === 0) decide(i)
        drive(i)
      }
      held = (held + 1) % HOLD
      return held === 0 && rollout.full
    },
    learn(pull) {
      batches ??= prepare()
      ppoGrads(policy, value, logStd, spreadGradient, batches.pop()!, PPO)
      const valueGradients = value.gradList()
      clipGlobalNorm(valueGradients, LARGEST_GRADIENT)
      valueAdam.step(valueGradients)

      // Right after copying the value network knows nothing yet, and would spoil what was copied.
      if (!justCopied || updates >= VALUE_ONLY_UPDATES) {
        if (pull > 0 && taught.count > 0) {
          const samples = Array.from({ length: TAUGHT_SAMPLES }, () => Math.floor(rng() * taught.count))
          addCopyGradient(policy, taught, samples, pull)
        }
        const gradients = [...policy.gradList(), spreadGradient]
        clipGlobalNorm(gradients, LARGEST_GRADIENT)
        policyAdam.step(gradients)
        clampLogStd(logStd)
      }

      if (batches.length > 0) return false
      batches = null
      rollout.reset()
      updates++
      return true
    },
    cars: () => cars.map(c => c.d),
    runs: () => runs
  }
}

/** Running standard deviation. */
function createSpread() {
  let count = 0, mean = 0, squares = 0
  return {
    add(x: number) {
      count++
      const from = x - mean
      mean += from / count
      squares += from * (x - mean)
    },
    deviation: () => count > 1 ? Math.sqrt(squares / (count - 1)) : 1
  }
}
