import { fmt } from '../columns'
import type { Market } from '../data'

// Wrap between facts first, even when a value contains thousands separators.
export function TooltipFacts({ parts, className = '' }: {
  parts: (string | false | undefined)[]
  className?: string
}) {
  return (
    <span className={`flex flex-wrap gap-x-3 ${className}`}>
      {parts.map((part, index) => part && (
        <span key={index} className="w-max max-w-full">{part}</span>
      ))}
    </span>
  )
}

export function MarketFacts({ row, server }: { row?: Market, server?: string }) {
  return (
    <TooltipFacts parts={[
      server,
      fmt(row?.units ?? 0) + ' listed',
      !!row?.lowest && 'Lowest ' + fmt(row.lowest) + ' ¤',
      !!row?.market && 'Market ' + fmt(row.market) + ' ¤',
    ]} />
  )
}
