import type { Loaded } from '../game/storage'

const TEXT = {
  unavailable: 'Your progress can\'t be saved in this browser. You can still play, and save your AI to a file.',
  damaged: 'Your saved AI could not be read, so you have a new one.'
}

export function Problem({ problem }: { problem: Loaded['problem'] }) {
  return problem === 'none' ? null : <p className="problem" role="status">{TEXT[problem]}</p>
}
