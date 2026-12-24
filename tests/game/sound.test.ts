import { expect, it, vi } from 'vitest'
import { createSound } from '../../src/game/sound'
import { asContext, fakeAudio } from './fakeAudio'

const DRIVING = { engineHz: 80, engineVolume: 0.5, tyreVolume: 0.2, loose: false }

it('nothing is made before wake', () => {
  const make = vi.fn(() => asContext(fakeAudio())), sound = createSound(make)
  sound.update(DRIVING)
  sound.crash(1)
  sound.setMuted(true)
  expect(make).not.toHaveBeenCalled()
  sound.wake()
  sound.wake()
  expect(make).toHaveBeenCalledTimes(1)
})

it('muted means volume 0, also when it was muted before it woke', () => {
  const fake = fakeAudio(), sound = createSound(() => asContext(fake))
  sound.setMuted(true)
  sound.wake()
  // The first gain is the one that everything goes through.
  const [all] = fake.nodes.filter(n => n.kind === 'gain')
  expect(all.gain.value).toBe(0)
  sound.setMuted(false)
  expect(all.gain.value).toBeGreaterThan(0)
  sound.setMuted(true)
  expect(all.gain.value).toBe(0)
})

it('null silences and suspends, and driving on wakes it again', () => {
  const fake = fakeAudio(), sound = createSound(() => asContext(fake))
  sound.wake()
  sound.update(DRIVING)
  expect(fake.state).toBe('running')
  sound.update(null)
  sound.update(null)
  expect(fake.state).toBe('suspended')
  sound.update(DRIVING)
  expect(fake.resume).toHaveBeenCalledTimes(1)
})

it('stays suspended when it wakes in a menu', () => {
  const fake = fakeAudio(), sound = createSound(() => asContext(fake))
  sound.update(null)
  sound.wake()
  expect(fake.state).toBe('suspended')
})

it('does not make a crash sound while it is silent', () => {
  const fake = fakeAudio(), sound = createSound(() => asContext(fake))
  sound.wake()
  sound.update(null)
  const before = fake.nodes.length
  sound.crash(1)
  expect(fake.nodes).toHaveLength(before)
  sound.update(DRIVING)
  sound.crash(1)
  expect(fake.nodes.length).toBeGreaterThan(before)
})

it('a browser without sound does not throw', () => {
  const sound = createSound(() => { throw new Error('no sound') })
  sound.wake()
  sound.update(DRIVING)
  sound.crash(1)
  sound.update(null)
  sound.dispose()
})

it('a refused resume does not throw', async () => {
  const fake = fakeAudio(() => Promise.reject(new Error('refused'))), sound = createSound(() => asContext(fake))
  sound.wake()
  sound.update(null)
  sound.update(DRIVING)
  await new Promise(done => setTimeout(done, 5))
  expect(fake.resume).toHaveBeenCalled()
})
