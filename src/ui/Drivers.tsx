import { useRef } from 'react'
import type { RouteType } from '../core/route'
import type { Coach } from '../game/coach'
import { driversModel } from './driversModel'
import { roadInText } from './names'
import { Problem } from './Problem'
import { ReplaceQuestion, useReplaceAi } from './ReplaceAi'
import { TopBar } from './TopBar'

type Props = {
  coach: Coach
  /** The kind of road that "Practise" is about. */
  type: RouteType
  onRace: (type: RouteType) => void
  onPractise: () => void
}

export function Drivers({ coach, type, onRace, onPractise }: Props) {
  const model = driversModel(coach.studentOf, coach.readyMades())
  const copies = useRef<Partial<Record<RouteType, HTMLButtonElement | null>>>({})
  const replace = useReplaceAi(coach, ({ route }) => copies.current[route]?.focus())
  return (
    <div className="drivers">
      <TopBar page="drivers" />
      <main>
        <h1 className="visually-hidden">AI drivers</h1>
        <section className="panel your-ai" aria-labelledby="your-ai">
          <h2 id="your-ai">Your AI</h2>
          <p>{model.taught}</p>
          <dl>
            {model.mine.map(({ type, name, result }) => <div key={type}><dt>{name}</dt><dd>{result}</dd></div>)}
          </dl>
          <Problem problem={coach.problem()} />
          <div className="actions">
            {coach.canPractise() && (
              <button type="button" className="button small" onClick={onPractise}>Practise the {roadInText(type)}</button>
            )}
            <a className="button small" href="#sensors">Sensors</a>
            <a className="button small" href="#brain">Look inside its brain</a>
          </div>
        </section>

        <section className="ready-made" aria-labelledby="ready-made">
          <h2 id="ready-made">Ready-made drivers</h2>
          <p role="status">{replace.message || 'Race one of them, or start your own AI from a copy.'}</p>
          <ul>
            {model.readyMade.map(({ type, name, line, version, result, student }) => (
              <li key={type} className="card">
                <img src={`/routes/${type}.jpg`} alt="" width="900" height="1200" />
                <div>
                  <h3>{name}</h3>
                  {replace.next?.route === type
                    ? <ReplaceQuestion replace={replace} />
                    : (
                      <>
                        <p>{line}</p>
                        <p className="version">{version}</p>
                        {student && (
                          <>
                            <p>{result}</p>
                            <div className="actions">
                              <button type="button" className="button small primary" onClick={() => onRace(type)} aria-label={`Race it: ${name}`}>Race it</button>
                              <button
                                type="button" className="button small" aria-label={`Train a copy: ${name}`}
                                ref={button => { copies.current[type] = button }} onClick={() => replace.ask(student)}
                              >
                                Train a copy
                              </button>
                            </div>
                          </>
                        )}
                      </>
                    )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
