import { estimateUnitPrice, unitSale } from './profit.ts'

export type Purchase = { item: string; quantity: number; total: number }

export type Entry = {
  purchases?: Purchase[]
  // Partial sales retain the original purchase lines and occupy a slice of the crafted batch.
  batch?: { start: number; size: number }
  id: string
  item: string
  server: string
  price: number
  quantity: number
  status: 'listed' | 'sold'
  // The amount entered by the user is either a unit price (default) or a batch payout.
  basis?: 'unit' | 'net'
}

function positive(value: number) {
  return Number.isSafeInteger(value) && value > 0
}

function validPurchases({ purchases, batch, quantity }: Entry) {
  if (purchases === undefined) return batch === undefined
  return Array.isArray(purchases) && purchases.every(p =>
    p && typeof p.item === 'string' && p.item.trim() && positive(p.quantity) && positive(p.total)) &&
    Number.isSafeInteger(purchases.reduce((sum, p) => sum + p.total, 0)) &&
    (batch === undefined || (batch && purchases.length && positive(batch.size) &&
      Number.isSafeInteger(batch.start) && batch.start >= 0 && batch.start + quantity <= batch.size))
}

export function expenses(entry: Entry, quantity = entry.quantity) {
  const total = entry.purchases?.reduce((sum, p) => sum + p.total, 0) ?? 0
  if (!total || !entry.quantity) return 0
  const { start, size } = entry.batch ?? { start: 0, size: entry.quantity }
  // Round cumulative amounts so repeated partial sales conserve every credit.
  return Math.round(total * ((start + quantity) / size)) - Math.round(total * (start / size))
}

export function profit(entry: Entry, quantity = entry.quantity) {
  return netTotal(entry, quantity) - expenses(entry, quantity)
}

function valid(entry: Entry) {
  return entry && typeof entry.id === 'string' && entry.id &&
    typeof entry.item === 'string' && entry.item.trim() &&
    typeof entry.server === 'string' && entry.server.trim() &&
    ['listed', 'sold'].includes(entry.status) &&
    (entry.basis === undefined || entry.basis === 'unit' || entry.basis === 'net') &&
    positive(entry.price) && positive(entry.quantity) && validPurchases(entry) &&
    (entry.basis === 'net' || Number.isSafeInteger(entry.price * entry.quantity))
}

export function parseEntries(raw: string | null): Entry[] {
  const entries = JSON.parse(raw ?? '[]', (key, value) =>
    key && value?.status === 'received' ? { ...value, status: 'sold', basis: 'net' } : value)
  if (!Array.isArray(entries) || !entries.every(valid) || new Set(entries.map(e => e.id)).size !== entries.length)
    throw Error('Cannot read saved income records. No changes were made.')
  return mergeEntries(entries)
}

export function validateBatch(entries: Entry[]) {
  const index = entries.findIndex(entry => !valid(entry))
  if (index >= 0) throw Error(`Row ${index + 1}: check the item, server, quantity, price and purchases. Use positive whole numbers within the supported range.`)
  return entries.map(entry => ({
    ...entry, item: entry.item.trim(), server: entry.server.trim(),
    ...(entry.purchases && { purchases: entry.purchases.map(p => ({ ...p, item: p.item.trim() })) }),
  }))
}

export function unitAmounts(entry: Entry) {
  if (entry.basis === 'net') {
    const payout = entry.quantity > 0 ? entry.price / entry.quantity : 0
    const { price, tax } = estimateUnitPrice(payout)
    return { price, payout, fee: price - payout, tax }
  }
  const { payout, tax } = unitSale(entry.price)
  return { price: entry.price, payout, fee: entry.price - payout, tax }
}

export function netTotal(entry: Entry, quantity = entry.quantity) {
  if (entry.basis !== 'net') return unitSale(entry.price).payout * quantity
  if (quantity === entry.quantity) return entry.price
  return Math.round(entry.price * (quantity / entry.quantity))
}

// Keep the stored batch amount for existing receipts, including uneven splits.
export function toUnitDraft(entry: Entry) {
  return entry.basis === 'net' ? { ...entry, price: entry.price / entry.quantity } : entry
}

export function fromUnitDraft(row: Entry) {
  return row.basis === 'net' ? { ...row, price: Math.round(row.price * row.quantity) } : row
}

export function income(entry: Entry) {
  return entry.status === 'listed' ? 0 : netTotal(entry)
}

function normalized(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

function groupKey(entry: Entry) {
  if (entry.purchases?.length) return JSON.stringify([entry.id])
  const { price, payout } = unitAmounts(entry)
  return JSON.stringify([normalized(entry.item), entry.server, entry.status, price, payout])
}

export function mergeEntries(entries: Entry[], previous: Entry[] = []) {
  const existing = new Map(previous.map(entry => [groupKey(entry), entry.id]))
  const groups = new Map<string, Entry>()
  for (const entry of entries) {
    const key = groupKey(entry)
    const match = groups.get(key)
    if (!match) {
      groups.set(key, entry)
      continue
    }

    // Keep an existing row's identity and prefer a known list price over an estimate.
    const original = existing.get(key) === entry.id ? entry : match
    const combined = { ...original, quantity: match.quantity + entry.quantity }
    if (match.basis === 'net' && entry.basis === 'net') {
      combined.price = match.price + entry.price
    } else {
      combined.price = match.basis === 'net' ? entry.price : match.price
      if (combined.basis === 'net') combined.basis = 'unit'
    }
    if (!valid(combined)) throw Error('Combined quantity or amount exceeds the supported range.')
    groups.set(key, combined)
  }
  return [...groups.values()]
}

export function incomeView(entries: Entry[], server: string | null, search: string, status: Entry['status'] | null = null) {
  const query = normalized(search)
  const rows = entries.filter(entry =>
    (!status || entry.status === status) && (!server || entry.server === server) && normalized(entry.item).includes(query))
  let net = 0, listed = 0, potential = 0
  for (const row of rows) {
    if (row.status === 'sold') net += profit(row)
    else {
      listed += row.quantity
      potential += profit(row)
    }
  }
  return { rows, net, listed, potential }
}

export function sell(entry: Entry, quantity: number): Entry[] {
  if (entry.status !== 'listed' || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > entry.quantity)
    throw Error('Choose a quantity within the listed amount.')
  const sold: Entry = { ...entry, quantity, status: 'sold' }
  if (quantity === entry.quantity) return [sold]
  const remaining = { ...entry, quantity: entry.quantity - quantity }
  if (entry.purchases?.length) {
    sold.batch = entry.batch ?? { start: 0, size: entry.quantity }
    remaining.batch = { ...sold.batch, start: sold.batch.start + quantity }
  }
  if (entry.basis === 'net') {
    sold.price = netTotal(entry, quantity)
    remaining.price = entry.price - sold.price
    if (!sold.price || !remaining.price) throw Error('The net payment is too small to split into whole credits.')
  }
  return [
    { ...sold, id: crypto.randomUUID() },
    remaining,
  ]
}

export function revise(entries: Entry[], original: Entry, replacement: Entry[]) {
  const index = entries.findIndex(entry => entry.id === original.id)
  if (index < 0 || JSON.stringify(entries[index]) !== JSON.stringify(original))
    throw Error('This entry changed in another tab. Close this window and try again.')
  return entries.toSpliced(index, 1, ...replacement)
}
