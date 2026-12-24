import { expect, it } from 'vitest'
import { formatTime } from '../../src/ui/format'

it('shows minutes, seconds and tenths', () => {
  expect([72.44, 9.96, 0, 184.2, 59.96].map(formatTime)).toEqual(['1:12.4', '0:10.0', '0:00.0', '3:04.2', '1:00.0'])
})
