import { useEffect, useRef, useState } from 'react'
import type { Student } from '../core/student'
import { exportAi, importAi } from '../game/aiFile'
import type { Coach } from '../game/coach'
import { aiLine } from './practiceModel'

type Props = { coach: Coach; onWatch: () => void; onPractise: () => void }

const CANNOT_READ = {
  oldVersion: 'This AI is from the 2D version and can\'t drive here.',
  notAnAi: 'This file is not a Neural Driver AI.'
}

export function AiCard({ coach, onWatch, onPractise }: Props) {
  const [open, setOpen] = useState(false), [message, setMessage] = useState('')
  /** The AI that takes over when the player agrees. */
  const [next, setNext] = useState<Student | null>(null)
  const file = useRef<HTMLInputElement>(null), more = useRef<HTMLButtonElement>(null)
  const readyMade = coach.readyMade()

  // The button is only back after the answer has been drawn.
  const answered = useRef(false)
  useEffect(() => {
    if (answered.current && !next) more.current?.focus()
    answered.current = false
  }, [next])

  const ask = (student: Student) => {
    setMessage('')
    setNext(student)
  }
  const load = async (picked: File) => {
    const student = importAi(await picked.text().catch(() => ''))
    if (typeof student === 'string') setMessage(CANNOT_READ[student])
    else ask(student)
  }
  const answer = (replace: boolean) => {
    if (replace) {
      coach.replace(next!)
      setMessage('Your AI was replaced.')
    }
    setNext(null)
    answered.current = true
  }

  return (
    <aside className="panel ai-card" aria-labelledby="your-ai">
      <h2 id="your-ai">Your AI</h2>
      <p>{aiLine(coach.student())}</p>
      <div className="actions">
        {/* The options take the place of these buttons, so that the card fits on a small screen. */}
        {!open && <button type="button" className="button ai" onClick={onWatch}>Watch it drive</button>}
        {!open && coach.canPractise() && <button type="button" className="button" onClick={onPractise}>Practise more</button>}
        {!next && <button type="button" className="button" ref={more} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Back' : 'More'}</button>}
      </div>
      {open && !next && (
        <div className="actions">
          <button type="button" className="button small" onClick={() => save(coach.student())}>Save to a file</button>
          <button type="button" className="button small" onClick={() => file.current!.click()}>Load from a file</button>
          {readyMade && (
            <button type="button" className="button small" onClick={() => ask(readyMade.student)}>Start from the ready-made driver</button>
          )}
        </div>
      )}
      {next && (
        <div className="actions" role="group" aria-labelledby="replace">
          <p id="replace">This replaces your AI. Save it to a file first if you want to keep it.</p>
          <button type="button" className="button small" autoFocus onClick={() => answer(false)}>Keep my AI</button>
          <button type="button" className="button small" onClick={() => answer(true)}>Replace my AI</button>
        </div>
      )}
      <p role="status" className={message ? '' : 'visually-hidden'}>{message}</p>
      <input
        ref={file} type="file" accept=".json,application/json" hidden
        onChange={e => {
          const picked = e.target.files?.[0]
          // Without this, picking the same file again does nothing.
          e.target.value = ''
          if (picked) void load(picked)
        }}
      />
    </aside>
  )
}

function save(student: Student) {
  const url = URL.createObjectURL(new Blob([exportAi(student)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: 'neural-driver-ai.json' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
