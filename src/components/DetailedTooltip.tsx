import type { ComponentProps, ReactNode } from 'react'
import { TooltipPopover } from './Tooltip'

type DetailedTooltipProps = Pick<ComponentProps<typeof TooltipPopover>, 'children' | 'className'> & {
  header: ReactNode
  body: ReactNode
  footer: ReactNode
}

export function DetailedTooltip({ header, body, footer, ...trigger }: DetailedTooltipProps) {
  return (
    <TooltipPopover
      {...trigger}
      panelClassName="
        mx-2 w-max max-w-[min(36rem,calc(100vw-1rem))] border-[#3ed3f4] px-3.5 pt-3 pb-2.5
        bg-[linear-gradient(#04202f,#000305_45%)]
        shadow-[inset_0_0_0_2px_#000e1b,0_0_8px_1px_#1a699a73]
        text-base leading-[1.4] text-[#b2eaff]
      "
      content={
        <>
          <span className="mb-2 flex items-center gap-3 border-b border-[#0e537d] pb-2 text-lg leading-[1.3] font-bold">
            {header}
          </span>
          <span className="block text-[#f4fbff]">{body}</span>
          <span className="mt-2.5 flex items-baseline justify-between gap-4 border-t border-[#0e537d] pt-2">
            {footer}
          </span>
        </>
      }
    />
  )
}
