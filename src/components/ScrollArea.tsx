import { useCallback, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react'

type ScrollAreaProps = {
  children: ReactNode
  axis: 'vertical' | 'horizontal'
  className?: string
}

export function TableViewport({
  children,
  viewport,
  label,
}: {
  children: ReactNode
  viewport: { current: HTMLDivElement | null }
  label: string
}) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)_auto] [&>.scroll-rail]:ml-2">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        ref={viewport}
        className="min-h-0 min-w-0 overflow-auto rounded-[3px] border border-[#164d6e] bg-[#000305] overscroll-contain [overflow-anchor:none] [scrollbar-width:none] [scroll-padding-top:3rem] focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-[#7cc8e8] forced-colors:[scrollbar-width:auto]"
      >
        {children}
      </div>
      <ScrollRail axis="vertical" viewport={viewport} />
      <div className="col-start-1 row-start-2 flex flex-col [&>.scroll-rail]:mt-2">
        <ScrollRail axis="horizontal" viewport={viewport} />
      </div>
    </div>
  )
}
export function ScrollArea({ children, axis, className = '' }: ScrollAreaProps) {
  const vertical = axis === 'vertical'
  const viewport = useRef<HTMLDivElement>(null)

  return (
    <div className={`flex min-w-0 ${vertical ? className : 'flex-col gap-2'}`}>
      <div
        ref={viewport}
        className={`min-w-0 flex-1 overscroll-contain [scrollbar-width:none] forced-colors:[scrollbar-width:auto] ${vertical ? 'overflow-y-auto' : 'overflow-x-auto ' + className}`}
      >
        <div className={vertical ? '' : 'w-max min-w-full'}>{children}</div>
      </div>
      <ScrollRail axis={axis} viewport={viewport} />
    </div>
  )
}

type ScrollRailProps = {
  axis: ScrollAreaProps['axis']
  viewport?: { current: HTMLDivElement | null }
}

export function ScrollRail({ axis, viewport }: ScrollRailProps) {
  const vertical = axis === 'vertical'
  const page = !viewport
  const element = useCallback(() => viewport?.current ?? document.documentElement, [viewport])
  const thumb = useRef<HTMLDivElement>(null)
  const dragOffset = useRef(0)

  const updateThumb = useCallback(() => {
    const target = element()
    const handle = thumb.current
    const visible = vertical ? target.clientHeight : target.clientWidth
    const total = vertical ? target.scrollHeight : target.scrollWidth
    if (!handle?.parentElement) return
    handle.parentElement.hidden = !visible || total <= visible
    if (handle.parentElement.hidden) return
    const offset = vertical ? target.scrollTop : target.scrollLeft
    const track = vertical ? handle.parentElement.clientHeight : handle.parentElement.clientWidth
    const length = Math.min(track, Math.max(25, (track * visible) / total))
    const position = (offset * (track - length)) / (total - visible)
    handle.style[vertical ? 'height' : 'width'] = `${length}px`
    handle.style.transform = vertical ? `translateY(${position}px)` : `translateX(${position}px)`
  }, [element, vertical])

  useLayoutEffect(() => {
    // Showing a rail can resize its own viewport. Defer that write until the next frame.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(updateThumb)
    })
    const target = element()
    const scrollTarget = page ? window : target
    observer.observe(target)
    observer.observe(page ? document.body : target.firstElementChild!)
    scrollTarget.addEventListener('scroll', updateThumb, { passive: true })
    if (page) window.addEventListener('resize', updateThumb)
    updateThumb()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      scrollTarget.removeEventListener('scroll', updateThumb)
      if (page) window.removeEventListener('resize', updateThumb)
    }
  }, [element, page, updateThumb])

  function drag(event: PointerEvent<HTMLDivElement>) {
    const rail = event.currentTarget
    if (!rail.hasPointerCapture(event.pointerId)) return
    const target = element()
    const bounds = rail.getBoundingClientRect()
    const position = vertical ? event.clientY - bounds.top : event.clientX - bounds.left
    const travel = vertical
      ? rail.clientHeight - thumb.current!.offsetHeight
      : rail.clientWidth - thumb.current!.offsetWidth
    if (travel <= 0) return
    const fraction = (position - dragOffset.current) / travel
    if (vertical) target.scrollTop = fraction * (target.scrollHeight - target.clientHeight)
    else target.scrollLeft = fraction * (target.scrollWidth - target.clientWidth)
  }

  return (
    <div
      hidden
      aria-hidden="true"
      className={`scroll-rail shrink-0 touch-none select-none forced-colors:hidden
        ${page ? 'page-scroll-rail fixed inset-y-0 right-0 z-50' : 'relative'}
        ${vertical ? 'w-3.5' : 'h-3.5'}`}
      data-axis={axis}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        const bounds = thumb.current!.getBoundingClientRect()
        const coordinate = vertical ? event.clientY - bounds.top : event.clientX - bounds.left
        const length = vertical ? bounds.height : bounds.width
        dragOffset.current = event.target === thumb.current ? coordinate : length / 2
        event.currentTarget.setPointerCapture(event.pointerId)
        drag(event)
      }}
      onPointerMove={drag}
      onWheel={(event) => {
        if (page) return
        const target = element()
        if (vertical) target.scrollTop += event.deltaY
        else target.scrollLeft += event.deltaX || event.deltaY
      }}
    >
      <div ref={thumb} className={`scroll-thumb absolute top-0 left-0 ${vertical ? 'w-full' : 'h-full'}`} />
    </div>
  )
}
