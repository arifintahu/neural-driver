import { useEffect, useRef, useState } from 'react'
import { locate } from '../core/route'
import { setupOf } from '../game/choice'
import type { Coach } from '../game/coach'
import type { Game } from '../game/game'
import type { Speed } from '../practice/messages'
import { practiceModel, seesWith, setupLine, stoppedLine, type PracticeModel } from './practiceModel'
import { Problem } from './Problem'
import { RouteMap } from './RouteMap'

const SPEEDS: Speed[] = [1, 4, 16, 64]
const BETWEEN_NEWS = 10_000

type Props = { game: Game; coach: Coach; onWatch: () => void; onDrive: () => void; onRetry: () => void; onChangeRoute: () => void }

export function Practice({ game, coach, onWatch, onDrive, onRetry, onChangeRoute }: Props) {
  const { route } = game.drive(), student = coach.student()
  const model = practiceModel(student, coach.stage(), setupOf(game.choice()))
  const title = useRef<HTMLHeadingElement>(null), news = useNews(model.headline)
  useEffect(() => title.current?.focus(), [])

  return (
    <main className="practice">
      <section className="panel progress">
        <h1 ref={title} tabIndex={-1}>{model.headline}</h1>
        {coach.problem() !== 'damaged' && <Problem problem={coach.problem()} />}
        {model.best && <p>{model.best}</p>}
        {model.clumsy && <p>Clumsy driving is normal at this point.</p>}
        <p className="how">Eight copies practise at once. Four are on this road and four on others. After each lesson, they all learn from what worked.</p>
        {model.bars.length > 0 && <Bars model={model} />}
      </section>

      <section className="panel learned">
        <h2>What it has learned</h2>
        {model.learned.length > 0
          ? <ul>{model.learned.map(({ when, what }) => <li key={what}><span>{when}</span>{what}</li>)}</ul>
          : <p>Nothing yet. Your AI is on its first lesson.</p>}
        <p className="setup">{setupLine(game.choice())}. {seesWith(game.choice().sensors)}</p>
      </section>

      <RouteMap
        route={route} label="Map of the road with the practising cars"
        dots={game.practiceCars().map(car => ({ i: locate(route, car.x, car.z, -1).i, who: 'ai' }))}
      />

      <section className="panel practice-bar">
        {coach.failed() ? (
          <div className="stopped" role="alert">
            <p>{stoppedLine(student)}</p>
            <button type="button" className="button" onClick={onRetry}>Try again</button>
          </div>
        ) : (
          <>
            <div className="speeds" role="group" aria-label="Practice speed">
              {SPEEDS.map(s => (
                <button key={s} type="button" aria-pressed={coach.speed() === s} onClick={() => coach.setSpeed(s)}>{s}x</button>
              ))}
            </div>
            <p>{model.learnedFrom}</p>
          </>
        )}
        <button type="button" className="button" onClick={onChangeRoute}>Change route</button>
        <button type="button" className="button ai" onClick={onWatch}>Watch it drive</button>
        <button type="button" className="button primary" onClick={onDrive}>Drive</button>
      </section>
      <p className="visually-hidden" role="status">{news}</p>
    </main>
  )
}

export function Bars({ model: { bars, barsText } }: { model: Pick<PracticeModel, 'bars' | 'barsText'> }) {
  const last = bars.length - 1
  return (
    <figure role="img" aria-label={barsText}>
      <div className="bars">
        {bars.map(({ lesson, score }) => <span key={lesson} style={{ height: `${Math.max(2, score * 100)}%` }} />)}
      </div>
      <figcaption>
        <span>Lesson {bars[0].lesson}</span>
        <span>Dashed line: whole road</span>
        <span>{last > 0 && `Lesson ${bars[last].lesson}`}</span>
      </figcaption>
    </figure>
  )
}

/** The newest text, but changed at most every 10 seconds, so that a screen reader can keep up. */
function useNews(text: string): string {
  const [news, setNews] = useState(''), changedAt = useRef(-Infinity)
  useEffect(() => {
    const wait = Math.max(0, changedAt.current + BETWEEN_NEWS - performance.now())
    const timer = setTimeout(() => {
      changedAt.current = performance.now()
      setNews(text)
    }, wait)
    return () => clearTimeout(timer)
  }, [text])
  return news
}
