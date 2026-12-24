import { useState } from 'react'
import type { Game } from '../game/game'

/** Only with `?speed` in the address, to measure real phones and laptops. */
export const SHOW_SPEED = new URLSearchParams(globalThis.location?.search).has('speed')

export function SpeedCard({ game }: { game: Game }) {
  const [copied, setCopied] = useState<string | null>(null)
  const { fps, slowest, quality, width, height } = game.speed(), { car, route } = game.choice()
  const text = `${Math.round(fps)} frames a second, slowest ${Math.round(slowest)} ms, ${quality} quality, ${width} x ${height}`
  // A page without https, such as a phone on the home network, has no clipboard.
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${text}, ${route.type}, ${route.weather}, ${route.obstacles}, ${car}`)
      setCopied('Copied')
    } catch {
      setCopied('Could not copy')
    }
  }
  return (
    <div className="card speed-card">
      <span>{text}</span>
      <button type="button" onClick={e => { e.currentTarget.blur(); void copy() }}>{copied ?? 'Copy'}</button>
    </div>
  )
}
