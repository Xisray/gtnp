export type Entry = {
  item: string
  server: string
  price: number
  quantity: number
  status: 'listed' | 'sold'
}

function valid(entry: Entry) {
  return entry && typeof entry.item === 'string' && entry.item.trim() &&
    typeof entry.server === 'string' && entry.server.trim() &&
    (entry.status === 'listed' || entry.status === 'sold') &&
    Number.isSafeInteger(entry.price) && entry.price > 0 &&
    Number.isSafeInteger(entry.quantity) && entry.quantity > 0 &&
    Number.isSafeInteger(entry.price * entry.quantity)
}

export function parseEntries(raw: string | null): Entry[] {
  const entries = JSON.parse(raw ?? '[]')
  if (!Array.isArray(entries) || !entries.every(valid)) throw Error('Invalid income data')
  return entries
}

export function validateBatch(entries: Entry[]) {
  const index = entries.findIndex(entry => !valid(entry))
  if (index >= 0) throw Error(`Row ${index + 1} needs an item, server, status and positive whole numbers for price and quantity within the supported range.`)
  return entries.map(entry => ({ ...entry, item: entry.item.trim(), server: entry.server.trim() }))
}
