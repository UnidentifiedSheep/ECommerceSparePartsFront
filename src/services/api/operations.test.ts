import { beforeEach, describe, expect, it, vi } from 'vitest'
import { print } from 'graphql'
import { graphqlClient } from '@/services/graphql/client'
import { issueOrders, ordersForSale } from './orders'
import { getSales, getSaleContent, getProductSaleHistory, createSale, editSale, deleteSale } from './sales'
import { getPurchases, getPurchaseContent, createPurchase, editPurchase } from './purchases'
import { getBalanceTransactions, createSystemBalanceTransaction, deleteBalanceTransaction } from './balances'

vi.mock('@/i18n', () => ({ t: (key: string) => key, getAcceptLanguage: () => 'ru' }))
vi.mock('@/services/graphql/client', () => ({ graphqlClient: { query: vi.fn(), mutate: vi.fn() } }))
vi.mock('./api', () => ({ clampPageSize: (size: number) => Math.min(100, Math.max(1, size)) }))
const user = { id: 'user-1', userName: 'alice', info: { name: 'Alice', surname: 'Smith', description: null } }
const org = { id: 'org-1', type: 'BUSINESS', name: 'ACME', systemName: 'acme', isHidden: false, approximateBalanceInBaseCurrency: 10, owner: user }
const currency = { id: 1, name: 'Ruble', shortName: 'RUB', code: 'RUB', currencySign: '₽' }
const sale = { id: 'sale-1', buyer: user, organization: org, currency, comment: null, saleDatetime: '2026-10-27T10:00:00Z', storage: { code: 'MAIN' }, state: 'COMPLETED', rowVersion: 7, totalSum: 100 }
const purchase = { id: 'purchase-1', supplier: user, supplierOrganization: org, currency, purchaseDatetime: sale.saleDatetime, storage: { code: 'MAIN' }, totalSum: 100 }
const product = { id: 1, sku: 'ABC', name: 'Part', producer: { id: 1, name: 'ACME' } }
beforeEach(() => { vi.mocked(graphqlClient.query).mockReset(); vi.mocked(graphqlClient.mutate).mockReset() })
const input = () => vi.mocked(graphqlClient.query).mock.calls[0]![0].variables!.input
const mutationInput = () => vi.mocked(graphqlClient.mutate).mock.calls[0]![0].variables!.input

