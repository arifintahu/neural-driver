export function HelpSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="switch" role="switch" aria-checked={on} aria-describedby="help-detail" onClick={() => onChange(!on)}>
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
      <span>
        Driving help
        <small id="help-detail">Slows down for bends and keeps the car steady</small>
      </span>
    </button>
  )
}
