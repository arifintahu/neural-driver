// Connects the drive, the controls and the drawing. The screens only talk to this.

import * as THREE from 'three'
import { carById } from '../core/cars'
import type { Drive } from '../core/drive'
import { createPilot, type Weights } from '../core/pilot'
import { OWN_CARS } from '../core/practice'
import type { DriftScore } from '../core/drift'
import type { Refusal, Taught } from '../core/recording'
import { locate, type RouteSpec } from '../core/route'
import { DEFAULT_SENSORS, type Sensors } from '../core/sensors'
import type { Student } from '../core/student'
import { surfaceAt } from '../core/surface'
import type { CarState } from '../core/vehicle'
import type { FromWorker } from '../practice/messages'
import { createCarModel, interpolateCar, type CarModel } from '../view/carModel'
import { cockpitView, createChase, garageView, sensorsView } from '../view/chaseCamera'
import { createQualityPicker, type Quality } from '../view/quality'
import { createSensorView, type RoadView, type SensorView } from '../view/sensorView'
import { createSlowCars, slowSpots, type SlowCars } from '../view/slowCars'
import { createSmoke, smokeAmount, type Smoke } from '../view/smoke'
import { createStage, type Stage } from '../view/stage'
import { buildWorld, type World } from '../view/world'
import type { Choice } from './choice'
import { createControls, type Used } from './controls'
import { createClock } from './loop'
import { createMatch, type Driver, type Match } from './match'
import { createPracticeMotion, type PracticeMotion } from './practiceMotion'
import { createSound } from './sound'
import { crashVolume, soundOf } from './soundModel'
import { createSpeedMeter } from './speedMeter'
import type { Touch } from './touch'

export type GamePhase = 'start' | 'driving' | 'paused' | 'finished' | 'practice' | 'graphicsLost'
export type Rival = 'mine' | 'readyMade' | null
/** `sensors` are for the player's AI. The ready-made driver has its own. */
export type Drivers = { mine: Weights; sensors: Sensors; mineCanFinish: boolean; readyMade: Student | null }
export type Game = {
  phase(): GamePhase
  drive(): Drive
  /** The car and the road of the drive. */
  choice(): Choice
  /** Draws another road or car behind the menus. */
  show(c: Choice): void
  /** Shows the parked car from above with the reach of these sensors, until null or the next drive. */
  showSensors(on: Sensors | null): void
  /** Whether a menu lets the player see the car. */
  setVisible(on: boolean): void
  /** With 'readyMade' it is raced even when the player's AI can finish, until the next start. */
  start(c: Choice, against?: 'readyMade'): void
  /** Lets the player's AI drive alone. */
  watch(c: Choice): void
  /** Who drives from the next drive on. */
  setDrivers(d: Drivers): void
  /** Gives the wheel to the AI, or takes it back. */
  swap(): void
  pilot(): 'you' | 'ai'
  drivenBy(): 'you' | 'ai' | 'both'
  /** Who the ghost of this drive is. */
  rival(): Rival
  ghost(): Drive | null
  /** Seconds, positive when the ghost is ahead. */
  gap(): number | null
  /** What the player has scored by sliding in this drive. */
  drift(): DriftScore
  aiStuck(): boolean
  /** What is drawn on the road while the AI drives. */
  sensorView(): RoadView
  setSensorView(id: RoadView): void
  /** What can be taught from the finished drive. */
  taught(): Taught | Refusal | null
  /** Shows a road for practice, with the cars that `showPractice` brings. */
  practise(c: Choice): void
  showPractice(m: Extract<FromWorker, { kind: 'cars' }>): void
  practiceCars(): CarState[]
  /** The buttons on a phone. */
  touch: Touch
  /** What the player used last to drive or to tap. */
  lastUsed(): Used
  pause(): void
  resume(): void
  /** From the pause menu: puts the car back on the road and drives on. */
  putBack(): void
  restart(): void
  leave(): void
  setHelp(on: boolean): void
  sound(): boolean
  setSound(on: boolean): void
  /** Whether the player drives from the driver's seat instead of behind the car. */
  cockpit(): boolean
  setCockpit(on: boolean): void
  /** How fast the picture is drawn, and its quality and size in pixels. */
  speed(): { fps: number; slowest: number; quality: Quality; width: number; height: number }
  /** Called on every change of phase or road, and 10 times a second while driving or practising. */
  subscribe(fn: () => void): () => void
  dispose(): void
}

