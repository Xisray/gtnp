import { cloneElement, useId, useRef, type ReactElement, type ReactNode } from 'react'

type TooltipTriggerProps = {
  children: ReactElement<{ 'aria-describedby'?: string }>
  className?: string
}

type TooltipPopoverProps = TooltipTriggerProps & {
  content: ReactNode
  panelClassName: string
}

export function TooltipPopover({ content, children, className = '', panelClassName }: TooltipPopoverProps) {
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
      onFocus={event => {
        if (event.target.matches(':focus-visible')) show()
      }}
      onBlur={hide}
      onKeyDown={event => {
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
          positionArea: 'top',
          positionTryFallbacks: 'top span-left, top span-right, bottom, bottom span-left, bottom span-right',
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
  return (
    <TooltipPopover
      {...trigger}
      content={text}
      panelClassName="
        mx-0 w-max max-w-[min(18rem,calc(100vw-0.5rem))] border-[#38b0d0] px-2.5 py-1.5
        bg-[linear-gradient(180deg,#05222bf2,#000e12eb_50%,#00080de8)]
        shadow-[inset_0_0_0_2px_#001820e6,0_0_0_1px_#2084b0a6,0_0_6px_1px_#008cc88c]
        text-sm leading-[1.3] text-[#f4fbff]
      "
    />
  )
}
