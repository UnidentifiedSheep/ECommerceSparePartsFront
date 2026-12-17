import type {
  ProductContentModel,
  ProductModel,
} from '@/models/productModel.ts'
import type { CurrencyModel } from '@/models/currencyModel.ts'
import type { StorageContentModel } from '@/models/storageContentModel.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import type { ProducerSearchModel } from '@/models/producerSearchModel.ts'
import type { CatalogueCandidateSearchModel } from '@/services/api/search.ts'
import type { CatalogueCandidateReviewModel, SupplierProductModel } from '@/models/catalogueCandidateModel.ts'
import type { ProducerModel, Supplier } from '@/models/producerModel.ts'
import { graphqlClient } from './client.ts'
import { operationRequest } from './operationErrors'
import { gqlSort, type SortExpression } from './sorting'
import {
  CandidateToCatalogueDocument,
  CatalogueCandidateByIdDocument,
  CatalogueCandidateByProductIdDocument,
  CatalogueCandidatesForReviewDocument,
  CatalogueSearchDocument,
  CatalogueCharacteristicFacetsDocument,
  CatalogueCharacteristicValuesDocument,
  MapCandidateCrossesDocument,
  ProducerSearchDocument,
  ProductGroupsSearchDocument,
  ProductGroupsByIdsDocument,
  CharacteristicsSearchDocument,
  CharacteristicsByIdsDocument,
  CharacteristicUpsertDocument,
  CharacteristicDeleteDocument,
  ProductGroupUpsertDocument,
  ProductPatchDocument,
  ProductDeleteDocument,
  ProductCreateDocument,
  ProductEanCreateDocument,
  ProductEanDeleteDocument,
  ProducersByIdsDocument,
  ProductAvailableStockDocument,
  ProductsAvailableStockDocument,
  ProductByIdDocument,
  ProductAlsoBoughtDocument,
  ProductContentsDocument,
  ProductParentsDocument,
  ProductDonorsDocument,
  ProductCrossesDocument,
  ProductPairDocument,
  StorageContentsSearchDocument,
  type CandidateToCatalogueMutation,
  type CatalogueCandidateByIdQuery,
  type CatalogueCandidateByProductIdQuery,
  type CatalogueCandidateCrossFieldsFragment,
  type CatalogueCandidateDetailsFieldsFragment,
  type CatalogueCandidateReviewFieldsFragment,
  type CatalogueCandidatesForReviewQuery,
  type CatalogueSearchQuery,
  type CatalogueCharacteristicFacetsQuery,
  type CatalogueCharacteristicValuesQuery,
  type CatalogueProductFilterInput,
  type CandidateMappingStatus,
  type MapCandidateCrossesMutation,
  type ProductLinkageType as GraphqlProductLinkageType,
  type ProducerSearchQuery,
  type ProductGroupsSearchQuery,
  type ProductGroupsByIdsQuery,
  type CharacteristicsSearchQuery,
  type CharacteristicsByIdsQuery,
  type CharacteristicUpsertMutation,
  type CharacteristicDeleteMutation,
  type ProductSearchCriteriaInput,
  type ProductGroupUpsertMutation,
  type ProductPatchMutation,
  type ProductCreateMutation,
  type ProductEanCreateMutation,
  type ProductEanDeleteMutation,
  type CreateProductInput,
  type PatchProductInput,
  type ProducersByIdsQuery,
  type ProductAvailableStockQuery,
  type ProductsAvailableStockQuery,
  type ProductByIdQuery,
  type ProductContentsQuery,
  type ProductCrossesQuery,
  type ProductPairQuery,
  type StorageContentsSearchQuery,
  type ProductDetailsFieldsFragment,
  type ProductListFieldsFragment,
  type ProductFieldsFragment,
  type SupplierProductFieldsFragment,
  type SearchMatchType as GraphqlSearchMatchType,
} from '@/graphql/generated/graphql.ts'

