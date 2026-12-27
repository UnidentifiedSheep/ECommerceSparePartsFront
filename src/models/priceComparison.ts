// Use the same two decimal places as the displayed unit prices.
export function comparePrices(ours: number, competitor: number) {
  const base = Math.round(ours * 100)
  const difference = Math.round(competitor * 100) - base
  return { difference: difference / 100, relative: base > 0 ? difference / base : null }
}

export function matchingMarkup(cost: number, costCurrency: number, target: number, targetCurrency: number) {
  if (costCurrency !== targetCurrency) return null
  return comparePrices(cost, target)
}

export interface ComparisonRow {
  id: string
  name: string
  warehouse: string | null
  quantity: number
  delivery: string
  price: number
  cost?: { value: number; currencyId: number }
  details: string[]
}
