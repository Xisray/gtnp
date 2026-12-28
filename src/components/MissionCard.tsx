import type { ReactNode } from 'react'
import { ProfitPotential } from './ProfitPotential'
import { Checkbox } from './Checkbox'
import { available, meetsLevel } from '../paths'
import { formatDuration } from '../duration'
import type { Mission, MissionDrop } from '../models/crew'
import type { Context } from './Acquisition'
import { acquisitionPlan, estimate, expected, unitSale } from '../profit'
import { color, fmt } from '../columns'
import { Button } from './Button'
import { ItemIcon, ItemTooltip } from './MaterialTree'
import { Tooltip } from './Tooltip'

function Reward({ ctx, id, drop }: { ctx: Context; id: string; drop?: MissionDrop }) {
  const item = ctx.data.products.get(id)
  const current = id === ctx.item.id
  const content = (
    <>
      <ItemIcon item={item} compact />
      <span className="min-w-0 flex-1">
        <strong className="block leading-tight" style={{ color: color(item?.quality ?? null) }}>
          {item?.name ?? 'Unknown item'}
        </strong>
        <span className="block text-[13px] text-[#7fd7f5]">
          {drop ? 'Drop chance ' + (drop.percent ?? 'unknown') : 'No published drop data'}
        </span>
      </span>
      {drop?.amount && <strong className="text-base text-white">×{drop.amount}</strong>}
    </>
  )
  const style =
    'flex min-w-0 flex-1 items-center gap-2 rounded-md border border-[#254860] bg-[#00080e] p-2 text-left'
  return (
    <div className="flex">
      <ItemTooltip ctx={ctx} item={item}>
        {current ? (
          <span tabIndex={0} className={style}>
            {content}
          </span>
        ) : (
          <button type="button" className={style + ' hover:border-cyan-300'} onClick={() => ctx.open(id)}>
            {content}
          </button>
        )}
      </ItemTooltip>
    </div>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="block min-w-0">
      <span className="block text-xs text-[#90bed6]">{label}</span>
      <strong className="block text-[15px] tabular-nums text-white">{children}</strong>
    </span>
  )
}

