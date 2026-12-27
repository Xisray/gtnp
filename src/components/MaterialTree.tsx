import type { ReactElement, ReactNode } from 'react'
import type { Product } from '../data'
import type { AcquisitionStep } from '../models/profit'
import type { Context } from './Acquisition'
import { color, fmt, materialLabel } from '../columns'
import { TooltipPopover } from './Tooltip'
import { simpleTooltipClass } from './tooltipStyle'

export function ItemIcon({
  item,
  quantity,
  compact,
}: {
  item?: Product
  quantity?: number
  compact?: boolean | 'small'
}) {
  return (
    <span
      className={
        'relative grid shrink-0 place-items-center overflow-hidden bg-black ' +
        (compact === 'small' ? 'size-6 rounded-sm border' :
          compact ? 'size-10 rounded-md border-2' : 'size-14 rounded-md border-2 max-sm:size-11')
      }
      style={{ borderColor: color(item?.quality ?? null) }}
    >
      <span aria-hidden className="text-slate-400">
        ?
      </span>
      {item?.iconUrl && (
        <img
          className="absolute inset-0 size-full bg-black"
          loading={compact ? 'lazy' : 'eager'}
          alt=""
          src={item.iconUrl}
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
      {quantity != null && (
        <strong className="absolute right-0 bottom-0 rounded-tl bg-black/80 px-1 text-[15px] leading-tight text-white">
          {fmt(quantity)}
        </strong>
      )}
    </span>
  )
}

export function ItemTooltip({
  ctx,
  item,
  extra,
  children,
}: {
  ctx: Context
  item?: Product
  extra?: ReactNode
  children: ReactElement<{ 'aria-describedby'?: string }>
}) {
  const { book } = ctx
  const row = item && book?.rows.get(item.id)
  return (
    <TooltipPopover
      className="min-w-0 flex-1"
      panelClassName={simpleTooltipClass}
      content={
        <>
          <strong className="block text-base" style={{ color: color(item?.quality ?? null) }}>
            {item?.name ?? 'Unknown item'}
          </strong>
          <span className="block text-[#58dafa]">{materialLabel(item)}</span>
          {item?.skillName && <span className="block">Crew skill · {item.skillName}</span>}
          {extra}
          {book && (
            <span className="mt-1 block border-t border-[#20506b] pt-1">
              {book.server.name} · {fmt(row?.units ?? 0)} listed
              {!!row?.lowest && <> · Lowest {fmt(row.lowest)} ¤</>}
              {!!row?.market && <> · Market {fmt(row.market)} ¤</>}
            </span>
          )}
          {item?.vendor != null && <span className="block">Vendor {fmt(item.vendor)} ¤</span>}
          {item?.description &&
            item.description !== 'Grade ' + item.grade + ' ' + item.kind + '.' &&
            item.description}
        </>
      }
    >
      {children}
    </TooltipPopover>
  )
}
export function MaterialTree({
  ctx,
  steps,
  runs = 1,
  depth = 0,
}: {
  ctx: Context
  steps: AcquisitionStep[]
  runs?: number
  depth?: number
}) {
  const { book, data, open } = ctx
  return (
    <ul className="space-y-2">
      {steps.map(({ itemId, quantity, source }, i) => {
        const item = data.products.get(itemId)
        const row = book?.rows.get(itemId)
        const price = row?.lowest
        const craft = source.type === 'craft' ? source : null
        const mission = source.type === 'mission' && data.crew.missions.find((m) => m.id === source.missionId)
        const name = item?.name ?? 'Unknown item'
        const tint = color(item?.quality ?? null)
        const nested = !!craft?.inputs.length
        return (
          <li key={i} className="relative">
            <div className="flex items-center gap-2">
              {depth > 0 && (
                <span className="-ml-2 flex shrink-0 items-center gap-1 text-xs text-[#46d7fc]">
                  <span className="w-2 border-t border-[#1686ac]" />×{fmt(quantity / runs)}
                </span>
              )}
              <ItemTooltip
                ctx={ctx}
                item={item}
                extra={
                  <>
                    <span className="block">
                      Required ×{fmt(quantity)}
                      {depth > 0 && ' · ' + fmt(quantity / runs) + ' per craft'}
                    </span>
                    {source.type === 'mission' && (source.assumed
                      ? 'Assuming one mission per craft'
                      : 'Yield / normal run ' + fmt(source.expectedUnitsPerRun))}
                  </>
                }
              >
                <button
                  type="button"
                  className="group flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-left focus-visible:outline-cyan-300"
                  onClick={() => open(itemId)}
                >
                  <ItemIcon item={item} quantity={quantity} />
                  <span className="flex min-w-0 flex-1 flex-wrap items-center self-stretch justify-between wrap-anywhere gap-x-3 rounded-md border border-[#40657b] bg-[#00060b] px-2.5 py-1 group-hover:border-cyan-300 group-hover:bg-[#041924]">
                    <span className="min-w-0 flex-1 basis-36">
                      <strong className="block text-base leading-tight" style={{ color: tint }}>
                        {name}
                      </strong>
                      <span className="text-[13px] text-[#58dafa]">
                        {materialLabel(item)}
                        {craft &&
                          (craft.runs
                            ? ' · ' +
                              fmt(craft.runs) +
                              (craft.runs === 1 ? ' craft' : ' crafts') +
                              ' × ' +
                              fmt(craft.units)
                            : ' · From surplus')}
                        {source.type === 'mission' &&
                          ' · ' + ((mission && mission.name) || 'Mission') + ' × ' + fmt(source.expectedRuns)}
                        {craft?.assumed && <span className="block text-amber-200">Assuming 1 per craft · Open item to add yield</span>}
                        {source.type === 'mission' && source.assumed && (
                          <span className="block text-amber-200">
                            Assuming 1 mission supplies {fmt(quantity / runs)} per craft · Open item to record a run
                          </span>
                        )}
                        {source.type === 'unknown' && <span className="text-amber-200"> · No available source</span>}
                        {source.type === 'gather' && ' · Gathering · Duration unknown'}
                      </span>
                    </span>
                    {book && (
                      <span className="min-w-0 text-right tabular-nums text-[#e2f6ff] max-sm:text-left">
                        {price == null ? (
                          'No listing'
                        ) : (
                          <>
                            <strong>{fmt(price * quantity)} ¤</strong>
                            <span className="block text-xs text-[#97bed4]">{fmt(price)} ¤ each</span>
                          </>
                        )}
                      </span>
                    )}
                  </span>
                </button>
              </ItemTooltip>
            </div>
            {nested && (
              <details
                open={depth === 0 || !craft.inputs.some((input) => input.source.type === 'craft')}
                className={
                  depth < 3
                    ? 'ml-6 border-l border-[#1686ac] pl-2 max-sm:ml-2'
                    : 'border-l border-[#1686ac] pl-2'
                }
              >
                <summary className="cursor-pointer py-1.5 pl-2 text-[13px] text-[#64dcff] hover:text-white">
                  Subcomponents ({fmt(craft.inputs.length)})
                </summary>
                <MaterialTree ctx={ctx} steps={craft.inputs} runs={craft.runs} depth={depth + 1} />
              </details>
            )}
          </li>
        )
      })}
    </ul>
  )
}
