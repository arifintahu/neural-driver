// One drive from start to finish: clock, crashes, penalties, section times.

import type { CarSpec } from './cars'
import { applyHelp, smoothInput, type RawInput } from './controls'
import { clamp } from './math'
import { placeObstacles, type Obstacle, type ObstacleGroup, type ObstacleSet } from './obstacles'
import { buildRoute, locate, pointAt, type Place, type Route, type RouteSpec } from './route'
import { gripOn, surfaceAt } from './surface'
import { createGround, type Ground } from './terrain'
import { createTraffic, moveTraffic, type SlowCar } from './traffic'
import { createCar, followGround, stepCar, type CarState, type Input } from './vehicle'

export const DT = 0.02
export const SECTIONS = 4
export const PENALTY = 3

export type DriveEvent = { kind: 'crash' | 'offRoute' | 'reset' | 'finish'; time: number; s: number }
export type ResetReason = 'crash' | 'offRoute' | 'reset'

export type Drive = {
  route: Route
  ground: Ground
  obstacles: ObstacleSet
  /** The slow cars of this drive. */
  traffic: SlowCar[]
  spec: CarSpec
  car: CarState
  /** The car one step earlier, for smooth drawing between steps. */
  prev: CarState
  place: Place
  status: 'waiting' | 'driving' | 'finished'
  time: number
  penalty: number
  events: DriveEvent[]
  /** Total time, penalties included, at the end of each section. */
  sections: number[]
  steps: number
  stepsOnRoad: number
  wrongWay: boolean
  /** How long the car has been heading the wrong way. */
  wrongFor: number
  /** Where the car was last on the road. */
  roadS: number
  help: boolean
  /** The player's input after smoothing, before driving help. */
  input: Input
  /** What reached the car in the last step, driving help included. */
  applied: Input
  /** The AI drove a part of it, or the player took over from the AI. */
  swapped: boolean
}

const START_OFFSET = -2
const CRASH_SPEED = 15 / 3.6
const OFF_ROUTE = 6
const ROOM_BEHIND = 8
const TIP_TIME = 0.3
const NO_INPUT: Input = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }

type Road = Pick<Drive, 'route' | 'ground' | 'obstacles'>

export function createDrive(spec: RouteSpec, carSpec: CarSpec, help: boolean): Drive {
  const route = buildRoute(spec)
  return driveOn({ route, ground: createGround(route), obstacles: placeObstacles(route) }, carSpec, help)
}

/** A new drive on a road that exists already, because building one is slow. */
export function driveOn(
  { route, ground, obstacles }: Road, carSpec: CarSpec, help: boolean,
  s = route.startS, offset = START_OFFSET, turned = 0, shift = 0
): Drive {
  const at = pointAt(route, s, offset), car = createCar({ ...at, heading: at.heading + turned })
  const place = locate(route, car.x, car.z, Math.round(s / route.ds))
  followGround(car, carSpec, (x, z) => ground.height(x, z, place.i))
  return {
    route, ground, obstacles, traffic: createTraffic(route, s, shift), spec: carSpec, car, prev: { ...car }, place,
    status: 'waiting', time: 0, penalty: 0, events: [], sections: [], steps: 0, stepsOnRoad: 0,
    wrongWay: false, wrongFor: 0, roadS: s, help, input: { ...NO_INPUT }, applied: { ...NO_INPUT }, swapped: false
  }
}

export const totalTime = (d: Drive) => d.time + d.penalty

export const isClean = (d: Drive) =>
  d.status === 'finished' && !d.swapped && d.penalty === 0 && d.stepsOnRoad >= 0.98 * d.steps

/** Advances the drive by one step of DT. Takes key presses, or finished input from a driver. */
export function stepDrive(d: Drive, raw: RawInput | Input): DriveEvent | null {
  if (d.status === 'finished') return null
  if (d.status === 'waiting') {
    if (!Object.values(raw).some(Boolean)) return null
    d.status = 'driving'
  }

  const { car, route, spec } = d
  Object.assign(d.prev, car)
  const { mu, loose } = gripOn(surfaceAt(route, d.place.s, d.place.offset), spec, route.spec.weather)
  let input: Input
  if ('throttle' in raw) {
    d.input = input = raw
  } else {
    d.input = smoothInput(d.input, raw, DT)
    input = d.help ? applyHelp(d.input, car, spec, route, d.place, mu) : d.input
  }

  d.applied = input
  moveTraffic(d.traffic, route, car, d.place, spec, DT)
  stepCar(car, spec, input, { mu, loose, slope: Math.tan(car.pitch) }, DT)
  d.place = locate(route, car.x, car.z, d.place.i)
  followGround(car, spec, (x, z) => d.ground.height(x, z, d.place.i))
  d.time += DT
  d.steps++
  if (Math.abs(d.place.offset) <= route.half) {
    d.stepsOnRoad++
    d.roadS = d.place.s
  }

  if (hitsObstacle(d) || car.tip > TIP_TIME) return resetCar(d, 'crash')
  if (isOffRoute(d)) return resetCar(d, 'offRoute')

  const facing = Math.cos(car.h - d.place.heading)
  d.wrongFor = facing < Math.cos(100 * Math.PI / 180) && Math.hypot(car.u, car.v) > 2 ? d.wrongFor + DT : 0
  d.wrongWay = d.wrongFor >= 1

  const sectionLength = (route.finishS - route.startS) / SECTIONS
  if (d.place.s >= route.startS + sectionLength * (d.sections.length + 1) - 1e-6) {
    d.sections.push(totalTime(d))
    if (d.sections.length === SECTIONS) {
      d.status = 'finished'
      return record(d, 'finish')
    }
  }
  return null
}

