import {
  OpenOrderItemsDocument, type OpenOrderItemsQuery, ListOrdersDocument, OrderByIdDocument, OrderHistoryPageDocument, OrderSalesDocument,
  CancelOrderDocument, ConfirmOrderDocument, IssueOrderDocument, UpsertOrderDocument,
  type GetOrdersInput, type IssueOrderInput, type UpsertOrderInput, type ChangeOrderStatusInput,
} from '@/graphql/generated/graphql'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import { t } from '@/i18n'

export async function listOrders(input: GetOrdersInput) {
  const { data } = await operationRequest(graphqlClient.query({ query: ListOrdersDocument, variables: { input }, fetchPolicy: 'no-cache' }))
  return data.orders.list
}

export async function getOrder(id: string) {
  const { data } = await operationRequest(graphqlClient.query({ query: OrderByIdDocument, variables: { id }, fetchPolicy: 'no-cache' }))
  if (!data.orders.byId) throw new Error(t('orders.missing'))
  return data.orders.byId
}

export async function getOrderHistory(id: string, page: number, size: number) {
  const { data } = await operationRequest(graphqlClient.query({
    query: OrderHistoryPageDocument, variables: { id, pagination: { page, size } }, fetchPolicy: 'no-cache',
  }))
  if (!data.orders.byId) throw new Error(t('orders.missing'))
  return data.orders.byId.history
}

export async function getOrderSales(id: string) {
  const { data } = await operationRequest(graphqlClient.query({ query: OrderSalesDocument, variables: { id }, fetchPolicy: 'no-cache' }))
  if (!data.orders.byId) throw new Error(t('orders.missing'))
  return data.orders.byId.items
}

export async function upsertOrder(input: UpsertOrderInput) {
  const { data } = await operationRequest(graphqlClient.mutate({ mutation: UpsertOrderDocument, variables: { input } }))
  if (!data) throw new Error(t('orders.failed'))
  return data.orders.upsert
}

export async function issueOrder(input: IssueOrderInput) {
  const { data } = await operationRequest(graphqlClient.mutate({ mutation: IssueOrderDocument, variables: { input } }))
  if (!data) throw new Error(t('orders.failed'))
  return data.orders.issue.id
}

export async function changeOrderStatus(input: ChangeOrderStatusInput, action: 'confirm' | 'cancel') {
  const mutation = action === 'confirm' ? ConfirmOrderDocument : CancelOrderDocument
  const { data } = await operationRequest(graphqlClient.mutate<unknown, { input: ChangeOrderStatusInput }>({ mutation, variables: { input } }))
  if (!data) throw new Error(t('orders.failed'))
}

export type OpenOrderItem = OpenOrderItemsQuery['orders']['openItems'][number]

export async function getOpenOrderItems(organizationId: string, storageCode: string, productIds: number[], signal: AbortSignal) {
  const result = new Map<number, OpenOrderItem[]>()
  const ids = [...new Set(productIds)]
  for (let start = 0; start < ids.length; start += 100) {
    signal.throwIfAborted()
    const { data } = await operationRequest(graphqlClient.query({
      query: OpenOrderItemsDocument,
      variables: { input: { organizationId, storageCode, productIds: ids.slice(start, start + 100) } },
      fetchPolicy: 'no-cache',
      context: { fetchOptions: { signal }, queryDeduplication: false },
    }))
    for (const item of data.orders.openItems) {
      const group = result.get(item.product.id) ?? []
      group.push(item)
      result.set(item.product.id, group)
    }
  }
  return result
}
