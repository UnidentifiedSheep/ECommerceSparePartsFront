import type { MarketSource } from './marketSource'

export interface PriceOfferModel {
  id: string
  productId: number
  currencyId: number
  offerForStorage: string | null
  warehouseName: string | null
  updatedAt: string
  purchasePrice: number
  source: MarketSource
  availableQuantity: number
  minimumPurchaseQuantity: number
  quantityCoefficient: number
  daysToRefund: number
  deliveryDate: string | null
  guaranteedDeliveryDate: string | null
  deliveryProbability: number
  orderTill: string | null
  expiresAt: string
}

export interface PriceOptionModel {
  priceOfferId: string
  score: number
  currencyId: number
  sellPrice: number
  markup: number
  forStorage: string
  deliveryDays: number
  guaranteedDeliveryDays: number
  deliveryProbability: number
  offer: PriceOfferModel
}
