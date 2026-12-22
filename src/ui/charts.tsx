import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { cx } from './kit'

function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const r = useRef<HTMLDivElement>(null), [w, set] = useState(320)
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.max(200, e.contentRect.width))); if (r.current) o.observe(r.current); return () => o.disconnect() }, [])
  return [r, w]
}
function ticks(lo: number, hi: number, n = 3): number[] {
  const span = hi - lo || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!
  const out: number[] = []; for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000)
  return out
}
const fmt = (n: number) => (Math.abs(n) >= 10000 ? `${Math.round(n / 100) / 10}K` : n.toLocaleString('en-IN', { maximumFractionDigits: 2 }))
export interface Series { name: string; color: 1 | 2 | 3 | 4; values: (number | null)[]; dots?: boolean }
const col = (n: number) => `var(--s${n})`

function Table({ labels, series, unit }: { labels: string[]; series: { name: string; values: (number | null)[] }[]; unit?: string }) {
  return <details className="mt-2 text-sm"><summary className="inline-flex min-h-9 cursor-pointer items-center text-ink2">Show as table</summary>
    <div className="max-h-60 overflow-auto"><table className="w-full"><thead><tr className="text-left text-ink3"><th className="py-1 font-medium">Date</th>{series.map((s) => <th key={s.name} className="py-1 text-right font-medium">{s.name}{unit ? ` (${unit})` : ''}</th>)}</tr></thead>
      <tbody>{labels.map((l, i) => series.some((s) => s.values[i] !== null) && <tr key={i} className="border-t border-line"><td className="py-1">{l}</td>{series.map((s) => <td key={s.name} className="py-1 text-right tabular-nums">{s.values[i] === null ? '–' : fmt(s.values[i]!)}</td>)}</tr>)}</tbody></table></div></details>
}
const Legend = ({ items }: { items: { name: string; color: number; line?: boolean }[] }) => (
  <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink2">{items.map((s) => <span key={s.name} className="inline-flex items-center gap-1.5"><span className={cx('inline-block', s.line ? 'h-0.5 w-4 rounded' : 'size-2.5 rounded-full')} style={{ background: col(s.color) }} />{s.name}</span>)}</div>)

const RefKey = ({ label }: { label: string }) => <p className="mb-2 flex items-center gap-1.5 text-sm text-ink2"><span className="inline-block w-4 border-t-2 border-dashed border-ink2" />{label}</p>

interface Common { labels: string[]; unit?: string; height?: number; refLine?: { value: number; label: string }; title: string }
/** Points sit at `xs` (day offsets) when given, so gaps between sessions show their real length. */
export function LineChart({ labels, xs, series, unit, height = 170, refLine, title }: Common & { series: Series[]; xs?: number[] }) {
  const [ref, w] = useWidth(), [hi, setHi] = useState<number | null>(null)
  const vals = series.flatMap((s) => s.values).filter((v): v is number => v !== null)
  if (!vals.length) return null
  const all = refLine ? [...vals, refLine.value] : vals, t = ticks(Math.min(...all), Math.max(...all)), y0 = t[0], y1 = t[t.length - 1]
  const L = Math.max(...t.map((v) => fmt(v).length)) * 7 + 10, R = 12, T = 14, B = 22, X = xs ?? labels.map((_, i) => i), x0 = X[0], xr = X[X.length - 1] - x0 || 1
  const x = (i: number) => (labels.length === 1 ? (L + w - R) / 2 : L + ((X[i] - x0) / xr) * (w - L - R)), y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (height - T - B)
  const pick = (cx: number) => { const b = ref.current!.getBoundingClientRect(), p = cx - b.left; let best = 0, d = Infinity; labels.forEach((_, i) => { if (series.every((s) => s.values[i] === null)) return; const q = Math.abs(x(i) - p); if (q < d) { d = q; best = i } }); setHi(best) }
  const every = Math.ceil(labels.length / Math.max(2, Math.floor((w - L) / 64)))
  let lastX = -99
  return <div>{series.length > 1 && <Legend items={series.map((s) => ({ ...s, line: !s.dots }))} />}{refLine && <RefKey label={refLine.label} />}
    <div ref={ref} className="relative touch-pan-y" onPointerMove={(e) => pick(e.clientX)} onPointerDown={(e) => pick(e.clientX)} onPointerLeave={() => setHi(null)}>
      <svg width={w} height={height} role="img" aria-label={title} className="block">
        {t.map((v) => <g key={v}><line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke="var(--grid)" /><text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--ink3)">{fmt(v)}</text></g>)}
        {labels.map((l, i) => { const px = x(i); if ((labels.length > 8 && i % every) || px - lastX < 52) return null; lastX = px; return <text key={i} x={Math.min(Math.max(px, L + 12), w - R - 14)} y={height - 5} textAnchor="middle" fontSize="12" fill="var(--ink3)">{l}</text> })}
        {refLine && <g><line x1={L} x2={w - R} y1={y(refLine.value)} y2={y(refLine.value)} stroke="var(--ink2)" strokeWidth="1.5" strokeDasharray="6 4" /></g>}
        {hi !== null && <line x1={x(hi)} x2={x(hi)} y1={T} y2={height - B} stroke="var(--ink3)" />}
        {series.map((s) => { const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter((p): p is readonly [number, number] => !!p), end = pts[pts.length - 1]
          return <g key={s.name}>{s.dots ? pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.5" fill={col(s.color)} opacity=".65" />) : <><polyline points={pts.map((p) => p.join()).join(' ')} fill="none" stroke={col(s.color)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />{end && <circle cx={end[0]} cy={end[1]} r="4" fill={col(s.color)} stroke="var(--surface)" strokeWidth="2" />}</>}
            {hi !== null && s.values[hi] !== null && <circle cx={x(hi)} cy={y(s.values[hi]!)} r="5" fill={col(s.color)} stroke="var(--surface)" strokeWidth="2" />}</g> })}
      </svg>
      {hi !== null && <Tip x={x(hi)} w={w}><div className="text-ink3">{labels[hi]}</div>{series.map((s) => s.values[hi] !== null && <div key={s.name} className="whitespace-nowrap"><b className="tabular-nums">{fmt(s.values[hi]!)}{unit ? ` ${unit}` : ''}</b>{series.length > 1 && <span className="text-ink2"> {s.name.toLowerCase()}</span>}</div>)}</Tip>}
    </div><Table labels={labels} series={series} unit={unit} /></div>
}
const Tip = ({ x, w, children }: { x: number; w: number; children: ReactNode }) => <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-sm" style={x > w / 2 ? { right: w - x + 8 } : { left: x + 8 }}>{children}</div>

export function BarChart({ labels, values, unit, height = 160, refLine, color = 1, title, name }: Common & { values: (number | null)[]; color?: 1 | 2 | 3 | 4; name: string }) {
  const [ref, w] = useWidth(), [hi, setHi] = useState<number | null>(null)
  const v = values.map((x) => x ?? 0), t = ticks(0, Math.max(...v, refLine?.value ?? 0, 1)), top = t[t.length - 1]
  const L = Math.max(...t.map((k) => fmt(k).length)) * 7 + 10, T = 14, B = 22, band = (w - L - 4) / labels.length, bw = Math.max(2, Math.min(24, band - 2 - band * 0.2)), y = (k: number) => T + (1 - k / top) * (height - T - B), every = Math.ceil(labels.length / Math.floor((w - L) / 44))
  return <div>{refLine && <RefKey label={refLine.label} />}<div ref={ref} className="relative touch-pan-y" onPointerLeave={() => setHi(null)} onPointerMove={(e) => { const b = ref.current!.getBoundingClientRect(), i = Math.floor((e.clientX - b.left - L) / band); setHi(i >= 0 && i < labels.length ? i : null) }}>
    <svg width={w} height={height} role="img" aria-label={title} className="block">
      {t.map((k) => <g key={k}><line x1={L} x2={w} y1={y(k)} y2={y(k)} stroke="var(--grid)" /><text x={L - 8} y={y(k) + 4} textAnchor="end" fontSize="12" fill="var(--ink3)">{fmt(k)}</text></g>)}
      {v.map((k, i) => { const cxp = L + band * (i + 0.5), h = height - B - y(k), r = Math.min(4, bw / 2, h); return <g key={i}>{k > 0 && <path d={`M${cxp - bw / 2},${height - B}v${-(h - r)}q0,${-r} ${r},${-r}h${bw - 2 * r}q${r},0 ${r},${r}v${h - r}z`} fill={col(color)} opacity={hi === null || hi === i ? 1 : 0.55} />}{i % every === 0 && <text x={cxp} y={height - 5} textAnchor="middle" fontSize="12" fill="var(--ink3)">{labels[i]}</text>}</g> })}
      {refLine && <g><line x1={L} x2={w} y1={y(refLine.value)} y2={y(refLine.value)} stroke="var(--ink2)" strokeWidth="1.5" strokeDasharray="6 4" /></g>}
    </svg>
    {hi !== null && <Tip x={L + band * (hi + 0.5)} w={w}><div className="text-ink3">{labels[hi]}</div><b className="tabular-nums whitespace-nowrap">{values[hi] === null ? 'Not logged' : `${fmt(v[hi])}${unit ? ` ${unit}` : ''}`}</b></Tip>}
  </div><Table labels={labels} series={[{ name, values }]} unit={unit} /></div>
}

/** Weekly sets per muscle with the useful range shaded behind each bar. */
export function RangeBars({ rows, range, unit }: { rows: { label: string; value: number; note?: string }[]; range: [number, number]; unit: string }) {
  const max = Math.max(range[1] * 1.15, ...rows.map((r) => r.value))
  return <div className="flex flex-col gap-3">{rows.map((r) => <div key={r.label}><div className="mb-1 flex justify-between text-sm"><span>{r.label}{r.note && <span className="text-ink3"> · {r.note}</span>}</span><span className="tabular-nums">{fmt(r.value)} {unit}</span></div>
    <div className="relative h-3 rounded bg-bg"><div className="absolute inset-y-0 rounded bg-line" style={{ left: `${(range[0] / max) * 100}%`, width: `${((range[1] - range[0]) / max) * 100}%` }} /><div className="absolute inset-y-0.5 left-0 rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--s1)' }} /></div></div>)}
    <p className="flex items-center gap-2 text-sm text-ink3"><span className="inline-block h-3 w-6 rounded bg-line" />Useful range, {range[0]}-{range[1]} {unit}</p></div>
}
export function Ring({ value, max, children, size = 132 }: { value: number; max: number; children: ReactNode; size?: number }) {
  const r = size / 2 - 7, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, value / Math.max(max, 1)))
  return <div className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}><svg width={size} height={size} className="absolute -rotate-90" aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent-soft)" strokeWidth="10" /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${p * c} ${c}`} opacity={p > 0 ? 1 : 0} className="transition-[stroke-dasharray] duration-300" /></svg><div className="relative text-center">{children}</div></div>
}