type GqlProduct = ProductDetailsFieldsFragment | ProductFieldsFragment | ProductListFieldsFragment
type ProductByIdResponse = ProductByIdQuery
type ProductPairResponse = ProductPairQuery
type ProductContentsResponse = ProductContentsQuery
type ProductCrossesResponse = ProductCrossesQuery
type StorageContentsSearchResponse = StorageContentsSearchQuery
type CatalogueSearchResponse = CatalogueSearchQuery
type ProducerSearchResponse = ProducerSearchQuery
type ProductAvailableStockResponse = ProductAvailableStockQuery
type ProductsAvailableStockResponse = ProductsAvailableStockQuery
type CatalogueCandidatesForReviewResponse = CatalogueCandidatesForReviewQuery
type CatalogueCandidateByIdResponse = CatalogueCandidateByIdQuery
type CatalogueCandidateByProductIdResponse = CatalogueCandidateByProductIdQuery
type CandidateToCatalogueResponse = CandidateToCatalogueMutation
type MapCandidateCrossesResponse = MapCandidateCrossesMutation
type ProducersByIdsResponse = ProducersByIdsQuery

function mapProduct(product: GqlProduct): ProductModel {
  const mapped: ProductModel = {
    id: product.id,
    sku: product.sku,
    name: product.name,
    description: 'description' in product ? product.description : null,
    producerId: product.producer.id,
    producerName: product.producer.name,
    group: 'group' in product ? product.group : undefined,
    indicator: product.indicator,
    images: 'images' in product ? product.images : [],
    stock: product.stock ?? 0,
  }
  if ('pair' in product) mapped.pair = product.pair ? mapProduct(product.pair) : null
  if ('rowVersion' in product) mapped.rowVersion = product.rowVersion
  if ('contents' in product) {
    mapped.contents = product.contents.map((item) => ({ quantity: item.quantity, product: mapProduct(item.product) }))
  }
  if ('crosses' in product && product.crosses) mapped.crosses = product.crosses.map(mapProduct)
  if ('size' in product) mapped.size = product.size ? { productId: product.id, ...product.size } : null
  if ('weight' in product) mapped.weight = product.weight ? { productId: product.id, ...product.weight } : null
  if ('characteristics' in product) {
    mapped.characteristics = product.characteristics.map((item) => ({
      productId: product.id,
      characteristicId: item.characteristic.id,
      name: item.characteristic.name,
      value: item.value,
    }))
  }
  if ('eans' in product) mapped.eans = product.eans ?? []
  return mapped
}

function mapSupplier(supplier: SupplierProductFieldsFragment['supplier']): Supplier {
  if (supplier === 'FAVORIT_PARTS') return 'FavoritParts'
  if (supplier === 'TMTR') return 'Tmtr'
  return 'Armtek'
}

function mapSupplierProduct(product: SupplierProductFieldsFragment): SupplierProductModel {
  return {
    id: product.id,
    candidateId: product.candidateId,
    sku: product.sku,
    producer: product.producer,
    supplier: mapSupplier(product.supplier),
    names: product.names.map((name) => ({ ...name })),
  }
}

function mapCatalogueCandidate(
  candidate:
    | CatalogueCandidateReviewFieldsFragment
    | CatalogueCandidateDetailsFieldsFragment
    | CatalogueCandidateCrossFieldsFragment,
): CatalogueCandidateReviewModel {
  const mapped: CatalogueCandidateReviewModel = {
    id: candidate.id,
    sku: candidate.sku,
    producer: {
      id: candidate.producer.id,
      name: candidate.producer.name,
      description: candidate.producer.description,
    },
    product: candidate.product ? mapProduct(candidate.product) : null,
    supplierProducts: candidate.supplierProducts.map(mapSupplierProduct),
  }
  if ('crosses' in candidate) {
    mapped.crosses = {
      mapped: candidate.crosses.mapped.map(mapCatalogueCandidate),
      notMapped: candidate.crosses.notMapped.map(mapSupplierProduct),
    }
  }
  return mapped
}

function mapHighlights(items?: Array<{ field: string, fragments: string[] }> | null) {
  const highlights = items?.reduce<Record<string, string[]>>((result, highlight) => {
    result[highlight.field] = highlight.fragments
    return result
  }, {})
  return highlights && Object.keys(highlights).length > 0 ? highlights : null
}

