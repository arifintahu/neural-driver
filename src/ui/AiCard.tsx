import { useRef, useState } from 'react'
import { importAi } from '../game/aiFile'
import type { Coach } from '../game/coach'
import { roadInText } from './names'
import { ReplaceQuestion, saveToFile, useReplaceAi } from './ReplaceAi'

type Props = { coach: Coach; line: string }

const CANNOT_READ = {
  oldVersion: 'This AI is from the 2D version and can\'t drive here.',
  notAnAi: 'This file is not a Neural Driver AI.'
}

export function AiCard({ coach, line }: Props) {
  const [open, setOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null), more = useRef<HTMLButtonElement>(null)
  const replace = useReplaceAi(coach, () => more.current?.focus()), { next, message, setMessage, ask } = replace
  const readyMade = coach.readyMades()[coach.student().route]

  const load = async (picked: File) => {
    const student = importAi(await picked.text().catch(() => ''))
    if (typeof student === 'string') setMessage(CANNOT_READ[student])
    else ask(student)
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
      {!open && <a className="button small" href="#brain">Look inside its brain</a>}
      {open && !next && (
        <div className="actions">
          <button type="button" className="button small" onClick={() => saveToFile(coach.student())}>Save the {roadInText(coach.student().route)} AI</button>
          <button type="button" className="button small" onClick={() => file.current!.click()}>Load an AI</button>
          {readyMade && (
            <button type="button" className="button small" onClick={() => ask(readyMade.student)}>Use the ready-made driver</button>
          )}
        </div>
      )}
      <ReplaceQuestion replace={replace} />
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
