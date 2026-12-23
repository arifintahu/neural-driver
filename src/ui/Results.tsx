import { isClean, type Drive } from '../core/drive'
import { compareSections } from './bestDrives'
import { formatTime } from './format'

type Props = { drive: Drive; best: number[] | null; onAgain: () => void; onNewRoad: () => void }

export function Results({ drive, best, onAgain, onNewRoad }: Props) {
  const rows = compareSections(drive.sections, best), whole = rows[rows.length - 1]
  return (
    <main className="screen">
      <header>
        <h1>You finished in {formatTime(whole.time)}</h1>
        <p className="lead">Coast road, crossover, clear weather</p>
      </header>

      <table className="panel sections">
        <thead>
          <tr>
            <th scope="col">Section</th>
            <th scope="col">This drive</th>
            {best && <><th scope="col">Best before</th><th scope="col">Faster</th></>}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const faster = row.best !== null && row.time < row.best
            return (
              <tr key={row.name}>
                <th scope="row">{row.name}</th>
                <td className={faster ? 'strong' : ''}>{formatTime(row.time)}</td>
                {row.best !== null && (
                  <>
                    <td className={faster ? '' : 'strong'}>{formatTime(row.best)}</td>
                    <td><span className={faster ? 'chip now' : 'chip'}>{faster ? 'Now' : 'Before'}</span></td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>

      <section className="panel">
        <div className="panel-main">
          <h2>{headline(whole.time, whole.best)}</h2>
          <p>{summary(drive)}</p>
        </div>
        <div className="actions">
          <button type="button" className="button primary" autoFocus onClick={onAgain}>Drive again</button>
          <button type="button" className="button" onClick={onNewRoad}>New road</button>
        </div>
      </section>
    </main>
  )
}

function headline(time: number, best: number | null): string {
  if (best === null) return 'This is the time to beat'
  const gap = Math.abs(time - best).toFixed(1)
  if (time < best) return `New best, ${gap} seconds faster`
  return gap === '0.0' ? 'Level with your best' : `${gap} seconds behind your best`
}

function summary(drive: Drive): string {
  if (isClean(drive)) return 'Clean drive. No crashes and on the road.'
  if (drive.penalty === 0) return 'No crashes, but the car spent some time on the grass.'
  const count = drive.events.filter(e => e.kind !== 'finish').length
  return `Put back on the road ${count === 1 ? 'once' : `${count} times`}, ${drive.penalty} seconds added.`
}
