import { useEffect, useRef, useState } from 'react'
import { CARS, type CarId } from '../core/cars'
import type { Coach } from '../game/coach'
import type { Used } from '../game/controls'
import { AiCard } from './AiCard'
import { garageModel } from './garageModel'
import { HelpSwitch } from './HelpSwitch'
import { Problem } from './Problem'
import { TopBar } from './TopBar'

const CONTROLS: Record<Used, [control: string, does: string][]> = {
  keys: [
    ['Arrows or WASD', 'Drive'],
    ['Space', 'Handbrake'],
    ['R', 'Get back on the road'],
    ['T', 'Swap with your AI'],
    ['C', 'Change view'],
    ['M', 'Sound on or off'],
    ['Esc', 'Pause']
  ],
  touch: [
    ['Left thumb', 'Steer'],
    ['Right thumb', 'Accelerate and brake'],
    ['P', 'Handbrake'],
    ['Let AI drive', 'Swap with your AI'],
    ['Camera', 'Change view'],
    ['Pause', 'Get back on the road']
  ],
  gamepad: [
    ['Left stick', 'Steer'],
    ['Triggers', 'Accelerate and brake'],
    ['A', 'Handbrake'],
    ['B', 'Get back on the road'],
    ['Y', 'Swap with your AI'],
    ['X', 'Change view'],
    ['Start', 'Pause']
  ]
}

type Props = {
  car: CarId
  onCar: (car: CarId) => void
  coach: Coach
  help: boolean
  onHelp: (on: boolean) => void
  firstVisit: boolean
  /** What the player drives with. */
  used: Used
  /** Night in the picture behind the text. */
  night: boolean
}

export function Garage({ car, onCar, coach, help, onHelp, firstVisit, used, night }: Props) {
  const model = garageModel(car, coach.latest())
  const [howTo, setHowTo] = useState(firstVisit), next = useRef<HTMLAnchorElement>(null)
  useEffect(() => next.current?.focus({ preventScroll: true }), [])
  return (
    <div className={night ? 'garage night' : 'garage'}>
      <TopBar page="garage" />
      <main>
        <div className="car-title">
          <h1>{model.name}</h1>
          <p className="lead">{model.line}</p>
          <Problem problem={coach.problem()} />
          <button type="button" className="button small" aria-expanded={howTo} onClick={() => setHowTo(!howTo)}>How to drive</button>
          {howTo && (
            <section className="panel how-to" aria-label="How to drive">
              <dl className="controls">
                {CONTROLS[used].map(([control, does]) => <div key={control}><dt>{control}</dt><dd>{does}</dd></div>)}
              </dl>
              <HelpSwitch on={help} onChange={onHelp} />
            </section>
          )}
        </div>

        <div className="car-details">
          <section className="panel">
            <h2>How it drives</h2>
            <dl className="stats">
              {model.bars.map(({ name, word, value }) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{word}</dd>
                  <span aria-hidden="true"><i style={{ width: `${value}%` }} /></span>
                </div>
              ))}
            </dl>
          </section>
          <AiCard coach={coach} line={model.ai} />
        </div>

        <fieldset className="cars">
          <legend className="visually-hidden">Choose a car</legend>
          {CARS.map(({ id, name }) => (
            <label key={id}>
              <input type="radio" name="car" className="visually-hidden" checked={id === car} onChange={() => onCar(id)} />
              <img src={`/cars/${id}.png`} alt="" width="480" height="240" />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
        <a className="button primary next" href="#routes" ref={next}>Choose a route</a>
      </main>
    </div>
  )
}
