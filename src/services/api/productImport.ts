import { graphqlClient } from '@/services/graphql/client'
import { operationRequest } from '@/services/graphql/operationErrors'
import { ResolveProductReferencesDocument } from '@/graphql/generated/graphql'

export interface ImportProductReference { sku: string; producerName: string; source: string | null }

export async function resolveImportReferences(references: ImportProductReference[]) {
  const { data } = await operationRequest(graphqlClient.query({
    query: ResolveProductReferencesDocument,
    variables: { references },
    fetchPolicy: 'no-cache',
  }))
  return data.products.resolve
}
