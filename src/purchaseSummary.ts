import type { Purchase } from './income'
import { itemKey } from './useItemCatalog.ts'

export function purchaseSummary(purchases: Purchase[]) {
  const items = new Map<string, Purchase>()
  let quantity = 0
  let total = 0
  for (const purchase of purchases) {
    const key = itemKey(purchase.item)
    if (!key) continue
    const group = items.get(key)
    if (group) {
      group.quantity += purchase.quantity
      group.total += purchase.total
    } else {
      items.set(key, { ...purchase, item: purchase.item.trim() })
    }
    quantity += purchase.quantity
    total += purchase.total
  }
  return { items: [...items.values()], quantity, total }
}