describe('GraphQL operation contracts', () => {
  it('loads confirmed orders for the selected buyer and currency', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValueOnce({ data: { orders: { list: [] } } } as never)
    await ordersForSale(org.id, currency.id, 0, 10)
    expect(input()).toMatchObject({ organizationIds: [org.id], currencyIds: [currency.id], statuses: ['CONFIRMED'], pagination: { page: 0, size: 10 } })
  })

  it('issues a single sale with order versions, extra lines and payment', async () => {
    vi.mocked(graphqlClient.mutate).mockResolvedValueOnce({ data: { orders: { issue: sale } } } as never)
    const request = {
      organizationId: org.id, buyerUserId: user.id, saleDateTime: sale.saleDatetime, storageCode: sale.storage.code,
      orders: [{ orderId: 'order-1', rowVersion: 3, items: [{ orderItemId: 10, quantity: 1, comment: 'под заказ' }] }],
      extraLines: [{ productId: 1, count: 1, originalPrice: 100, discountedPrice: 90 }],
      payedSum: 50, forcePayment: true,
    }
    const result = await issueOrders(request)
    expect(result.id).toBe(sale.id)
    expect(mutationInput()).toEqual(request)
    expect(graphqlClient.mutate).toHaveBeenCalledTimes(1)
    expect(print(vi.mocked(graphqlClient.mutate).mock.calls[0]![0].mutation)).toContain('IssueOrdersInput!')
  })
  it('sends paginated sale filters, enum states and sort keys and maps the result', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { sales: { list: [sale] } } } as never)
    const result = await getSales({ page: 2, limit: 20, organizationIds: [org.id], productIds: [1], states: ['Completed'], sortBy: ['totalSum_desc'], rangeStartDate: '2026-10-27T13:00:00+03:00' })
    expect(input()).toMatchObject({ pagination: { page: 2, size: 20 }, organizationIds: [org.id], productIds: [1], states: ['COMPLETED'], sortBy: [{ field: 'TOTAL_SUM', isDescending: true }], rangeStartDate: '2026-10-27T10:00:00.000Z' })
    expect(result.sales[0]).toMatchObject({ buyer: { name: 'Alice' }, organization: { type: 'Business' }, storageCode: 'MAIN', state: 'Completed', rowVersion: 7 })
    expect(print(vi.mocked(graphqlClient.query).mock.calls[0]![0].query)).not.toMatch(/\btransaction\s*\{/)
  })
  it('maps sale contents and rejects missing documents rather than clearing their content silently', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValueOnce({ data: { sales: { byId: { contents: [{ id: 1, count: 2, originalPrice: 10, discountedPrice: 9, totalSum: 18, comment: null, product, details: [] }] } } } } as never).mockResolvedValueOnce({ data: { sales: { byId: null } } } as never)
    expect((await getSaleContent(sale.id, false)).contents[0]).toMatchObject({ product: { sku: 'ABC', producerName: 'ACME' }, originalPrice: 10, discountedPrice: 9 })
    expect(print(vi.mocked(graphqlClient.query).mock.calls[0]![0].query)).toContain('discountedPrice')
    expect(vi.mocked(graphqlClient.query).mock.calls[0]![0].variables).toEqual({ id: sale.id, includeOrder: false })
    expect(print(vi.mocked(graphqlClient.query).mock.calls[0]![0].query)).toContain('orderFulfillment @include(if: $includeOrder)')
    await expect(getSaleContent('missing', false)).rejects.toThrow('Sale not found')
  })
  it('keeps the order link for a reader with order access', async () => {
    const orderFulfillment = { quantity: 2, maxQuantity: 5, order: { id: 'order-1' } }
    const line = { id: 1, count: 2, product, details: [], orderFulfillment }
    vi.mocked(graphqlClient.query).mockResolvedValueOnce({ data: { sales: { byId: { contents: [line] } } } } as never)
    const result = await getSaleContent(sale.id, true)
    expect(vi.mocked(graphqlClient.query).mock.calls[0]![0].variables).toEqual({ id: sale.id, includeOrder: true })
    expect(print(vi.mocked(graphqlClient.query).mock.calls[0]![0].query)).toContain('maxQuantity')
    expect(result.contents[0]?.orderFulfillment).toEqual(orderFulfillment)
  })
  it('keeps optimistic concurrency rowVersion on sale update and delete', async () => {
    vi.mocked(graphqlClient.mutate).mockResolvedValue({ data: {} } as never)
    await editSale(sale.id, 7, { currencyId: 1, saleDateTime: sale.saleDatetime, content: [{ id: 1, productId: 1, count: 1, price: 100, priceWithDiscount: 80 }] })
    expect(mutationInput()).toMatchObject({ saleId: sale.id, rowVersion: 7, contents: [{ id: 1, price: 100, priceWithDiscount: 80 }], forcePayment: true })
    expect(mutationInput()).not.toHaveProperty('confirmationCode')
    expect(mutationInput()).not.toHaveProperty('content')
    vi.mocked(graphqlClient.mutate).mockClear()
    await deleteSale(sale.id, 7)
    expect(mutationInput()).toEqual({ saleId: sale.id, rowVersion: 7 })
  })
  it('creates sales with payment data without the removed reservation confirmation', async () => {
    vi.mocked(graphqlClient.mutate).mockResolvedValue({ data: { sales: { create: sale } } } as never)
    await createSale({ userId: user.id, organizationId: org.id, currencyId: 1, storageCode: 'MAIN', saleDateTime: sale.saleDatetime, contents: [], payedSum: 50 })
    expect(mutationInput()).toMatchObject({ payedSum: 50, forcePayment: true, saleDateTime: '2026-10-27T10:00:00.000Z' })
    expect(mutationInput()).not.toHaveProperty('confirmationCode')
  })
  it('loads purchase filters using server pagination and sorting', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { purchases: { list: [purchase] } } } as never)
    const result = await getPurchases({ page: 1, limit: 500, supplierOrganizationIds: [org.id], sortBy: ['dateTime_desc'] })
    expect(input()).toMatchObject({ pagination: { page: 1, size: 100 }, supplierOrganizationIds: [org.id], sortBy: [{ field: 'DATE_TIME', isDescending: true }] })
    expect(result.purchases[0]?.supplierOrganization.id).toBe(org.id)
  })
  it('maps purchase content and sends the supported contents field on creation and update', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { purchases: { byId: { contents: [{ id: 1, count: 1, price: 10, totalSum: 10, comment: null, product }] } } } } as never)
    expect((await getPurchaseContent(purchase.id)).content[0]).toMatchObject({ product: { sku: 'ABC', producerName: 'ACME' }, count: 1, price: 10 })
    expect(print(vi.mocked(graphqlClient.query).mock.calls[0]![0].query)).not.toContain('logistics')
    vi.mocked(graphqlClient.mutate).mockResolvedValue({ data: { purchases: { create: purchase } } } as never)
    const contents = [{ productId: 1, count: 2, price: 10 }]
    await createPurchase({ supplierUserId: user.id, supplierOrganizationId: org.id, currencyId: 1, storageCode: 'MAIN', purchaseDate: sale.saleDatetime, purchaseContent: contents })
    expect(mutationInput()).toMatchObject({ contents, forcePayment: true })
    expect(mutationInput()).not.toHaveProperty('withLogistics')
    expect(mutationInput()).not.toHaveProperty('storageFrom')
    expect(mutationInput()).not.toHaveProperty('purchaseContent')
    vi.mocked(graphqlClient.mutate).mockClear()
    await editPurchase(purchase.id, { currencyId: 1, content: contents, purchaseDateTime: sale.saleDatetime })
    expect(mutationInput()).toMatchObject({ purchaseId: purchase.id, contents })
  })
  it('queries history with crosses and maps identity and currency per entry', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { products: { byId: { saleHistory: [{ saleContentId: 3, product, organization: { id: org.id, name: org.name, systemName: org.systemName }, storage: { code: 'MAIN' }, currency, quantity: 1, originalPrice: 12, discountedPrice: 10, averageBuyPrice: 5, saleDate: sale.saleDatetime, createdBy: { id: user.id } }] } } } } as never)
    const result = await getProductSaleHistory({ productId: 42, page: 1, size: 10, showCrosses: true, preferredOrganizationId: org.id, sortBy: ['discountedPrice_asc'] })
    expect(input()).toMatchObject({ showCrosses: true, pagination: { page: 1, size: 10 } })
    expect(input().sortBy).toEqual([{ field: 'ORGANIZATION_MATCH', argument: org.id, isDescending: true }, { field: 'DISCOUNTED_PRICE', isDescending: false }])
    expect(input()).not.toHaveProperty('preferredOrganizationId')
    expect(result.history[0]).toMatchObject({ productId: product.id, product: { sku: 'ABC', producerName: 'ACME' }, organization: { name: 'ACME' }, currency: { currencySign: '₽' }, whoCreated: user.id })
  })
  it('keeps default date ordering after organization priority and preserves explicit multi-sort', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { products: { byId: { saleHistory: [] } } } } as never)
    await getProductSaleHistory({ productId: 42, page: 0, size: 20, preferredOrganizationId: org.id })
    expect(input().sortBy).toEqual([{ field: 'ORGANIZATION_MATCH', argument: org.id, isDescending: true }, { field: 'SALE_DATE', isDescending: true }])
    vi.mocked(graphqlClient.query).mockClear()
    await getProductSaleHistory({ productId: 42, page: 0, size: 20, preferredOrganizationId: org.id, sortBy: ['quantity', '-saleDate'] })
    expect(input().sortBy).toEqual([{ field: 'ORGANIZATION_MATCH', argument: org.id, isDescending: true }, { field: 'QUANTITY', isDescending: false }, { field: 'SALE_DATE', isDescending: true }])
  })
  it('does not prioritize an organization when filtering one explicitly or when no preference is set', async () => {
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { products: { byId: { saleHistory: [] } } } } as never)
    for (const filters of [{ organizationId: 'another-org', preferredOrganizationId: org.id }, {}]) {
      vi.mocked(graphqlClient.query).mockClear()
      await getProductSaleHistory({ productId: 42, page: 0, size: 20, ...filters, sortBy: ['-saleDate'] })
      expect(input().sortBy).toEqual([{ field: 'SALE_DATE', isDescending: true }])
      expect(input()).not.toHaveProperty('preferredOrganizationId')
      if ('organizationId' in filters) expect(input().organizationId).toBe('another-org')
    }
  })
  it('uses a nullable composite transaction cursor and maps completion/reversal flags', async () => {
    const tx = { id: 'tx-1', amount: 10, sender: org, receiver: org, currency, transactionDate: sale.saleDatetime, type: 'TRANSFER', sourceType: 'MANUAL', isCompleted: true, isReversed: true, reversedAt: sale.saleDatetime }
    vi.mocked(graphqlClient.query).mockResolvedValue({ data: { transactions: { list: [tx] } } } as never)
    const request = { logicalOperator: 'Or' as const, skipReversed: false, size: 100, senderId: org.id }
    const result = await getBalanceTransactions(request)
    expect(input()).toMatchObject({ logicalOperation: 'OR', skipReversed: false, cursor: { value: null, size: 100 } })
    expect(result.transactions[0]).toMatchObject({ status: 5, type: 'Transfer', sourceType: 'Manual', currencyId: 1 })
    vi.mocked(graphqlClient.query).mockClear()
    await getBalanceTransactions({ ...request, cursorId: tx.id, cursorDate: tx.transactionDate })
    expect(input().cursor.value).toEqual({ id: tx.id, transactionDate: '2026-10-27T10:00:00.000Z' })
  })
  it('always forces payment when creating and reversing transactions', async () => {
    vi.mocked(graphqlClient.mutate).mockResolvedValue({ data: {} } as never)
    await createSystemBalanceTransaction({ organizationId: org.id, direction: 'UserToSystem', amount: 10, currencyId: 1, transactionDateTime: sale.saleDatetime })
    expect(mutationInput()).toMatchObject({ organizationId: org.id, direction: 'USER_TO_SYSTEM', forcePayment: true })
    vi.mocked(graphqlClient.mutate).mockClear()
    await deleteBalanceTransaction('tx-1')
    expect(mutationInput()).toEqual({ transactionId: 'tx-1', forcePayment: true })
  })
})
