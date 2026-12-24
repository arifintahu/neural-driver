import { useEffect, useRef } from 'react'
import type { Sensors } from '../core/sensors'
import type { Coach } from '../game/coach'
import { Problem } from './Problem'
import { sensorsModel } from './sensorsModel'
import { TopBar } from './TopBar'

type Props = {
  sensors: Sensors
  onChange: (sensors: Sensors) => void
  problem: ReturnType<Coach['problem']>
  /** Null while there is nothing to practise with. */
  onPractise: (() => void) | null
}

export function SensorScreen({ sensors, onChange, problem, onPractise }: Props) {
  const model = sensorsModel(sensors), title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  return (
    <div className="sensors">
      <TopBar page="sensors" />
      <main>
        <section className="panel sensor-list">
          <h1 ref={title} tabIndex={-1}>What your AI can see</h1>
          <ul>
            {model.sensors.map(({ id, name, reach, line, on }) => (
              <li key={id}>
                <button
                  type="button" className="switch" role="switch" aria-checked={on} aria-label={name} aria-describedby={`about-${id}`}
                  onClick={() => onChange({ ...sensors, [id]: !on })}
                >
                  <i className={`dot ${id}`} aria-hidden="true" />
                  <span id={`about-${id}`}>{name}, {reach}<small>{line}</small></span>
                  <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
                </button>
              </li>
            ))}
          </ul>
          <p role="status">{model.count}</p>
          {onPractise
            ? <button type="button" className="button ai" onClick={onPractise}>Practise with these sensors</button>
            : <a className="button ai" href="#routes">Choose a route</a>}
          <Problem problem={problem} />
        </section>

        <section className="panel sight" aria-labelledby="sight">
          <h2 id="sight">How well it sees</h2>
          <dl>
            {model.weather.map(({ name, word, share }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{word}</dd>
                <span aria-hidden="true"><i style={{ width: `${share * 100}%` }} /></span>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  )
}
