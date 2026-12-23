// The game with fake drawing: what happens to the drive when the window, tab or graphics go away.

import * as THREE from 'three'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RouteSpec } from '../../src/core/route'
import { createGame, type Game } from '../../src/game/game'

const drawing = vi.hoisted(() => ({ stages: 0, worlds: 0, disposed: 0 }))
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
    return { update() {}, setQuality() {}, dispose() {} }
  }
}))
vi.mock('../../src/view/carModel', async original => ({
  ...await original<object>(),
  createCarModel: () => ({ object: new THREE.Group(), update() {}, dispose() {} })
}))

const road: RouteSpec = { type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' }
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
  Object.assign(drawing, { stages: 0, worlds: 0, disposed: 0 })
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
  expect(drawing).toEqual({ stages: 2, worlds: 2, disposed: 1 })
})

it('restarts and leaves with a fresh drive on the same road', () => {
  const before = game.drive()
  game.restart()
  expect(game.phase()).toBe('driving')
  expect(game.drive()).not.toBe(before)
  expect(game.drive().time).toBe(0)
  game.leave()
  expect(game.phase()).toBe('start')
  expect(game.drive().route.spec).toEqual(road)
  expect(drawing.worlds).toBe(1)
})
