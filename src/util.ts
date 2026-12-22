export const uid = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(10))
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}
export const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar date. Never use toISOString for this: IST would log late-night food on the wrong day. */
export const dayKey = (d: Date | number = new Date()): string => {
  const x = new Date(d)
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
export const fromKey = (k: string): Date => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const addDays = (k: string, n: number): string => {
  const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d)
}
export const daysBetween = (a: string, b: string): number => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5)
/** Monday = 0 */
export const weekday = (k: string): number => (fromKey(k).getDay() + 6) % 7
export const weekStart = (k: string): string => addDays(k, -weekday(k))
export const lastDays = (n: number, end = dayKey()): string[] => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const fmtDate = (k: string, opt: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  fromKey(k).toLocaleDateString('en-IN', opt)
export const relDay = (k: string, today = dayKey()): string => {
  const n = daysBetween(k, today)
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : n === -1 ? 'Tomorrow' : n > 1 && n < 7 ? `${n} days ago` : fmtDate(k)
}
export const round = (n: number, dp = 0) => { const f = 10 ** dp; return Math.round((n + Number.EPSILON) * f) / f }
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0)
export const num = (n: number, dp = 0) => round(n, dp).toLocaleString('en-IN', { maximumFractionDigits: dp })
export const kg = (n: number) => String(round(n, 2))
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
export const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}
export const parseNum = (s: string): number | null => {
  const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : null
}
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
