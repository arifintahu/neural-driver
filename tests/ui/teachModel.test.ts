import { expect, it } from 'vitest'
import type { CutReason, Taught } from '../../src/core/recording'
import { teachModel } from '../../src/ui/teachModel'

const taught = (cutSeconds = 0, ...cutFor: CutReason[]) => ({ recording: {}, cutSeconds, cutFor }) as Taught

it('invites to teach a clean drive', () => {
  expect(teachModel(taught(), true)).toEqual({
    canTeach: true, title: 'Teach this drive to your AI?',
    text: 'You didn\'t crash and stayed on the road, so it\'s a good example.'
  })
})

it('warns about driving beside the road', () => {
  expect(teachModel(taught(), false).text).toBe('You didn\'t crash, but your AI will also copy the time you spent beside the road.')
})

it('says what will be skipped', () => {
  expect(teachModel(taught(9, 'setback'), false).text)
    .toBe('Your AI will skip 9 seconds: the moments before you were put back on the road.')
  expect(teachModel(taught(0.5, 'handbrake'), true).text).toBe('Your AI will skip 1 second: using the handbrake.')
  expect(teachModel(taught(12.4, 'setback', 'reversing', 'handbrake'), false).text)
    .toBe('Your AI will skip 12 seconds: the moments before you were put back on the road, driving backwards and using the handbrake.')
})

it('says why a drive cannot be taught', () => {
  expect(teachModel('tooShort', false)).toMatchObject({
    canTeach: false, text: 'This drive is too short to teach. Your AI needs at least 1 minute of driving without trouble.'
  })
  expect(teachModel('swapped', false)).toMatchObject({
    canTeach: false, text: 'Your AI drove part of this road, so there is nothing new to teach it.'
  })
  expect(teachModel(null, false).canTeach).toBe(false)
  expect(teachModel('swapped', false, 'ai').text).toBe('Your AI drove this road, so there is nothing new to teach it.')
})
