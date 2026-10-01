// Display formats. Dates read "01 Oct 2026" (Indian day-month-year order) with fixed English
// month names, so screens and PDFs match in every browser.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A YYYY-MM-DD string is a calendar date (no time zone); anything else is parsed as a timestamp. */
function toDate(value: string | Date): Date {
  if (value instanceof Date) return value
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  return dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value)
}

/** "01 Oct 2026" */
export function formatDate(value: string | Date): string {
  const date = toDate(value)
  return `${pad2(date.getDate())} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

const TIME = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })

/** "01 Oct 2026, 2:05 pm" */
export function formatDateTime(value: string | Date): string {
  const date = toDate(value)
  return `${formatDate(date)}, ${TIME.format(date)}`
}

/** Today's local date as YYYY-MM-DD. */
export function todayIsoDate(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

/** Whole years between a YYYY-MM-DD birth date and `at`. */
export function ageInYears(dob: string, at: Date = new Date()): number {
  const birth = toDate(dob)
  const age = at.getFullYear() - birth.getFullYear()
  const hadBirthday =
    at.getMonth() > birth.getMonth() ||
    (at.getMonth() === birth.getMonth() && at.getDate() >= birth.getDate())
  return hadBirthday ? age : age - 1
}

/** "512 B", "12.3 KB", "4.5 MB", "1.2 GB" */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(1)} ${units[unit]}`
}

const SEX_LABELS = {
  male: 'Male',
  female: 'Female',
  other: 'Other',
  unspecified: 'Not specified',
} as const

export const sexLabel = (sex: keyof typeof SEX_LABELS): string => SEX_LABELS[sex]
