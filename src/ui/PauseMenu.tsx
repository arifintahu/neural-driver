import type { KeyboardEvent } from 'react'
import { HelpSwitch } from './HelpSwitch'
import { SoundSwitch } from './SoundSwitch'

type Props = {
  help: boolean
  onHelp: (on: boolean) => void
  /** A phone that is held upright. */
  upright: boolean
  onResume: () => void
  /** Null when a key does this, or when there is nothing to put back yet. */
  onPutBack: (() => void) | null
  onRestart: () => void
  onChangeRoute: () => void
  onLeave: () => void
}

export function PauseMenu({ help, onHelp, upright, onResume, onPutBack, onRestart, onChangeRoute, onLeave }: Props) {
  return (
    <div className="veil">
      <div className="panel dialog" role="dialog" aria-modal="true" aria-labelledby="paused" onKeyDown={keepFocusInside}>
        <h1 id="paused">{upright ? 'Turn your phone sideways to drive' : 'Paused'}</h1>
        <div className="actions">
          {!upright && <button type="button" className="button primary" autoFocus onClick={onResume}>Resume</button>}
          {!upright && onPutBack && <button type="button" className="button" onClick={onPutBack}>Put me back on the road</button>}
          <button type="button" className="button" onClick={onRestart}>Restart</button>
          <button type="button" className="button" onClick={onChangeRoute}>Change route</button>
          <button type="button" className="button" onClick={onLeave}>Leave</button>
        </div>
        <div className="switches">
          <HelpSwitch on={help} onChange={onHelp} />
          <SoundSwitch />
        </div>
      </div>
    </div>
  )
}

function keepFocusInside(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab') return
  const buttons = e.currentTarget.querySelectorAll('button')
  const first = buttons[0], last = buttons[buttons.length - 1]
  if (document.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus()
  }
}
