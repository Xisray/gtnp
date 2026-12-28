import type { Mission, Recipe } from '../models/crew'
import type { ProfitScenario } from '../models/profit'
import { fmt } from '../columns'
import { potential } from '../potential'
import type { Context } from './Acquisition'
import { Button } from './Button'

export function ProfitPotential({ ctx, root, strategy, single }: {
  ctx: Context
  single?: boolean
  root: Recipe | Mission
  strategy: ProfitScenario['strategy']
}) {
  const { book, settings, item, changeQuantity } = ctx
  const best = book && potential(item.id, book, settings, strategy, root, single)
  if (!best) return null
  return (
    <div className="mt-2 space-y-1.5 border-t border-[#195473] pt-2 text-[13px] tabular-nums">
      <div className="flex flex-wrap justify-between gap-1">
        <strong className="text-[#ffce69]">Profit potential</strong>
        <span className="text-[#95bdd3]">Crew ×{settings.companions == null ? '∞' : fmt(settings.companions)}</span>
      </div>
      {(['unit', 'hour'] as const).map(metric => {
        const point = best[metric]
        const label = (metric === 'hour' ? best.sampled || best.approximate : best.unitApproximate) ? 'Best found' : 'Max'
        if (!point) return null
        if (point === 'unbounded') return (
          <p key={metric}>No hourly limit with unlimited companions</p>
        )
        const selected = settings.quantities?.[item.id] === point.quantity
        return (
          <div key={metric} className="flex flex-wrap items-center justify-between gap-1">
            <span>{label} / {metric} <strong className={point.profit < 0 ? 'text-[#ff9285]' : 'text-[#75eab0]'}>
              {fmt(point.profit)} ¤
            </strong></span>
            <Button className="text-xs" disabled={selected}
              aria-label={'Set quantity to ' + point.quantity + ' for ' + label.toLowerCase() + ' profit per ' + metric}
              onClick={() => changeQuantity(point.quantity)}>
              {selected ? 'Set' : 'Use'} ×{fmt(point.quantity)}
            </Button>
          </div>
        )
      })}
      {best.sampled && <p className="text-[#95bdd3]">Loss per hour checked up to {fmt(best.sampled)} units and at ×{fmt(best.unit.quantity)}.</p>}
      {(best.approximate || best.unitApproximate) && (
        <p className="text-[#95bdd3]">Best found compares selected batch sizes. A higher profit may be possible.</p>
      )}
      {best.assumed && <p className="text-amber-200">Includes assumed yields</p>}
    </div>
  )
}
