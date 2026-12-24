import type { RouteSpec } from '../core/route'
import type { Choice } from '../game/choice'
import type { Coach } from '../game/coach'
import { Problem } from './Problem'
import { routesModel, type Option } from './routesModel'
import { TopBar, WheelIcon } from './TopBar'

type Props = {
  choice: Choice
  coach: Coach
  onChange: (part: Partial<RouteSpec>) => void
  onNewLayout: () => void
  onDrive: () => void
  onWatch: () => void
  onPractise: () => void
}

export function Routes({ choice, coach, onChange, onNewLayout, onDrive, onWatch, onPractise }: Props) {
  const model = routesModel(choice, coach.student())
  return (
    <div className="routes">
      <TopBar page="routes" />
      <main>
        <h1 className="visually-hidden">Choose a route</h1>
        <fieldset className="roads">
          <legend className="visually-hidden">Kind of road</legend>
          {model.panels.map(({ type, name, line, facts, on }) => (
            <label key={type} className={on ? 'on' : ''}>
              <input type="radio" name="road" className="visually-hidden" aria-label={name} aria-describedby={`about-${type}`} checked={on} onChange={() => onChange({ type })} />
              <img src={`/routes/${type}.jpg`} alt="" width="900" height="1200" />
              <span className="road-card">
                <strong>{name}</strong>
                <span id={`about-${type}`} hidden={!on}><span>{line}</span> <b>{facts}</b></span>
              </span>
            </label>
          ))}
        </fieldset>

        <section className="ai-strip" aria-label="Your AI">
          <p role="status">{model.ai}</p>
          <a className="button small" href="#sensors">Sensors</a>
          {coach.canPractise() && <button type="button" className="button small" onClick={onPractise}>Practise</button>}
        </section>

        <div className="route-bar">
          <Pick name="Weather" options={model.weather} onPick={weather => onChange({ weather })} />
          <Pick name="Obstacles" options={model.obstacles} onPick={obstacles => onChange({ obstacles })} />
          <div className="pick">
            <span role="status">{model.layout}</span>
            <button type="button" className="button small" onClick={onNewLayout}>New layout</button>
          </div>
          <div className="go">
            {model.canWatch && <button type="button" className="button ai" onClick={onWatch}>Watch AI drive</button>}
            <button type="button" className="button primary" autoFocus onClick={onDrive}><WheelIcon /> Drive</button>
          </div>
        </div>
        <Problem problem={coach.problem()} />
      </main>
    </div>
  )
}

function Pick<T extends string>({ name, options, onPick }: { name: string; options: Option<T>[]; onPick: (value: T) => void }) {
  return (
    <fieldset className="pick">
      <legend>{name}</legend>
      <div className="choices">
        {options.map(o => (
          <label key={o.value}>
            <input type="radio" name={name} className="visually-hidden" checked={o.on} onChange={() => onPick(o.value)} />
            {o.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
