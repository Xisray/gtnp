import type { Credits, ItemId, MissionId, RecipeId, SkillId } from './gtn'

export interface CrewSkill {
  id: SkillId
  name: string
  type: 'crafting' | 'gathering' | 'mission'
  iconUrl: string | null
}

interface Activity {
  skillId: SkillId
  name: string
  fqn: string
  skillLevel: number
  ranks: { yellow: number; green: number; grey: number }
  timeMs: number | null
  deprecated: boolean
}

export interface ItemStack {
  itemId: ItemId
  quantity: number
}

export type RecipeSource =
  | { type: 'starter' }
  | { type: 'trainer'; cost: Credits | null; packages: string[] }
  | { type: 'schematic-item' | 'reverse-engineering'; itemId: ItemId }

export interface Recipe extends Activity {
  id: RecipeId
  timeMs: number
  output: { itemId: ItemId; quantity: number | null }
  materials: ItemStack[]
  sources: RecipeSource[]
}

export interface MissionDrop {
  itemId: ItemId
  // Preserve the published ranges and percentages even if parsing is incomplete.
  amount: string | null
  percent: string | null
  minQuantity: number | null
  maxQuantity: number | null
  dropProbability: number | null
}

// A suggested match can prefill the reward editor before any runs are recorded.
export interface MissionCandidate {
  missionId: MissionId
  itemId: ItemId
  evidence: ('skill' | 'grade' | 'kind' | 'reward-text')[]
}

export interface MissionRun {
  id: string
  outcome: 'normal' | 'exceptional' | 'failure' | 'unknown'
  // An explicit zero records a missed drop. Omitted items are unknown.
  rewards: ItemStack[]
}

export interface MissionSupplement {
  missionId: MissionId
  patch: string
  // Use only when the catalog has no duration for this mission.
  timeMs: number | null
  runs: MissionRun[]
}

interface RewardPackage {
  packageId: string
  weight: number
  text: string
}

export interface Mission extends Activity {
  id: MissionId
  description: string | null
  grade: number
  tier: number
  cost: Credits
  rewardText: string | null
  factionId: string | null
  unlockable: boolean
  discoveryItemIds: ItemId[]
  alignment: Record<'light' | 'dark' | 'lightCritical' | 'darkCritical', number | null>
  packages: { success: RewardPackage[]; critical: RewardPackage[] }
  // Observed drops are conditional on the outcome. Missing observations are null.
  drops: { normal: MissionDrop[] | null; exceptional: MissionDrop[] | null } | null
}

export interface GatheringLocation {
  skillId: SkillId
  snapshotPatch: string
  areaId: string
  areaName: string
  mapId: string
  pointId: string
  room: string | null
  coordinates: { x: number; y: number; z: number }
  requiredRank: number | null
  // The gathering API uses a slug, which may have no verified GTN match.
  materialSlug: string
  itemId: ItemId | null
  detailUrl: string
}

export interface OtherSource {
  itemId: ItemId
  type: 'quest' | 'vendor' | 'loot' | 'other'
  name: string
  referenceUrl: string | null
  quantity: number | null
  cost: Credits | null
  timeMs: number | null
}

export interface CrewCatalog {
  patch: string
  language: string
  skills: CrewSkill[]
  recipes: Recipe[]
  missions: Mission[]
  locations: GatheringLocation[]
  otherSources: OtherSource[]
}
