import { isClean, type Drive } from '../core/drive'
import type { Game } from '../game/game'
import type { Loaded } from '../game/storage'
import { compareSections, driftLine } from './bestDrives'
import { formatTime } from './format'
import { setupLine } from './practiceModel'
import { Problem } from './Problem'
import { raceModel, type RaceModel } from './raceModel'
import { TeachPanel } from './TeachPanel'
import { teachModel } from './teachModel'

type Props = {
  game: Game
  /** The player's best sections before this drive. */
  best: number[] | null
  bestDrift: number | null
  problem: Loaded['problem']
  onTeach: () => void
  onDrive: () => void
  onAgain: () => void
  onNewRoad: () => void
  onChangeRoute: () => void
}

export function Results({ game, best, bestDrift, problem, ...actions }: Props) {
  const drive = game.drive(), drivenBy = game.drivenBy()
  const drift = drivenBy === 'you' && driftLine(game.drift().total, bestDrift)
  const race = raceModel(drive, game.ghost(), game.rival(), drivenBy)
  return (
    <main className="screen">
      <header>
        <h1>{race.headline}</h1>
        <p className="lead">{setupLine(game.choice())}</p>
        {drivenBy === 'you' && <p className="lead">{summary(drive, best)}</p>}
        {drift && <p className="lead">{drift}</p>}
        <Problem problem={problem} />
      </header>
      {race.table ? <RaceTable {...race.table} /> : drive.status === 'finished' && <BestTable drive={drive} best={best} />}
      <TeachPanel model={teachModel(game.taught(), isClean(drive), drivenBy)} watched={drivenBy === 'ai'} {...actions} />
    </main>
  )
}

function RaceTable({ rival, rows }: NonNullable<RaceModel['table']>) {
  return (
    <table className="panel sections">
      <thead>
        <tr>
          <th scope="col">Section</th><th scope="col">You</th><th scope="col">{rival}</th><th scope="col">Faster</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.name}>
            <th scope="row">{row.name}</th>
            <td className={row.faster === 'You' ? 'strong' : ''}>{row.you}</td>
            <td className={row.faster === 'AI' ? 'strong' : ''}>{row.rival}</td>
            <td><span className={`chip ${row.faster === 'You' ? 'now' : row.faster === 'AI' ? 'ai' : ''}`}>{row.faster ?? 'Level'}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function BestTable({ drive, best }: { drive: Drive; best: number[] | null }) {
  const rows = compareSections(drive.sections, best)
  return (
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
  )
}

function summary(drive: Drive, best: number[] | null): string {
  const whole = (list: number[]) => list[list.length - 1]
  const setbacks = drive.events.filter(e => e.kind !== 'finish').length
  const put = setbacks && ` Put back on the road ${setbacks === 1 ? 'once' : `${setbacks} times`}, ${drive.penalty} seconds added.`
  return `${comparison(whole(drive.sections), best && whole(best))}.${put || ''}`
}

function comparison(time: number, best: number | null): string {
  if (best === null) return 'This is your time to beat'
  const gap = Math.abs(time - best).toFixed(1)
  if (time < best) return `New best, ${gap} seconds faster`
  return gap === '0.0' ? 'Level with your best' : `${gap} seconds behind your best`
}
