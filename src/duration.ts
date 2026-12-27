export function formatDuration(ms: number | null | undefined) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return 'Unknown'
  const total = Math.round(ms)
  const hours = Math.floor(total / 3_600_000)
  const minutes = Math.floor(total / 60_000) % 60
  const seconds = (total % 60_000) / 1000
  return [hours && hours + 'h', minutes && minutes + 'm', seconds && seconds + 's']
    .filter(Boolean)
    .join(' ') || '0s'
}

// Bare numbers retain the original seconds input convention.
export function parseDuration(value: string) {
  const text = value.trim()
  const input = /^[\d.]+$/.test(text) ? text + 's' : text
  const match = /^(?:(\d+)\s*h\s*)?(?:(\d+)\s*m\s*)?(?:(\d+|\d*\.\d{1,3})\s*s)?$/i.exec(input)
  if (!match) return null
  const [, hours = '0', minutes = '0', seconds = '0'] = match
  const ms = Number(hours) * 3_600_000 + Number(minutes) * 60_000 + Math.round(Number(seconds) * 1000)
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null
}
