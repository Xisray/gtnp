import type { ComponentProps } from 'react'

export function Button({ type = 'button', className = '', ...props }: ComponentProps<'button'>) {
  return (
    <button
      {...props}
      type={type}
      className={`
        inline-flex h-8 items-center gap-1.5 px-3
        rounded-[3px] border border-[#164d6e] bg-[#78c8f014] text-[#c8ecff]
        cursor-pointer enabled:hover:bg-[#78c8f029] enabled:hover:text-[#f4fbff]
        focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5d100]
        disabled:cursor-not-allowed disabled:opacity-60
        [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
        ${className}
      `}
    />
  )
}
