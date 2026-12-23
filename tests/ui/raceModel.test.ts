import { describe, expect, it } from 'vitest'
import type { Drive } from '../../src/core/drive'
import { aiDoing, gapModel, raceModel } from '../../src/ui/raceModel'

const drive = (...sections: number[]) =>
  ({ sections, status: sections.length === 4 ? 'finished' : 'driving' }) as Drive
const mine = drive(10, 20, 30, 40)

describe('results', () => {
  it('names the winner', () => {
    const headline = (ghost: Drive | null, rival: 'mine' | 'readyMade' | null) => raceModel(mine, ghost, rival, 'you').headline
    expect(headline(drive(10, 20, 30, 41.5), 'mine')).toBe('You won by 1.5 s')
    expect(headline(drive(10, 20, 30, 38.5), 'mine')).toBe('Your AI won by 1.5 s')
    expect(headline(drive(10, 20, 30, 38.5), 'readyMade')).toBe('The ready-made driver won by 1.5 s')
    expect(headline(drive(10, 20, 30, 40.04), 'mine')).toBe('You and your AI finished level')
    expect(headline(drive(10, 20), 'mine')).toBe('You won, your AI did not finish')
    expect(headline(drive(10, 20), 'readyMade')).toBe('You won, the ready-made driver did not finish')
    expect(headline(null, null)).toBe('You finished in 0:40.0')
  })

  it('says who drove when it was not the player alone', () => {
    expect(raceModel(mine, null, null, 'ai').headline).toBe('Your AI finished in 0:40.0')
    expect(raceModel(mine, null, null, 'both').headline).toBe('You and your AI finished in 0:40.0')
    expect(raceModel(drive(10), null, null, 'ai').headline).toBe('Your AI did not finish')
    expect(raceModel(drive(10), null, null, 'both').headline).toBe('Your AI did not finish')
  })

  it('compares each section', () => {
    const { table } = raceModel(mine, drive(9, 21, 30.98, 41.02), 'mine', 'you')
    expect(table!.rival).toBe('Your AI')
    expect(table!.rows).toEqual([
      { name: 'First quarter', you: '0:10.0', rival: '0:09.0', faster: 'AI' },
      { name: 'Second quarter', you: '0:10.0', rival: '0:12.0', faster: 'You' },
      { name: 'Third quarter', you: '0:10.0', rival: '0:10.0', faster: null },
      { name: 'Last quarter', you: '0:10.0', rival: '0:10.0', faster: null },
      { name: 'Whole road', you: '0:40.0', rival: '0:41.0', faster: 'You' }
    ])
    expect(raceModel(mine, null, null, 'you').table).toBeNull()
  })

  it('shows how far a rival got that did not finish', () => {
    const { table } = raceModel(mine, drive(9, 21), 'readyMade', 'you')
    expect(table!.rival).toBe('Ready-made')
    expect(table!.rows.map(r => r.rival)).toEqual(['0:09.0', '0:12.0', '', '', 'Did not finish'])
    expect(table!.rows[4].faster).toBe('You')
    expect(table!.rows[2].faster).toBe('You')
  })
})

it('says who is ahead while driving', () => {
  expect(gapModel(0.84, 'mine')).toEqual({ title: 'Your AI is ahead', detail: '0.8 s' })
  expect(gapModel(-2, 'mine')).toEqual({ title: 'Your AI is behind', detail: '2.0 s' })
  expect(gapModel(1, 'readyMade')!.title).toBe('The ready-made driver is ahead')
  expect(gapModel(0.04, 'mine')).toEqual({ title: 'Level with your AI', detail: '' })
  expect(gapModel(-0.04, 'readyMade')!.title).toBe('Level with the ready-made driver')
  expect(gapModel(null, 'mine')).toBeNull()
  expect(gapModel(1, null)).toBeNull()
})

it('puts steering and pedals into words', () => {
  const doing = (steer: number, throttle: number, brake = 0) => aiDoing({ steer, throttle, brake, handbrake: 0 })
  expect(doing(0.01, 1)).toEqual({ sentence: 'Going straight, full power', steering: 'Straight', pedals: 'Full power', steer: 0.01, pedal: 1 })
  expect(doing(-0.4, 0, 0.5)).toMatchObject({ sentence: 'Turning left, braking', steering: 'Left', pedals: 'Braking', pedal: -0.5 })
  expect(doing(0.1, 0.4)).toMatchObject({ steering: 'A little right', pedals: 'Some power' })
  expect(doing(0.1, 0.05)).toMatchObject({ sentence: 'Turning a little right, rolling', pedals: 'Rolling' })
})
