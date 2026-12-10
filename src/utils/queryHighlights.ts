export interface QueryTextSegment { text: string; highlighted: boolean }

function searchableText(text: string, sku: boolean) {
  let value = ''
  const starts: number[] = []
  const ends: number[] = []
  let offset = 0
  for (const character of text) {
    const start = offset
    offset += character.length
    // Match the backend SKU normalization; punctuation remains in the displayed text.
    if (sku && !/[a-zA-Z0-9а-яА-Я]/.test(character)) continue
    const folded = character.toLowerCase()
    value += folded
    for (let index = 0; index < folded.length; index++) { starts.push(start); ends.push(offset) }
  }
  return { value, starts, ends }
}

export function queryTextSegments(text: string, query?: string, sku = false): QueryTextSegment[] {
  const search = query?.trim() ?? ''
  if (!search) return [{ text, highlighted: false }]
  const normalized = searchableText(search, sku).value
  const terms = sku ? [normalized] : [...new Set(normalized.split(/\s+/u))]
  const minContainsLength = 3
  const source = searchableText(text, sku)
  const searchable = terms.some(term => term.length >= minContainsLength)
    || (sku && Boolean(terms[0]) && terms[0] === source.value)
  if (!searchable || !terms.every(term => source.value.includes(term))) return [{ text, highlighted: false }]

  const ranges: Array<{ start: number; end: number }> = []
  for (const term of terms) {
    for (let index = source.value.indexOf(term); index >= 0; index = source.value.indexOf(term, index + 1)) {
      ranges.push({ start: source.starts[index]!, end: source.ends[index + term.length - 1]! })
    }
  }
  ranges.sort((left, right) => left.start - right.start)

  const result: QueryTextSegment[] = []
  let cursor = 0
  for (let index = 0; index < ranges.length; index++) {
    const range = ranges[index]!
    while (ranges[index + 1] && ranges[index + 1]!.start <= range.end) {
      range.end = Math.max(range.end, ranges[++index]!.end)
    }
    if (range.start > cursor) result.push({ text: text.slice(cursor, range.start), highlighted: false })
    result.push({ text: text.slice(range.start, range.end), highlighted: true })
    cursor = range.end
  }
  if (cursor < text.length || !result.length) result.push({ text: text.slice(cursor), highlighted: false })
  return result
}

export function queryPreviewSegments(text: string, query?: string, sku = false, context = 16): QueryTextSegment[] | undefined {
  const segments = queryTextSegments(text, query, sku)
  const matchIndex = segments.findIndex(segment => segment.highlighted)
  if (matchIndex < 0) return
  const start = segments.slice(0, matchIndex).reduce((sum, segment) => sum + segment.text.length, 0)
  const from = Math.max(0, start - context)
  const to = Math.min(text.length, start + segments[matchIndex]!.text.length + context)

  const preview: QueryTextSegment[] = []
  if (from) preview.push({ text: '…', highlighted: false })
  let offset = 0
  for (const segment of segments) {
    const end = offset + segment.text.length
    const left = Math.max(from, offset)
    const right = Math.min(to, end)
    if (left < right) preview.push({ ...segment, text: segment.text.slice(left - offset, right - offset) })
    offset = end
    if (offset >= to) break
  }
  if (to < text.length) preview.push({ text: '…', highlighted: false })
  return preview
}