function mapSearchProduct(item: CatalogueSearchResponse['catalogue']['search']['products']['items'][number]): ProductSearchModel {
  const product = item.item

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    producerId: product.producer.id,
    producerName: product.producer.name,
    indicator: product.indicator,
    stock: product.stock,
    dimensions: product.size ? { ...product.size } : null,
    weight: product.weight ? {
      value: product.weight.weight,
      unit: product.weight.unit,
      weightKg: product.weight.unit === 'GRAM'
        ? product.weight.weight / 1000
        : product.weight.unit === 'TONNE'
          ? product.weight.weight * 1000
          : product.weight.weight,
    } : null,
    highlights: mapHighlights(item.highlights?.items),
  }
}

function mapSearchCandidate(
  item: CatalogueSearchResponse['catalogue']['search']['catalogues']['items'][number],
): CatalogueCandidateSearchModel {
  return {
    id: item.item.id,
    sku: item.item.sku,
    producerId: item.item.producer.id,
    producerName: item.item.producer.name,
    names: [...new Set(item.item.supplierProducts.flatMap((product) => product.names.map((name) => name.name)))],
    highlights: mapHighlights(item.highlights?.items),
  }
}

type ProductStorageContent = StorageContentsSearchResponse['storageContents']['search'][number]

function mapCurrency(currency: ProductStorageContent['currency']): CurrencyModel {
  return {
    id: currency.id,
    code: currency.code,
    name: currency.name,
    shortName: currency.shortName,
    currencySign: currency.sign,
  }
}

function mapStorageContent(
  content: ProductStorageContent,
): StorageContentModel {
  return {
    id: content.id,
    storageCode: content.storage.code,
    productId: content.product.id,
    count: content.count,
    buyPrice: content.buyPrice,
    purchaseDatetime: content.purchaseDatetime,
    rowVersion: content.rowVersion,
    currency: mapCurrency(content.currency),
  }
}

export async function getProductByIdGraphql(
  productId: number,
  includeCatalogueCandidate = false,
  crossesPageSize?: number,
  includeEans = false,
  crossesSortBy: string[] = [],
): Promise<{
  product: ProductModel | null
  catalogueCandidate: CatalogueCandidateReviewModel | null
}> {
  const response = await graphqlClient.query<ProductByIdResponse>({
    query: ProductByIdDocument,
    variables: {
      id: productId,
      crossesInput: { pagination: { page: 0, size: crossesPageSize ?? 1 }, sortBy: gqlSort('Product', crossesSortBy) },
      includeCrosses: crossesPageSize !== undefined,
      includeCatalogueCandidate,
      includeEans,
    },
    fetchPolicy: 'network-only',
  })
  return {
    product: response.data.products.byId ? mapProduct(response.data.products.byId) : null,
    catalogueCandidate: response.data.catalogueCandidates?.byProductId
      ? mapCatalogueCandidate(response.data.catalogueCandidates.byProductId)
      : null,
  }
}

export async function deleteProductGraphql(productId: number, rowVersion: number): Promise<void> {
  const { data } = await operationRequest(graphqlClient.mutate({
    mutation: ProductDeleteDocument,
    variables: { input: { productId, rowVersion } },
  }))
  if (data?.products.delete !== true) throw new Error('Product deletion was not confirmed')
  graphqlClient.cache.evict({ id: graphqlClient.cache.identify({ __typename: 'Product', id: productId }) })
  graphqlClient.cache.gc()
}

