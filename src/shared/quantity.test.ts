import { formatQuantity, parseQuantity } from './quantity'

describe('parseQuantity', () => {
  it.each([
    ['', null],
    ['  ', null],
    ['2', 2],
    ['1.5', 1.5],
    ['.5', 0.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['2  3/4', 2.75],
    ['½', 0.5],
    ['1½', 1.5],
    ['1 ¼', 1.25],
    ['⅓', 1 / 3]
  ])('parses %j as %s', (text, expected) => {
    expect(parseQuantity(text)).toBe(expected)
  })

  it.each(['abc', '1/0', '-2', '1..2', '2 cups'])('returns NaN for %j', (text) => {
    expect(parseQuantity(text)).toBeNaN()
  })
})

describe('formatQuantity', () => {
  it.each([
    [null, ''],
    [2, '2'],
    [0.5, '1/2'],
    [1.5, '1 1/2'],
    [1 / 3, '1/3'],
    [2.75, '2 3/4'],
    [0.125, '1/8'],
    [1.005, '1'],
    [0.7, '0.7'],
    [1.234, '1.23']
  ])('formats %s as %j', (value, expected) => {
    expect(formatQuantity(value)).toBe(expected)
  })
})
