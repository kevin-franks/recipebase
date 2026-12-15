import { cn } from './utils'

describe('cn', () => {
  it('joins classes and lets later Tailwind classes win', () => {
    expect(cn('px-2 py-1', undefined, 'px-4')).toBe('py-1 px-4')
  })
})
