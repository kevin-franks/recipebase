import { formatMinutes } from './format'

describe('formatMinutes', () => {
  it.each([
    [null, null],
    [0, '0 min'],
    [45, '45 min'],
    [60, '1 hr'],
    [75, '1 hr 15 min'],
    [150, '2 hr 30 min']
  ])('formats %s as %s', (minutes, expected) => {
    expect(formatMinutes(minutes)).toBe(expected)
  })
})
