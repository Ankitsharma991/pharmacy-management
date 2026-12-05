const CURRENCY = import.meta.env.VITE_CURRENCY ?? 'Rs'

const amountFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatMoney(value: string | number) {
  return `${CURRENCY} ${amountFormat.format(Number(value))}`
}

/** Money is handled in integer cents on the client to avoid float drift. */
export function toCents(value: string | number) {
  return Math.round(Number(value) * 100)
}

export function formatCents(cents: number) {
  return formatMoney(cents / 100)
}

/** Parses a `YYYY-MM-DD` string as a local date (not UTC midnight). */
export function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function formatDate(value: string) {
  return parseDate(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function toISODate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function addDays(date: Date, days: number) {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

export function daysUntil(isoDate: string) {
  const today = parseDate(toISODate(new Date()))
  return Math.round((parseDate(isoDate).getTime() - today.getTime()) / 86_400_000)
}

export function isSameLocalDay(isoDateTime: string, day: Date) {
  return toISODate(new Date(isoDateTime)) === toISODate(day)
}

export function fullName(user: { first_name: string; last_name: string; username: string }) {
  return [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username
}
