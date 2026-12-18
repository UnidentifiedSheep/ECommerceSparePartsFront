import { describe, expect, it, vi } from 'vitest'
import { checkSaleEdit, purchaseMatches } from './documentEditCheck'
import type { SaleModel } from '@/models/saleModel'

const query = vi.hoisted(() => vi.fn())
vi.mock('./client', () => ({ graphqlClient: { query } }))
vi.mock('./auth', () => ({ getGraphqlErrors: () => [] }))

describe('document edit checks', () => {
  it.each([
    [{ rowVersion: 7, state: 'COMPLETED' }, undefined],
    [{ rowVersion: 8, state: 'COMPLETED' }, 'updated'],
    [{ rowVersion: 8, state: 'DELETED' }, 'deleted'],
    [null, 'deleted'],
  ] as const)('compares the current sale with the original version: %j', async (byId, expected) => {
    query.mockResolvedValueOnce({ data: { sales: { byId } } })
    expect(await checkSaleEdit({ id: 'one', rowVersion: 7 } as SaleModel)).toBe(expected)
  })

  it('ignores purchase line order but detects even a comment-only change', () => {
    const purchase = { currency: { id: 1, code: 'RUB', currencySign: '₽', name: 'Ruble', shortName: 'RUB' }, purchaseDatetime: '2026-01-01T10:00:00Z', comment: null }
    const lines = [1, 2].map(id => ({ id, product: { id }, count: 1, price: 10, totalSum: 10, comment: '' }))
    const current = { ...purchase, contents: [...lines].reverse() }
    expect(purchaseMatches(purchase, lines, current)).toBe(true)
    expect(purchaseMatches(purchase, lines, { ...current, contents: lines.map(line => ({ ...line, comment: 'new' })) })).toBe(false)
    expect(purchaseMatches(purchase, lines, { ...current, contents: lines.slice(1) })).toBe(false)
    expect(purchaseMatches(purchase, lines, { ...current, comment: 'new' })).toBe(false)
  })
})
