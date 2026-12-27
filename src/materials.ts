import type { Mission } from './models/crew'
import type { Product } from './data'

type Material = { kind?: string; skillId?: string; grade?: number }

const families: Record<string, [string, string]> = {
  'arc.tablet': ['Artifact Fragment', 'archaeology'],
  'arc.urn': ['Artifact Fragment', 'archaeology'],
  'sca.synth': ['Scavenged Compound', 'scavenging'],
  'sca.scrap': ['Scavenged Metal', 'scavenging'],
  'bio.compound': ['Biochemical Compound', 'bioanalysis'],
  'sli.tech_part': ['Sliced Tech Part', 'slicing'],
  'sli.sliced_tech_part': ['Sliced Tech Part', 'slicing'],
  'tre.crystal': ['Gemstone', 'treasure-hunting'],
  'inv.mesh': ['Researched Compound', 'investigation'],
  'und.bar': ['Underworld Metal', 'underworld-trading'],
  // Older fabric and medical supply FQNs use the opposite mission skill prefix.
  'und.fabric': ['Luxury Fabric', 'underworld-trading'],
  'dip.fabric': ['Luxury Fabric', 'underworld-trading'],
  'und.hypo': ['Medical Supplies', 'diplomacy'],
  'dip.hypo': ['Medical Supplies', 'diplomacy'],
  'supplement.rawsynth': ['Crafting Material', 'archaeology'],
  'supplement.flux': ['Flux', 'scavenging'],
  'supplement.hypo': ['Medical Equipment', 'bioanalysis'],
}

const legacyGrades: Record<string, number> = {
  '02': 1,
  '03': 2,
  '04': 3,
  '05': 4,
  '06': 5,
  end01: 6,
  '10': 7,
  '11': 8,
}

function gradeOf(family: string, suffix: string) {
  const grade = suffix.match(/(?:^|_)grade_?(\d+)(?:_|$)/)
  if (grade) return Number(grade[1])
  const code = suffix.match(/^(?:harvest|mission|vendor)_(end01|\d{2})[a-z]?(?:_|$)/)?.[1]
  if (!code) return
  if (family === 'arc.tablet' && ['02', '03', '05'].includes(code)) return Number(code)
  if (family === 'arc.crystal' && suffix === 'harvest_04c_clear') return 4
  if (family === 'bio.sample' && suffix === 'harvest_03d') return 3
  if (family === 'supplement.hypo' && suffix === 'vendor_02b') return 2
  if (family === 'supplement.flux' && code === '03') return 3
  if (family === 'supplement.flux' && code === '05') return 5
  return legacyGrades[code]
}

// Legacy Bioanalysis uses the same "sample" path for both material types.
const compounds = new Set(['02b', '03b', '03d', '05d', '06a', 'end01b', '10b', '11a'])

export function parseMaterial(fqn?: string | null): Material {
  if (!fqn || !(fqn.startsWith('itm.mat.') || fqn.startsWith('itm.gen.'))) return {}
  const [, group, skill, category, type] = fqn.split('.')
  const suffix = fqn.slice(fqn.lastIndexOf('.') + 1)
  if (group === 'gen') {
    if (category !== 'combo_mat') return {}
    return { kind: 'Crafting Component', skillId: skill, grade: gradeOf('', suffix) }
  }
  if (skill === 'blueprint') return { kind: 'Crafting Component' }
  if (skill !== 'craft') return {}
  const family = category + '.' + type
  const grade = gradeOf(family, suffix)
  if (family === 'arc.crystal') {
    const clear = suffix.split('_').includes('clear')
    return { kind: clear ? 'Power Crystal' : 'Color Crystal', skillId: 'archaeology', grade }
  }
  if (family === 'bio.sample') {
    const compound = compounds.has(suffix.replace(/^harvest_/, ''))
    return { kind: compound ? 'Biochemical Compound' : 'Biochemical Sample', skillId: 'bioanalysis', grade }
  }
  if (families[family]) {
    const [kind, skillId] = families[family]
    return { kind, skillId, grade }
  }
  if (category === 'endgame' || family === 'supplement.command') return { kind: 'Endgame Material', grade }
  if (family === 'sca.bar') return { kind: 'Obsolete Material' }
  if (family === 'drop.augment_slot_fragment') return { kind: 'Augmentation Slot Component' }
  if (category === 'drop') return { kind: 'Loot' }
  return grade ? { grade } : {}
}

// Jedipedia item IDs distinguish duplicate names and the two versions of Pickled Space Worm.
function ossus(slug: string, part: string) {
  return {
    kind: 'Ossus Crafting Material',
    fqn: 'itm.mat.craft.drop.endgame.ossus.' + part,
    detailUrl: 'https://swtor.jedipedia.net/en/itm/forgotten-' + slug,
    vendor: 178,
  }
}

export const materialDetails: Record<
  string,
  Material & {
    fqn: string
    detailUrl: string
    vendor: number
    description?: string
  }
> = {
  '16140924132617792854': ossus('bindings', 'armor_lower_part'),
  '16141087360032670724': ossus('strand', 'armor_upper_part'),
  '16141043024267381445': ossus('memento', 'armor_supplementary_part'),
  '16141131509303367615': ossus('curio', 'accessory_part'),
  '16141024959142641441': ossus('transformer', 'weapon_part'),
  '16141020474498037656': {
    kind: 'Obsolete Material',
    skillId: 'archaeology',
    fqn: 'itm.mat.craft.arc.crystal.prototype.harvest_end01a_clear',
    detailUrl: 'https://swtor.jedipedia.net/en/itm/obsolete-material-31',
    description: 'Retired Archaeology material. Can be sold to a vendor.',
    vendor: 30,
  },
  '16141009717248233510': {
    kind: 'Healing Consumable',
    fqn: 'itm.potion.food.ooc_regen_tier05',
    detailUrl: 'https://swtor.jedipedia.net/en/itm/pickled-space-worm',
    description: 'Sold by cantina bartenders for 700 ¤. Use the unbound version for crafting.',
    vendor: 70,
  },
}

function normalized(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Text matches allow recording runs but never supply probabilities or quantities.
export function missionMatch(
  item: Pick<Product, 'name' | 'kind' | 'grade' | 'skillId'>,
  mission: Pick<Mission, 'skillId' | 'grade' | 'rewardText'>,
): 'name' | 'type' | undefined {
  if (!mission.rewardText || item.skillId !== mission.skillId || item.grade !== mission.grade) return
  const reward = normalized(mission.rewardText)
  const name = normalized(item.name ?? '')
  const baseName = name.replace(/^(standard|premium|prototype|artifact|legendary) /, '')
  const text = ' ' + reward + ' '
  if (name && (text.includes(' ' + name + ' ') || text.includes(' ' + baseName + ' '))) return 'name'
  if (!item.kind) return
  const kind = normalized(item.kind)
  if (kind && (text.includes(' ' + kind + ' ') || text.includes(' ' + kind + 's '))) return 'type'

  // Later grades use different labels for the same mission skill.
  if (item.skillId === 'diplomacy' && kind === 'medical supplies' && reward.includes('medical equipment'))
    return 'type'
  if (
    item.skillId === 'underworld-trading' &&
    kind === 'luxury fabric' &&
    /underworld (metals and )?fabrics/.test(reward)
  )
    return 'type'
  if (
    item.skillId === 'archaeology' &&
    (kind === 'power crystal' || kind === 'color crystal') &&
    /grade \d+ crystals and artifact fragments/.test(reward)
  )
    return 'type'
}
