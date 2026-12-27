import { estimateUnitPrice, unitSale } from './profit.ts'

export type Entry = {
  id: string
  item: string
  server: string
  price: number
  quantity: number
  // Price is per unit except for a directly recorded net payment for the entire sale.
  status: 'listed' | 'sold' | 'received'
}

function valid(entry: Entry) {
  return entry && typeof entry.id === 'string' && entry.id &&
    typeof entry.item === 'string' && entry.item.trim() &&
    typeof entry.server === 'string' && entry.server.trim() &&
    ['listed', 'sold', 'received'].includes(entry.status) &&
    Number.isSafeInteger(entry.price) && entry.price > 0 &&
    Number.isSafeInteger(entry.quantity) && entry.quantity > 0 &&
    (entry.status === 'received' || Number.isSafeInteger(entry.price * entry.quantity))
}

export function parseEntries(raw: string | null): Entry[] {
  const entries = JSON.parse(raw ?? '[]')
  if (!Array.isArray(entries) || !entries.every(valid) || new Set(entries.map(e => e.id)).size !== entries.length)
    throw Error('Cannot read saved income records. No changes were made.')
  return entries
}

export function validateBatch(entries: Entry[]) {
  const index = entries.findIndex(entry => !valid(entry))
  if (index >= 0) throw Error(`Row ${index + 1}: check the item, server, quantity and price. Use positive whole numbers within the supported range.`)
  return entries.map(entry => ({ ...entry, item: entry.item.trim(), server: entry.server.trim() }))
}

export function unitAmounts(entry: Entry) {
  if (entry.status === 'received') {
    const payout = entry.price / entry.quantity
    const { price, tax } = estimateUnitPrice(payout)
    return { price, payout, fee: price - payout, tax }
  }
  const { payout, tax } = unitSale(entry.price)
  return { price: entry.price, payout, fee: entry.price - payout, tax }
}

export function income(entry: Entry) {
  if (entry.status === 'listed') return 0
  if (entry.status === 'received') return entry.price
  return unitSale(entry.price).payout * entry.quantity
}

export function sell(entry: Entry, quantity: number): Entry[] {
  if (entry.status !== 'listed' || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > entry.quantity)
    throw Error('Choose a quantity within the listed amount.')
  const sold: Entry = { ...entry, quantity, status: 'sold' }
  if (quantity === entry.quantity) return [sold]
  return [
    { ...sold, id: crypto.randomUUID() },
    { ...entry, quantity: entry.quantity - quantity },
  ]
}

export function revise(entries: Entry[], original: Entry, replacement: Entry[]) {
  const index = entries.findIndex(entry => entry.id === original.id)
  if (index < 0 || JSON.stringify(entries[index]) !== JSON.stringify(original))
    throw Error('This entry changed in another tab. Close this window and try again.')
  return entries.toSpliced(index, 1, ...replacement)
}
