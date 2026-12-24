import type { Loaded } from '../game/storage'

const TEXT = {
  unavailable: 'Your progress can\'t be saved in this browser. You can still play, and save your AI to a file.',
  otherTab: 'Your AI changed in another tab, so this tab can\'t save it. Reload the page to get the newest one.',
  damaged: 'Your saved AI could not be read, so you have a new one.'
}

export function Problem({ problem }: { problem: Loaded['problem'] }) {
  return problem === 'none' ? null : <p className="problem" role="status">{TEXT[problem]}</p>
}
