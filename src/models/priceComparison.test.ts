import { describe, expect, it } from 'vitest'
import { comparePrices, matchingMarkup } from './priceComparison'

describe('offer comparison', () => {
  it('uses the selected sale price as the reference for each competitor', () => {
    expect(comparePrices(1500, 1450)).toEqual({ difference: -50, relative: -50 / 1500 })
    expect(comparePrices(1400, 1450)).toEqual({ difference: 50, relative: 50 / 1400 })
    expect(comparePrices(10.001, 10.002)).toEqual({ difference: 0, relative: 0 })
  })
  it('computes markup against cost and preserves losses', () => {
    expect(matchingMarkup(1080, 1, 1450, 1)).toEqual({ difference: 370, relative: 370 / 1080 })
    expect(matchingMarkup(100, 1, 90, 1)).toEqual({ difference: -10, relative: -0.1 })
    expect(matchingMarkup(0, 1, 90, 1)).toEqual({ difference: 90, relative: null })
    expect(matchingMarkup(100, 2, 1450, 1)).toBeNull()
  })
})
