import { writeFile, mkdir } from 'node:fs/promises'
const site = 'https://swtor.jedipedia.net'
const files = 'https://swtorfiles.jedipedia.net'
const warnings = []
async function load(url, html = false) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw Error(String(r.status))
      return html ? await r.text() : await r.json()
    } catch (e) {
      if (attempt === 2) throw Error(url + ' ' + e)
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
  }
}
async function optional(url) {
  try {
    return await load(url)
  } catch (e) {
    warnings.push(url)
    console.warn(e.message)
  }
}
const page = await load(site + '/en/crew-skills', true)
const patch = page.match(/data-crumb-patch="([\w.]+)"/)?.[1]
if (!patch) throw Error('Missing crew patch')
const skills = [],
  recipes = [],
  missions = [],
  locations = [],
  items = {}
const ajax = (type, skill = '') =>
  site + '/ajax/getCrafting' + type + '.php?patch=' + patch + '&lang=en' + (skill ? '&skill=' + skill : '')
const materials = await optional(ajax('Materials'))
function add(id, { name, icon, quality, href, rating, itemLevel }) {
  if (!id) return
  const item = (items[id] ??= {})
  item.name ??= name
  item.iconUrl ??= icon?.startsWith('https://') ? icon : icon && files + '/icons/52/' + icon + '.png'
  item.quality ??= quality
  if (href?.startsWith('/en/itm/')) item.detailUrl = site + href
  item.itemLevel ??= itemLevel
  item.rating ??= rating
}
for (const [id, m] of Object.entries(materials?.materials ?? {})) add(id, m)
function drops(rows) {
  return (
    rows?.map(({ id, amount, percent }) => {
      const range = /^(\d+)(?:[–-](\d+))?$/.exec(amount)
      return {
        itemId: id,
        amount,
        percent,
        minQuantity: range ? +range[1] : null,
        maxQuantity: range ? +(range[2] ?? range[1]) : null,
        dropProbability: /^[\d.]+%$/.test(percent) ? parseFloat(percent) / 100 : null,
      }
    }) ?? null
  )
}
const maps = new Map(),
  slugs = new Map()
for (const skillId of 'archaeology bioanalysis scavenging slicing armormech armstech artifice biochem cybertech synthweaving diplomacy investigation treasure-hunting underworld-trading'.split(
  ' ',
)) {
  const skill = await load(files + '/data/crafting/' + patch + '/en/' + skillId + '.json')
  console.log(patch, skillId, skill.recipes.length, skill.missions.length)
  skills.push({ id: skillId, name: skill.name, type: skill.type, iconUrl: null })
  for (const r of skill.recipes) {
    if (!r.itemId) continue
    add(r.itemId, r)
    for (const m of r.materials) add(m.id, m)
    const { id, name, fqn, timeMs, skillLevel, ranks, deprecated } = r
    recipes.push({
      id,
      name,
      fqn,
      timeMs,
      skillLevel,
      ranks,
      deprecated,
      skillId,
      output: { itemId: r.itemId, quantity: r.quantity },
      materials: r.materials.map(({ id, quantity }) => ({ itemId: id, quantity })),
      sources: r.sources.map((s) => (s.id ? { type: s.type, itemId: s.id } : s)),
    })
  }
  if (!skill.missions.length) continue
  const rewards = await optional(ajax('MissionRewards', skillId))
  for (const [id, m] of Object.entries(rewards?.items ?? {})) {
    add(id, m)
    if (m.href) slugs.set(m.href, slugs.has(m.href) && slugs.get(m.href) !== id ? null : id)
  }
  for (const { outcomes, discoveries, faction, ...m } of skill.missions) {
    const d = rewards?.missions[m.id]
    const packages = Object.fromEntries(
      Object.entries(outcomes).map(([k, v]) => [
        k,
        v.map((x) => ({ packageId: x.package, text: x.text, weight: x.weight })),
      ]),
    )
    missions.push({
      ...m,
      skillId,
      packages,
      factionId: faction,
      discoveryItemIds: discoveries.map((x) => x.id),
      drops: d ? { normal: drops(d.normal), exceptional: drops(d.exceptional) } : null,
    })
  }
  if (skill.type !== 'gathering') continue
  const g = await optional(ajax('Gathering', skillId))
  if (!g) continue
  for (const a of g.areas) maps.set(a.id, g.revision)
  for (const m of g.materials) {
    const id = slugs.get(m.href)
    if (id && items[id].name === m.name)
      Object.assign(items[id], {
        description: m.description,
        grade: m.grade,
        kind: m.description?.match(/Grade \d+ ([^.]+)/)?.[1],
        skillId,
      })
  }
}
const seen = new Set()
for (const [areaId, revision] of maps) {
  const area = await optional(files + '/data/crafting/' + revision + '/gathering/' + areaId + '.json')
  for (const map of area?.maps ?? [])
    for (const point of map.points)
      for (const m of point.materials ?? []) {
        const itemId = slugs.get('/en/itm/' + m.id)
        if (!itemId || items[itemId].name !== m.name || seen.has(itemId + areaId)) continue
        seen.add(itemId + areaId)
        const { x, y, z, room, rank, skill, id } = point
        locations.push({
          itemId,
          skillId: skill,
          snapshotPatch: area.patch,
          areaId,
          areaName: area.name,
          mapId: map.id,
          pointId: id,
          room,
          coordinates: { x, y, z },
          requiredRank: rank,
          materialSlug: m.id,
          detailUrl: map.image,
        })
      }
}
console.log(recipes.length, missions.length, locations.length, warnings.length)
await mkdir('public', { recursive: true })
await writeFile(
  'public/crew.json',
  JSON.stringify({
    patch,
    skills,
    recipes,
    missions,
    items,
    locations,
    language: 'en',
    otherSources: [],
    warnings,
  }),
)
