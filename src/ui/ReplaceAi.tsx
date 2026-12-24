import { useEffect, useRef, useState } from 'react'
import type { Student } from '../core/student'
import { exportAi } from '../game/aiFile'
import type { Coach } from '../game/coach'
import { roadInText } from './names'

export type ReplaceAi = ReturnType<typeof useReplaceAi>

/** Puts another AI in the place of the player's, after asking. `focusAgain` runs once the question is gone. */
export function useReplaceAi(coach: Coach, focusAgain: (answered: Student) => void) {
  const [message, setMessage] = useState('')
  /** The AI that takes over when the player agrees. */
  const [next, setNext] = useState<Student | null>(null)

  // The button is only back after the answer has been drawn.
  const answered = useRef<Student | null>(null)
  useEffect(() => {
    if (answered.current && !next) focusAgain(answered.current)
    answered.current = null
  }, [next])

  const use = (student: Student) => {
    coach.replace(student)
    setMessage(`This is now your AI for the ${roadInText(student.route)}.`)
  }
  return {
    next, message, setMessage,
    old: next && coach.studentOf(next.route),
    ask(student: Student) {
      setMessage('')
      if (coach.studentOf(student.route)) setNext(student)
      else use(student)
    },
    answer(replace: boolean) {
      if (replace) use(next!)
      answered.current = next
      setNext(null)
    }
  }
}

export function ReplaceQuestion({ replace: { next, old, answer } }: { replace: ReplaceAi }) {
  return next && (
    <div className="actions" role="group" aria-labelledby="replace">
      <p id="replace">This replaces your AI for the {roadInText(next.route)}. Save it to a file first if you want to keep it.</p>
      <button type="button" className="button small" autoFocus onClick={() => answer(false)}>Keep my AI</button>
      {old && <button type="button" className="button small" onClick={() => saveToFile(old)}>Save the {roadInText(old.route)} AI</button>}
      <button type="button" className="button small" onClick={() => answer(true)}>Replace my AI</button>
    </div>
  )
}

export function saveToFile(student: Student) {
  const url = URL.createObjectURL(new Blob([exportAi(student)], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: `neural-driver-${student.route}-ai.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
