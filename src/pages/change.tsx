import { useEffect, useRef, useState } from 'react'
import { SendHorizontal } from 'lucide-react'
import { db } from '../db/db'
import type { Plan } from '../db/types'
import { ask, CANT_ANSWER, type Answer } from '../engine/coach'
import { command, COMMAND_EXAMPLES, type CommandResult } from '../engine/command'
import { useData } from '../store'
import { go } from '../router'
import { Btn, Card, H2, inputCls, toast } from '../ui/kit'

export type Reply = { r: CommandResult; base: Plan | null } | { a: Answer }
/** A request changes the plan, anything else is a question for the coach. */
export function useReply(plan: Plan | null) {
  const { exs, profile, today, settings, coach } = useData()
  return (text: string): Reply => {
    const r = command(text, { plan, exs, profile, today, lifts: settings.lifts })
    if (r && !(r.kind === 'problem' && r.unsure)) return { r, base: plan }
    const a = ask(text, coach); return r && a.text === CANT_ANSWER ? { r, base: plan } : { a }
  }
}
async function apply(base: Plan, next: Plan): Promise<boolean> {
  const ok = await db.transaction('rw', db.plans, async () => { const cur = await db.plans.get(base.id); if (!cur || cur.updatedAt !== base.updatedAt) return false; await db.plans.put({ ...next, updatedAt: Date.now() }); return true })
  if (ok) toast('Plan updated', () => void db.plans.put({ ...base, updatedAt: Date.now() })); else toast('Your plan has changed since then. Send the request again')
  return ok
}
const Bullets = ({ items }: { items: string[] }) => <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">{items.map((b, i) => <li key={i}>{b}</li>)}</ul>

/** Shows an answer, or exactly what a request would change, with nothing saved until Apply. */
export function ReplyView({ reply, onSay, onDone, onCancel }: { reply: Reply; onSay: (t: string) => void; onDone?: () => void; onCancel?: () => void }) {
  const [state, setState] = useState<'open' | 'applied' | 'cancelled'>('open'), [all, setAll] = useState(false)
  if ('a' in reply) { const { a } = reply; return <><p>{a.text}</p>{a.bullets && <div className="text-ink2"><Bullets items={a.bullets} /></div>}{a.link && <button className="mt-1 min-h-10 text-sm font-semibold text-accent-text" onClick={() => go(a.link!.to)}>{a.link.label}</button>}</> }
  const { r, base } = reply
  if (r.kind === 'problem') return <><p>{r.text}</p>{!base && <button className="mt-1 min-h-10 text-sm font-semibold text-accent-text" onClick={() => go('/workout/plans')}>Choose a plan</button>}</>
  if (r.kind === 'question') return <><p>{r.text}</p><div className="mt-2 flex flex-wrap gap-2">{r.options.map((o) => <button key={o.say} className="min-h-10 rounded-full bg-surface px-4 text-left text-sm font-medium ring-1 ring-line ring-inset active:bg-line" onClick={() => onSay(o.say)}>{o.label}</button>)}</div></>
  const lines = all ? r.lines : r.lines.slice(0, 8)
  return <><p className="font-semibold">{state === 'applied' ? `Changed in ${r.plan.name}` : state === 'cancelled' ? 'Not changed' : `Change ${r.plan.name}, every week:`}</p><Bullets items={lines} />
    {lines.length < r.lines.length && <button className="min-h-10 text-sm font-semibold text-accent-text" onClick={() => setAll(true)}>Show {r.lines.length - lines.length} more</button>}
    {r.notes.map((n) => <p key={n} className="mt-2 text-sm text-ink2">{n}</p>)}
    {state === 'open' && <div className="mt-3 flex gap-2"><Btn size="sm" variant="primary" onClick={async () => { if (await apply(base!, r.plan)) { setState('applied'); onDone?.() } }}>Apply</Btn><Btn size="sm" variant="ghost" onClick={() => { setState('cancelled'); onCancel?.() }}>Cancel</Btn></div>}</>
}
export function SayForm({ onSend, placeholder, label }: { onSend: (t: string) => void; placeholder: string; label: string }) {
  const [t, setT] = useState('')
  return <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onSend(t.trim()); setT('') } }}><input className={inputCls} value={t} onChange={(e) => setT(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint="send" maxLength={300} /><Btn variant="primary" type="submit" aria-label="Send" disabled={!t.trim()}><SendHorizontal size={20} /></Btn></form>
}
export const SayChips = ({ items, onSend }: { items: string[]; onSend: (t: string) => void }) => <div className="scroll-x -mx-4 mt-3 flex gap-2 px-4">{items.map((e) => <button key={e} onClick={() => onSend(e)} className="min-h-10 shrink-0 rounded-full bg-raised px-4 text-sm">{e}</button>)}</div>

export function ChangeCard({ plan }: { plan: Plan }) {
  const reply = useReply(plan), [last, setLast] = useState<{ q: string; reply: Reply; n: number } | null>(null), box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (last) box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [last])
  const send = (q: string) => setLast((l) => ({ q, reply: reply(q), n: (l?.n ?? 0) + 1 }))
  return <Card><H2>Tell me what to change</H2><SayForm onSend={send} placeholder="Move leg day to Friday" label="Tell me what to change in this plan" />
    <div ref={box} aria-live="polite">{last && <div className="mt-3 rounded-2xl bg-raised px-4 py-3"><p className="mb-1 text-sm text-ink2">{last.q}</p><ReplyView key={last.n} reply={last.reply} onSay={send} onDone={() => setLast(null)} onCancel={() => setLast(null)} /></div>}</div>
    {!(last && 'r' in last.reply && last.reply.r.kind !== 'problem') && <SayChips items={COMMAND_EXAMPLES} onSend={send} />}</Card>
}