export async function getCatalogueCandidatesForReviewGraphql(options: {
  productId?: number
  sku?: string
  candidateMappingStatus: CandidateMappingStatus
  page: number
  size: number
}): Promise<{ candidates: CatalogueCandidateReviewModel[], total: number }> {
  if (options.productId !== undefined) {
    const response = await graphqlClient.query<CatalogueCandidateByProductIdResponse>({
      query: CatalogueCandidateByProductIdDocument,
      variables: { productId: options.productId },
      fetchPolicy: 'network-only',
    })
    const candidate = response.data.catalogueCandidates.byProductId
    const matchesStatus = candidate && (
      options.candidateMappingStatus === 'ALL'
      || (options.candidateMappingStatus === 'MAPPED') === Boolean(candidate.product)
    )
    return {
      candidates: matchesStatus ? [mapCatalogueCandidate(candidate)] : [],
      total: matchesStatus ? 1 : 0,
    }
  }

  const response = await graphqlClient.query<CatalogueCandidatesForReviewResponse>({
    query: CatalogueCandidatesForReviewDocument,
    variables: {
      input: {
        query: options.sku?.trim() || null,
        targets: ['CATALOGUE_CANDIDATES'],
        skuModes: ['EXACT'],
        nameModes: [],
        producerIds: [],
        pagination: { page: options.page, size: options.size },
        productSortBy: [],
        catalogueCandidateSortBy: [],
        candidateMappingStatus: options.candidateMappingStatus,
        includeHighlights: false,
      },
    },
    fetchPolicy: 'network-only',
  })
  const section = response.data.catalogue.search.catalogues
  return {
    candidates: section.items.map((item) => mapCatalogueCandidate(item.item)),
    total: section.total,
  }
}

export async function getCatalogueCandidateByIdGraphql(id: string): Promise<CatalogueCandidateReviewModel | null> {
  const response = await graphqlClient.query<CatalogueCandidateByIdResponse>({
    query: CatalogueCandidateByIdDocument,
    variables: { id },
    fetchPolicy: 'network-only',
  })
  const candidate = response.data.catalogueCandidates.byId
  return candidate ? mapCatalogueCandidate(candidate) : null
}

export async function candidateToCatalogueGraphql(id: string, selectedName?: string): Promise<boolean> {
  const response = await graphqlClient.mutate<CandidateToCatalogueResponse>({
    mutation: CandidateToCatalogueDocument,
    variables: { input: { id, selectedName: selectedName?.trim() || null } },
  })
  return Boolean(response.data?.catalogueCandidates.candidateToCatalogue.id)
}

export async function mapCandidateCrossesGraphql(
  candidateId: string,
  crossCandidateIds: string[],
  linkageType: GraphqlProductLinkageType,
): Promise<CatalogueCandidateReviewModel[]> {
  const response = await graphqlClient.mutate<MapCandidateCrossesResponse>({
    mutation: MapCandidateCrossesDocument,
    variables: { input: { candidateId, crossCandidateIds, linkageType } },
  })
  return (response.data?.catalogueCandidates.mapCrosses ?? []).map(mapCatalogueCandidate)
}

export async function searchProductsGraphql(options: {
  storageCode?: string
  query?: string
  producerId?: number
  productGroupIds?: number[]
  page: number
  size: number
  skuModes?: GraphqlSearchMatchType[]
  nameModes?: GraphqlSearchMatchType[]
  sortBy?: string[]
  productCriteria?: ProductSearchCriteriaInput | null
}): Promise<{ products: ProductSearchModel[]; total: number }> {
  const response = await searchCatalogueGraphql({
    storageCode: options.storageCode,
    query: options.query,
    producerIds: options.producerId === undefined ? [] : [options.producerId],
    productGroupIds: options.productGroupIds,
    productCriteria: options.productCriteria,
    page: options.page,
    size: options.size,
    skuModes: options.skuModes,
    nameModes: options.nameModes,
    productSortBy: options.sortBy,
    targets: ['PRODUCTS'],
    includeHighlights: true,
  })

  return {
    products: response.products.items,
    total: response.products.total,
  }
}

