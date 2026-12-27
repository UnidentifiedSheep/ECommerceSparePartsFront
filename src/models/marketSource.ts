import type { MarketSourceFieldsFragment, MarketSourceRole } from '@/graphql/generated/graphql'

export type MarketSource = MarketSourceFieldsFragment
export type { MarketSourceRole }

export function withRoles(sources: MarketSource[], roles: MarketSourceRole[]) {
  return roles.length ? sources.filter(source => source.roles.some(info => roles.includes(info.role))) : sources
}

// Keep old extension payloads readable when the options permission is unavailable.
export const legacySuppliers = ['Armtek', 'FavoritParts', 'Tmtr']
export function importSource(value: string, keys: readonly string[]) {
  const key = value.trim()
  if (keys.includes(key)) return key
  const normalize = (s: string) => s.replace(/[_\s-]/g, '').toLowerCase().replace(/^favoriteparts$/, 'favoritparts')
  const matches = keys.filter(candidate => normalize(candidate) === normalize(key))
  return matches.length === 1 ? matches[0] : undefined
}

const colors = new Map([['OurWarehouse', '#475569'], ['Armtek', '#047857'], ['FavoritParts', '#b45309'], ['Tmtr', '#2563eb']])
export function sourceColor(key: string) {
  const hash = [...key].reduce((n, ch) => (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0, 0)
  return colors.get(key) ?? `hsl(${hash % 360}, 72%, 38%)`
}
