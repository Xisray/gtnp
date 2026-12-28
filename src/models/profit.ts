import type { Allocation } from '../missionPlan'
import type { Credits, ItemId, MissionId, RecipeId, ServerId, TimestampMs } from './gtn'
import type { ItemStack } from './crew'

export type Acquisition =
  | { type: 'buy'; unitPrice: Credits | null; availableUnits: number | null }
  | { type: 'craft'; recipeId: RecipeId; units: number; assumed: boolean; runs: number; inputs: AcquisitionStep[] }
  | {
    type: 'mission'
    lines: Allocation[]
    missionId: MissionId
    assumed: boolean
    expectedRuns: number | null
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
  salePriceBasis: 'market'
  saleUnitPrice: Credits | null
  assumptions: string[]
}

export interface ProfitEstimate {
  scenario: ProfitScenario
  cost: Credits | null
  netRevenue: Credits | null
  totalTimeMs: number | null
  crewTimeMs: number | null
  exact: boolean
  assumedYield: boolean
  profitPerBatch: Credits | null
  profitPerUnit: Credits | null
  profitPerHour: Credits | null
  missing: {
    itemId: ItemId
    field: 'price' | 'supply' | 'source' | 'time' | 'yield'
    reason: string
  }[]
}
