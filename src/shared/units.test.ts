import { bestUnit, convertAmount, isKnownUnit, measuredUnit, singular, unitKey } from './units'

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
  it('puts units that convert into one group per kind, US and metric together', () => {
    expect(unitKey('tbsp')).toBe('volume')
    expect(unitKey('cup')).toBe('volume')
    expect(unitKey('ml')).toBe('volume')
    expect(unitKey('oz')).toBe('weight')
    expect(unitKey('kg')).toBe('weight')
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
    expect(bestUnit('volume', 'us', 270)).toEqual({ quantity: 1.125, unit: 'cup' })
    expect(bestUnit('volume', 'us', 60)).toEqual({ quantity: 0.25, unit: 'cup' })
    expect(bestUnit('volume', 'us', 45)).toEqual({ quantity: 3, unit: 'tbsp' })
    expect(bestUnit('volume', 'us', 10)).toEqual({ quantity: 2, unit: 'tsp' })
  })

  it('falls back to teaspoons when nothing reads cleanly', () => {
    expect(bestUnit('volume', 'us', 1.5)).toEqual({ quantity: 0.3, unit: 'tsp' })
  })

  it('shows pounds from 1 lb up, and ounces below', () => {
    const ounce = 28.349523125
    expect(bestUnit('weight', 'us', 24 * ounce).unit).toBe('lb')
    expect(bestUnit('weight', 'us', 24 * ounce).quantity).toBeCloseTo(1.5)
    expect(bestUnit('weight', 'us', 10 * ounce).unit).toBe('oz')
    expect(bestUnit('weight', 'us', 17 * ounce).unit).toBe('oz')
  })

  it('switches metric units at 1,000', () => {
    expect(bestUnit('weight', 'metric', 1500)).toEqual({ quantity: 1.5, unit: 'kg' })
    expect(bestUnit('weight', 'metric', 2.5)).toEqual({ quantity: 2.5, unit: 'g' })
    expect(bestUnit('volume', 'metric', 1250)).toEqual({ quantity: 1.25, unit: 'l' })
    expect(bestUnit('volume', 'metric', 330)).toEqual({ quantity: 330, unit: 'ml' })
  })

  it('rounds converted amounts to what a cook would measure', () => {
    expect(bestUnit('volume', 'us', 250, true)).toEqual({ quantity: 1, unit: 'cup' })
    expect(bestUnit('volume', 'us', 3000, true)).toEqual({ quantity: 12.5, unit: 'cup' })
    expect(bestUnit('volume', 'us', 100, true)).toEqual({ quantity: 6.5, unit: 'tbsp' })
    expect(bestUnit('volume', 'us', 2, true)).toEqual({ quantity: 0.4, unit: 'tsp' })
    expect(bestUnit('weight', 'us', 100, true)).toEqual({ quantity: 3.5, unit: 'oz' })
    expect(bestUnit('weight', 'us', 2000, true)).toEqual({ quantity: 4.5, unit: 'lb' })
    expect(bestUnit('weight', 'metric', 226.796, true)).toEqual({ quantity: 227, unit: 'g' })
    expect(bestUnit('weight', 'metric', 7.0874, true)).toEqual({ quantity: 7.1, unit: 'g' })
    expect(bestUnit('weight', 'metric', 1360.78, true)).toEqual({ quantity: 1.36, unit: 'kg' })
  })
})

describe('convertAmount', () => {
  it('leaves amounts in the chosen system as written', () => {
    expect(convertAmount(2, 'cups', 'us')).toEqual({ quantity: 2, unit: 'cups' })
    expect(convertAmount(200, 'g', 'metric')).toEqual({ quantity: 200, unit: 'g' })
  })

  it('converts amounts from the other system', () => {
    expect(convertAmount(1, 'cup', 'metric')).toEqual({ quantity: 240, unit: 'ml' })
    expect(convertAmount(1, 'tsp', 'metric')).toEqual({ quantity: 5, unit: 'ml' })
    expect(convertAmount(8, 'oz', 'metric')).toEqual({ quantity: 227, unit: 'g' })
    expect(convertAmount(2, 'lb', 'metric')).toEqual({ quantity: 907, unit: 'g' })
    expect(convertAmount(3, 'lb', 'metric')).toEqual({ quantity: 1.36, unit: 'kg' })
    expect(convertAmount(250, 'ml', 'us')).toEqual({ quantity: 1, unit: 'cup' })
    expect(convertAmount(15, 'ml', 'us')).toEqual({ quantity: 1, unit: 'tbsp' })
  })

  it('leaves counted units and missing amounts alone', () => {
    expect(convertAmount(2, 'cans', 'metric')).toEqual({ quantity: 2, unit: 'cans' })
    expect(convertAmount(null, 'cup', 'metric')).toEqual({ quantity: null, unit: 'cup' })
    expect(convertAmount(3, null, 'metric')).toEqual({ quantity: 3, unit: null })
    expect(convertAmount(2, 'g', 'us')).toEqual({ quantity: 2, unit: 'g' })
  })
})
