import type { IssueExtraLineInput, IssueOrderInput, IssueOrderItemInput } from '@/graphql/generated/graphql'
import type { OpenOrderItem, OrderForSale } from '@/services/api/orders'
import type { NewSaleContentRequest } from '@/services/api/sales'

export type PickedOrderLine = OpenOrderItem & { product: OrderForSale['items'][number]['product'] }

export function issueLine(orderItemId: number, quantity: number, comment?: string | null): IssueOrderItemInput {
  return { orderItemId, quantity, comment: comment?.trim() || null }
}

export function splitSaleLines(lines: (NewSaleContentRequest & { source?: OpenOrderItem })[]) {
  const groups = new Map<string, IssueOrderInput>()
  const extraLines: IssueExtraLineInput[] = []
  const ids = new Set<number>()
  for (const { source, productId, count, price, priceWithDiscount, comment } of lines) {
    if (!source) {
      extraLines.push({ productId, count, originalPrice: price, discountedPrice: priceWithDiscount, comment })
      continue
    }
    const { id, rowVersion } = source.order
    const group = groups.get(id) ?? { orderId: id, rowVersion, items: [] }
    if (group.rowVersion !== rowVersion || ids.has(source.id) || source.product.id !== productId ||
        count > source.remainingQuantity || !Number.isSafeInteger(count) || count < 1) return
    ids.add(source.id)
    group.items.push(issueLine(source.id, count, comment))
    groups.set(id, group)
  }
  return { orders: [...groups.values()], extraLines }
}

export function remainingStock(stock: Map<number, number>, used: { productId: number; count: number }[]) {
  const left = new Map(stock)
  for (const { productId, count } of used) {
    left.set(productId, Math.max(0, (left.get(productId) ?? 0) - (count || 0)))
  }
  return left
}

export interface OrderSaleDraft {
  buyer: { organization: { id: string; name: string }; member: { user: { id: string } } }
  buyerName: string
  storageCode: string
  currencyId: number
  saleDateTime: string
  comment: string
  choices: { line: PickedOrderLine; count: number; comment?: string }[]
}
