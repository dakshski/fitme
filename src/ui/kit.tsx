import { Component, useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Minus, Plus, X, type LucideIcon } from 'lucide-react'
import { back, go, openSheet } from '../router'
import { clamp, parseNum, round } from '../util'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

export function Screen({ title, sub, right, backTo, children }: { title: string; sub?: ReactNode; right?: ReactNode; backTo?: string; children: ReactNode }) {
  return (
    <main className="page-in mx-auto w-full max-w-xl px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-32">
      <header className="mb-4 flex min-h-12 items-center gap-2">
        {backTo && <IconBtn icon={ChevronLeft} label="Back" onClick={() => back(backTo)} className="-ml-2" />}
        <div className="min-w-0 flex-1"><h1 className="title text-[2.125rem]">{title}</h1>{sub && <p className="text-sm text-ink2">{sub}</p>}</div>
        {right}
      </header>
      <div className="flex flex-col gap-4">{children}</div>
    </main>
  )
}
export const Card = ({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) =>
  onClick ? <button onClick={onClick} className={cx('card block w-full rounded-3xl bg-surface p-4 text-left transition-transform active:scale-[0.985]', className)}>{children}</button>
    : <section className={cx('card rounded-3xl bg-surface p-4', className)}>{children}</section>
export const H2 = ({ children, right }: { children: ReactNode; right?: ReactNode }) => (
  <div className="mb-3 flex items-center justify-between gap-3"><h2 className="title text-[1.375rem]">{children}</h2>{right}</div>)

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg'; icon?: LucideIcon; full?: boolean }
export function Btn({ variant = 'soft', size = 'md', icon: I, full, className, children, ...p }: BtnProps) {
  return <button {...p} className={cx('inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-transform active:scale-[0.97] disabled:opacity-45', full && 'w-full',
    size === 'sm' ? 'min-h-10 px-3 text-sm' : size === 'lg' ? 'min-h-14 px-5 text-lg' : 'min-h-12 px-4',
    variant === 'primary' && 'bg-accent text-on-accent active:brightness-90', variant === 'soft' && 'bg-raised text-ink active:bg-line',
    variant === 'ghost' && 'text-accent-text active:bg-raised', variant === 'danger' && 'bg-bad-fill text-white active:brightness-90', className)}>
    {I && <I size={size === 'sm' ? 16 : 20} aria-hidden />}{children}</button>
}
export const IconBtn = ({ icon: I, label, className, ...p }: { icon: LucideIcon; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) =>
  <button {...p} aria-label={label} title={label} className={cx('grid size-11 shrink-0 place-items-center rounded-2xl text-ink2 active:bg-raised disabled:opacity-30', className)}><I size={21} aria-hidden /></button>
export const Row = ({ title, sub, right, onClick, icon: I, to, lead }: { lead?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; to?: string; icon?: LucideIcon }) => {
  const inner = <>{lead}{I && <I size={20} className="shrink-0 text-ink2" aria-hidden />}<div className="min-w-0 flex-1"><div className="font-medium">{title}</div>{sub && <div className="text-sm text-ink2">{sub}</div>}</div>{right}{(to || onClick) && !right && <ChevronRight size={18} className="shrink-0 text-ink3" aria-hidden />}</>
  const c = 'flex min-h-14 w-full items-center gap-3 py-2 text-left'
  return to || onClick ? <button className={cx(c, 'active:opacity-70')} onClick={onClick ?? (() => go(to!))}>{inner}</button> : <div className={c}>{inner}</div>
}
export const List = ({ children }: { children: ReactNode }) => <div className="divide-y divide-line">{children}</div>
export const Empty = ({ title, text, action }: { title: string; text: string; action?: ReactNode }) => (
  <div className="card rounded-3xl bg-surface px-5 py-8 text-center"><p className="title text-xl">{title}</p><p className="mx-auto mt-1 mb-4 max-w-xs text-sm text-ink2">{text}</p>{action}</div>)

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const cb = useRef(onClose), ref = useRef<HTMLDivElement>(null); cb.current = onClose
  useEffect(() => {
    const release = openSheet(() => cb.current()), was = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current === [...document.querySelectorAll('[role=dialog]')].pop()) cb.current() }
    document.addEventListener('keydown', k)
    return () => { release(); document.removeEventListener('keydown', k); was?.focus?.({ preventScroll: true }) }
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="fade-in absolute inset-0 bg-black/60" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal aria-label={title} className="sheet-in relative mx-auto flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-surface outline-none">
        <div className="flex items-center gap-2 px-5 pt-4 pb-2"><h2 className="title flex-1 text-2xl">{title}</h2><IconBtn icon={X} label="Close" onClick={onClose} className="-mr-2" /></div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
        {footer && <div className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">{footer}</div>}
      </div>
    </div>, document.body)
}
export function Confirm({ title, text, yes, onYes, onClose, danger = true }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void; danger?: boolean }) {
  return <Sheet title={title} onClose={onClose} footer={<div className="flex gap-3"><Btn full onClick={onClose}>Cancel</Btn><Btn full variant={danger ? 'danger' : 'primary'} onClick={() => { onClose(); onYes() }}>{yes}</Btn></div>}><p className="text-ink2">{text}</p></Sheet>
}

