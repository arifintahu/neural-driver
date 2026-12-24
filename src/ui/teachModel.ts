import type { CutReason, Refusal, Taught } from '../core/recording'

export type TeachModel = { canTeach: boolean; title: string; text: string }

const SKIPPED: Record<CutReason, string> = {
  setback: 'the moments before you were put back on the road',
  reversing: 'driving backwards',
  handbrake: 'using the handbrake'
}

/** What the results screen says about teaching the last drive. */
export function teachModel(taught: Taught | Refusal | null, clean: boolean, drivenBy: 'you' | 'ai' | 'both' = 'both'): TeachModel {
  if (taught === null || typeof taught === 'string') {
    return {
      canTeach: false, title: 'Nothing to teach this time',
      text: taught === 'tooShort'
        ? 'This drive is too short to teach. Your AI needs at least 1 minute of driving without trouble.'
        : `Your AI drove ${drivenBy === 'ai' ? '' : 'part of '}this road, so there is nothing new to teach it.`
    }
  }
  return { canTeach: true, title: 'Teach this drive to your AI?', text: example(taught, clean) }
}

function example({ cutSeconds, cutFor }: Taught, clean: boolean): string {
  if (cutFor.length) {
    const seconds = Math.max(1, Math.round(cutSeconds)), reasons = cutFor.map(r => SKIPPED[r])
    const last = reasons.pop()
    const list = reasons.length ? `${reasons.join(', ')} and ${last}` : last
    return `Your AI will skip ${seconds} ${seconds === 1 ? 'second' : 'seconds'}: ${list}.`
  }
  return clean
    ? 'You didn\'t crash and stayed on the road, so it\'s a good example.'
    : 'You didn\'t crash, but your AI will also copy the time you spent beside the road.'
}
