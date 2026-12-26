// Jedipedia IDs exceed Number.MAX_SAFE_INTEGER. Keep the original decimal strings.
export type ItemId = string
export type RecipeId = string
export type MissionId = string
export type ServerId = string
export type SkillId = string
export type Credits = number
export type TimestampMs = number

export interface Server {
  id: ServerId
  name: string
  asOf: TimestampMs
  listed: number
  units: number
}

export interface Item {
  id: ItemId
  fqn: string | null
  name: string | null
  iconUrl: string | null
  quality: number | null
  level: number | null
  itemLevel: number | null
  rating: number | null
  categoryId: number | null
  subcategoryId: number | null
  vendor: Credits | null
  description: string | null
  grade: number | null
  // E.g. Power Crystal. Independent of the GTN category.
  kind: string | null
  detailUrl: string | null
}

export interface Taxonomy {
  revision: string
  categories: { id: number; name: string; subcategoryIds: number[] }[]
  subcategories: Record<number, string>
}

export interface Sales {
  sold7d: number | null
  median7d: Credits | null
  sold30d: number | null
  median30d: Credits | null
}

export interface ServerQuote extends Sales {
  itemId: ItemId
  serverId: ServerId
  asOf: TimestampMs
  // null for an item with sales but no current listing.
  listing: {
    units: number
    lowest: Credits
    market: Credits | null
    changedAt: TimestampMs | null
  } | null
  lastSoldAt: TimestampMs | null
  lastMedian: Credits | null
}

export interface AllServersQuote extends Sales {
  itemId: ItemId
  fqn: string | null
  units: number | null
  lowest: Credits | null
  lowestServerId: ServerId | null
  highest: Credits | null
  market: Credits | null
}

export interface SalePeriod {
  itemId: ItemId
  serverId: ServerId
  time: TimestampMs
  low: Credits
  median: Credits
  high: Credits
  sold: number
}
