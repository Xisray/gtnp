import { useMemo } from 'react'
import type { Data, Product } from './data'

export function itemKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

function groupProducts(products: Iterable<Product>) {
  const names = new Map<string, Product[]>()
  for (const product of products) {
    if (!product.name || product.name === 'Unknown item') continue
    const name = itemKey(product.name)
    const group = names.get(name)
    if (group) group.push(product)
    else names.set(name, [product])
  }
  return names
}

export function useItemCatalog(data: Data) {
  return useMemo(() => {
    const names = groupProducts(data.products.values())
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

export function indexMaterials(recipes: Data['crew']['recipes']) {
  const inputs = new Map<string, typeof recipes>()
  for (const recipe of recipes) {
    if (recipe.deprecated || !recipe.materials.length) continue
    const id = recipe.output.itemId
    const group = inputs.get(id)
    if (group) group.push(recipe)
    else inputs.set(id, [recipe])
  }
  return inputs
}

export function purchaseCatalog(catalog: Catalog, products: Data['products'], inputs: ReturnType<typeof indexMaterials>,
  item: string, server: string): Catalog {
  const root = findItem(catalog, item, server)
  const materials: Product[] = []
  if (root) {
    // The listed item itself can be bought for resale, even without a recipe.
    materials.push(root)
    // Set iteration visits newly added subrecipes once, even for cyclic recipes.
    const pending = new Set([root.id])
    for (const id of pending) {
      for (const { itemId: input } of (inputs.get(id) ?? []).flatMap(recipe => recipe.materials)) {
        if (pending.has(input)) continue
        pending.add(input)
        const product = products.get(input)
        if (product?.name && itemKey(product.name) !== itemKey(item)) materials.push(product)
      }
    }
  }
  return { names: groupProducts(materials), markets: catalog.markets }
}
