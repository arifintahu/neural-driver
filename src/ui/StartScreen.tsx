import { HelpSwitch } from './HelpSwitch'

const CONTROLS: [keys: string, does: string][] = [
  ['Arrows or WASD', 'Drive'],
  ['Space', 'Handbrake'],
  ['R', 'Get back on the road'],
  ['Esc', 'Pause']
]

type Props = { help: boolean; onHelp: (on: boolean) => void; onDrive: () => void; onNewRoad: () => void }

export function StartScreen({ help, onHelp, onDrive, onNewRoad }: Props) {
  return (
    <main className="screen">
      <header>
        <h1>Neural Driver</h1>
        <p className="lead">Drive the coast road</p>
      </header>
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
