import type { TeachModel } from './teachModel'

type Props = {
  model: TeachModel
  watched: boolean
  onTeach: () => void
  onDrive: () => void
  onAgain: () => void
  onNewRoad: () => void
  onChangeRoute: () => void
}

export function TeachPanel({ model, watched, onTeach, onDrive, onAgain, onNewRoad, onChangeRoute }: Props) {
  return (
    <section className="panel">
      <div className="panel-main">
        <h2>{model.title}</h2>
        <p>{model.text}</p>
      </div>
      <div className="actions wide">
        {model.canTeach && <button type="button" className="button ai" autoFocus onClick={onTeach}>Teach my AI</button>}
        {watched && <button type="button" className="button primary" autoFocus onClick={onDrive}>Drive this road</button>}
        <button type="button" className={`button ${model.canTeach || watched ? '' : 'primary'}`} autoFocus={!model.canTeach && !watched} onClick={onAgain}>
          {model.canTeach ? 'Skip and drive again' : watched ? 'Watch again' : 'Drive again'}
        </button>
        <button type="button" className="button" onClick={onNewRoad}>New road</button>
        <button type="button" className="button" onClick={onChangeRoute}>Change route</button>
      </div>
    </section>
  )
}
