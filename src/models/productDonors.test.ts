import { describe, expect, it } from 'vitest'
import { visibleDonors, type DonorLink } from './productDonors'

function link(childId: number, id: number, quantity = 1): DonorLink {
  return {
    childId,
    quantity,
    product: { id, sku: String(id), name: 'Kit', producerId: 1, producerName: 'Brand', images: [], stock: 0 },
  }
}

describe('visibleDonors', () => {
  const links = [link(2, 4, 7), link(1, 2, 2), link(1, 3), link(3, 4, 0), link(4, 5)]

  it('shows only immediate parents until a branch is opened', () => {
    expect(visibleDonors(1, links, new Set()).map(row => row.path)).toEqual(['1/2', '1/3'])
  })

  it('expands shared ancestors independently and keeps the quantity of each link', () => {
    const rows = visibleDonors(1, links, new Set(['1/2', '1/3', '1/3/4']))
    expect(rows.map(row => [row.path, row.depth, row.quantity])).toEqual([
      ['1/2', 0, 2], ['1/2/4', 1, 7], ['1/3', 0, 1], ['1/3/4', 1, 0], ['1/3/4/5', 2, 1],
    ])
  })

  it('omits loops and hides the expander when all remaining links lead back', () => {
    const cycle = [link(1, 1), link(1, 2), link(2, 3), link(3, 1), link(3, 2)]
    const rows = visibleDonors(1, cycle, new Set(['1/2', '1/2/3']))
    expect(rows.map(row => [row.path, row.expandable])).toEqual([['1/2', true], ['1/2/3', false]])
  })
})
