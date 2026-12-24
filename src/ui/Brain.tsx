import { useEffect, useMemo, useRef, useState } from 'react'
import { carById } from '../core/cars'
import { createDrive, driveOn, stepDrive, type Drive } from '../core/drive'
import { clamp } from '../core/math'
import { createLayers, toInput } from '../core/pilot'
import { maskInputs, readInputs } from '../core/sensors'
import type { Student } from '../core/student'
import { createStuckWatch } from '../core/stuckWatch'
import { setupOf, type Choice } from '../game/choice'
import { createClock } from '../game/loop'
import { brainGroups, brainText, brightness, COLUMNS, pedalWord, steeringWord, strongest, type Group } from './brainModel'
import { roadInText } from './names'
import { Bars } from './Practice'
import { practiceModel } from './practiceModel'
import { TopBar } from './TopBar'

/** The road it drives here. It is a test road, so it never practised on it. */
const ROAD = 7001
const SAY_EVERY = 1000
/** Space between two groups of dots, in dots. */
const GAP = 3

type Seen = { inputs: number[]; layers: Float32Array[] }

/** View only: the player's AI drives a road while its network is drawn. */
export function Brain({ student, choice }: { student: Student; choice: Choice }) {
  const title = useRef<HTMLHeadingElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const steering = useRef<HTMLElement>(null), pedal = useRef<HTMLElement>(null)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [now, setNow] = useState({ steer: 0, pedal: 0, speed: 0, far: 0 })
  const { sensors } = choice, text = brainText(student, sensors), groups = brainGroups(sensors)
  const run = useMemo(() => createRun(student, choice), [student, choice])
  const progress = practiceModel(student, null, setupOf(choice))
  useEffect(() => title.current?.focus(), [])

  useEffect(() => {
    const lines = strongest(student.best), paint = () => draw(canvas.current!, brainGroups(sensors), lines, run.seen())
    const show = () => {
      const [steer, pedals] = run.seen().layers[2]
      paint()
      meter(steering.current!, steer)
      meter(pedal.current!, pedals)
    }
    const say = () => {
      const [steer, pedals] = run.seen().layers[2], { car, place, route } = run.drive()
      setNow({ steer, pedal: pedals, speed: Math.round(Math.max(0, car.u) * 3.6), far: Math.max(0, Math.round(place.s - route.startS)) })
    }
    show()
    say()
    const resizer = new ResizeObserver(paint)
    resizer.observe(canvas.current!)
    if (!playing) return () => resizer.disconnect()

    const clock = createClock()
    let last = performance.now(), said = last
    let frame = requestAnimationFrame(function next(time) {
      frame = requestAnimationFrame(next)
      const { steps } = clock.advance((time - last) / 1000)
      last = time
      for (let k = 0; k < steps; k++) run.step()
      if (steps > 0) show()
      if (time - said < SAY_EVERY) return
      said = time
      say()
    })
    return () => {
      cancelAnimationFrame(frame)
      resizer.disconnect()
    }
  }, [run, playing])

  return (
    <div className="brain">
      <TopBar page="brain" />
      <main>
        <header>
          <h1 ref={title} tabIndex={-1}>{text.title}</h1>
          <p>{text.line}</p>
        </header>

        <section className="brain-net" aria-label="How it decides">
          <ul aria-label="What it reads">
            {groups.map(({ id, name, line, count, on }) => (
              <li key={id} className={on ? '' : 'off'} style={{ flex: `${count + GAP} 1 0` }}>
                {name}<small>{on ? line : 'Off'}</small>
                {!on && <span className="visually-hidden">Off</span>}
              </li>
            ))}
          </ul>
          <div className="brain-canvas">
            <canvas ref={canvas} role="img" aria-label="Dots in four columns. Lines show the strongest connections between them." />
          </div>
          <div className="brain-does" role="group" aria-label="What it does">
            <div><strong>{steeringWord(now.steer)}</strong><span className="meter" aria-hidden="true"><i ref={steering} /></span></div>
            <div><strong>{pedalWord(now.pedal)}</strong><span className="meter" aria-hidden="true"><i ref={pedal} /></span></div>
          </div>
        </section>

        <section className="brain-foot" aria-label="Progress">
          <button type="button" className="button small" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
          <p>Driving the {roadInText(student.route)} at {now.speed} km/h, {now.far} m so far</p>
          {progress.bars.length > 0 && <Bars model={progress} />}
        </section>
      </main>
    </div>
  )
}

