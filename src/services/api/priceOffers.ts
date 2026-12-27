import type { PriceOptionModel } from '@/models/priceOfferModel.ts'
import { clampPageSize } from '@/services/api/api.ts'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import { gqlSort } from '@/services/graphql/partyMapping'
import { ProductPriceHistoryDocument, ProductPriceOffersDocument, CompetitorOffersDocument, type CompetitorOffersQuery, type PriceOfferHistoryInput, type ProductPriceHistoryQuery } from '@/graphql/generated/graphql'

export type PriceHistoryPoint = NonNullable<ProductPriceHistoryQuery['products']['byId']>['priceOfferHistory']['points'][number]
export type CompetitorOffer = NonNullable<CompetitorOffersQuery['products']['byId']>['competitorOffers'][number]

type CompetitorRequest = Pick<GetPriceOffersForProductRequest, 'productId' | 'currencyId' | 'sources' | 'page' | 'size' | 'sortBy'>

export async function getCompetitorOffers(req: CompetitorRequest, signal?: AbortSignal) {
  const { data } = await operationRequest(graphqlClient.query({
    query: CompetitorOffersDocument,
    variables: { id: req.productId, input: {
      currencyId: req.currencyId,
      sources: req.sources ?? [],
      pagination: { page: req.page, size: clampPageSize(req.size) },
      sortBy: gqlSort('PriceOffer', req.sortBy ?? ['purchasePrice']),
    } },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  if (!data.products.byId) throw new Error('Product not found')
  return data.products.byId.competitorOffers
}

export interface GetPriceOffersForProductRequest {
  productId: number
  currencyId: number
  sources?: string[]
  storageCode: string
  page: number
  size: number
  sortBy?: string[]
}

export interface GetPriceOffersForProductResponse {
  priceOptions: PriceOptionModel[]
}

export async function getPriceOffersForProduct(
  req: GetPriceOffersForProductRequest,
  signal?: AbortSignal,
): Promise<GetPriceOffersForProductResponse> {
  const { data } = await operationRequest(graphqlClient.query({
    query: ProductPriceOffersDocument,
    variables: { id: req.productId, input: {
      currencyId: req.currencyId, storageCode: req.storageCode,
      sources: req.sources ?? [],
      pagination: { page: req.page, size: clampPageSize(req.size) }, sortBy: gqlSort('ProductPriceOption', req.sortBy),
    } },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  if (!data.products.byId) throw new Error('Product not found')
  return { priceOptions: data.products.byId.offers.map(option => ({
    ...option, priceOfferId: option.offer.id, forStorage: option.forStorage.code, currencyId: option.currency.id,
    offer: { ...option.offer, productId: option.offer.product.id, currencyId: option.offer.currency.id,
      offerForStorage: option.offer.offerForStorage?.code ?? null, deliveryDate: option.offer.deliveryDate ?? null,
      guaranteedDeliveryDate: option.offer.guaranteedDeliveryDate ?? null, orderTill: option.offer.orderTill ?? null },
  })) }
}

export async function getProductPriceHistory(productId: number, input: PriceOfferHistoryInput, signal?: AbortSignal): Promise<{
  points: PriceHistoryPoint[]
  nextCursor: string | null
}> {
  const { data } = await operationRequest(graphqlClient.query({
    query: ProductPriceHistoryDocument,
    variables: { id: productId, input },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  const history = data.products.byId?.priceOfferHistory
  if (!history) throw new Error('Product not found')
  return {
    points: history.points,
    nextCursor: history.nextCursor ?? null,
  }
}
