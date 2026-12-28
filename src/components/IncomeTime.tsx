import { useId, useRef, useState } from 'react'
import { Button } from './Button'
import { Input } from './Input'

type Props = {
  label: string
  value?: number
  change: (time?: number) => void
  required?: boolean
  min?: number
  max?: number
}

const monthTitle = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const weekdays = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(2024, 0, i + 1)))
const pad = (n: number) => String(n).padStart(2, '0')

function dateText(date: Date) {
  return [pad(date.getDate()), pad(date.getMonth() + 1), date.getFullYear()].join('.')
}

function timeText(date: Date) {
  return dateText(date) + ', ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

function Calendar({ value, min = 0, max = Infinity, required, change }: Props) {
  const [today] = useState(() => new Date())
  const [day, setDay] = useState(() => new Date(value ?? Math.min(max, Math.max(min, today.getTime()))))
  const [hours, setHours] = useState(pad(day.getHours()))
  const [minutes, setMinutes] = useState(pad(day.getMinutes()))
  const year = day.getFullYear()
  const month = day.getMonth()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const count = new Date(year, month + 1, 0).getDate()
  const selected = new Date(year, month, day.getDate(), +hours, +minutes)
  const time = selected.getTime()
  const valid = hours !== '' && minutes !== '' && Number.isInteger(+hours) && Number.isInteger(+minutes) &&
    selected.getHours() === +hours && selected.getMinutes() === +minutes && time >= min && time <= max

  function moveMonth(delta: number) {
    const last = new Date(year, month + delta + 1, 0).getDate()
    setDay(new Date(year, month + delta, Math.min(last, day.getDate())))
  }

  return (
    <div className="space-y-2.5 p-3 text-sm" onKeyDown={event => {
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        event.preventDefault()
        if (valid) change(time)
      }
    }}>
      <div className="flex items-center justify-between gap-1">
        <Button aria-label="Previous month" onClick={() => moveMonth(-1)} className="text-xl">‹</Button>
        <strong aria-live="polite" className="text-base text-[#ffcf70] capitalize">{monthTitle.format(day)}</strong>
        <Button aria-label="Next month" onClick={() => moveMonth(1)} className="text-xl">›</Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdays.map((name, i) => <span key={i} className="text-xs text-[#7cc8e8] uppercase">{name}</span>)}
        {Array.from({ length: count }, (_, i) => {
          const date = new Date(year, month, i + 1)
          const active = day.getDate() === i + 1
          const current = dateText(date) === dateText(today)
          const disabled = date.getTime() > max || new Date(year, month, i + 2).getTime() <= min
          return (
            <button type="button" key={i} aria-label={dateText(date)} aria-pressed={active}
              aria-current={current ? 'date' : undefined} disabled={disabled}
              style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              onClick={() => setDay(date)}
              className={`h-8 rounded-[3px] border focus-visible:outline-2 focus-visible:outline-[#ffcf70] disabled:opacity-30 max-sm:h-9 ${active
                ? 'border-[#6ff3ff] bg-[#096784] font-bold text-white shadow-[inset_0_0_8px_#1edafa80,0_0_4px_#00cfff80]'
                : 'enabled:hover:border-[#48d9ff] enabled:hover:bg-[#073954] ' + (current
                  ? 'border-[#51d69c] text-[#92ffc3]' : 'border-transparent text-[#dcf2ff]')}`}>
              {i + 1}
            </button>
          )
        })}
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr_auto] items-end gap-2 border-t border-[#164d6e] pt-2">
        <Input label="Hour" type="number" min={0} max={23} value={hours} onChange={setHours}
          onFocus={e => e.target.select()} onBlur={() => hours && setHours(pad(+hours))} />
        <span className="self-end pb-1.5 text-[#7cc8e8]">:</span>
        <Input label="Minute" type="number" min={0} max={59} value={minutes} onChange={setMinutes}
          onFocus={e => e.target.select()} onBlur={() => minutes && setMinutes(pad(+minutes))} />
        <Button onClick={() => setDay(new Date())}>Today</Button>
      </div>
      {!valid && <p role="status" className="text-xs text-[#ffcf70]">
        {time < min ? 'Earliest time ' + timeText(new Date(min)) : time > max
          ? 'Latest time ' + timeText(new Date(max)) : 'Enter a valid local time.'}
      </p>}
      <div className="flex justify-end gap-2">
        {!required && <Button className="mr-auto" onClick={() => change(undefined)}>Clear</Button>}
        <Button disabled={!valid} className="border-[#51d69c]! bg-[#082f28]! font-bold text-[#92ffc3]!" onClick={() => change(time)}>
          Apply
        </Button>
      </div>
    </div>
  )
}

export function IncomeTime(props: Props) {
  const { label, value, change } = props
  const id = useId()
  const anchor = '--calendar-' + id.replace(/[^a-zA-Z0-9_-]/g, '')
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  function apply(time?: number) {
    panel.current?.hidePopover()
    trigger.current?.focus()
    change(time)
  }
  return (
    <div className="grid min-w-0 gap-[3px] max-[480px]:col-span-full">
      <label id={id + '-label'} htmlFor={id} className="text-xs tracking-[0.04em] text-[#7cc8e8] uppercase">{label}</label>
      <button id={id} ref={trigger} type="button" popoverTarget={id + '-calendar'} aria-haspopup="dialog"
        aria-labelledby={id + '-label ' + id + '-value'} style={{ anchorName: anchor }}
        className="flex min-h-8 w-full min-w-0 flex-wrap items-center justify-between gap-x-1 rounded-[3px] border border-[#2688ad] bg-[#01101c] px-2 text-[13px] text-[#dcf2ff] tabular-nums hover:border-[#5ed4ef] focus-visible:outline-[#7fd3f7] max-sm:min-h-11">
        <span id={id + '-value'}>{value === undefined ? '—' : timeText(new Date(value))}</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
          className="shrink-0 text-[#7cd7ef]" strokeWidth="1.4" strokeLinecap="round">
          <rect x="1.5" y="3" width="13" height="11.5" rx="1.5" />
          <path d="M5 1v4m6-4v4M2 7h12M5 10h1m3 0h1" />
        </svg>
      </button>
      <div id={id + '-calendar'} ref={panel} popover="auto" role="dialog" aria-label={label}
        onToggle={event => setOpen(event.newState === 'open')}
        style={{ positionAnchor: anchor }}
        className="income-calendar fixed max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-[#38cce8] bg-[linear-gradient(180deg,#07344a,#000e1a_24%,#001421)] text-[#dcf2ff] shadow-[inset_0_0_6px_#38cce840,0_0_8px_#12a9e494,0_8px_24px_#000b]">
        {open && <Calendar {...props} change={apply} />}
      </div>
    </div>
  )
}
