import type { OrderDetailsFragment, OrderSummaryFragment, OrderSalesQuery } from '@/graphql/generated/graphql'

import { issueLine } from './orderSale'

export type Order = OrderDetailsFragment
export type OrderRow = OrderSummaryFragment
export type OrderLine = Order['items'][number]

export function progress(row: OrderRow) {
  return row.items.reduce((sum, item) => {
    sum.issued += item.issuedQuantity
    sum.count += item.count
    return sum
  }, { issued: 0, count: 0 })
}

export function validOrderLine(line: { count: number; issuedQuantity: number; unitPrice?: number | null; discountedPrice?: number | null }, confirmed: boolean) {
  const { count, issuedQuantity, unitPrice, discountedPrice } = line
  return Number.isInteger(count) && count > 0 && count >= issuedQuantity
    && (unitPrice == null ? !confirmed : Number.isFinite(unitPrice) && unitPrice > 0)
    && (discountedPrice == null || (unitPrice != null && discountedPrice > 0 && discountedPrice <= unitPrice))
}

export function issueSelection(items: OrderLine[], amounts: Record<number, number>, comments: Record<number, string> = {}) {
  const lines = []
  let cents = 0
  for (const item of items) {
    const quantity = amounts[item.id]
    if (quantity === 0 || !item.remainingQuantity) continue
    if (quantity == null || !Number.isInteger(quantity) || quantity < 0 || quantity > item.remainingQuantity || item.effectivePrice == null) return
    lines.push(issueLine(item.id, quantity, comments[item.id]))
    cents += Math.round(item.effectivePrice * quantity * 100)
  }
  if (lines.length) return { lines, total: cents / 100 }
}

export function groupOrderSales(items: NonNullable<OrderSalesQuery['orders']['byId']>['items']) {
  const groups = new Map<string, { id: string; saleDatetime: string; lines: { id: number; sku: string; quantity: number; sum: number }[] }>()
  for (const item of items) {
    for (const { quantity, saleContent } of item.fulfillments) {
      const { sale, id, totalSum } = saleContent
      const group = groups.get(sale.id) ?? { ...sale, lines: [] }
      group.lines.push({ id, sku: item.product.sku, quantity, sum: totalSum })
      groups.set(sale.id, group)
    }
  }
  return [...groups.values()].sort((a, b) => Date.parse(b.saleDatetime) - Date.parse(a.saleDatetime))
}

export function orderLineTotal(count: number, unitPrice?: number | null, discountedPrice?: number | null) {
  const price = discountedPrice ?? unitPrice
  return price == null ? undefined : Math.round(price * 100) * count / 100
}

export function availableIssue(items: OrderLine[], stock: Map<number, number>) {
  const available = new Map(stock)
  const amounts: Record<number, number> = {}
  for (const item of items) {
    const left = Math.max(0, available.get(item.product.id) ?? 0)
    const quantity = Math.min(item.remainingQuantity, left)
    amounts[item.id] = quantity
    available.set(item.product.id, left - quantity)
  }
  return amounts
}

export function orderTotal(row: Pick<OrderRow, 'items'>) {
  if (!row.items.length || row.items.some(item => item.totalPrice == null)) return null
  return row.items.reduce((sum, item) => sum + Math.round(item.totalPrice! * 100), 0) / 100
}

export function orderAmounts(row: Pick<Order, 'items'>) {
  const total = orderTotal(row)
  if (total == null) return
  const issued = row.items.reduce((sum, item) => sum + Math.round((item.effectivePrice ?? 0) * 100) * item.issuedQuantity, 0) / 100
  return { total, issued, remaining: Math.round((total - issued) * 100) / 100 }
}
