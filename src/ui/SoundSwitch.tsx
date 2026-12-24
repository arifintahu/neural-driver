import { createContext, useContext } from 'react'

export const SoundSetting = createContext({ on: true, onChange: (_: boolean) => {} })

export function SoundSwitch() {
  const { on, onChange } = useContext(SoundSetting)
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
      <span>Sound</span>
    </button>
  )
}

/** For the bar on top, where there is only room for a picture. */
export function SoundButton() {
  const { on, onChange } = useContext(SoundSetting)
  return (
    <button type="button" className="sound" role="switch" aria-checked={on} aria-label="Sound" title={on ? 'Sound is on' : 'Sound is off'} onClick={() => onChange(!on)}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor" />
        <path d={on ? 'M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'} />
      </svg>
    </button>
  )
}
