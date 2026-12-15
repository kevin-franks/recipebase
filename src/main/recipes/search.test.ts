import { toFtsQuery } from './search'

describe('toFtsQuery', () => {
  it.each([
    ['', null],
    ['  ?! ', null],
    ['Chicken', '"chicken"*'],
    ['chicken  soup', '"chicken"* "soup"*'],
    ['crème brûlée', '"crème"* "brûlée"*'],
    ['mac & cheese', '"mac"* "cheese"*'],
    ['"quoted" OR NOT drop*', '"quoted"* "or"* "not"* "drop"*'],
    ['3-bean chili', '"3"* "bean"* "chili"*']
  ])('turns %j into %j', (text, expected) => {
    expect(toFtsQuery(text)).toBe(expected)
  })
})
