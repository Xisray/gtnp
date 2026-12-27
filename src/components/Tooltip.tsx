import { simpleTooltipClass } from './tooltipStyle'
import { cloneElement, useId, useRef, type ReactElement, type ReactNode } from 'react'

type TooltipTriggerProps = {
  children: ReactElement<{ 'aria-describedby'?: string }>
  className?: string
}

type TooltipPopoverProps = TooltipTriggerProps & {
  content: ReactNode
  panelClassName: string
  placement?: 'top' | 'right'
}

export function TooltipPopover({ content, children, className = '', panelClassName, placement = 'top' }: TooltipPopoverProps) {
  const id = useId()
  const anchor = `--tooltip-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const tooltip = useRef<HTMLSpanElement>(null)

  function show() {
    tooltip.current?.showPopover()
  }

  function hide() {
    tooltip.current?.hidePopover()
  }

  return (
    <span
      className={`inline-flex ${className}`}
      style={{ anchorName: anchor }}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={(event) => {
        if (event.target.matches(':focus-visible')) show()
      }}
      onBlur={hide}
      onKeyDown={(event) => {
        if (event.key === 'Escape') hide()
      }}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        ref={tooltip}
        role="tooltip"
        popover="manual"
        style={{
          positionAnchor: anchor,
          positionArea: placement,
          positionTryFallbacks: placement === 'right'
            ? 'flip-inline, top, bottom'
            : 'top span-left, top span-right, bottom, bottom span-left, bottom span-right',
        }}
        className={`
          pointer-events-none fixed inset-auto my-1.5 rounded-lg border
          text-left font-normal tracking-normal wrap-anywhere whitespace-normal normal-case
          ${panelClassName}
        `}
      >
        {content}
      </span>
    </span>
  )
}

export function Tooltip({ text, ...trigger }: TooltipTriggerProps & { text: string }) {
  return <TooltipPopover {...trigger} content={text} panelClassName={simpleTooltipClass} />
}
