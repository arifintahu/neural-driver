// Connects the drive, the keyboard and the drawing. The screens only talk to this.

import * as THREE from 'three'
import { CROSSOVER } from '../core/cars'
import { createDrive, resetCar, stepDrive, type Drive } from '../core/drive'
import type { RouteSpec } from '../core/route'
import { createCarModel, interpolateCar, type CarModel } from '../view/carModel'
import { createChase } from '../view/chaseCamera'
import { createQualityPicker, type Quality } from '../view/quality'
import { createStage, type Stage } from '../view/stage'
import { buildWorld, type World } from '../view/world'
import { createKeyboard } from './keyboard'
import { createClock } from './loop'

export type GamePhase = 'start' | 'driving' | 'paused' | 'finished' | 'graphicsLost'
export type Game = {
  phase(): GamePhase
  drive(): Drive
  /** Draws another road behind the start screen. */
  show(spec: RouteSpec): void
  start(spec: RouteSpec): void
  pause(): void
  resume(): void
  restart(): void
  leave(): void
  setHelp(on: boolean): void
  /** Called on every change of phase or road, and 10 times a second while driving. */
  subscribe(fn: () => void): () => void
  dispose(): void
}

const CAR_COLOUR = '#f7a900'
const NOTIFY_EVERY = 0.1
const sameRoad = (a: RouteSpec, b: RouteSpec) => a.type === b.type && a.seed === b.seed && a.obstacles === b.obstacles

/** Throws when the browser cannot show 3D graphics. */
export function createGame(canvas: HTMLCanvasElement, first: RouteSpec): Game {
  let quality: Quality = 'medium'
  let help = true
  let phase: GamePhase = 'start'
  let phaseBeforeLoss: GamePhase = 'start'
  let drive = createDrive(first, CROSSOVER, help)
  let stage: Stage, world: World, model: CarModel
  let frameId = 0, lastFrame = 0, sinceNotify = 0
  /** The picture is out of date, although no time is passing. */
  let stale = true

  const keyboard = createKeyboard(window), clock = createClock(), chase = createChase()
  const picker = createQualityPicker(quality), listeners = new Set<() => void>()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const carAt = new THREE.Vector3()

  const notify = () => {
    sinceNotify = 0
    listeners.forEach(fn => fn())
  }
  const enter = (next: GamePhase) => {
    phase = next
    stale = true
    clock.reset()
    keyboard.releaseAll()
    notify()
  }

  const drawRoad = () => { world = buildWorld(stage, drive.route, drive.ground, drive.obstacles, quality) }
  const createView = () => {
    stage = createStage(canvas, quality)
    model = createCarModel(CROSSOVER, CAR_COLOUR)
    stage.scene.add(model.object)
    drawRoad()
    resize()
  }
  const disposeView = () => {
    world.dispose()
    model.dispose()
    stage.dispose()
  }
  const newDrive = (spec: RouteSpec) => {
    const redraw = !sameRoad(spec, drive.route.spec)
    drive = createDrive(spec, CROSSOVER, help)
    if (redraw && phase !== 'graphicsLost') {
      world.dispose()
      drawRoad()
    }
    chase.snap()
  }

  function resize() {
    stage.resize(canvas.clientWidth, canvas.clientHeight)
    stale = true
  }

  function draw(alpha: number, dt: number) {
    const car = interpolateCar(drive.prev, drive.car, alpha)
    model.update(car, car.u, dt)
    carAt.set(car.x, car.y, car.z)
    const view = chase.update(car, drive.ground.height, dt, reducedMotion.matches)
    stage.camera.position.copy(view.position)
    // The start and results panels cover the bottom of the picture, so look lower to lift the car above them.
    if (phase === 'start' || phase === 'finished') view.target.y -= 1.8
    stage.camera.lookAt(view.target)
    if (stage.camera.fov !== view.fov) {
      stage.camera.fov = view.fov
      stage.camera.updateProjectionMatrix()
    }
    world.update(carAt)
    stage.follow(carAt)
    stage.render()
  }

  function frame(now: number) {
    frameId = requestAnimationFrame(frame)
    const elapsed = (now - lastFrame) / 1000
    lastFrame = now
    if (phase === 'graphicsLost') return
    if (phase !== 'driving') {
      if (stale) draw(1, 0)
      stale = false
      return
    }

    const { steps, alpha } = clock.advance(elapsed)
    for (let k = 0; k < steps; k++) {
      const event = stepDrive(drive, keyboard.raw())
      if (!event) continue
      if (event.kind === 'finish') return enter('finished')
      chase.snap()
      notify()
    }
    draw(alpha, Math.min(elapsed, 0.1))

    const better = picker.frame(elapsed)
    if (better) {
      quality = better
      stage.setQuality(quality)
      world.setQuality(quality)
      resize()
    }
    sinceNotify += elapsed
    if (sinceNotify >= NOTIFY_EVERY) notify()
  }

  const game: Game = {
    phase: () => phase,
    drive: () => drive,
    show(spec) {
      newDrive(spec)
      stale = true
      notify()
    },
    start(spec) {
      newDrive(spec)
      enter('driving')
    },
    pause() { if (phase === 'driving') enter('paused') },
    resume() { if (phase === 'paused') enter('driving') },
    restart() {
      newDrive(drive.route.spec)
      enter('driving')
    },
    leave() {
      newDrive(drive.route.spec)
      enter('start')
    },
    setHelp(on) {
      help = drive.help = on
      notify()
    },
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    dispose() {
      cancelAnimationFrame(frameId)
      listeners.clear()
      keyboard.dispose()
      resizer.disconnect()
      window.removeEventListener('blur', game.pause)
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      disposeView()
    }
  }

  const onVisibility = () => { if (document.hidden) game.pause() }
  const onLost = (event: Event) => {
    // Without this, the browser never gives the graphics back.
    event.preventDefault()
    if (phase === 'graphicsLost') return
    phaseBeforeLoss = phase === 'driving' ? 'paused' : phase
    enter('graphicsLost')
  }
  const onRestored = () => {
    disposeView()
    createView()
    chase.snap()
    enter(phaseBeforeLoss)
  }

  createView()
  const resizer = new ResizeObserver(resize)
  resizer.observe(canvas)
  window.addEventListener('blur', game.pause)
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  keyboard.onPress(key => {
    if (key === 'pause') phase === 'driving' ? game.pause() : game.resume()
    else if (phase === 'driving' && drive.status === 'driving') {
      resetCar(drive, 'reset')
      chase.snap()
      notify()
    }
  })
  frameId = requestAnimationFrame(now => {
    lastFrame = now
    frame(now)
  })
  if (import.meta.env.DEV) Object.assign(window, { game, stage: () => stage, quality: () => quality })
  return game
}