export async function searchCatalogueGraphql(options: {
  storageCode?: string
  query?: string
  producerIds?: number[]
  productGroupIds?: number[]
  page: number
  size: number
  skuModes?: GraphqlSearchMatchType[]
  nameModes?: GraphqlSearchMatchType[]
  productSortBy?: string[]
  catalogueCandidateSortBy?: string[]
  candidateMappingStatus?: CandidateMappingStatus
  targets?: Array<'PRODUCTS' | 'CATALOGUE_CANDIDATES'>
  includeHighlights?: boolean
  productCriteria?: ProductSearchCriteriaInput | null
}): Promise<{
  products: { items: ProductSearchModel[], total: number }
  catalogueCandidates: { items: CatalogueCandidateSearchModel[], total: number }
}> {
  const response = await graphqlClient.query<CatalogueSearchResponse>({
    query: CatalogueSearchDocument,
    variables: {
      input: {
        query: options.query?.trim() || null,
        targets: options.targets ?? ['PRODUCTS'],
        skuModes: options.skuModes ?? ['EXACT', 'STARTS_WITH', 'CONTAINS'],
        nameModes: options.nameModes ?? ['EXACT', 'STARTS_WITH', 'FUZZY'],
        producerIds: options.producerIds ?? [],
        productGroupIds: options.productGroupIds ?? [],
        pagination: { page: options.page, size: options.size },
        productSortBy: gqlSort('SearchProduct', options.productSortBy ?? [], options.storageCode),
        catalogueCandidateSortBy: gqlSort('SearchCatalogueCandidate', options.catalogueCandidateSortBy ?? []),
        candidateMappingStatus: options.candidateMappingStatus ?? 'UNMAPPED',
        includeHighlights: options.includeHighlights ?? false,
        productCriteria: options.productCriteria ?? null,
      },
    },
    fetchPolicy: 'network-only',
  })

  return {
    products: {
      items: response.data.catalogue.search.products.items.map(mapSearchProduct),
      total: response.data.catalogue.search.products.total,
    },
    catalogueCandidates: {
      items: response.data.catalogue.search.catalogues.items.map(mapSearchCandidate),
      total: response.data.catalogue.search.catalogues.total,
    },
  }
}

export type CatalogueCharacteristicFacet = CatalogueCharacteristicFacetsQuery['catalogue']['characteristics'][number]
export type CatalogueCharacteristicValue = CatalogueCharacteristicValuesQuery['catalogue']['characteristicValues']['values'][number]

export async function getCatalogueCharacteristicFacets(filter: CatalogueProductFilterInput, signal: AbortSignal) {
  const { data } = await graphqlClient.query({
    query: CatalogueCharacteristicFacetsDocument,
    variables: { filter },
    fetchPolicy: 'network-only',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  })
  return data.catalogue.characteristics
}

export async function getCatalogueCharacteristicValues(characteristicId: number, filter: CatalogueProductFilterInput, signal: AbortSignal) {
  const { data } = await graphqlClient.query({
    query: CatalogueCharacteristicValuesDocument,
    variables: { characteristicId, filter },
    fetchPolicy: 'network-only',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  })
  return data.catalogue.characteristicValues
}

export async function searchProducersGraphql(options: {
  query?: string
  page: number
  size: number
}): Promise<ProducerSearchModel[]> {
  const response = await graphqlClient.query<ProducerSearchResponse>({
    query: ProducerSearchDocument,
    variables: {
      input: {
        query: options.query?.trim() || null,
        pagination: { page: options.page, size: options.size },
      },
    },
    fetchPolicy: 'network-only',
  })
  return response.data.producers.search
}

export async function searchProductGroupsGraphql(options: {
  searchTerm?: string
  page: number
  size: number
}): Promise<ProductGroupsSearchQuery['productGroups']['search']> {
  const response = await graphqlClient.query<ProductGroupsSearchQuery>({
    query: ProductGroupsSearchDocument,
    variables: {
      input: {
        searchTerm: options.searchTerm?.trim() || null,
        pagination: { page: options.page, size: options.size },
        sortBy: [],
      },
    },
    fetchPolicy: 'network-only',
  })
  return response.data.productGroups.search
}

export type ProductGroup = ProductGroupsSearchQuery['productGroups']['search'][number]

export type Characteristic = CharacteristicsSearchQuery['characteristics']['search'][number]

export async function searchCharacteristicsGraphql(options: { searchTerm?: string; page: number; size: number }): Promise<Characteristic[]> {
  const response = await graphqlClient.query<CharacteristicsSearchQuery>({
    query: CharacteristicsSearchDocument,
    variables: { input: { searchTerm: options.searchTerm ?? null, pagination: { page: options.page, size: options.size } } },
    fetchPolicy: 'network-only',
  })
  return response.data.characteristics.search
}

