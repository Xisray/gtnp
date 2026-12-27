import { solve, type Constraint } from 'yalps'
import type { Data, Market } from './data'
import type { Purchase } from './income'
import type { indexMaterials } from './useItemCatalog'

type Action = { type: 'craft' } | { type: 'buy' | 'missing'; item: string; price: number }

export function planPurchases(
  root: string, quantity: number, inputs: ReturnType<typeof indexMaterials>,
  products: Data['products'], market: Map<string, Market>,
) {
  const constraints = new Map<string, Constraint>()
  const variables = new Map<Action, Map<string, number>>()
  const ancestors = new Set<string>()
  const order: string[] = []
  const firstRecipe = new Map<string, Map<string, number>>()

  function offer(id: string) {
    const item = products.get(id)?.name
    const { lowest, units } = market.get(id) ?? {}
    if (id !== root && item && item !== 'Unknown item' && lowest && lowest > 0 && units && units > 0)
      return { item, price: lowest, units }
  }

  // Each item has one balance across every branch: bought + produced >= used.
  // The final product must be crafted. Only raw materials can be marked missing.
  function visit(id: string) {
    if (constraints.has(id)) return
    constraints.set(id, { min: id === root ? quantity : 0 })
    ancestors.add(id)
    const recipes = (inputs.get(id) ?? []).filter(r => !r.materials.some(m => ancestors.has(m.itemId)))
    const listing = offer(id)
    if (listing) {
      const { item, price, units } = listing
      const stock = 'stock:' + id
      constraints.set(stock, { max: units })
      variables.set({ type: 'buy', item, price }, new Map([[id, 1], [stock, 1], ['cost', price]]))
    }
    if (!recipes.length && id !== root) {
      variables.set({ type: 'missing', item: products.get(id)?.name || id, price: 0 }, new Map([[id, 1], ['shortage', 1]]))
    }
    // Different professions can have identical recipes. Only their material flows matter here.
    const seen = new Set<string>()
    for (const recipe of recipes) {
      const flow = new Map([[id, recipe.output.quantity || 1]])
      for (const material of recipe.materials) {
        visit(material.itemId)
        flow.set(material.itemId, (flow.get(material.itemId) ?? 0) - material.quantity)
      }
      if (!firstRecipe.has(id)) firstRecipe.set(id, flow)
      const key = JSON.stringify([...flow].sort())
      if (!seen.has(key)) variables.set({ type: 'craft' }, flow)
      seen.add(key)
    }
    ancestors.delete(id)
    order.push(id)
  }
  visit(root)

  // Once run counts are integral, the remaining per-item balances and stock bounds are integral.
  const integers = [...variables.keys()].filter(action => action.type === 'craft')
  function minimize(objective: string) {
    const result = solve({ direction: 'minimize', objective, constraints, variables, integers },
      { timeout: 500, tolerance: 0 })
    if (result.status === 'timedout' || result.status === 'cycled') return null
    if (result.status !== 'optimal') throw Error('Unable to calculate purchases. Enter materials manually.')
    return result
  }

  // First cover as much demand as possible, then minimize GTN spending at that coverage.
  const coverage = minimize('shortage')
  if (coverage) constraints.set('shortage', { max: Math.round(coverage.result) })
  const solution = coverage && minimize('cost')
  const purchases: Purchase[] = []
  const missing: { item: string; quantity: number }[] = []
  if (!solution) {
    // When the search times out, buy available components first, expanding only the shortfall.
    const demand = new Map([[root, quantity]])
    for (const id of order.reverse()) {
      const needed = demand.get(id) ?? 0
      if (!needed) continue
      const listing = offer(id)
      let remaining = needed
      if (listing) {
        const bought = Math.min(needed, listing.units)
        purchases.push({ item: listing.item, quantity: bought, total: bought * listing.price })
        remaining -= bought
      }
      if (!remaining) continue
      const flow = firstRecipe.get(id)
      if (!flow) missing.push({ item: products.get(id)?.name || id, quantity: remaining })
      else {
        const runs = Math.ceil(remaining / flow.get(id)!)
        for (const [input, amount] of flow)
          if (amount < 0) demand.set(input, (demand.get(input) ?? 0) - runs * amount)
      }
    }
    return { purchases, missing, approximate: true }
  }
  for (const [action, amount] of solution.variables) {
    const count = Math.round(amount)
    if (action.type === 'buy') purchases.push({ item: action.item, quantity: count, total: count * action.price })
    if (action.type === 'missing') missing.push({ item: action.item, quantity: count })
  }
  return { purchases, missing }
}
