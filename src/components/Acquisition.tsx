import { CrewPlan } from './CrewPlan'
import { ProfitPotential } from './ProfitPotential'
import { Input } from './Input'
import { availablePaths, meetsLevel, selectPath } from '../paths'
import { formatDuration } from '../duration'
import { missionMatch } from '../materials'
import { MissionCard } from './MissionCard'
import { useState } from 'react'
import type { Book, Data, Product } from '../data'
import type { Mission, MissionSupplement, Recipe } from '../models/crew'
import type { ProfitEstimate } from '../models/profit'
import { MaterialTree, ItemIcon, ItemTooltip } from './MaterialTree'
import { Tooltip } from './Tooltip'
import { formatPeriod } from './marketHistory'
import { acquisitionPlan, estimate, outputUnits, unitSale, type Settings } from '../profit'
import { Button } from './Button'
import { fmt, color } from '../columns'
import { RewardEditor } from './RewardEditor'

export type Context = {
  data: Data
  item: Product
  book?: Book
  settings: Settings
  changeCrew: (n?: number) => void
  changeQuantity: (n?: number) => void
  changeYield: (id: string, n?: number) => void
  choose: (item: string, path: string) => void
  save: (note: MissionSupplement) => void
  open: (id: string) => void
}
function Count({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string
  value?: number
  placeholder: string
  onChange: (value?: number) => void
}) {
  return (
    <Input
      label={label}
      type="number"
      min={1}
      placeholder={placeholder}
      clearable
      className="w-40"
      value={value ?? ''}
      onChange={(v) => {
        if (!v || (Number.isSafeInteger(+v) && +v > 0)) onChange(v ? +v : undefined)
      }}
    />
  )
}

