import { color, fmt } from '../columns'
import { findItem, itemKey, type Catalog } from '../useItemCatalog'
import { ItemCombobox } from './ItemCombobox'
import { ItemIcon } from './MaterialTree'
import { TooltipPopover } from './Tooltip'
import { simpleTooltipClass } from './tooltipStyle'

type Props = { purchase?: boolean; catalog: Catalog; server: string; value: string; change: (item: string) => void }

export function IncomeItemField({ purchase, catalog, server, value, change }: Props) {
  const market = catalog.markets.get(server)
  function suggestions() {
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
  }

  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-end gap-2">
      <ItemIcon compact item={findItem(catalog, value, server)} />
      <ItemCombobox value={value} change={change} suggestions={suggestions}
        emptyMessage={purchase ? 'No matching item or crafting material' : undefined}
        renderOption={(item, props) => {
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
              <div {...props}>
                <ItemIcon compact item={item} />
                <div className="min-w-0">
                  <strong className="block wrap-anywhere" style={{ color: color(item.quality) }}>{item.name}</strong>
                  <span className="text-xs text-[#93b5cd]">Market {marketPrice} · Lowest {lowest}</span>
                </div>
              </div>
            </TooltipPopover>
          )
        }}
      />
    </div>
  )
}
