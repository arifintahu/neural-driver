import { useEffect, useRef, useState } from 'react'
import type { Student } from '../core/student'
import { exportAi, importAi } from '../game/aiFile'
import type { Coach } from '../game/coach'
import { roadInText } from './names'

type Props = { coach: Coach; line: string }

const CANNOT_READ = {
  oldVersion: 'This AI is from the 2D version and can\'t drive here.',
  notAnAi: 'This file is not a Neural Driver AI.'
}

export function AiCard({ coach, line }: Props) {
  const [open, setOpen] = useState(false), [message, setMessage] = useState('')
  /** The AI that takes over when the player agrees. */
  const [next, setNext] = useState<Student | null>(null)
  const file = useRef<HTMLInputElement>(null), more = useRef<HTMLButtonElement>(null)
  const readyMade = coach.readyMades()[coach.student().route], old = next && coach.studentOf(next.route)

  // The button is only back after the answer has been drawn.
  const answered = useRef(false)
  useEffect(() => {
    if (answered.current && !next) more.current?.focus()
    answered.current = false
  }, [next])

  const use = (student: Student) => {
    coach.replace(student)
    setMessage(`This is now your AI for the ${roadInText(student.route)}.`)
  }
  const ask = (student: Student) => {
    setMessage('')
    if (coach.studentOf(student.route)) setNext(student)
    else use(student)
  }
  const load = async (picked: File) => {
    const student = importAi(await picked.text().catch(() => ''))
    if (typeof student === 'string') setMessage(CANNOT_READ[student])
    else ask(student)
  }
  const answer = (replace: boolean) => {
    if (replace) use(next!)
    setNext(null)
    answered.current = true
  }

  return (
    <section className="panel ai-card" aria-labelledby="your-ai">
      <h2 id="your-ai">Your AI</h2>
      {/* The options take the place of the text, so that the card fits on a small screen. */}
      {!open && <p>{line}</p>}
      {!next && (
        <button type="button" className="button small" ref={more} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Back' : 'Save or load'}</button>
      )}
      {!open && <a className="button small" href="#sensors">Change its sensors</a>}
      {open && !next && (
        <div className="actions">
          <button type="button" className="button small" onClick={() => save(coach.student())}>Save the {roadInText(coach.student().route)} AI</button>
          <button type="button" className="button small" onClick={() => file.current!.click()}>Load an AI</button>
          {readyMade && (
            <button type="button" className="button small" onClick={() => ask(readyMade.student)}>Use the ready-made driver</button>
          )}
        </div>
      )}
      {next && (
        <div className="actions" role="group" aria-labelledby="replace">
          <p id="replace">This replaces your AI for the {roadInText(next.route)}. Save it to a file first if you want to keep it.</p>
          <button type="button" className="button small" autoFocus onClick={() => answer(false)}>Keep my AI</button>
          {old && <button type="button" className="button small" onClick={() => save(old)}>Save the {roadInText(old.route)} AI</button>}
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
    </section>
  )
}

function save(student: Student) {
  const url = URL.createObjectURL(new Blob([exportAi(student)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `neural-driver-${student.route}-ai.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
