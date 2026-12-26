import { useId, useRef, type ComponentProps } from 'react'
import { ClearButton } from './ClearButton'

type InputProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'ref'> & {
  type?: 'text' | 'search' | 'number' | 'password' | 'email' | 'tel' | 'url'
  label?: string
  clearable?: boolean
  value: string | number
  onChange: (value: string) => void
}

export function Input({
  type = 'text', label, clearable = false, value, onChange, className = '', id,
  disabled, readOnly, min, max, step, ...props
}: InputProps) {
  const generatedId = useId()
  const input = useRef<HTMLInputElement>(null)
  const fieldId = id ?? generatedId
  const filled = value !== ''
  const editable = !disabled && !readOnly
  const fieldName = label ?? props['aria-label'] ?? props.placeholder ?? 'value'

  function changeStep(direction: 'up' | 'down') {
    const field = input.current
    if (!field) return

    field.focus()
    const previous = field.value
    if (direction === 'up') field.stepUp()
    else field.stepDown()
    const next = field.value
    field.value = previous
    if (next !== previous) onChange(next)
  }

  return (
    <div className={`grid min-w-0 max-w-full gap-[3px] ${className}`}>
      {label && (
        <label htmlFor={fieldId} className="text-xs tracking-[0.04em] text-[#7cc8e8] uppercase">
          {label}
        </label>
      )}
      <div className={`
        flex h-8 min-w-0 items-stretch rounded-[3px] border
        focus-within:outline-1 focus-within:outline-offset-1 focus-within:outline-[#7fd3f7]
        [@media(max-width:40rem),(max-width:56.25rem)_and_(max-height:30rem)]:h-11
        ${filled
          ? 'border-[#51d69c] bg-[#082f28] text-[#92ffc3]'
          : 'border-[#164d6e] bg-[#01101c] text-[#f4fbff] hover:border-[#2a77a3]'}
        ${disabled ? 'opacity-45' : ''}
      `}>
        <input
          {...props}
          id={fieldId}
          ref={input}
          type={type}
          value={value}
          disabled={disabled}
          readOnly={readOnly}
          min={min}
          max={max}
          step={step}
          onChange={event => onChange(event.currentTarget.value)}
          className="
            min-w-0 flex-1 px-2 outline-none placeholder:text-[#7cc8e8]/65
            disabled:cursor-not-allowed
            [&::-webkit-search-cancel-button]:hidden
            [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none
            [&[type=number]]:[appearance:textfield]
          "
        />
        {clearable && filled && editable && (
          <ClearButton
            label={fieldName}
            onClick={() => {
              onChange('')
              input.current?.focus()
            }}
          />
        )}
        {type === 'number' && step !== 'any' && (
          <div className="m-0.5 grid w-6 shrink-0 grid-rows-2 gap-px">
            {(['up', 'down'] as const).map(direction => (
              <button
                key={direction}
                type="button"
                aria-label={`${direction === 'up' ? 'Increase' : 'Decrease'} ${fieldName}`}
                disabled={!editable || (filled && (direction === 'up'
                  ? max !== undefined && Number(value) >= Number(max)
                  : min !== undefined && Number(value) <= Number(min)))}
                onClick={() => changeStep(direction)}
                className="
                  grid place-items-center rounded-[2px] border border-[#238eb5] text-[#99e1f4]
                  bg-[linear-gradient(180deg,#07334d,#00121f_58%,#002338)]
                  shadow-[inset_0_1px_1px_#4fc5eb66]
                  enabled:hover:border-[#71deef] enabled:hover:bg-[#12658c] enabled:hover:bg-none
                  enabled:hover:text-white enabled:hover:shadow-[0_0_5px_#3fcdf299]
                  enabled:active:bg-[#00121f] disabled:cursor-not-allowed disabled:opacity-40
                  focus-visible:outline-1 focus-visible:outline-[#7fd3f7]
                "
              >
                <span
                  aria-hidden="true"
                  className={`border-x-[4px] border-t-[5px] border-x-transparent border-t-current ${direction === 'up' ? 'rotate-180' : ''}`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