function Result({ value, ctx, recipe }: { value: ProfitEstimate; ctx: Context; recipe: Recipe }) {
  const { data } = ctx
  const { scenario: s, cost, crewTimeMs, profitPerBatch, profitPerUnit, profitPerHour, missing } = value
  const issues = new Map<string, Set<string>>()
  for (const { reason, itemId } of missing) {
    const names = issues.get(reason) ?? new Set<string>()
    names.add(data.products.get(itemId)?.name ?? 'Unknown item')
    issues.set(reason, names)
  }
  const title = s.strategy === 'buy-inputs' ? 'Buy inputs' : 'Self supply'
  return (
    <div className="rounded-md border border-[#195473] bg-[#000d18] px-3 py-2 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <Tooltip text={s.assumptions.join(' · ')}>
          <button
            type="button"
            className="cursor-help font-bold text-white underline decoration-[#5596af] decoration-dotted underline-offset-4"
          >
            {title}
          </button>
        </Tooltip>
        {profitPerHour != null && (
          <strong className={profitPerHour < 0 ? 'text-[#ff9285]' : 'text-[#75eab0]'}>
            {fmt(profitPerHour)} ¤ / hour
          </strong>
        )}
      </div>
      {profitPerBatch != null && (
        <dl className="mt-2 grid grid-cols-2 gap-2 border-t border-[#16364c] pt-2">
          {(
            [
              ['Profit / batch', profitPerBatch],
              ['Profit / unit', profitPerUnit],
            ] as const
          ).map(([label, n]) => (
            <div key={label}>
              <dt className="text-xs text-[#95bdd3]">{label}</dt>
              <dd className="text-base text-[#ffce69]">{fmt(n)} ¤</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-[13px] text-[#98c5dc]">
        {cost != null && <span>Cost {fmt(cost)} ¤</span>}
        {crewTimeMs != null && (
          <span>
            {!value.exact && '≈ '}
            {formatDuration(crewTimeMs)} / batch
          </span>
        )}
      </div>
      <ProfitPotential ctx={ctx} root={recipe} strategy={s.strategy} />
      {missing.length > 0 && (
        <details className="mt-2 text-[13px] text-amber-200">
          <summary className="cursor-pointer hover:text-white">
            {profitPerBatch == null ? 'Estimate unavailable' : 'Incomplete estimate'} · Missing data
          </summary>
          {Array.from(issues, ([reason, names]) => (
            <p key={reason} className="mt-2">
              <strong>{reason}</strong>
              <br />
              <span className="text-[#bfdaeb]">{Array.from(names).join(', ')}</span>
            </p>
          ))}
        </details>
      )}
    </div>
  )
}
export function Acquisition(ctx: Context & { profit: boolean }) {
  const { profit } = ctx
  const { data, item, settings: s, book, open, choose } = ctx
  const { id } = item
  const [showUses, setShowUses] = useState(false)
  const [editing, set] = useState<Mission>()
  const recipes = s.index.outputs.get(id) ?? [],
    used = s.index.inputs.get(id) ?? [],
    confirmed = s.index.drops.get(id) ?? []
  const suggestions = data.crew.missions.flatMap((m) => {
    if (confirmed.includes(m)) return []
    const match = missionMatch(item, m)
    return match ? [{ m, match }] : []
  })
  const missions = [...confirmed.map((m) => ({ m, match: undefined })), ...suggestions]
  const locations = data.crew.locations.filter((l) => l.itemId === id)
  const eligible = availablePaths(id, s.index, s.levels)
  const paths = eligible.length
    ? eligible
    : suggestions.map((x) => x.m).filter((m) => !m.deprecated && meetsLevel(m, s.levels))
  const price = book?.rows.get(id)?.market
  const sale = price == null ? null : unitSale(price)
  const active = selectPath(paths, s.paths[id])
  function link(target: string) {
    return (
      <button className="text-[#72dafd] underline" onClick={() => open(target)}>
        {data.products.get(target)?.name ?? 'Unknown item'}
      </button>
    )
  }
  function select(path: (typeof paths)[number]) {
    if (path.deprecated) return null
    if (!meetsLevel(path, s.levels))
      return 'output' in path && <span className="text-amber-200">Above your level</span>
    if (!paths.includes(path)) return null
    if (active === path) return <strong className="text-[#75eab0]">Selected</strong>
    return <Button onClick={() => choose(id, path.id)}>Use path</Button>
  }
  return (
    <section className="mb-4 space-y-2 border-y border-[#164d6e] py-3 wrap-anywhere text-[#b2eaff]">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="font-bold text-[#ffbb29] uppercase">{profit ? 'Estimated profit' : 'Acquisition'}</h4>
        {book && (
          <span className="text-[13px] text-[#9bc6df]">
            {book.server.name} · {formatPeriod.format(book.server.asOf)} UTC
          </span>
        )}
      </div>
      {(recipes.length > 0 || missions.length > 0) && (
        <div className="flex flex-wrap items-end gap-3">
          <Count
            label="Quantity needed"
            placeholder="One batch"
            value={s.quantities?.[id]}
            onChange={ctx.changeQuantity}
          />
          <Count label="Companions" placeholder="∞" value={s.companions} onChange={ctx.changeCrew} />
          <p className="text-xs text-[#95bdd3]">
            Blank means unlimited companions. Hourly profit uses crew time.
          </p>
        </div>
      )}
      {!profit && active && <CrewPlan ctx={ctx} root={active} />}
      {profit && sale && (
        <dl className="flex flex-wrap gap-x-8 gap-y-2 rounded-md border border-[#195473] bg-[#000d18] px-3 py-2 tabular-nums">
          <div>
            <dt className="text-xs text-[#95bdd3]">List at Market / unit</dt>
            <dd className="font-bold text-[#ffce69]">{fmt(price)} ¤</dd>
          </div>
          <div>
            <dt className="text-xs text-[#95bdd3]">GTN tax</dt>
            <dd>{sale.tax}%</dd>
          </div>
          <div>
            <dt className="text-xs text-[#95bdd3]">You receive / unit</dt>
            <dd className="font-bold text-[#75eab0]">{fmt(sale.payout)} ¤</dd>
          </div>
        </dl>
      )}
      {s.paths[id] && <Button onClick={() => choose(id, '')}>Restore automatic path</Button>}
      {profit && !book && <p>Choose a server above for prices and profit estimates.</p>}
      {recipes.map((r) => {
        const own = book && estimate(id, book, s, 'self-supply', r)
        const timing = own ?? acquisitionPlan(id, undefined, s, 'self-supply', r)
        const plan = 'scenario' in timing ? timing.scenario.plan : timing.plan
        const solo = 'time' in timing ? timing.time : timing.totalTimeMs
        if (plan.source.type !== 'craft') return null
        const { runs, units } = plan.source
        const extra = runs * units - plan.quantity
        return (
          <article
            key={r.id}
            className="space-y-3 rounded-lg border border-[#164d6e] bg-[#031323] p-3 max-sm:p-2"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#18405a] pb-2">
              <strong className="text-base text-white">
                {data.crew.skills.find((skill) => skill.id === r.skillId)?.name} {r.skillLevel}
              </strong>
              <span>
                ×{units} per craft · {formatDuration(r.timeMs)} each
              </span>
              {r.deprecated && <span className="text-amber-200">Deprecated</span>}
              {r.sources.map((x, i) => (
                <span key={i} className="text-[#95bdd3]">
                  Learn via {x.type}{' '}
                  {'itemId' in x ? link(x.itemId) : x.type === 'trainer' ? fmt(x.cost) + ' ¤' : ''}
                </span>
              ))}
              {select(r)}
            </div>
            {!r.output.quantity && (
              <div className="flex flex-wrap items-end gap-3 text-amber-200">
                <Count
                  label="Observed output"
                  value={s.craftYields?.[r.id]}
                  placeholder="1 per craft"
                  onChange={(n) => ctx.changeYield(r.id, n)}
                />
                {plan.source.assumed
                  ? 'Unknown output · Assuming 1 item per craft'
                  : 'Using your recorded output per craft'}
              </div>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded bg-[#000d18] p-2 tabular-nums">
              <strong className="text-white">
                {fmt(runs)} × craft · {fmt(plan.quantity)} needed
              </strong>
              {extra > 0 && <span>{fmt(extra)} extra excluded from sales</span>}
              <span>
                Solo total <strong>{formatDuration(solo)}</strong>
              </span>
              <span>
                Crew ({s.companions == null ? '∞' : fmt(s.companions)}){' '}
                <strong>
                  {timing.crewTimeMs != null && !timing.exact && '≈ '}
                  {formatDuration(timing.crewTimeMs)}
                </strong>
              </span>
              {solo == null && (
                <span className="text-amber-200">
                  Missing source, duration or usable yield · Check components
                </span>
              )}
              {timing.crewTimeMs != null && !timing.exact && (
                <span className="text-amber-200">A faster schedule may exist</span>
              )}
            </div>
            <div>
              {!profit && (
                <div className="min-w-0">
                  <h5 className="mb-2 font-sans text-base font-bold text-[#ffbb29]">Required components</h5>
                  {plan.source.type === 'craft' && (
                    <MaterialTree ctx={ctx} steps={plan.source.inputs} runs={runs} />
                  )}
                </div>
              )}
              {profit && book && own && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <h5 className="font-sans text-base font-bold text-[#ffbb29]">Estimated profit</h5>
                    <span className="text-[13px]">Payout / batch {fmt(own.netRevenue)} ¤</span>
                  </div>
                  <div className="grid items-start gap-3 md:grid-cols-2">
                    <Result ctx={ctx} recipe={r} value={estimate(id, book, s, 'buy-inputs', r)} />
                    <Result ctx={ctx} recipe={r} value={own} />
                  </div>
                </div>
              )}
            </div>
          </article>
        )
      })}
      {missions.length > 0 && (
        <div className="space-y-2">
          <h5 className="font-sans text-base font-bold text-[#ffbb29]">
            Crew missions ({fmt(missions.length)})
          </h5>
          {suggestions.length > 0 && (
            <p className="text-[13px] text-[#9bc6df]">
              Matched by reward name or type. Record a normal run to estimate unpublished drops.
            </p>
          )}
          {missions.map(({ m, match }, i) => (
            <MissionCard
              key={m.id}
              ctx={ctx}
              m={m}
              profit={profit}
              match={match}
              expanded={active ? active.id === m.id : i === 0}
              selection={select(m)}
              edit={() => set(m)}
            />
          ))}
        </div>
      )}
      {editing && <RewardEditor ctx={ctx} m={editing} close={() => set(undefined)} />}
      {!profit && locations.length > 0 && (
        <details className="rounded-md border border-[#164d6e] bg-[#031323]">
          <summary className="cursor-pointer rounded-md bg-[#001c2e] px-3 py-2 hover:text-white">
            Gathering locations ({fmt(locations.length)})
          </summary>
          <div className="grid gap-2 p-2 sm:grid-cols-2 lg:grid-cols-3">
            {locations.map((l) => (
              <a
                key={l.pointId}
                target="_blank"
                rel="noreferrer"
                href={l.detailUrl}
                className="rounded border border-[#23485f] bg-[#00080e] p-2 hover:border-cyan-300"
              >
                <strong className="block text-[#6cdafa]">{l.areaName} ↗</strong>
                <span className="block">
                  {item.skillName ?? l.skillId}
                  {!meetsLevel(l, s.levels) && ' · Unavailable at your level'}
                  {l.requiredRank != null && ' · Rank ' + l.requiredRank}
                </span>
                <span className="text-xs text-[#9bc6df]">
                  X {fmt(l.coordinates.x)} · Y {fmt(l.coordinates.y)} · Z {fmt(l.coordinates.z)}
                </span>
              </a>
            ))}
          </div>
        </details>
      )}
      {!profit && used.length > 0 && (
        <details
          className="overflow-hidden rounded-md border border-[#164d6e] bg-[#031323]"
          onToggle={(e) => setShowUses(e.currentTarget.open)}
        >
          <summary className="cursor-pointer bg-[#001c2e] px-3 py-2 hover:text-white">
            Ingredient in {fmt(used.length)} recipes
          </summary>
          {showUses && (
            <ul className="grid gap-2 border-t border-[#164d6e] p-2 sm:grid-cols-2 lg:grid-cols-3">
              {used.map((r) => {
                const product = data.products.get(r.output.itemId)
                const skill = data.crew.skills.find((s) => s.id === r.skillId)
                return (
                  <li key={r.id} className="flex min-w-0">
                    <ItemTooltip
                      ctx={ctx}
                      item={product}
                      extra={
                        <span className="block">
                          {skill?.name} {r.skillLevel} · Output ×{outputUnits(r, s)}
                          {!r.output.quantity && !s.craftYields?.[r.id] && ' (assumed)'}
                        </span>
                      }
                    >
                      <button
                        type="button"
                        onClick={() => open(r.output.itemId)}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-md border border-[#23485f] bg-[#00080e] p-2 text-left hover:border-cyan-300 hover:bg-[#041924] focus-visible:outline-cyan-300"
                      >
                        <ItemIcon item={product} compact />
                        <span className="min-w-0 wrap-anywhere">
                          <strong
                            className="block leading-tight"
                            style={{ color: color(product?.quality ?? null) }}
                          >
                            {product?.name ?? r.name}
                          </strong>
                          <span className="text-xs text-[#8ac7e3]">
                            {skill?.name} {r.skillLevel}
                            {r.deprecated && ' · Deprecated'}
                          </span>
                        </span>
                      </button>
                    </ItemTooltip>
                  </li>
                )
              })}
            </ul>
          )}
        </details>
      )}
      {!recipes.length && !missions.length && (!locations.length || profit) && (
        <p className="text-[13px] text-[#9bc6df]">No crafting, mission or gathering data for this item.</p>
      )}
    </section>
  )
}