export async function getCharacteristicsByIdsGraphql(ids: number[]): Promise<Characteristic[]> {
  if (ids.length === 0) return []
  const response = await graphqlClient.query<CharacteristicsByIdsQuery>({
    query: CharacteristicsByIdsDocument,
    variables: { ids: [...new Set(ids)] },
    fetchPolicy: 'network-only',
  })
  return response.data.characteristics.byIds
}

export async function upsertCharacteristicGraphql(input: { id?: number; name: string }): Promise<Characteristic> {
  const response = await graphqlClient.mutate<CharacteristicUpsertMutation>({
    mutation: CharacteristicUpsertDocument,
    variables: { input: { id: input.id ?? null, name: input.name } },
  })
  if (!response.data) throw new Error('Characteristic mutation returned no data')
  return response.data.characteristics.upsert
}

export async function deleteCharacteristicGraphql(id: number): Promise<void> {
  const response = await graphqlClient.mutate<CharacteristicDeleteMutation>({
    mutation: CharacteristicDeleteDocument,
    variables: { id },
  })
  if (response.data?.characteristics.delete !== true) throw new Error('Characteristic deletion failed')
}

export async function getProductGroupsByIdsGraphql(ids: number[]): Promise<ProductGroup[]> {
  if (ids.length === 0) return []
  const response = await graphqlClient.query<ProductGroupsByIdsQuery>({
    query: ProductGroupsByIdsDocument,
    variables: { ids: [...new Set(ids)] },
    fetchPolicy: 'network-only',
  })
  return response.data.productGroups.byIds
}

export async function upsertProductGroupGraphql(input: { id?: number; name: string }): Promise<ProductGroup> {
  const response = await graphqlClient.mutate<ProductGroupUpsertMutation>({
    mutation: ProductGroupUpsertDocument,
    variables: { input: { id: input.id ?? null, name: input.name } },
  })
  if (!response.data) throw new Error('Product group mutation returned no data')
  return response.data.productGroups.upsert
}

export async function patchProductGraphql(productId: number, input: PatchProductInput): Promise<void> {
  await graphqlClient.mutate<ProductPatchMutation>({
    mutation: ProductPatchDocument,
    variables: { productId, input },
  })
}

export async function createProductsGraphql(products: CreateProductInput[]): Promise<ProductCreateMutation['products']['create']> {
  const response = await graphqlClient.mutate<ProductCreateMutation>({
    mutation: ProductCreateDocument,
    variables: { products },
  })
  if (!response.data) throw new Error('Product creation returned no data')
  return response.data.products.create
}

export async function createProductEanGraphql(productId: number, ean: string): Promise<void> {
  const response = await graphqlClient.mutate<ProductEanCreateMutation>({
    mutation: ProductEanCreateDocument,
    variables: { input: { productId, ean } },
  })
  if (response.data?.productEans.create !== true) throw new Error('Product EAN creation failed')
}

export async function deleteProductEanGraphql(productId: number, ean: string): Promise<void> {
  const response = await graphqlClient.mutate<ProductEanDeleteMutation>({
    mutation: ProductEanDeleteDocument,
    variables: { input: { productId, ean } },
  })
  if (response.data?.productEans.delete !== true) throw new Error('Product EAN deletion failed')
}

export async function getProducersByIdsGraphql(ids: number[]): Promise<ProducerModel[]> {
  const response = await graphqlClient.query<ProducersByIdsResponse>({
    query: ProducersByIdsDocument,
    variables: { ids: [...new Set(ids)] },
    fetchPolicy: 'network-only',
  })
  return response.data.producers.byIds.map((producer) => ({ ...producer }))
}

export async function getProductAvailableStockGraphql(productId: number, storageCode: string): Promise<number> {
  const response = await graphqlClient.query<ProductAvailableStockResponse>({
    query: ProductAvailableStockDocument,
    variables: { id: productId, input: { storageCode } },
    fetchPolicy: 'network-only',
  })
  return response.data.products.byId?.availableStock ?? 0
}