function record(d: Drive, kind: DriveEvent['kind']): DriveEvent {
  const event = { kind, time: totalTime(d), s: d.place.s }
  d.events.push(event)
  return event
}

function isOffRoute(d: Drive): boolean {
  const limit = d.route.half + OFF_ROUTE
  if (Math.abs(d.place.offset) > limit) return true
  // Past either end of the road, or outside the stretch it was last seen on.
  const nearest = pointAt(d.route, d.place.s, d.place.offset)
  return Math.hypot(d.car.x - nearest.x, d.car.z - nearest.z) > limit
}

/** Puts the car back on the road, standing still, with a clear stretch ahead. */
export function resetCar(d: Drive, reason: ResetReason): DriveEvent {
  const event = record(d, reason)
  d.penalty += PENALTY

  let s = d.roadS
  const blocked = (o: Obstacle) => o.s > s - 3 && o.s < s + 15 && Math.abs(o.offset - START_OFFSET) - o.r < 2.4
  // A slow car also needs room to stop behind it.
  const inTheWay = () => d.obstacles.items.some(blocked)
    || d.traffic.some(t => t.s > s - ROOM_BEHIND && t.parts.some(p => blocked({ ...p, s: Math.max(p.s, s) })))
  while (s > d.route.startS && inTheWay()) s -= 5
  s = Math.max(s, d.route.startS)
  // On a circuit, one can be at the start line.
  while (inTheWay()) s += 5

  const at = pointAt(d.route, s, START_OFFSET)
  d.car = createCar(at)
  d.place = locate(d.route, at.x, at.z, Math.round(s / d.route.ds))
  d.roadS = s
  followGround(d.car, d.spec, (x, z) => d.ground.height(x, z, d.place.i))
  d.prev = { ...d.car }
  d.input = { ...NO_INPUT }
  d.wrongFor = 0
  d.wrongWay = false
  return event
}

/** Checks the car body against nearby obstacles and slow cars. True for a crash. */
const hitsObstacle = (d: Drive) =>
  touches(d, d.obstacles.items, 0) || d.traffic.some(t => touches(d, t.parts, t.speed))

/** `speed` is how fast the obstacles move along the road. A touch at low speed only blocks the car. */
function touches(d: Drive, obstacles: Obstacle[], speed: number): boolean {
  const { car, spec } = d
  for (const o of obstacles) {
    if (Math.abs(o.s - d.place.s) > 8) continue
    const sin = Math.sin(car.h), cos = Math.cos(car.h)
    const dx = o.x - car.x, dz = o.z - car.z
    const along = dx * sin + dz * cos, across = -dx * cos + dz * sin
    const gapAlong = along - clamp(along, -spec.length / 2, spec.length / 2)
    const gapAcross = across - clamp(across, -spec.width / 2, spec.width / 2)
    const gap = Math.hypot(gapAlong, gapAcross)
    if (gap >= o.r) continue
    const turned = car.h - d.place.heading
    const obstacleU = speed * Math.cos(turned), obstacleV = speed * Math.sin(turned)
    if (gap === 0 || Math.hypot(car.u - obstacleU, car.v - obstacleV) > CRASH_SPEED) return true

    const nAlong = gapAlong / gap, nAcross = gapAcross / gap, push = o.r - gap
    car.x -= (sin * nAlong - cos * nAcross) * push
    car.z -= (cos * nAlong + sin * nAcross) * push
    const towards = (car.u - obstacleU) * nAlong + (car.v - obstacleV) * nAcross
    if (towards > 0) {
      car.u -= towards * nAlong
      car.v -= towards * nAcross
    }
  }
  return false
}

/** The next obstacle group or slow car, from 120 m before it until the car has passed it. */
export function nextWarning(d: Drive): { kind: ObstacleGroup['kind'] | 'car'; distance: number; keep: 'left' | 'right' } | null {
  const { s } = d.place, g = d.obstacles.groups.find(g => g.toS > s)
  if (g) return g.fromS - s > 120 ? null : { kind: g.kind, distance: Math.max(0, g.fromS - s), keep: 'left' }
  const [slow] = d.traffic.filter(car => car.s > s && car.s - s <= 120).sort((a, b) => a.s - b.s)
  return slow ? { kind: 'car', distance: slow.s - s, keep: slow.lane > 0 ? 'left' : 'right' } : null
}
