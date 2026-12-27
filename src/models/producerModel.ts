export interface ProducerModel {
  id: number
  name: string
  description?: string | null
}

export interface ProducerAliasModel {
  producerId: number
  alias: string
}

export type Supplier = string

export interface ProducerSourceMappingModel {
  id: number
  producerId: number
  source: string
  sourceProducerName: string
}