export async function getProductsAvailableStockGraphql(
  productIds: number[],
  storageCode: string,
): Promise<Map<number, number>> {
  const response = await graphqlClient.query<ProductsAvailableStockResponse>({
    query: ProductsAvailableStockDocument,
    variables: { ids: [...new Set(productIds)], input: { storageCode } },
    fetchPolicy: 'network-only',
  })
  return new Map(response.data.products.byIds.map((product) => [product.id, product.availableStock]))
}

export async function getProductPairGraphql(productId: number): Promise<ProductModel | null> {
  const response = await graphqlClient.query<ProductPairResponse>({
    query: ProductPairDocument,
    variables: { id: productId },
    fetchPolicy: 'network-only',
  })
  const pair = response.data.products.byId?.pair
  return pair ? mapProduct(pair) : null
}

export async function getProductAlsoBoughtGraphql(productId: number, signal?: AbortSignal) {
  const { data } = await operationRequest(graphqlClient.query({
    query: ProductAlsoBoughtDocument,
    variables: { id: productId },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  return data.products.byId?.alsoBought ?? []
}

export async function getProductContentsGraphql(productId: number): Promise<ProductContentModel[]> {
  const response = await graphqlClient.query<ProductContentsResponse>({
    query: ProductContentsDocument,
    variables: { id: productId },
    fetchPolicy: 'network-only',
  })
  return (response.data.products.byId?.contents ?? []).map((item) => ({
    quantity: item.quantity,
    product: mapProduct(item.product),
  }))
}

export async function getProductParentsGraphql(productId: number, signal?: AbortSignal) {
  const { data } = await operationRequest(graphqlClient.query({
    query: ProductParentsDocument,
    variables: { id: productId },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  return (data.products.byId?.parents ?? []).map(item => ({
    quantity: item.quantity,
    product: mapProduct(item.product),
  }))
}

export async function getProductDonorsGraphql(productId: number, signal?: AbortSignal) {
  const { data } = await operationRequest(graphqlClient.query({
    query: ProductDonorsDocument,
    variables: { id: productId },
    fetchPolicy: 'no-cache',
    context: { fetchOptions: { signal }, queryDeduplication: false },
  }))
  return (data.products.byId?.donors ?? []).map(item => ({
    childId: item.child.id,
    quantity: item.quantity,
    product: mapProduct(item.parent),
  }))
}

export async function getProductCrossesGraphql(options: {
  productId: number
  searchTerm?: string
  storageCode?: string
  page: number
  size: number
  sortBy?: string[]
}): Promise<ProductModel[]> {
  const storageCode = options.storageCode?.trim()
  const sortBy = gqlSort('Product', options.sortBy ?? [], storageCode)
  const response = await graphqlClient.query<ProductCrossesResponse>({
    query: ProductCrossesDocument,
    variables: {
      id: options.productId,
      input: {
        pagination: { page: options.page, size: options.size },
        ...(options.searchTerm?.trim() ? { searchTerm: options.searchTerm.trim() } : {}),
        sortBy,
      },
    },
    fetchPolicy: 'network-only',
  })
  return (response.data.products.byId?.crosses ?? []).map(mapProduct)
}

export async function getProductStorageContentsGraphql(options: {
  productId: number
  storageCode?: string
  page: number
  size: number
  showZeroCount?: boolean
  sortBy?: Array<string | SortExpression>
}): Promise<StorageContentModel[]> {
  return searchStorageContentsGraphql(options)
}

export async function searchStorageContentsGraphql(options: {
  productId?: number
  storageCode?: string
  page: number
  size: number
  showZeroCount?: boolean
  sortBy?: Array<string | SortExpression>
}): Promise<StorageContentModel[]> {
  const response = await graphqlClient.query<StorageContentsSearchResponse>({
    query: StorageContentsSearchDocument,
    variables: {
      input: {
        productId: options.productId,
        storageCode: options.storageCode,
        pagination: { page: options.page, size: options.size },
        showZeroCount: options.showZeroCount ?? false,
        sortBy: gqlSort('StorageContent', options.sortBy ?? []),
      },
    },
    fetchPolicy: 'network-only',
  })
  return response.data.storageContents.search.map(mapStorageContent)
}
