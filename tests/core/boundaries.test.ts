/// <reference types="vite/client" />
import { expect, it } from 'vitest'

const FORBIDDEN = /from '(three|react)|\.\.\/(view|ui|game|practice)|Math\.random|\b(document|window)\./
const sources = import.meta.glob<string>('../../src/core/**/*.ts', { query: '?raw', import: 'default', eager: true })

it('core stays free of the DOM, rendering and unseeded randomness', () => {
  const offenders = Object.keys(sources).filter(f => FORBIDDEN.test(sources[f]))
  expect(offenders).toEqual([])
})
