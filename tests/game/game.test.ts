// The game with fake drawing: what happens to the drive when the window, tab or graphics go away.

import * as THREE from 'three'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { rng } from '../../src/core/math'
import { createNets, weightsOf } from '../../src/core/pilot'
import type { Choice } from '../../src/game/choice'
import { createGame, type Game } from '../../src/game/game'

const drawing = vi.hoisted(() => ({ stages: 0, worlds: 0, freed: 0, models: 0, disposed: 0, colours: [] as string[] }))
vi.mock('../../src/view/stage', () => ({
  createStage: () => {
    drawing.stages++
    return {
      scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
      resize() {}, follow() {}, render() {}, setQuality() {}, dispose() { drawing.disposed++ }
    }
  }
}))
vi.mock('../../src/view/world', () => ({
  buildWorld: () => {
    drawing.worlds++
    return { update() {}, setQuality() {}, dispose() { drawing.freed++ } }
  }
}))
vi.mock('../../src/view/carModel', async original => ({
  ...await original<object>(),
  createCarModel: () => {
    drawing.models++
    return {
      object: new THREE.Group(), update() {}, dispose() { drawing.models-- }, setLamps() {}, setColour(c: string) { drawing.colours.push(c) }
    }
  }
}))

const road: Choice = { car: 'crossover', route: { type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' } }
let win: EventTarget, page: EventTarget & { hidden: boolean }, canvas: EventTarget, game: Game
let next: ((now: number) => void) | null, now: number

const frame = (ms = 20) => {
  const run = next!
  next = null
  run(now += ms)
}
const press = (code: string) => win.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code }))
const driveFor = (frames: number) => { for (let k = 0; k < frames; k++) frame() }

beforeEach(() => {
  Object.assign(drawing, { stages: 0, worlds: 0, freed: 0, models: 0, disposed: 0, colours: [] })
  next = null
  now = 0
  win = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) })
  page = Object.assign(new EventTarget(), { hidden: false })
  canvas = Object.assign(new EventTarget(), { clientWidth: 800, clientHeight: 600 })
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', page)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('requestAnimationFrame', (fn: (now: number) => void) => { next = fn; return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => { next = null })
  game = createGame(canvas as HTMLCanvasElement, road)
  frame()
  game.start(road)
  press('ArrowUp')
  driveFor(50)
})
afterEach(() => {
  game.dispose()
  vi.unstubAllGlobals()
})

it('pauses when the window loses focus, and does not accelerate by itself afterwards', () => {
  expect(game.drive().car.u).toBeGreaterThan(1)
  win.dispatchEvent(new Event('blur'))
  expect(game.phase()).toBe('paused')
  const { time } = game.drive()
  frame(60000)
  expect(game.drive().time).toBe(time)
  game.resume()
  frame()
  const speed = game.drive().car.u
  driveFor(50)
  expect(game.drive().car.u).toBeLessThan(speed)
})

it('pauses when the tab is hidden', () => {
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  expect(game.phase()).toBe('paused')
})

it('does not jump ahead after a frame of 10 seconds', () => {
  const { time } = game.drive()
  frame(10000)
  expect(game.drive().time - time).toBeLessThanOrEqual(0.1 + 1e-9)
})

it('says when the graphics are lost, and comes back paused with a new picture', () => {
  const lost = new Event('webglcontextlost', { cancelable: true }), { time } = game.drive()
  canvas.dispatchEvent(lost)
  expect(lost.defaultPrevented).toBe(true)
  expect(game.phase()).toBe('graphicsLost')
  frame(5000)
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  expect(game.phase()).toBe('paused')
  expect(game.drive().time).toBe(time)
  expect(drawing).toMatchObject({ stages: 2, worlds: 2, disposed: 1 })
})

it('restarts and leaves with a fresh drive on the same road', () => {
  const before = game.drive()
  game.restart()
  expect(game.phase()).toBe('driving')
  expect(game.drive()).not.toBe(before)
  expect(game.drive().time).toBe(0)
  game.leave()
  expect(game.phase()).toBe('start')
  expect(game.drive().route.spec).toEqual(road.route)
  expect(drawing.worlds).toBe(1)
})

const weights = weightsOf(createNets(rng(1)))
const YOURS = '#f7a900', AIS = '#0a5bd3'

it('races the ready-made driver until the AI can finish', () => {
  expect(game.rival()).toBeNull()
  game.setDrivers({ mine: weights, mineCanFinish: false, readyMade: weights })
  game.start(road)
  expect(game.rival()).toBe('readyMade')
  expect(game.ghost()).not.toBeNull()
  game.setDrivers({ mine: weights, mineCanFinish: true, readyMade: weights })
  game.restart()
  expect(game.rival()).toBe('mine')
  game.setDrivers({ mine: weights, mineCanFinish: false, readyMade: null })
  game.restart()
  expect(game.rival()).toBeNull()
})

it('T swaps and changes the colour, but only while driving', () => {
  game.setDrivers({ mine: weights, mineCanFinish: true, readyMade: null })
  game.start(road)
  press('KeyT')
  expect(game.pilot()).toBe('ai')
  expect(game.rival()).toBeNull()
  expect(drawing.colours.slice(-1)).toEqual([AIS])
  press('KeyT')
  expect(game.pilot()).toBe('you')
  expect(drawing.colours.slice(-1)).toEqual([YOURS])
  game.pause()
  press('KeyT')
  expect(game.pilot()).toBe('you')
})

it('watches the AI, and watches again on restart', () => {
  game.setDrivers({ mine: weights, mineCanFinish: false, readyMade: null })
  game.watch(road)
  driveFor(50)
  expect(game.drive().steps).toBe(50)
  expect(game.drivenBy()).toBe('ai')
  game.restart()
  expect(game.pilot()).toBe('ai')
  game.start(road)
  expect(game.pilot()).toBe('you')
})

it('practice goes on when the window loses focus', () => {
  game.practise(road)
  win.dispatchEvent(new Event('blur'))
  expect(game.phase()).toBe('practice')
  const cars = new Float32Array(32).fill(1)
  game.showPractice({ kind: 'cars', time: 0, cars })
  frame()
  expect(game.practiceCars()).toHaveLength(4)
  game.start(road)
  expect(game.practiceCars()).toEqual([])
})

it('ten quick changes leave one world', () => {
  const types = ['circuit', 'forest', 'snow', 'coast'] as const
  for (let k = 0; k < 10; k++) game.show({ ...road, route: { ...road.route, type: types[k % 4], seed: k + 1 } })
  expect(drawing.worlds).toBe(11)
  expect(drawing.worlds - drawing.freed).toBe(1)
  game.show({ ...game.choice(), route: { ...game.choice().route, weather: 'fog' } })
  expect(drawing.worlds).toBe(12)
})

it('changing only the car keeps the world', () => {
  game.start({ ...road, car: 'jeep' })
  expect(drawing).toMatchObject({ worlds: 1, models: 2 })
  expect(game.drive().spec.id).toBe('jeep')
  game.restart()
  expect(game.drive().spec.id).toBe('jeep')
  expect(game.choice().car).toBe('jeep')
})