export function MissionCard({
  ctx,
  m,
  match,
  expanded,
  selection,
  edit,
}: {
  ctx: Context
  m: Mission
  match?: 'name' | 'type'
  expanded: boolean
  selection: ReactNode
  edit: () => void
}) {
  const { item, settings, data, book, open } = ctx
  const note = settings.notes[m.id]
  const duration = m.timeMs ?? note?.timeMs
  const { units, count, basis } = expected(m, item.id, note)
  const normal = m.drops?.normal ?? []
  const drop = normal.find((d) => d.itemId === item.id)
  const others = normal.filter((d) => d.itemId !== item.id)
  const critical = m.drops?.exceptional ?? []
  const eligible = available(m, settings.levels, settings.unlocked)
  const timing = acquisitionPlan(item.id, book, settings, 'self-supply', m, true)
  const result = book && estimate(item.id, book, settings, 'self-supply', m, timing)
  const { plan } = timing
  const runs = plan.source.type === 'mission' ? plan.source.expectedRuns : null
  const payout =
    result?.scenario.saleUnitPrice == null ? null : unitSale(result.scenario.saleUnitPrice).payout
  const hourly = result?.profitPerHour
  const skill = data.crew.skills.find((s) => s.id === m.skillId)
  return (
    <details open={expanded} className="group/mission rounded-lg border border-[#1e5675] bg-[#031323]">
      <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-lg bg-[#062235] px-3 py-2.5 hover:bg-[#093149] sm:grid-cols-[auto_minmax(0,1fr)_minmax(16rem,42%)]">
        <span aria-hidden className="text-[#63ddff] group-open/mission:rotate-90">
          ▶
        </span>
        <span className="min-w-0">
          <strong className="block text-base text-[#ffce69]">{m.name}</strong>
          <span className="space-y-1.5 text-[13px]">
            {skill?.name} {m.skillLevel} · Tier {m.tier}
            {!meetsLevel(m, settings.levels) && <span className="text-amber-200"> · Above your level</span>}
            {match === 'name' && ' · Named reward'}
            {match === 'type' && ' · Suggested'}
            {m.deprecated && ' · Deprecated'}
            {m.unlockable && (settings.unlocked?.[m.id] ? ' · Unlocked' : ' · Unlock required')}
          </span>
        </span>
        <span className="col-span-2 grid grid-cols-3 gap-2 max-sm:border-t max-sm:border-[#20506b] max-sm:pt-2 sm:col-span-1">
          <Stat label="Run cost">{fmt(m.cost)} ¤</Stat>
          <Stat label="Duration">{formatDuration(duration)}</Stat>
          {eligible && hourly != null && <Stat label="Profit / hour">
            <span className={hourly < 0 ? 'text-[#ff9285]' : 'text-[#75eab0]'}>{fmt(hourly)} ¤</span>
          </Stat>}
        </span>
      </summary>
      <div className="grid items-start gap-3 p-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <h5 className="font-sans text-base font-bold text-[#ffbb29]">Normal success</h5>
            <span className="text-[13px] text-[#9bc6df]">{m.rewardText}</span>
          </div>
          {m.unlockable && (
            <Checkbox label="Mission unlocked" checked={!!settings.unlocked?.[m.id]}
              onChange={checked => ctx.unlock(m.id, checked)} />
          )}
          <Reward ctx={ctx} id={item.id} drop={drop} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Stat label="Yield / normal run">
              {units == null ? 'Unknown' : fmt(units) + (units === 1 ? ' unit' : ' units')}
            </Stat>
            <Stat label="Valid samples">{fmt(count)}</Stat>
            <Button className="border-cyan-600 bg-[#0b4059]" onClick={edit}>
              {note?.runs.length ? 'Edit observations' : 'Record a run'}
            </Button>
          </div>
          {units != null && (
            <p className="text-[13px] text-[#9bc6df]">
              {basis}
              {drop?.dropProbability != null &&
                drop.dropProbability < 1 &&
                ' × ' + fmt(drop.dropProbability * 100) + '% drop chance'}
            </p>
          )}
          {(others.length > 0 || critical.length > 0) && (
            <details className="space-y-1.5 text-[13px]">
              <summary className="cursor-pointer text-[#6cdafa] hover:text-white">
                {others.length && critical.length
                  ? 'Other rewards & critical success'
                  : others.length
                    ? 'Other rewards'
                    : 'Critical success rewards'}
              </summary>
              {others.length > 0 && <p className="my-2">Other normal rewards</p>}
              {others.map((d) => (
                <Reward key={d.itemId} ctx={ctx} id={d.itemId} drop={d} />
              ))}
              {critical.length > 0 && <p className="my-2">Critical success · excluded from estimates</p>}
              {critical.map((d) => (
                <Reward key={d.itemId} ctx={ctx} id={d.itemId} drop={d} />
              ))}
            </details>
          )}
        </div>

        {eligible && <div className="min-w-0 space-y-2 rounded-md border border-[#194460] bg-[#000d18] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tooltip text="The estimate assigns the full mission cost to this item. Adding estimates for different rewards would count that cost twice.">
              <button
                type="button"
                className="cursor-help font-bold text-white underline decoration-[#5596af] decoration-dotted underline-offset-4"
              >
                Estimated profit
              </button>
            </Tooltip>
            {book && (
              <span className="text-[13px] text-[#9bc6df]">Payout / batch {fmt(result?.netRevenue)} ¤</span>
            )}
          </div>
          {runs != null && <p>
            {fmt(runs)} runs · {fmt(plan.quantity)} units for sale
            {timing.crewTimeMs != null && (
              <>
                {' '}
                · Sequential runs {formatDuration(timing.crewTimeMs)}
              </>
            )}
          </p>}
          {result && result.profitPerBatch != null && (
            <>
              <div className="grid grid-cols-2 gap-3 border-y border-[#16364c] py-2">
                <Stat label="Profit / batch">{fmt(result.profitPerBatch)} ¤</Stat>
                <Stat label="Profit / unit">
                  {result.profitPerUnit == null ? '—' : fmt(result.profitPerUnit) + ' ¤'}
                </Stat>
              </div>
              <p className="text-[13px] text-[#a2cde1]">
                {fmt(plan.quantity)} × {fmt(payout)} ¤ after tax − {fmt(result.cost)} ¤ total cost
              </p>
            </>
          )}
          <ProfitPotential single ctx={ctx} root={m} strategy="self-supply" />
          {drop?.dropProbability === 1 &&
            drop.minQuantity != null &&
            drop.minQuantity !== drop.maxQuantity &&
            payout != null &&
            basis === 'Observed yield' && (
              <p className="text-[13px] text-[#ffce69]">
                At minimum drop (×{fmt(drop.minQuantity)}) · {fmt(drop.minQuantity * payout - m.cost)} ¤ / run
              </p>
            )}
          {units == null && (
            <p className="text-[#ffda89]">
              {drop?.amount
                ? 'The reward range alone can’t predict the average.'
                : 'The average reward is unknown.'}{' '}
              Assuming 1 unit per mission. Record a normal run to replace this estimate.
            </p>
          )}
          {units === 0 && <p>No drops expected from current data. The run still costs {fmt(m.cost)} ¤.</p>}
          {!book ? (
            <p>Select a server above to see market prices and profit.</p>
          ) : (
            result?.scenario.saleUnitPrice == null && <p>No market price on {book.server.name}.</p>
          )}
          {!duration && <p>Enter a duration in observations to calculate hourly profit.</p>}
        </div>}
        <div className="lg:col-span-2">{selection}</div>
      </div>
      {(m.description || m.discoveryItemIds.length > 0) && (
        <details className="border-t border-[#16415b] px-3 py-2 text-[13px]">
          <summary className="cursor-pointer text-[#85cbe7] hover:text-white">
            Mission details{m.unlockable && ' & unlock items'}
          </summary>
          <p className="mt-1 leading-relaxed">{m.description}</p>
          {m.discoveryItemIds.map((id) => (
            <button type="button" key={id} onClick={() => open(id)} className="mr-3 underline">
              {data.products.get(id)?.name ?? 'Unknown item'}
            </button>
          ))}
        </details>
      )}
    </details>
  )
}
