import type { ComponentProps } from 'react'

type CheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'onChange'> & {
  label: string
  onChange?: (checked: boolean) => void
}

export function Checkbox({ label, className = '', onChange, ...props }: CheckboxProps) {
  return (
    <label className={`
      group inline-flex min-h-8 max-w-full items-center gap-[0.5em] leading-[1.3]
      text-[#c8ecff] has-[:checked]:text-[#92ffc3] has-[:disabled]:cursor-not-allowed
      has-[:disabled]:text-[#7cc8e8]/60
      [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:min-h-11
      ${className}
    `}>
      <input
        {...props}
        type="checkbox"
        onChange={event => onChange?.(event.currentTarget.checked)}
        className="
          h-[1.3rem] w-[calc(1.3rem*24/22)] shrink-0 cursor-pointer appearance-none
          bg-[url(/checkbox/default.png)] bg-size-[100%_100%] bg-center bg-no-repeat
          checked:rounded-[3px] checked:bg-[#51d69c] checked:bg-[url(/checkbox/selected-default.png)]
          checked:bg-blend-luminosity
          group-hover:enabled:bg-[url(/checkbox/hover.png)]
          group-hover:enabled:checked:bg-[url(/checkbox/selected-hover.png)]
          group-active:enabled:bg-[url(/checkbox/press.png)]
          group-active:enabled:checked:bg-[url(/checkbox/selected-press.png)]
          disabled:cursor-not-allowed disabled:bg-[url(/checkbox/disabled.png)]
          disabled:checked:bg-[url(/checkbox/selected-disabled.png)]
          focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#f5d100]
          forced-colors:appearance-auto forced-colors:bg-none
        "
      />
      <span className="min-w-0 wrap-anywhere group-[&:hover:has(:enabled)]:text-[#e9bd54] group-has-[:focus-visible]:text-[#e9bd54]">
        {label}
      </span>
    </label>
  )
}
