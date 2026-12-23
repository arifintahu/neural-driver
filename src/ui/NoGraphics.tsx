/** `lost` means the graphics worked at first and then stopped. */
export function NoGraphics({ lost }: { lost: boolean }) {
  return (
    <main className="veil solid" role="alert">
      <div className="panel dialog">
        <h1>{lost ? 'The graphics stopped working' : 'Your browser can\'t show 3D graphics'}</h1>
        {lost
          ? <button type="button" className="button primary" autoFocus onClick={() => location.reload()}>Reload</button>
          : <p>Turn on hardware acceleration in your browser settings, or try another browser.</p>}
      </div>
    </main>
  )
}
