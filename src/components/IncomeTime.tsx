import { useId } from 'react'

function localTime(time: number) {
  const date = new Date(time)
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function IncomeTime({ label, value, change, required, min, max }: {
  label: string
  value?: number
  change: (time?: number) => void
  required?: boolean
  min?: number
  max?: number
}) {
  const id = useId()
  return (
    <div className="grid min-w-0 gap-[3px]">
      <label htmlFor={id} className="text-xs tracking-[0.04em] text-[#7cc8e8] uppercase">{label}</label>
      <input id={id} type="datetime-local" required={required}
        className="h-8 w-full min-w-0 rounded border border-[#2688ad] bg-[#01101c] px-2 text-sm text-[#dcf2ff] scheme-dark focus:outline-[#7fd3f7] max-sm:h-11"
        min={min === undefined ? undefined : localTime(min)}
        max={max === undefined ? undefined : localTime(max)}
        value={value === undefined ? '' : localTime(value)}
        onChange={event => change(event.target.value ? new Date(event.target.value).getTime() : undefined)} />
    </div>
  )
}
