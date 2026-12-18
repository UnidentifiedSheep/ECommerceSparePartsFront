import { PurchaseEditSnapshotDocument, SaleEditVersionDocument, type PurchaseEditSnapshotQuery } from '@/graphql/generated/graphql'
import type { PurchaseModel, PurchaseContentModel } from '@/models/purchaseModel'
import type { SaleModel } from '@/models/saleModel'
import { graphqlClient } from './client'
import { operationRequest } from './operationErrors'

export async function checkSaleEdit(sale: SaleModel) {
  const { data } = await operationRequest(graphqlClient.query({
    query: SaleEditVersionDocument, variables: { id: sale.id }, fetchPolicy: 'no-cache',
  }))
  const current = data.sales.byId
  if (!current || current.state === 'DELETED') return 'deleted'
  return current.rowVersion !== sale.rowVersion ? 'updated' : undefined
}

// Purchases have no rowVersion. Compare only the values written by the editor, keyed by line ID.
export function purchaseMatches(
  purchase: Pick<PurchaseModel, 'currency' | 'purchaseDatetime' | 'comment'>,
  content: PurchaseContentModel[],
  current: NonNullable<PurchaseEditSnapshotQuery['purchases']['byId']>,
) {
  if (current.currency.id !== purchase.currency.id || current.purchaseDatetime !== purchase.purchaseDatetime
    || (current.comment ?? '') !== (purchase.comment ?? '') || current.contents.length !== content.length) return false
  const lines = new Map(content.map(line => [line.id, line]))
  return current.contents.every(line => {
    const original = lines.get(line.id)
    return original && line.product.id === original.product.id && line.count === original.count
      && line.price === original.price && (line.comment ?? '') === (original.comment ?? '')
  })
}

export async function checkPurchaseEdit(purchase: PurchaseModel, content: PurchaseContentModel[]) {
  const { data } = await operationRequest(graphqlClient.query({
    query: PurchaseEditSnapshotDocument, variables: { id: purchase.id }, fetchPolicy: 'no-cache',
  }))
  const current = data.purchases.byId
  if (!current) return 'deleted'
  return purchaseMatches(purchase, content, current) ? undefined : 'updated'
}
