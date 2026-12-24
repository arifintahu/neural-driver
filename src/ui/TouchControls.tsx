import type { PointerEvent } from 'react'
import type { Touch, TouchButton } from '../game/touch'

const BUTTONS: [button: TouchButton, name: string, path: string][] = [
  ['left', 'Steer left', 'M15 5l-7 7 7 7'],
  ['right', 'Steer right', 'M9 5l7 7-7 7'],
  ['down', 'Brake', 'M5 9l7 7 7-7'],
  ['up', 'Accelerate', 'M5 15l7-7 7 7']
]

export function TouchControls({ touch }: { touch: Touch }) {
  const release = (e: PointerEvent) => touch.release(e.pointerId)
  return (
    <div className="touch-controls" onContextMenu={e => e.preventDefault()}>
      {BUTTONS.map(([button, name, path]) => (
        <button
          key={button} type="button" className={button} aria-label={name} tabIndex={-1}
          onPointerDown={e => {
            touch.press(e.pointerId, button)
            // The finger keeps its button when it slides off.
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        >
          <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true">
            <path d={path} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ))}
    </div>
  )
}
