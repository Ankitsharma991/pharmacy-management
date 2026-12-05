import axios from 'axios'

const GENERIC = 'Something went wrong. Please try again.'
const UNLABELLED_KEYS = new Set(['detail', 'non_field_errors', 'items'])

function humanize(key: string) {
  const text = key.replace(/_/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** DRF errors are `{field: ["msg"]}`, `{detail: "msg"}` or nested lists for many=True fields. */
function collectMessages(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(collectMessages)
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, inner]) =>
      collectMessages(inner).map((msg) => (UNLABELLED_KEYS.has(key) ? msg : `${humanize(key)}: ${msg}`)),
    )
  }
  return []
}

function responseBody(error: unknown): Record<string, unknown> | null {
  if (!axios.isAxiosError(error)) return null
  const data = error.response?.data
  return data && typeof data === 'object' ? (data as Record<string, unknown>) : null
}

export function getErrorMessage(error: unknown, fallback = GENERIC): string {
  if (!axios.isAxiosError(error)) return fallback
  if (!error.response) return 'Cannot reach the server. Check your connection and that the backend is running.'
  if (error.response.status >= 500) return 'The server ran into a problem. Please try again.'

  const body = responseBody(error)
  return (body && collectMessages(body)[0]) || fallback
}

/**
 * Splits an API error into messages for known form fields and one message for
 * everything else, so a form can show errors next to the right input.
 */
export function splitFormErrors(error: unknown, fields: readonly string[]) {
  const fieldErrors: Record<string, string> = {}
  const body = responseBody(error)

  if (body && axios.isAxiosError(error) && error.response?.status === 400) {
    const other: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(body)) {
      const first = collectMessages(value)[0]
      if (fields.includes(key) && first) fieldErrors[key] = first
      else other[key] = value
    }
    const formError = collectMessages(other)[0] ?? null
    return { fieldErrors, formError }
  }

  return { fieldErrors, formError: error ? getErrorMessage(error) : null }
}
