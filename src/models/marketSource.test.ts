import { describe, expect, it } from 'vitest'
import { importSource, sourceColor, withRoles, type MarketSource } from './marketSource'
import { parsePurchaseImport } from './purchaseJsonImport'
import { parseProductImport } from './productGroupImport'

describe('market source directory', () => {
  const sources: MarketSource[] = [
    { key: 'Regional', name: 'Regional', roles: [{ role: 'COMPETITOR', name: 'Competitor' }, { role: 'SUPPLIER', name: 'Supplier' }] },
    { key: 'NewMarket', name: 'New', roles: [{ role: 'COMPETITOR', name: 'Competitor' }] },
    { key: 'Local', name: 'Local', roles: [{ role: 'OWN', name: 'Our stock' }] },
  ]
  it('matches any requested role once and includes new sources', () => {
    expect(withRoles(sources, ['SUPPLIER', 'COMPETITOR']).map(s => s.key)).toEqual(['Regional', 'NewMarket'])
    expect(withRoles(sources, ['OWN']).map(s => s.key)).toEqual(['Local'])
    expect(withRoles(sources, [])).toEqual(sources)
    expect(sourceColor('NewMarket')).toMatch(/^hsl/)
  })
  it('accepts legacy spellings but never guesses an ambiguous or missing key', () => {
    expect(importSource('FAVORITE_PARTS', ['FavoritParts'])).toBe('FavoritParts')
    expect(importSource('foo', ['FOO', 'Foo'])).toBeUndefined()
    expect(importSource('Foo', ['FOO', 'Foo'])).toBe('Foo')
    expect(importSource('missing', ['Tmtr', 'Armtek'])).toBeUndefined()
  })
  it('accepts source keys in new imports alongside the legacy supplier format', () => {
    const products = [{ sku: 'ABC', producer: 'MAN', name: 'Filter' }]
    expect(parseProductImport(JSON.stringify({ source: 'NewMarket', products }), ['NewMarket'])[0]?.supplier).toBe('NewMarket')
    const purchase = { type: 'purchase', source: 'Regional', products: [{ ...products[0], price: 99, count: 1 }] }
    expect(parsePurchaseImport(JSON.stringify(purchase), ['Regional']).group.supplier).toBe('Regional')
  })
  it('limits purchases to suppliers while accepting competitors in reference groups', () => {
    const products = [{ sku: 'ABC', producer: 'MAN', name: 'Filter' }]
    const purchase = (supplier: string) => JSON.stringify({ type: 'purchase', supplier, products: [{ ...products[0], price: 99, count: 1 }] })
    const suppliers = withRoles(sources, ['SUPPLIER']).map(s => s.key)
    expect(parsePurchaseImport(purchase('Regional'), suppliers).group.supplier).toBe('Regional')
    expect(() => parsePurchaseImport(purchase('NewMarket'), suppliers)).toThrow()
    expect(parseProductImport(JSON.stringify({ supplier: 'NewMarket', products }), ['NewMarket'])[0]?.supplier).toBe('NewMarket')
  })
})
