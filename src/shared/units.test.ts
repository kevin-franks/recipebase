import { bestUnit, isKnownUnit, measuredUnit, singular, unitKey } from './units'

describe('measuredUnit', () => {
  it.each([
    ['tsp', 'tsp'],
    ['Teaspoons', 'tsp'],
    ['t', 'tsp'],
    ['T', 'tbsp'],
    ['tbsp.', 'tbsp'],
    ['Tablespoon', 'tbsp'],
    ['cups', 'cup'],
    ['fl  oz', 'fl oz'],
    ['ML', 'ml'],
    ['litres', 'l'],
    ['lbs', 'lb'],
    ['Grams', 'g'],
    ['kg', 'kg']
  ])('reads %s as %s', (alias, unit) => {
    expect(measuredUnit(alias)?.unit).toBe(unit)
  })

  it('returns null for units that do not convert', () => {
    expect(measuredUnit('can')).toBeNull()
    expect(measuredUnit('')).toBeNull()
  })
})

describe('unitKey', () => {
  it('puts units that convert into one group per measure', () => {
    expect(unitKey('tbsp')).toBe('us-volume')
    expect(unitKey('cup')).toBe('us-volume')
    expect(unitKey('ml')).toBe('metric-volume')
    expect(unitKey('oz')).toBe('us-weight')
    expect(unitKey('kg')).toBe('metric-weight')
  })

  it('matches other units by their singular, lowercase form', () => {
    expect(unitKey('Cans')).toBe('can')
    expect(unitKey('can')).toBe('can')
    expect(unitKey('cloves')).toBe('clove')
  })

  it('treats a missing unit as no unit', () => {
    expect(unitKey(null)).toBe('')
    expect(unitKey('  ')).toBe('')
  })
})

describe('isKnownUnit', () => {
  it('knows measured and counted units', () => {
    expect(isKnownUnit('cups')).toBe(true)
    expect(isKnownUnit('fl oz')).toBe(true)
    expect(isKnownUnit('cans')).toBe(true)
    expect(isKnownUnit('Pinch')).toBe(true)
    expect(isKnownUnit('large')).toBe(false)
  })
})

describe('singular', () => {
  it.each([
    ['apples', 'apple'],
    ['berries', 'berry'],
    ['tomatoes', 'tomato'],
    ['peaches', 'peach'],
    ['radishes', 'radish'],
    ['boxes', 'box'],
    ['glasses', 'glass'],
    ['eggs', 'egg'],
    ['molasses', 'molasses'],
    ['hummus', 'hummus'],
    ['bass', 'bass'],
    ['peas', 'pea'],
    ['gas', 'gas'],
    ['egg', 'egg'],
    ['grass', 'grass'],
    ['citrus', 'citrus'],
    ['tennis', 'tennis']
  ])('%s → %s', (word, expected) => {
    expect(singular(word)).toBe(expected)
  })
})

describe('bestUnit', () => {
  it('shows US volumes in the largest unit that reads cleanly', () => {
    expect(bestUnit('us-volume', 54)).toEqual({ quantity: 1.125, unit: 'cup' })
    expect(bestUnit('us-volume', 12)).toEqual({ quantity: 0.25, unit: 'cup' })
    expect(bestUnit('us-volume', 9)).toEqual({ quantity: 3, unit: 'tbsp' })
    expect(bestUnit('us-volume', 2)).toEqual({ quantity: 2, unit: 'tsp' })
  })

  it('falls back to teaspoons when nothing reads cleanly', () => {
    expect(bestUnit('us-volume', 0.3)).toEqual({ quantity: 0.3, unit: 'tsp' })
  })

  it('shows pounds from 1 lb up, and ounces below', () => {
    expect(bestUnit('us-weight', 24)).toEqual({ quantity: 1.5, unit: 'lb' })
    expect(bestUnit('us-weight', 10)).toEqual({ quantity: 10, unit: 'oz' })
    expect(bestUnit('us-weight', 17)).toEqual({ quantity: 17, unit: 'oz' })
  })

  it('switches metric units at 1,000', () => {
    expect(bestUnit('metric-weight', 1500)).toEqual({ quantity: 1.5, unit: 'kg' })
    expect(bestUnit('metric-weight', 250)).toEqual({ quantity: 250, unit: 'g' })
    expect(bestUnit('metric-volume', 1250)).toEqual({ quantity: 1.25, unit: 'l' })
    expect(bestUnit('metric-volume', 330)).toEqual({ quantity: 330, unit: 'ml' })
  })
})
