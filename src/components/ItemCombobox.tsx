import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Product } from '../data'
import type { TradeItem } from '../columns'
import { color } from '../columns'
import { Input } from './Input'
import { ItemIcon } from './MaterialTree'
import { ScrollArea } from './ScrollArea'

type Props<T extends { name: string | null } = Product> = {
  value: string
  change: (name: string, selected?: T) => void
  label?: string
  emptyMessage?: string
  suggestions: () => T[]
  filter?: boolean
  className?: string
  renderOption: (item: T, props: {
    id: string
    role: 'option'
    'aria-selected': boolean
    onClick: () => void
    className: string
  }) => React.ReactNode
}

export function ItemCombobox<T extends { name: string | null }>({ value, change, suggestions, filter, className, label, emptyMessage, renderOption }: Props<T>) {
  const id = useId()
  const anchor = '--item-' + id.replace(/[^a-zA-Z0-9_-]/g, '')
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const matches = useMemo(() => open ? suggestions() : [], [open, suggestions])

  useLayoutEffect(() => {
    const menu = list.current!
    if (open) menu.showPopover()
    else menu.hidePopover()
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const option = document.getElementById(id + '-' + Math.max(active, 0))
    option?.scrollIntoView({ block: active < 0 ? 'start' : 'nearest' })
  }, [active, open, value, id])

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function select(item: T) {
    change(item.name!, item)
    close()
  }

  return (
    <div className={'relative min-w-0 ' + (className ?? '')} style={{ anchorName: anchor }}>
      <Input
        label={label ?? (filter ? 'Filter' : 'Item')} placeholder={filter ? 'Search items' : 'Item name'}
        autoComplete="off" required={!filter} clearable={filter}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id}
        aria-activedescendant={matches[active] ? id + '-' + active : undefined}
        className={filter && value ? undefined : '[&_input]:pr-8'}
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
      {(!filter || !value) && <span aria-hidden className="pointer-events-none absolute right-3 bottom-3.5 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#99e1f4] max-sm:bottom-5" />}
      <div
        ref={list} id={id} role="listbox" aria-label="Items" popover="manual"
        style={{
          positionAnchor: anchor,
          positionTryFallbacks: 'flip-block, flip-inline',
          minWidth: filter ? 'min(20rem, 100vw - 2rem)' : undefined,
        }}
        onMouseDown={event => event.preventDefault()}
        className="fixed inset-auto top-[anchor(bottom)] left-[anchor(left)] m-0 w-[anchor-size(width)] overflow-hidden rounded border border-[#3a9ec2] bg-[#000e18] p-1 text-sm text-[#b2eaff] shadow-[inset_0_0_3px_#25addebf,0_4px_8px_#000a]"
      >
        <ScrollArea axis="vertical" className="max-h-[min(17rem,38dvh)]">
          {matches.map((item, index) => renderOption(item, {
            id: id + '-' + index,
            role: 'option',
            'aria-selected': active === index,
            onClick: () => select(item),
            className: 'flex w-full cursor-pointer items-center gap-2 rounded border border-transparent p-1 text-left hover:border-[#2688ad] hover:bg-[#07344a] aria-selected:border-[#51d69c] aria-selected:bg-[#082f28]',
          }))}
          {open && !matches.length && <p className="p-2 text-[#93b5cd]">{emptyMessage ?? (filter ? 'No matching items' : 'No matches. You can use the typed name.')}</p>}
        </ScrollArea>
      </div>
    </div>
  )
}

export function MarketItemFilter({ rows, value, change }: {
  rows: TradeItem[]; value: string; change: (name: string) => void
}) {
  return <ItemFilter className="w-80 max-sm:w-[calc(100%-8.5rem)]" value={value} change={change}
    rows={rows} option={({ product }) => ({ name: product.name, product })} />
}

type FilterOption = { name: string | null; product?: Product }

export function ItemFilter<T>({ rows, option, ...props }: Pick<Props, 'value' | 'label' | 'className'> & {
  rows: T[]
  option: (row: T) => FilterOption
  change: (name: string) => void
}) {
  function suggestions() {
    const names = new Map<string, FilterOption>()
    for (const row of rows) {
      const item = option(row)
      if (!item.name) continue
      const key = item.name.toLowerCase()
      if (!names.has(key)) names.set(key, item)
      if (names.size === 40) break
    }
    return [...names.values()]
  }

  return (
    <ItemCombobox filter {...props} suggestions={suggestions}
      renderOption={(item, props) => (
        <div key={item.name} {...props} className={props.className + ' py-0.5'}>
          <ItemIcon compact="small" item={item.product} />
          <span className="min-w-0 text-[13px] leading-tight wrap-anywhere" style={{ color: color(item.product?.quality ?? null) }}>{item.name}</span>
        </div>
      )}
    />
  )
}
