import { expect, it } from 'vitest'
import { answerTo, pageOf, PLAY } from '../../src/ui/navigation'

it('knows the page of an address, and opens the routes for a drive that is over', () => {
  expect(['', '#garage', '#other', '#routes', PLAY].map(pageOf)).toEqual(['garage', 'garage', 'garage', 'routes', 'routes'])
})

it('Back pauses a drive instead of losing it', () => {
  expect(answerTo('#routes', 'driving')).toBe('pause')
  expect(answerTo('#routes', 'graphicsLost')).toBe('pause')
})

it('Back leaves a paused drive, the results and practice', () => {
  for (const phase of ['paused', 'finished', 'practice'] as const) expect(answerTo('#routes', phase)).toBe('leave')
})

it('the address of a drive changes nothing during a drive', () => {
  for (const phase of ['driving', 'paused', 'finished', 'practice'] as const) expect(answerTo(PLAY, phase)).toBe('stay')
})

it('in the menus every address shows its page', () => {
  for (const hash of ['#garage', '#routes', PLAY]) expect(answerTo(hash, 'start')).toBe('show')
})

it('#sensors opens the sensor screen', () => {
  expect(pageOf('#sensors')).toBe('sensors')
  expect(answerTo('#sensors', 'start')).toBe('show')
  expect(answerTo('#sensors', 'driving')).toBe('pause')
})

it('#drivers opens the AI drivers', () => {
  expect(pageOf('#drivers')).toBe('drivers')
})

it('#brain opens the brain', () => {
  expect(pageOf('#brain')).toBe('brain')
})
