import type { Sensors } from '../core/sensors'
import type { RoadView } from '../view/sensorView'
import { viewLine, VIEWS } from './sensorsModel'

type Props = { view: RoadView; sensors: Sensors; onView: (id: RoadView) => void }

/** Buttons, or a list on a narrow screen. The style sheet hides one of them. */
export function SensorViews({ view, sensors, onView }: Props) {
  return (
    <section className="card sees" aria-label="What the AI sees">
      <div className="views" role="group" aria-label="Sensor view">
        {VIEWS.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={id === view} onClick={() => onView(id)}>{name}</button>
        ))}
      </div>
      <select aria-label="Sensor view" value={view} onChange={e => onView(e.target.value as RoadView)}>
        {VIEWS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
      <p role="status">{viewLine(view, sensors)}</p>
    </section>
  )
}
