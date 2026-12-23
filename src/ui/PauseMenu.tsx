import type { KeyboardEvent } from 'react'
import { HelpSwitch } from './HelpSwitch'

type Props = {
  help: boolean
  onHelp: (on: boolean) => void
  onResume: () => void
  onRestart: () => void
  onChangeRoute: () => void
  onLeave: () => void
}

export function PauseMenu({ help, onHelp, onResume, onRestart, onChangeRoute, onLeave }: Props) {
  return (
    <div className="veil">
      <div className="panel dialog" role="dialog" aria-modal="true" aria-labelledby="paused" onKeyDown={keepFocusInside}>
        <h1 id="paused">Paused</h1>
        <div className="actions">
          <button type="button" className="button primary" autoFocus onClick={onResume}>Resume</button>
          <button type="button" className="button" onClick={onRestart}>Restart</button>
          <button type="button" className="button" onClick={onChangeRoute}>Change route</button>
          <button type="button" className="button" onClick={onLeave}>Leave</button>
        </div>
        <HelpSwitch on={help} onChange={onHelp} />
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
