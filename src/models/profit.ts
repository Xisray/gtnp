import type { Credits, ItemId, MissionId, RecipeId, ServerId, TimestampMs } from './gtn'
import type { ItemStack } from './crew'

export type Acquisition =
  | { type: 'buy'; unitPrice: Credits | null; availableUnits: number | null }
  | { type: 'craft'; recipeId: RecipeId; runs: number; inputs: AcquisitionStep[] }
  | {
    type: 'mission'
    missionId: MissionId
    expectedRuns: number | null
    failureProbability: number | null
    criticalGivenSuccess: number | null
    // Yield of the item in this acquisition step only.
    expectedUnitsPerRun: number | null
    userSampleSize: number | null
  }
  | { type: 'gather' | 'quest' | 'loot' | 'vendor'; cost: Credits | null; timeMs: number | null }
  | { type: 'unknown' }

export interface AcquisitionStep extends ItemStack {
  source: Acquisition
}

export interface ProfitScenario {
  serverId: ServerId
  asOf: TimestampMs
  patch: string
  strategy: 'buy-inputs' | 'self-supply'
  // The root item is the only item sold in this scenario.
  plan: AcquisitionStep
  salePriceBasis: 'lowest' | 'market' | 'median7d' | 'median30d'
  saleUnitPrice: Credits | null
  saleFees: Credits | null
  assumptions: string[]
}

export interface ProfitEstimate {
  scenario: ProfitScenario
  cost: Credits | null
  netRevenue: Credits | null
  totalTimeMs: number | null
  profitPerBatch: Credits | null
  profitPerUnit: Credits | null
  profitPerHour: Credits | null
  missing: {
    itemId: ItemId
    field: 'price' | 'supply' | 'source' | 'time' | 'yield' | 'probability' | 'fees'
    reason: string
  }[]
}
