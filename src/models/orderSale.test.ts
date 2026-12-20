import { describe, expect, it } from 'vitest'
import { remainingStock, splitSaleLines } from './orderSale'

const extra = { productId: 7, count: 2, price: 105, priceWithDiscount: 99.95, comment: 'extra' }
function issued(id: number, orderId: string, rowVersion = 2) {
  return {
    ...extra, comment: null,
    source: {
      id, remainingQuantity: 3, product: { id: 7 }, unitPrice: 105, effectivePrice: 99.95,
      order: { id: orderId, rowVersion, createdAt: '', currency: { id: 1, code: 'RUB' } },
    },
  }
}

describe('mixed sale', () => {
  it('groups quantities by order and leaves ordinary lines of the same product independent', () => {
    expect(splitSaleLines([{ ...issued(1, 'a'), comment: 'first' }, extra, issued(2, 'b', 8), { ...issued(3, 'a'), comment: 'third' }])).toEqual({
      orders: [
        { orderId: 'a', rowVersion: 2, items: [{ orderItemId: 1, quantity: 2, comment: 'first' }, { orderItemId: 3, quantity: 2, comment: 'third' }] },
        { orderId: 'b', rowVersion: 8, items: [{ orderItemId: 2, quantity: 2, comment: null }] },
      ],
      extraLines: [{ productId: 7, count: 2, originalPrice: 105, discountedPrice: 99.95, comment: 'extra' }],
    })
  })

  it('rejects duplicate items, conflicting versions and quantities above the remaining amount', () => {
    expect(splitSaleLines([issued(1, 'a'), issued(1, 'a')])).toBeUndefined()
    expect(splitSaleLines([issued(1, 'a'), issued(2, 'a', 3)])).toBeUndefined()
    expect(splitSaleLines([{ ...issued(1, 'a'), count: 4 }])).toBeUndefined()
  })

  it('reserves stock across lines without changing the original balances', () => {
    const stock = new Map([[7, 5]])
    expect(remainingStock(stock, [extra, extra]).get(7)).toBe(1)
    expect(remainingStock(stock, [extra, extra, extra]).get(7)).toBe(0)
    expect(stock.get(7)).toBe(5)
  })
})
