import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

export const plotWidth = 1100
export const left = 60
export const right = 1086

type PlotPoint = {
  x: number
  marker: ReactNode
  tooltip: ReactNode
}

type ChartPlotProps = {
  label: string
  height: number
  top: number
  bottom: number
  points: PlotPoint[]
  viewport: RefObject<HTMLDivElement | null>
  children: ReactNode
}

export function ChartPlot({ label, height, top, bottom, points, viewport, children }: ChartPlotProps) {
  const [index, setIndex] = useState(-1)
  const point = points[index]
  const tip = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const box = tip.current
    const scroll = viewport.current
    if (!box || !scroll || !point) return

    const position = point.x / plotWidth * scroll.scrollWidth
    const start = scroll.scrollLeft + 4
    const end = scroll.scrollLeft + scroll.clientWidth - box.offsetWidth - 4
    const preferred = position + 14 <= end ? position + 14 : position - box.offsetWidth - 14
    box.style.left = `${Math.max(start, Math.min(end, preferred))}px`
  }, [point, viewport])

  function move(clientX: number, bounds: DOMRect) {
    const x = (clientX - bounds.left) * plotWidth / bounds.width
    let nearest = 0
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(points[i].x - x) < Math.abs(points[nearest].x - x)) nearest = i
    }
    setIndex(nearest)
  }

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${plotWidth} ${height}`} role="img" aria-label={label} tabIndex={0}
        className="w-full rounded border border-[#164661] bg-linear-to-b from-[#031b2c] to-[#00070e] fill-[#b1dded] text-[11px]"
        onBlur={() => setIndex(-1)}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            const step = event.key === 'ArrowLeft' ? -1 : 1
            setIndex(Math.max(0, Math.min(points.length - 1, index + step)))
          }
        }}
      >
        {children}
        {point?.marker}
        <rect x={left} y={top} width={right - left} height={bottom - top}
          className="cursor-crosshair fill-transparent"
          onPointerMove={event => move(event.clientX, event.currentTarget.ownerSVGElement!.getBoundingClientRect())}
          onPointerLeave={() => setIndex(-1)}
          onPointerCancel={() => setIndex(-1)}
        />
      </svg>
      {point && (
        <div ref={tip} role="tooltip" style={{ top }}
          className="
            pointer-events-none absolute left-0 z-10 w-max rounded-[3px] border border-[#164d6e]
            bg-[#000810f5] px-2.5 py-2 text-[13px] leading-[1.35] text-[#c8ecff] shadow-[0_4px_16px_#0009]
          "
        >
          {point.tooltip}
        </div>
      )}
    </div>
  )
}