/** Yellow is always the player and blue always the AI. The paint is a bit darker, because daylight brightens it. */
const YOUR_COLOUR = '#f7a900', AI_COLOUR = '#0a5bd3'
const NOTIFY_EVERY = 0.1
/** What browsers count as the player doing something. */
const WAKES = ['keydown', 'pointerup', 'click']
const UP = new THREE.Vector3(0, 1, 0)
const sameRoad = (a: RouteSpec, b: RouteSpec) =>
  a.type === b.type && a.seed === b.seed && a.weather === b.weather && a.obstacles === b.obstacles

/** Throws when the browser cannot show 3D graphics. */
export function createGame(canvas: HTMLCanvasElement, first: Choice): Game {
  let quality: Quality = 'medium'
  let help = true
  let phase: GamePhase = 'start'
  let phaseBeforeLoss: GamePhase = 'start'
  let mine: Driver = () => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0 })
  let mineCanFinish = false, readyMade: Driver | null = null
  let watching = false, rival: Rival = null, asked: 'readyMade' | undefined
  let choice = first, match: Match = createMatch(first, { help, mine, rival: null, watch: false }), drive = match.drive
  let practice: PracticeMotion | null = null, practiceNow: ReturnType<PracticeMotion['at']> = null
  let stage: Stage, world: World, slowCars: SlowCars | null = null, sensorView: SensorView, smoke: Smoke, model: CarModel, ghostModel: CarModel
  /** Built when practice is first shown. */
  let practiceModels: CarModel[] = []
  let frameId = 0, lastFrame = 0, sinceNotify = 0
  let visible = true, turning = 0, soundOn = true, cockpit = false
  let viewId: RoadView = 'road', fromAbove: Sensors | null = null
  /** The picture is out of date, although no time is passing. */
  let stale = true

  const phone = window.matchMedia('(pointer: coarse)').matches
  const controls = createControls(window, () => navigator.getGamepads?.() ?? [], phone), clock = createClock(), chase = createChase(), sound = createSound()
  let meter = createSpeedMeter()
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
    meter = createSpeedMeter()
    controls.releaseAll()
    if (phase !== 'driving') sound.update(null)
    notify()
  }

  const drawRoad = () => {
    const { route, ground } = drive
    world = buildWorld(stage, route, ground, drive.obstacles, quality, reducedMotion.matches)
    slowCars = route.spec.obstacles === 'traffic' ? createSlowCars(stage.scene, route.spec.weather, (x, z) => ground.height(x, z)) : null
    smoke = createSmoke(stage.scene, route.spec.weather, reducedMotion.matches)
  }
  const disposeRoad = () => {
    world.dispose()
    slowCars?.dispose()
    smoke.dispose()
  }
  const newModel = (colour: string, ghost = false) => {
    const m = createCarModel(carById(choice.car), colour, ghost)
    m.setLamps(choice.route.weather === 'night')
    stage.scene.add(m.object)
    return m
  }
  const createModels = () => {
    model = newModel(YOUR_COLOUR)
    ghostModel = newModel(AI_COLOUR, true)
    paint()
  }
  const disposeModels = () => {
    for (const m of [model, ghostModel, ...practiceModels]) {
      stage.scene.remove(m.object)
      m.dispose()
    }
    practiceModels = []
  }
  const createView = () => {
    stage = createStage(canvas, quality)
    sensorView = createSensorView(stage.scene)
    createModels()
    drawRoad()
    resize()
  }
  const disposeView = () => {
    disposeRoad()
    sensorView.dispose()
    disposeModels()
    stage.dispose()
  }
  const paint = () => model.setColour(match.pilot() === 'ai' || fromAbove ? AI_COLOUR : YOUR_COLOUR)
  const newDrive = (next: Choice, watch = false, against?: 'readyMade') => {
    const redraw = !sameRoad(next.route, choice.route), otherCar = next.car !== choice.car
    choice = next
    watching = watch
    asked = against
    fromAbove = null
    rival = watch ? null : mineCanFinish && !(against && readyMade) ? 'mine' : readyMade && 'readyMade'
    match = createMatch(choice, { help, mine, rival: rival === 'mine' ? mine : rival && readyMade, watch })
    drive = match.drive
    practice = practiceNow = null
    if (otherCar && phase !== 'graphicsLost') {
      disposeModels()
      createModels()
    } else {
      for (const m of [model, ghostModel, ...practiceModels]) m.setLamps(choice.route.weather === 'night')
      paint()
    }
    if (redraw && phase !== 'graphicsLost') {
      disposeRoad()
      drawRoad()
    }
    smoke.clear()
    chase.snap()
  }

  function resize() {
    stage.resize(canvas.clientWidth, canvas.clientHeight)
    stale = true
  }

  function setQuality(q: Quality) {
    quality = q
    stage.setQuality(quality)
    world.setQuality(quality)
    resize()
  }

  function draw(alpha: number, dt: number) {
    const car = interpolateCar(drive.prev, drive.car, alpha), inside = cockpit && (phase === 'driving' || phase === 'paused')
    model.setInside(inside)
    model.update(car, car.u, dt)
    model.object.visible = phase !== 'practice'
    practiceModels.forEach(m => { m.object.visible = false })
    const ghost = match.ghost()
    ghostModel.object.visible = false
    if (ghost && phase !== 'finished' && phase !== 'start') {
      const at = interpolateCar(ghost.prev, ghost.car, alpha)
      ghostModel.update(at, at.u, dt)
      // Two cars in the same place flicker, and from the seat the other one would be all around the player.
      ghostModel.object.visible = Math.hypot(at.x - car.x, at.z - car.z) > (inside ? 4.5 : 1.5)
    }
    slowCars?.show(phase === 'start' || phase === 'practice' ? [] : slowSpots(drive, alpha), car, dt)
    smoke.update(car, drive.spec, smokeAmount(car, drive.spec, drive.applied.handbrake), surfaceAt(drive.route, drive.place.s, drive.place.offset), dt)
    const watched = match.pilot() === 'ai' && (phase === 'driving' || phase === 'paused')
    sensorView.show(fromAbove ? 'reach' : watched ? viewId : 'road', { ...drive, car }, fromAbove ?? choice.sensors)
    show(car, model.object, dt, inside)
  }

  function drawPractice(now: number, dt: number) {
    practiceNow = practice?.at(now) ?? null
    if (!practiceNow) return draw(1, dt)
    while (practiceModels.length < OWN_CARS) practiceModels.push(newModel(AI_COLOUR))
    model.object.visible = ghostModel.object.visible = false
    practiceNow.cars.forEach((car, i) => {
      practiceModels[i].update(car, car.u, dt)
      practiceModels[i].object.visible = true
    })
    if (practiceNow.jumped) chase.snap()
    const car = practiceNow.cars[practiceNow.follow]
    slowCars?.show(practiceNow.slow, car, dt)
    sensorView.show('road', drive, choice.sensors)
    // At 16x the camera has to turn 16 times as fast as well.
    show({ ...car, u: Math.min(car.u, 20) }, practiceModels[practiceNow.follow].object, dt * Math.max(1, car.u / 20))
  }

  /** Points the camera at a car and draws the picture. */
  function show(car: CarState, object: THREE.Object3D, dt: number, inside = false) {
    carAt.set(car.x, car.y, car.z)
    if (phase === 'start') turning += reducedMotion.matches ? 0 : dt
    const fixed = inside ? cockpitView(car, model.eye) : fromAbove && sensorsView(car, stage.camera.aspect)
    const view = fixed ? fixed : phase === 'start'
      ? garageView(car, drive.ground.height, turning, stage.camera.aspect)
      : chase.update(car, drive.ground.height, dt, reducedMotion.matches)
    stage.camera.up.copy(fixed ? fixed.up : UP)
    stage.camera.position.copy(view.position)
    // Outside of driving, a panel covers the bottom of the picture, so look lower to lift the car above it.
    if (phase === 'finished' || phase === 'practice') view.target.y -= 1.8
    stage.camera.lookAt(view.target)
    // The dashboard is close to the eyes. Behind the car, distant things flicker less without that.
    const near = inside ? 0.08 : 0.2
    if (stage.camera.fov !== view.fov || stage.camera.near !== near) {
      stage.camera.fov = view.fov
      stage.camera.near = near
      stage.camera.updateProjectionMatrix()
    }
    world.update(object, dt)
    stage.follow(carAt)
    stage.render()
  }

  function frame(now: number) {
    frameId = requestAnimationFrame(frame)
    const elapsed = (now - lastFrame) / 1000
    lastFrame = now
    controls.poll()
    if (phase === 'graphicsLost') return
    if (phase === 'practice') {
      drawPractice(now, Math.min(elapsed, 0.1))
      sinceNotify += elapsed
      if (sinceNotify >= NOTIFY_EVERY) notify()
      return
    }
    if (phase === 'start') {
      if (visible && (stale || !reducedMotion.matches && !fromAbove)) draw(1, Math.min(elapsed, 0.1))
      stale &&= !visible
      return
    }
    if (phase !== 'driving') {
      if (stale) draw(1, 0)
      stale = false
      return
    }

    const { steps, alpha } = clock.advance(elapsed)
    for (let k = 0; k < steps; k++) {
      const speed = Math.hypot(drive.car.u, drive.car.v), event = match.step(controls.raw())
      if (match.over()) return enter('finished')
      if (!event) continue
      if (event.kind === 'crash') sound.crash(crashVolume(speed))
      chase.snap()
      notify()
    }
    draw(alpha, Math.min(elapsed, 0.1))
    sound.update(soundOf(drive))

    meter.frame(elapsed * 1000)
    const better = picker.frame(elapsed)
    if (better) setQuality(better)
    sinceNotify += elapsed
    if (sinceNotify >= NOTIFY_EVERY) notify()
  }

  function putBack() {
    if (drive.status !== 'driving') return
    match.reset()
    chase.snap()
    notify()
  }

  const game: Game = {
    phase: () => phase,
    drive: () => drive,
    choice: () => choice,
    show(next) {
      newDrive(next)
      stale = true
      notify()
    },
    showSensors(on) {
      if (fromAbove === on) return
      fromAbove = on
      paint()
      stale = true
    },
    setVisible(on) { visible = on },
    start(next, against) {
      newDrive(next, false, against)
      enter('driving')
    },
    watch(next) {
      newDrive(next, true)
      enter('driving')
    },
    setDrivers(d) {
      mine = createPilot(d.mine, d.sensors)
      mineCanFinish = d.mineCanFinish
      readyMade = d.readyMade && createPilot(d.readyMade.best, d.readyMade.setup?.sensors ?? DEFAULT_SENSORS)
    },
    swap() {
      if (phase !== 'driving') return
      match.swap()
      // The buttons disappear, and then nobody notices that a finger lifts.
      controls.touch.releaseAll()
      rival = null
      paint()
      notify()
    },
    pilot: () => match.pilot(),
    drivenBy: () => match.drivenBy(),
    rival: () => rival,
    ghost: () => match.ghost(),
    gap: () => match.gap(),
    drift: () => match.drift(),
    aiStuck: () => match.aiStuck(),
    sensorView: () => viewId,
    setSensorView(id) {
      viewId = id
      stale = true
      notify()
    },
    taught: () => match.taught(),
    practise(next) {
      newDrive(next)
      practice = createPracticeMotion((x, z) => locate(drive.route, x, z, -1).s)
      enter('practice')
    },
    showPractice(m) { practice?.add(m, performance.now()) },
    practiceCars: () => practiceNow?.cars ?? [],
    touch: controls.touch,
    lastUsed: controls.lastUsed,
    pause() { if (phase === 'driving') enter('paused') },
    resume() { if (phase === 'paused') enter('driving') },
    putBack() {
      if (phase !== 'paused') return
      putBack()
      enter('driving')
    },
    restart() {
      newDrive(choice, watching, asked)
      enter('driving')
    },
    leave() {
      newDrive(choice)
      enter('start')
    },
    setHelp(on) {
      help = drive.help = on
      notify()
    },
    sound: () => soundOn,
    setSound(on) {
      soundOn = on
      sound.setMuted(!on)
      notify()
    },
    cockpit: () => cockpit,
    setCockpit(on) {
      cockpit = on
      // Behind the car again without a swing.
      chase.snap()
      stale = true
      notify()
    },
    speed: () => ({ ...meter.read(), quality, width: canvas.width, height: canvas.height }),
    subscribe(fn) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    dispose() {
      cancelAnimationFrame(frameId)
      listeners.clear()
      controls.dispose()
      sound.dispose()
      WAKES.forEach(type => window.removeEventListener(type, sound.wake))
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
  WAKES.forEach(type => window.addEventListener(type, sound.wake))
  sound.update(null)
  const resizer = new ResizeObserver(resize)
  resizer.observe(canvas)
  window.addEventListener('blur', game.pause)
  document.addEventListener('visibilitychange', onVisibility)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  controls.onUsed(notify)
  controls.onPress(key => {
    if (key === 'pause') phase === 'driving' ? game.pause() : game.resume()
    else if (key === 'swap') game.swap()
    else if (key === 'mute') { if (phase === 'driving') game.setSound(!soundOn) }
    else if (key === 'view') { if (phase === 'driving') game.setCockpit(!cockpit) }
    else if (phase === 'driving') putBack()
  })
  frameId = requestAnimationFrame(now => {
    lastFrame = now
    frame(now)
  })
  if (import.meta.env.DEV) Object.assign(window, { game, stage: () => stage, quality: () => quality, setQuality })
  return game
}
