import type { ProductContentModel } from './productModel'

export interface DonorLink extends ProductContentModel {
  childId: number
}

interface DonorRow extends DonorLink {
  path: string
  depth: number
  expandable: boolean
}

export function visibleDonors(rootId: number, links: DonorLink[], expanded: ReadonlySet<string>) {
  const parents = new Map<number, DonorLink[]>()
  for (const link of links) {
    const group = parents.get(link.childId)
    if (group) group.push(link)
    else parents.set(link.childId, [link])
  }

  const rows: DonorRow[] = []
  // A shared ancestor can appear under multiple kits. Only guard cycles on the current path.
  const ancestors = new Set([rootId])
  function visit(childId: number, prefix: string) {
    for (const link of parents.get(childId) ?? []) {
      const id = link.product.id
      if (ancestors.has(id)) continue
      const path = `${prefix}/${id}`
      const depth = ancestors.size - 1
      ancestors.add(id)
      const expandable = parents.get(id)?.some(item => !ancestors.has(item.product.id)) ?? false
      rows.push({ ...link, path, depth, expandable })
      if (expandable && expanded.has(path)) visit(id, path)
      ancestors.delete(id)
    }
  }
  visit(rootId, String(rootId))
  return rows
}