export function NumInput({ value, onChange, className, dp = 2, min = 0, max = 99999, ...p }: { value: number | null | undefined; onChange: (n: number | null) => void; dp?: number; min?: number; max?: number } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'>) {
  const show = value === null || value === undefined ? '' : String(round(value, dp)), [t, set] = useState(show), focus = useRef(false)
  useEffect(() => { if (!focus.current) set(show) }, [show])
  return <input {...p} type="text" inputMode={dp ? 'decimal' : 'numeric'} value={t} className={className ?? inputCls}
    onFocus={(e) => { focus.current = true; e.target.select() }} onBlur={() => { focus.current = false; set(show) }}
    onChange={(e) => { const s = e.target.value.replace(/[^0-9.,]/g, ''); set(s); const n = parseNum(s); onChange(n === null ? null : clamp(round(n, dp), min, max)) }} />
}
export const inputCls = 'h-12 w-full rounded-xl border border-line bg-bg px-3 text-ink placeholder:text-ink3 focus:border-accent-text focus:outline-none'
export const Field = ({ label, hint, children, error }: { label: string; hint?: string; children: ReactNode; error?: string | false }) => (
  <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink2">{label}</span>{children}{error ? <span className="mt-1 block text-sm text-bad">{error}</span> : hint && <span className="mt-1 block text-sm text-ink3">{hint}</span>}</label>)
export const Group = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div role="group" aria-label={label}><div className="mb-1.5 text-sm font-medium text-ink2">{label}</div>{children}{hint && <div className="mt-1 text-sm text-ink3">{hint}</div>}</div>)

export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, label, unit, big, dp = 2 }: { value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; label: string; unit?: string; big?: boolean; dp?: number }) {
  const set = (n: number) => onChange(clamp(round(n, 2), min, max)), b = cx('grid shrink-0 place-items-center rounded-xl bg-raised active:bg-line', big ? 'h-16 w-14 max-[400px]:w-11' : 'size-11')
  return (
    <div className="flex min-w-0 items-center gap-1.5 max-[400px]:gap-0.5" role="group" aria-label={label}>
      <button className={b} aria-label={`Decrease ${label}`} onClick={() => set(value - step)}><Minus size={big ? 24 : 18} /></button>
      <div className="relative min-w-0 flex-1 text-center">
        <NumInput aria-label={label} dp={dp} value={value} min={min} max={max} onChange={(n) => set(n ?? min)} className={cx('num w-full min-w-0 bg-transparent text-center focus:outline-none', big ? 'h-11 text-4xl max-[400px]:text-3xl' : 'h-11 text-xl')} />
        {unit && <div className={cx('pointer-events-none text-ink3', big ? '-mt-1 text-xs' : 'sr-only')}>{unit}</div>}
      </div>
      <button className={b} aria-label={`Increase ${label}`} onClick={() => set(value + step)}><Plus size={big ? 24 : 18} /></button>
    </div>
  )
}
export function Seg<T extends string | number>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-xl bg-bg p-1 ring-1 ring-line ring-inset">{options.map((o) => (
    <button key={o.id} role="radio" aria-checked={o.id === value} onClick={() => onChange(o.id)} className={cx('min-h-10 flex-1 rounded-lg px-1.5 text-sm font-medium leading-tight', o.id === value ? 'bg-raised text-ink' : 'text-ink2')}>{o.label}</button>))}</div>
}
export const Chip = ({ on, children, onClick, label }: { on?: boolean; children: ReactNode; onClick: () => void; label?: string }) =>
  <button onClick={onClick} aria-pressed={!!on} aria-label={label} className={cx('min-h-10 shrink-0 rounded-full px-4 text-sm font-medium', on ? 'bg-accent text-on-accent' : 'bg-raised text-ink')}>{children}</button>
