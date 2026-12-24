import { SoundButton } from './SoundSwitch'

/** The last two are opened from the other pages, so they are not in the bar. */
export type Page = 'garage' | 'routes' | 'drivers' | 'sensors' | 'brain'

const PAGES: [Page, string][] = [['garage', 'Garage'], ['routes', 'Routes'], ['drivers', 'AI drivers']]

export function TopBar({ page }: { page: Page }) {
  return (
    <header className="top-bar">
      <span className="brand"><WheelIcon size={30} /> Neural Driver</span>
      <nav aria-label="Main">
        {PAGES.map(([id, name]) => <a key={id} href={`#${id}`} aria-current={id === page ? 'page' : undefined}>{name}</a>)}
        <SoundButton />
      </nav>
    </header>
  )
}

export function WheelIcon({ size = 24 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M3.4 10.5 9.7 11.4M20.6 10.5l-6.3.9M12 14.4V21" />
    </svg>
  )
}
