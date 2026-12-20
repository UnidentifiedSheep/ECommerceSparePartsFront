import { describe, expect, it } from 'vitest'
import { orderAmounts, availableIssue, orderLineTotal, groupOrderSales, issueSelection, validOrderLine, type OrderLine } from './order'

const line: OrderLine = {
  id: 21, count: 6, issuedQuantity: 2, remainingQuantity: 4, unitPrice: 125, effectivePrice: 99.95,
  discountedPrice: 99.95, totalPrice: 599.7, product: { id: 4, sku: 'A', name: 'Part', producer: { id: 1, name: 'P' } },
}

describe('order fulfillment', () => {
  it('charges only selected quantities at the effective price, using order line IDs', () => {
    const selection = issueSelection([line, { ...line, id: 22 }], { 21: 3, 22: 0 })
    expect(selection).toEqual({ lines: [{ orderItemId: 21, quantity: 3, comment: null }], total: 299.85 })
  })

  it('keeps comments by order item and skips unselected rows', () => {
    const selection = issueSelection([line, { ...line, id: 22 }], { 21: 0, 22: 1 }, { 21: 'skip', 22: '  под заказ  ' })
    expect(selection?.lines).toEqual([{ orderItemId: 22, quantity: 1, comment: 'под заказ' }])
  })

  it.each([-1, 0, 0.1, 5, NaN])('rejects invalid or empty issues (%s)', quantity => {
    expect(issueSelection([line], { 21: quantity })).toBeUndefined()
  })

  it('allows missing prices only before confirmation and protects previously issued quantities', () => {
    const unpriced = { ...line, unitPrice: null, discountedPrice: null }
    expect(validOrderLine(unpriced, false)).toBe(true)
    expect(validOrderLine(unpriced, true)).toBe(false)
    expect(validOrderLine({ ...line, count: 1 }, true)).toBe(false)
    expect(validOrderLine({ ...line, discountedPrice: 126 }, true)).toBe(false)
  })

  it('groups multiple lines by sale and preserves separate issues of the same item', () => {
    const fulfillment = (id: number, saleId: string) => ({
      quantity: 1, saleContent: { id, totalSum: 10, sale: { id: saleId, saleDatetime: '2026-01-01' } },
    })
    const sales = groupOrderSales([
      { product: { sku: 'A' }, fulfillments: [fulfillment(1, 'a'), fulfillment(2, 'b')] },
      { product: { sku: 'B' }, fulfillments: [fulfillment(3, 'a')] },
    ])
    expect(sales.map(sale => sale.lines.map(item => item.id))).toEqual([[1, 3], [2]])
  })
})

it('allocates warehouse stock once across duplicate products', () => {
  expect(availableIssue([line, { ...line, id: 22 }], new Map([[4, 5]]))).toEqual({ 21: 4, 22: 1 })
  expect(availableIssue([line], new Map())).toEqual({ 21: 0 })
})

it('uses the entered discounted unit price and falls back to the regular price when cleared', () => {
  expect(orderLineTotal(3, 2244, 2233.33)).toBe(6699.99)
  expect(orderLineTotal(3, 2244, null)).toBe(6732)
  expect(orderLineTotal(3, null, null)).toBeUndefined()
})

it('splits the order total using issued units at the discounted price', () => {
  expect(orderAmounts({ items: [line] })).toEqual({ issued: 199.9, remaining: 399.8, total: 599.7 })
  expect(orderAmounts({ items: [line, { ...line, totalPrice: null }] })).toBeUndefined()
})