export function Chips<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return <div className="flex flex-wrap gap-2">{options.map((o) => { const on = value.includes(o.id); return <Chip key={o.id} on={on} onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}>{o.label}</Chip> })}</div>
}
/** A calculated value, or a control to set your own. */
export const AutoOr = ({ auto, onAuto, onOwn, children }: { auto: boolean; onAuto: () => void; onOwn: () => void; children: ReactNode }) =>
  <div className="flex flex-col gap-2"><div className="flex gap-2"><Chip on={auto} onClick={onAuto}>Auto</Chip><Chip on={!auto} onClick={() => { if (auto) onOwn() }}>Set my own</Chip></div>{!auto && children}</div>
export const Toggle = ({ on, onChange, label, sub }: { on: boolean; onChange: (b: boolean) => void; label: string; sub?: string }) => (
  <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center gap-3 py-2 text-left">
    <span className="flex-1"><span className="font-medium">{label}</span>{sub && <span className="block text-sm text-ink2">{sub}</span>}</span>
    <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-1 size-5 rounded-full transition-all', on ? 'left-6 bg-on-accent' : 'left-1 bg-ink2')} /></span>
  </button>)
export function Scale5({ value, onChange, low, high, label }: { value: number | undefined; onChange: (n: number) => void; low: string; high: string; label: string }) {
  return <div role="radiogroup" aria-label={label}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{label}</span></div>
    <div className="flex gap-1.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={value === n} onClick={() => onChange(n)} className={cx('num h-12 flex-1 rounded-xl text-lg', value === n ? 'bg-accent text-on-accent' : 'bg-raised')}>{n}</button>)}</div>
    <div className="mt-1 flex justify-between text-xs text-ink3"><span>{low}</span><span>{high}</span></div></div>
}
export const Bar = ({ value, max, tone = 'accent', label }: { value: number; max: number; tone?: 'accent' | 's1' | 's2' | 's3' | 'good'; label?: string }) => {
  const c = { accent: 'var(--accent)', s1: 'var(--s1)', s2: 'var(--s2)', s3: 'var(--s3)', good: 'var(--good)' }[tone]
  return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={Math.round(max)} aria-valuemin={0} className="h-2.5 overflow-hidden rounded-full" style={{ background: `color-mix(in oklab, ${c} 22%, var(--surface))` }}><div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${clamp((value / Math.max(max, 1)) * 100, 0, 100)}%`, background: c }} /></div>
}
export const Stat = ({ label, value, unit, sub }: { label: string; value: ReactNode; unit?: string; sub?: ReactNode }) => (
  <div className="min-w-0"><div className="text-sm text-ink2">{label}</div><div className="num text-2xl leading-tight">{value}{unit && <span className="ml-1 text-base text-ink2">{unit}</span>}</div>{sub && <div className="text-sm text-ink3">{sub}</div>}</div>)

// Toast with optional undo
interface T { id: number; text: string; undo?: () => void; action?: string; sticky?: boolean }
let push: (t: Omit<T, 'id'>) => void = () => {}
export const toast = (text: string, undo?: () => void, action = 'Undo', sticky = false) => push({ text, undo, action, sticky })
export function Toaster() {
  const [t, set] = useState<T | null>(null)
  useEffect(() => { push = (x) => set({ ...x, id: Date.now() }) }, [])
  useEffect(() => { if (!t || t.sticky) return; const i = setTimeout(() => set(null), t.undo ? 7000 : 3000); return () => clearTimeout(i) }, [t])
  return <div aria-live="polite" className={cx('pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4', window.location.hash.startsWith('#/live') ? 'top-[calc(env(safe-area-inset-top)+4.75rem)]' : 'bottom-24')}>{t && <div key={t.id} className={'sheet-in pointer-events-auto flex min-h-12 max-w-md items-center gap-2 rounded-xl bg-ink py-1 pl-4 text-bg shadow-lg ' + (t.undo || t.sticky ? 'pr-2' : 'pr-4')}><span className="text-sm font-medium">{t.text}</span>{t.undo && <button className="min-h-10 rounded-lg px-3 text-sm font-bold underline" onClick={() => { t.undo!(); set(null) }}>{t.action}</button>}{t.sticky && <button aria-label="Dismiss" className="grid size-10 place-items-center" onClick={() => set(null)}><X size={18} /></button>}</div>}</div>
}

export class Boundary extends Component<{ children: ReactNode; onExport: () => void }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return <main className="mx-auto max-w-xl p-6"><h1 className="num text-2xl">This screen failed to open</h1><p className="mt-2 text-ink2">Your data is still saved on this phone. Reload the app, and if it happens again export a backup.</p><p className="my-4 rounded-xl bg-surface p-3 text-sm break-words text-ink3">{this.state.err.message}</p>
      <div className="flex gap-3"><Btn variant="primary" onClick={() => { window.location.hash = '/'; window.location.reload() }}>Reload app</Btn><Btn onClick={this.props.onExport}>Export backup</Btn></div></main>
  }
}
