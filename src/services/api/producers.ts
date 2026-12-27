import type {
  ProducerAliasModel,
  ProducerModel,
  ProducerSourceMappingModel,
} from '@/models/producerModel.ts'
import { clampPageSize } from '@/services/api/api.ts'
import { getProducersByIdsGraphql } from '@/services/graphql/products.ts'
import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import {
  ManagedProducersDocument, CreateProducerDocument, EditProducerDocument, DeleteProducerDocument,
  ProducerAliasesDocument, AddProducerAliasDocument, DeleteProducerAliasDocument,
  ProducerSourceMappingsDocument, CreateProducerSourceMappingDocument, DeleteProducerSourceMappingDocument,
} from '@/graphql/generated/graphql'

interface PatchField<T> {
  isSet: boolean
  value: T
}

function patchField<T>(value: T): PatchField<T> {
  return {
    isSet: true,
    value,
  }
}

export interface GetProducersRequest {
  searchTerm?: string
  ids?: number[]
  page: number
  limit: number
}

export interface GetProducersResponse {
  producers: ProducerModel[]
}

export interface CreateProducerRequest {
  name: string
  description?: string | null
}

export interface CreateProducerResponse {
  producer: ProducerModel
}

export interface EditProducerRequest {
  id: number
  name?: string
  description?: string | null
}

export interface EditProducerResponse {
  producer: ProducerModel
}

export interface GetProducerAliasesResponse {
  aliases: ProducerAliasModel[]
}

export interface AddProducerAliasRequest {
  producerId: number
  alias: string
}

export interface DeleteProducerAliasRequest {
  producerId: number
  alias: string
}

export interface GetProducerSourceMappingsRequest {
  producerId: number
  sources?: string[]
  page?: number
  limit?: number
}

export interface GetProducerSourceMappingsResponse {
  mappings: ProducerSourceMappingModel[]
}

export interface CreateProducerSourceMappingRequest {
  producerId: number
  source: string
  sourceProducerName: string
}

export interface CreateProducerSourceMappingResponse {
  producerSourceMapping: ProducerSourceMappingModel
}

function mapSourceMapping(item: { id: number; producer: { id: number }; source: string; sourceProducerName: string }): ProducerSourceMappingModel {
  return { id: item.id, producerId: item.producer.id, source: item.source, sourceProducerName: item.sourceProducerName }
}

export async function getProducers(req: GetProducersRequest): Promise<GetProducersResponse> {
  const { data } = await operationRequest(graphqlClient.query({ query: ManagedProducersDocument, variables: { input: { searchTerm: req.searchTerm, ids: req.ids, pagination: { page: req.page, size: clampPageSize(req.limit) } } }, fetchPolicy: 'no-cache' }))
  return { producers: data.producers.list }
}

export async function getProducersByIds(ids: number[]): Promise<ProducerModel[]> {
  const uniqueIds = [...new Set(ids)]
  if (uniqueIds.length === 0) return []
  return getProducersByIdsGraphql(uniqueIds)
}

export async function createProducer(req: CreateProducerRequest): Promise<CreateProducerResponse> {
  const { data } = await operationRequest(graphqlClient.mutate({ mutation: CreateProducerDocument, variables: { input: req } }))
  if (!data) throw new Error('Producer creation returned no data')
  return { producer: data.producers.create }
}

export async function editProducer(req: EditProducerRequest): Promise<EditProducerResponse> {
  const payload: Record<string, PatchField<unknown>> = {}

  if (req.name !== undefined) payload.name = patchField(req.name)
  if (req.description !== undefined) payload.description = patchField(req.description)

  const { data } = await operationRequest(graphqlClient.mutate({ mutation: EditProducerDocument, variables: { producerId: req.id, input: payload } }))
  if (!data) throw new Error('Producer update returned no data')
  return { producer: data.producers.edit }
}

export async function deleteProducer(id: number) {
  await operationRequest(graphqlClient.mutate({ mutation: DeleteProducerDocument, variables: { id } }))
}

export async function getProducerAliases(producerId: number, page = 0, limit = 100): Promise<GetProducerAliasesResponse> {
  const { data } = await operationRequest(graphqlClient.query({ query: ProducerAliasesDocument, variables: { id: producerId }, fetchPolicy: 'no-cache' }))
  if (!data.producers.byId) throw new Error('Producer not found')
  const size = clampPageSize(limit)
  return { aliases: data.producers.byId.aliases.slice(page * size, (page + 1) * size).map(alias => ({ producerId, alias })) }
}

export async function addProducerAlias(req: AddProducerAliasRequest) {
  await operationRequest(graphqlClient.mutate({ mutation: AddProducerAliasDocument, variables: { input: req } }))
}

export async function deleteProducerAlias(req: DeleteProducerAliasRequest) {
  await operationRequest(graphqlClient.mutate({ mutation: DeleteProducerAliasDocument, variables: { input: req } }))
}

export async function getProducerSourceMappings(
  req: GetProducerSourceMappingsRequest,
): Promise<GetProducerSourceMappingsResponse> {
  const { data } = await operationRequest(graphqlClient.query({ query: ProducerSourceMappingsDocument, variables: { id: req.producerId }, fetchPolicy: 'no-cache' }))
  if (!data.producers.byId) throw new Error('Producer not found')
  const mappings = data.producers.byId.sourceMappings.map(mapSourceMapping).filter(item => !req.sources?.length || req.sources.includes(item.source))
  if (req.page == null && req.limit == null) return { mappings }
  const page = req.page ?? 0
  const size = clampPageSize(req.limit ?? 100)
  return { mappings: mappings.slice(page * size, (page + 1) * size) }
}

export async function createProducerSourceMapping(
  req: CreateProducerSourceMappingRequest,
): Promise<CreateProducerSourceMappingResponse> {
  const { data } = await operationRequest(graphqlClient.mutate({ mutation: CreateProducerSourceMappingDocument, variables: { input: req } }))
  if (!data) throw new Error('Producer mapping creation returned no data')
  return { producerSourceMapping: mapSourceMapping(data.producers.createSourceMapping) }
}

export async function deleteProducerSourceMapping(mappingId: number): Promise<void> {
  await operationRequest(graphqlClient.mutate({ mutation: DeleteProducerSourceMappingDocument, variables: { id: mappingId } }))
}
