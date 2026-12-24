import type { RawInput } from '../core/controls'

export type Press = 'reset' | 'pause' | 'swap' | 'mute' | 'view'
export type Keyboard = {
  raw(): RawInput
  onPress(fn: (key: Press) => void): void
  releaseAll(): void
  dispose(): void
}

const HELD: Record<string, Exclude<keyof RawInput, 'stick'>> = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'handbrake'
}
const PRESSED: Record<string, Press> = { KeyR: 'reset', Escape: 'pause', KeyT: 'swap', KeyM: 'mute', KeyC: 'view' }

export function createKeyboard(target: EventTarget): Keyboard {
  const down = new Set<string>()
  let listener: ((key: Press) => void) | null = null

  const onDown = (event: Event) => {
    const e = event as KeyboardEvent
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const focused = (e.target as Element | null)?.tagName
    // A list uses the arrows and most letters itself.
    if (focused === 'SELECT' && e.code !== 'KeyT' && e.code !== 'Escape') return
    if (focused === 'INPUT' || focused === 'TEXTAREA') return
    if (focused === 'BUTTON' && e.code === 'Space') {
      // Held for the handbrake since before the button appeared. Letting go must not press it.
      if (e.repeat) e.preventDefault()
      return
    }
    if (HELD[e.code]) {
      down.add(e.code)
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    } else if (PRESSED[e.code] && !e.repeat) {
      listener?.(PRESSED[e.code])
    }
  }
  const onUp = (event: Event) => { down.delete((event as KeyboardEvent).code) }
  const releaseAll = () => down.clear()

  target.addEventListener('keydown', onDown)
  target.addEventListener('keyup', onUp)
  target.addEventListener('blur', releaseAll)

  return {
    raw() {
      const raw: RawInput = { left: false, right: false, up: false, down: false, handbrake: false }
      for (const code of down) raw[HELD[code]] = true
      return raw
    },
    onPress(fn) { listener = fn },
    releaseAll,
    dispose() {
      target.removeEventListener('keydown', onDown)
      target.removeEventListener('keyup', onUp)
      target.removeEventListener('blur', releaseAll)
      down.clear()
      listener = null
    }
  }
}
