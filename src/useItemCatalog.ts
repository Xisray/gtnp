import { useMemo } from 'react'
import type { Data, Product } from './data'

export function itemKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function useItemCatalog(data: Data) {
  return useMemo(() => {
    const names = new Map<string, Product[]>()
    for (const product of data.products.values()) {
      if (!product.name || product.name === 'Unknown item') continue
      const name = itemKey(product.name)
      const group = names.get(name)
      if (group) group.push(product)
      else names.set(name, [product])
    }
    const markets = new Map(data.books.map(book => [book.server.name, book.rows]))
    markets.set('', data.all)
    return { names, markets }
  }, [data])
}

export type Catalog = ReturnType<typeof useItemCatalog>

// Income records store names. Prefer the variant listed on the selected server.
export function findItem(catalog: Catalog, name: string, server: string) {
  const group = catalog.names.get(itemKey(name))
  const market = catalog.markets.get(server)
  return group?.find(item => market?.get(item.id)?.lowest != null)
    ?? group?.find(item => market?.get(item.id)?.market != null)
    ?? group?.find(item => item.iconUrl) ?? group?.[0]
}

export function suggestedPrice(catalog: Catalog, name: string, server: string) {
  const item = findItem(catalog, name, server)
  const quote = item && catalog.markets.get(server)?.get(item.id)
  return Math.round(quote?.lowest || quote?.market || 0)
}
