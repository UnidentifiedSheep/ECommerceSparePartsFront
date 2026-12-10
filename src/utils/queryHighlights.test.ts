import { describe, expect, it } from 'vitest'
import { queryPreviewSegments, queryTextSegments } from './queryHighlights'

const matches = (text: string, query?: string, sku = false) => queryTextSegments(text, query, sku).filter(segment => segment.highlighted).map(segment => segment.text)

describe('document search highlights', () => {
  it('requires all query words in the field and highlights them in display order', () => {
    expect(matches('Масляный фильтр BOSCH', ' ФИЛЬТР масляный ')).toEqual(['Масляный', 'фильтр'])
    expect(matches('Фильтр воздушный для MAN', 'фильтр для')).toEqual(['Фильтр', 'для'])
    expect(matches('Фильтр воздушный для MAN', 'фильтр DAF')).toEqual([])
    expect(matches('Для MAN', 'дл MA')).toEqual([])
    expect(matches('Для MAN', 'дл MAN')).toEqual(['Дл', 'MAN'])
  })

  it('maps normalized SKU matches back to the original separators', () => {
    expect(matches('AB-12.34/XX', 'ab1234', true)).toEqual(['AB-12.34'])
    expect(matches('АБ 12-34', 'аб-1234', true)).toEqual(['АБ 12-34'])
    expect(matches('Фильтр AB-12.34', 'ab1234')).toEqual([])
    expect(matches('AB-12.34', 'ab', true)).toEqual([])
    expect(matches('A-B', 'ab', true)).toEqual(['A-B'])
  })

  it('treats regex, HTML and highlight-marker characters as plain text', () => {
    for (const term of ['[x]', '.*', '<img>', '[[[']) expect(matches(`before ${term} after`, `${term} before`)).toEqual(['before', term])
  })

  it('merges overlapping occurrences and preserves all original characters', () => {
    expect(matches('banana', 'ana')).toEqual(['anana'])
    const text = '🙂İZ [деталь] AB-123'
    const segments = queryTextSegments(text, 'iz')
    expect(segments.map(segment => segment.text).join('')).toBe(text)
    expect(queryTextSegments(text, 'деталь').map(segment => segment.text).join('')).toBe(text)
  })

  it.each([undefined, '', '   '])('removes highlights when the query is %s', query => {
    expect(queryTextSegments('AB-123', query, true)).toEqual([{ text: 'AB-123', highlighted: false }])
    expect(queryPreviewSegments('comment', query)).toBeUndefined()
  })

  it('does not turn punctuation-only SKU searches into matches', () => {
    expect(matches('AB-123', '--', true)).toEqual([])
  })

  it('shows context around a match deep inside a long comment', () => {
    const text = `${'a'.repeat(100)} needle ${'b'.repeat(100)}`
    const preview = queryPreviewSegments(text, 'needle', false, 10)!.map(segment => segment.text).join('')
    expect(preview.startsWith('…')).toBe(true)
    expect(preview.endsWith('…')).toBe(true)
    expect(preview).toContain('needle')
    expect(preview.length).toBeLessThan(40)
    expect(queryPreviewSegments(text, 'missing')).toBeUndefined()
  })

  it('keeps the first highlight in a preview when another matching word is outside the excerpt', () => {
    const text = `Фильтр ${'x'.repeat(100)} масляный`
    const preview = queryPreviewSegments(text, 'масляный фильтр')!
    expect(preview.filter(segment => segment.highlighted).map(segment => segment.text)).toEqual(['Фильтр'])
    expect(preview.map(segment => segment.text).join('')).not.toContain('масляный')
  })
})
