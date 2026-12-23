import type { Coach } from '../game/coach'
import { AiCard } from './AiCard'
import { HelpSwitch } from './HelpSwitch'
import { Problem } from './Problem'

const CONTROLS: [keys: string, does: string][] = [
  ['Arrows or WASD', 'Drive'],
  ['Space', 'Handbrake'],
  ['R', 'Get back on the road'],
  ['T', 'Swap with your AI'],
  ['Esc', 'Pause']
]

type Props = {
  help: boolean
  onHelp: (on: boolean) => void
  coach: Coach
  onDrive: () => void
  onNewRoad: () => void
  onWatch: () => void
  onPractise: () => void
}

export function StartScreen({ help, onHelp, coach, onDrive, onNewRoad, onWatch, onPractise }: Props) {
  return (
    <main className="screen">
      <header>
        <h1>Neural Driver</h1>
        <p className="lead">Drive the coast road, then teach your AI to do it</p>
        <Problem problem={coach.problem()} />
      </header>
      <AiCard coach={coach} onWatch={onWatch} onPractise={onPractise} />
      <section className="panel">
        <div className="panel-main">
          <dl className="controls">
            {CONTROLS.map(([keys, does]) => <div key={keys}><dt>{keys}</dt><dd>{does}</dd></div>)}
          </dl>
          <HelpSwitch on={help} onChange={onHelp} />
        </div>
        <div className="actions">
          <button type="button" className="button primary" autoFocus onClick={onDrive}>Drive</button>
          <button type="button" className="button" onClick={onNewRoad}>New road</button>
        </div>
      </section>
    </main>
  )
}