/** The player's AI on a road of its own, starting again at the end or when it is stuck. */
function createRun(student: Student, { car, sensors }: Choice) {
  const { weather, obstacles } = student.setup ?? { weather: 'clear', obstacles: 'some' }
  const road = createDrive({ type: student.route, seed: ROAD, weather, obstacles }, carById(car), false)
  const layers = createLayers(student.best)
  let d: Drive = road, stuck = createStuckWatch(), seen: Seen
  const look = () => {
    const inputs = maskInputs(readInputs(d), sensors)
    seen = { inputs: brightness(inputs), layers: layers(inputs) }
  }
  look()
  return {
    drive: () => d,
    seen: () => seen,
    step() {
      const [steer, pedal] = seen.layers[2]
      stepDrive(d, toInput(steer, pedal, d.car.u))
      if (stuck.step(d) || d.status === 'finished') {
        d = driveOn(road, road.spec, false)
        stuck = createStuckWatch()
      }
      look()
    }
  }
}

function meter(bar: HTMLElement, n: number) {
  const share = clamp(n, -1, 1) * 50
  bar.style.left = `${50 + Math.min(0, share)}%`
  bar.style.width = `${Math.abs(share)}%`
}

function draw(canvas: HTMLCanvasElement, groups: Group[], lines: ReturnType<typeof strongest>, { inputs, layers }: Seen) {
  const ratio = Math.min(devicePixelRatio, 2), wide = canvas.clientWidth, tall = canvas.clientHeight
  if (canvas.width !== Math.round(wide * ratio) || canvas.height !== Math.round(tall * ratio)) {
    canvas.width = Math.round(wide * ratio)
    canvas.height = Math.round(tall * ratio)
  }
  const g = canvas.getContext('2d')!
  g.setTransform(ratio, 0, 0, ratio, 0, 0)
  g.clearRect(0, 0, wide, tall)

  // The dots stand next to the names, which share the height in the same way.
  const unit = tall / (COLUMNS[0] + groups.length * GAP), ys: number[][] = [[]]
  let top = 0
  for (const { count } of groups) {
    for (let k = 0; k < count; k++) ys[0].push(top + (k + (GAP + 1) / 2) * unit)
    top += (count + GAP) * unit
  }
  for (const n of COLUMNS.slice(1)) ys.push(Array.from({ length: n }, (_, k) => (k + 0.5) / n * tall))
  const r = Math.min(8, unit * 0.42), x = (column: number) => 12 + column / 3 * (wide - 24)
  const active = [inputs, ...layers.map(l => Array.from(l, n => Math.min(1, Math.abs(n))))]
  const off = new Set(groups.filter(p => !p.on).flatMap(p => Array.from({ length: p.count }, (_, k) => p.from + k)))

  for (const layer of [0, 1, 2] as const) {
    const own = lines.filter(l => l.layer === layer), most = Math.max(...own.map(l => Math.abs(l.weight)))
    for (const { from, to, weight } of own) {
      const strong = Math.abs(weight) / most, dead = layer === 0 && off.has(from)
      g.strokeStyle = dead ? '#4a5a67' : '#6ea8ff'
      g.globalAlpha = dead ? 0.4 : 0.15 + 0.75 * active[layer][from]
      g.lineWidth = 0.5 + 3 * strong
      g.beginPath()
      g.moveTo(x(layer), ys[layer][from])
      g.bezierCurveTo(x(layer + 0.5), ys[layer][from], x(layer + 0.5), ys[layer + 1][to], x(layer + 1), ys[layer + 1][to])
      g.stroke()
    }
  }
  ys.forEach((column, c) => column.forEach((y, k) => {
    const size = c === 3 ? 11 : c === 0 ? r : 8
    g.globalAlpha = 1
    g.fillStyle = '#14202b'
    g.beginPath()
    g.arc(x(c), y, size, 0, 7)
    g.fill()
    g.strokeStyle = c === 0 && off.has(k) ? '#5d6c78' : '#6ea8ff'
    g.lineWidth = 1.5
    g.stroke()
    if (c === 0 && off.has(k)) return
    g.globalAlpha = active[c][k]
    g.fillStyle = '#cfe2ff'
    g.fill()
  }))
}
