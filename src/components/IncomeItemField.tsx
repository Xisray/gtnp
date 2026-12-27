import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { color, fmt } from '../columns'
import type { Product } from '../data'
import { findItem, itemKey, type Catalog } from '../useItemCatalog'
import { Input } from './Input'
import { ItemIcon } from './MaterialTree'
import { TooltipPopover } from './Tooltip'
import { simpleTooltipClass } from './tooltipStyle'

type Props = { catalog: Catalog; server: string; value: string; change: (item: string) => void }

export function IncomeItemField({ catalog, server, value, change }: Props) {
  const id = useId()
  const anchor = '--income-' + id.replace(/[^a-zA-Z0-9_-]/g, '')
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const market = catalog.markets.get(server)
  const matches = useMemo(() => {
    if (!open) return []
    const query = itemKey(value)
    const prefix: string[] = [], other: string[] = []
    for (const name of catalog.names.keys()) {
      if (name === query) continue
      if (name.startsWith(query)) prefix.push(name)
      else if (other.length < 40 && name.includes(query)) other.push(name)
      if (prefix.length === 40) break
    }
    if (catalog.names.has(query)) prefix.unshift(query)
    return prefix.concat(other).slice(0, 40).map(name => findItem(catalog, name, server)!)
  }, [catalog, open, server, value])

  useLayoutEffect(() => {
    const menu = list.current!
    if (open) menu.showPopover()
    else menu.hidePopover()
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    if (active < 0) list.current!.scrollTop = 0
    else list.current!.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open, value])

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function select(item: Product) {
    change(item.name!)
    close()
  }

  return (
    <div className="relative min-w-0" style={{ anchorName: anchor }}>
      <Input
        label="Item" placeholder="Item name" autoComplete="off" required
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id}
        aria-activedescendant={matches[active] ? id + '-' + active : undefined}
        className="[&_input]:pr-8"
        value={value}
        onChange={name => { change(name); setActive(-1); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && open) {
            event.preventDefault()
            event.stopPropagation()
            close()
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            if (!open) setActive(0)
            else if (matches.length) setActive(event.key === 'ArrowDown'
              ? (active + 1) % matches.length
              : active <= 0 ? matches.length - 1 : active - 1)
          } else if (event.key === 'Enter' && open) {
            event.preventDefault()
            if (matches[active]) select(matches[active])
            else close()
          }
        }}
      />
      <span aria-hidden className="pointer-events-none absolute right-3 bottom-3.5 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#99e1f4] max-sm:bottom-5" />
      <div
        ref={list} id={id} role="listbox" aria-label="Items" popover="manual"
        style={{ positionAnchor: anchor, positionTryFallbacks: 'flip-block, flip-inline' }}
        onMouseDown={event => event.preventDefault()}
        className="fixed inset-auto top-[anchor(bottom)] left-[anchor(left)] m-0 max-h-[min(17rem,38dvh)] w-[anchor-size(width)] overflow-y-auto rounded border border-[#3a9ec2] bg-[#000e18] p-1 text-sm text-[#b2eaff] shadow-[inset_0_0_3px_#25addebf,0_4px_8px_#000a]"
      >
        {matches.map((item, index) => {
          const quote = market?.get(item.id)
          const marketPrice = quote?.market == null ? '—' : fmt(quote.market) + '\u00a0¤'
          const lowest = quote?.lowest == null ? '—' : fmt(quote.lowest) + '\u00a0¤'
          return (
            <TooltipPopover key={item.id} placement="right" className="w-full align-top" panelClassName={simpleTooltipClass + ' mx-2!'}
              content={<>
                <strong className="block" style={{ color: color(item.quality) }}>{item.name}</strong>
                <span className="block text-[#7cc8e8]">{server || 'All servers'}</span>
                <span className="mt-1 flex justify-between gap-4 border-t border-[#20506b] pt-1">Market <b>{marketPrice}</b></span>
                <span className="flex justify-between gap-4">Lowest <b>{lowest}</b></span>
              </>}>
              <div id={id + '-' + index} role="option" aria-selected={active === index}
                onClick={() => select(item)}
                className="flex w-full cursor-pointer items-center gap-2 rounded border border-transparent p-1 text-left hover:border-[#2688ad] hover:bg-[#07344a] aria-selected:border-[#51d69c] aria-selected:bg-[#082f28]">
                <ItemIcon compact item={item} />
                <div className="min-w-0">
                  <strong className="block wrap-anywhere" style={{ color: color(item.quality) }}>{item.name}</strong>
                  <span className="text-xs text-[#93b5cd]">Market {marketPrice} · Lowest {lowest}</span>
                </div>
              </div>
            </TooltipPopover>
          )
        })}
        {open && !matches.length && <p className="p-2 text-[#93b5cd]">No matches. You can use the typed name.</p>}
      </div>
    </div>
  )
}
