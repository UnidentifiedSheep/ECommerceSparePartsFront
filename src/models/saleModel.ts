import type { CurrencyModel } from '@/models/currencyModel.ts'
import type { UserModel } from '@/models/userModel.ts'
import type { OrganizationModel } from '@/models/organizationModel.ts'

export type SaleState = 'Draft' | 'Completed' | 'Deleted'

export interface SaleModel {
  id: string
  buyer: UserModel
  organization: OrganizationModel
  comment?: string | null
  saleDatetime: string
  transactionId?: string
  totalSum: number
  storageCode: string
  state: SaleState
  rowVersion: number
  currency: CurrencyModel
}

export interface SaleContentModel {
  orderFulfillment?: { quantity: number; maxQuantity: number; order: { id: string } } | null
  id: number
  count: number
  originalPrice: number
  discountedPrice: number
  totalSum: number
  comment?: string | null
  product: {
    id?: number
    sku?: string
    producerName?: string
    name?: string
  }
  details: SaleContentDetailModel[]
}

export interface SaleContentDetailModel {
  id: number
  saleContentId: number
  storageContentId: number
  currency: CurrencyModel
  buyPrice: number
  count: number
  purchaseDatetime: string
}
