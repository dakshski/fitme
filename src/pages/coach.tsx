import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Eye, SendHorizontal } from 'lucide-react'
import { ask, EXAMPLES, insights, type Answer, type Insight } from '../engine/coach'
import { useData } from '../store'
import { go } from '../router'
import { Btn, Card, cx, Empty, H2, inputCls, Screen } from '../ui/kit'

const TONE = { act: [CircleAlert, 'text-warn', 'Act on this'], watch: [Eye, 'text-ink2', 'Keep an eye on'], good: [CircleCheck, 'text-good', 'Going well'] } as const
export function InsightCard({ i }: { i: Insight }) {
  const [I, c, l] = TONE[i.tone]
  return <Card><div className="flex gap-3"><I size={21} className={cx('mt-0.5 shrink-0', c)} aria-label={l} /><div className="min-w-0 flex-1"><h3 className="font-semibold">{i.title}</h3><p className="mt-0.5 text-sm text-ink2">{i.evidence}</p><p className="mt-2">{i.action}</p>{i.link && <button className="-ml-2 mt-1 min-h-10 px-2 text-sm font-semibold text-accent-text" onClick={() => go(i.link!)}>Open</button>}</div></div></Card>
}
export default function Coach() {
  const { coach } = useData(), ins = insights(coach), [q, setQ] = useState(''), [chat, setChat] = useState<{ q: string; a: Answer }[]>([]), end = useRef<HTMLDivElement>(null)
  const send = (t: string) => { if (!t.trim()) return; setChat((c) => [...c, { q: t.trim(), a: ask(t, coach) }]); setQ('') }
  useEffect(() => { if (chat.length) end.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [chat.length])
  return <Screen title="My Fitness Coach" sub="Works offline from your own logs" backTo="/">
    <Card><H2>Ask about your data</H2>
      {chat.length > 0 && <div className="mb-4 flex flex-col gap-3" aria-live="polite">{chat.map((m, i) => <div key={i} className="flex flex-col gap-2"><p className="ml-10 self-end rounded-2xl rounded-br-md bg-accent px-4 py-2 font-medium text-on-accent">{m.q}</p><div className="mr-4 rounded-2xl rounded-bl-md bg-raised px-4 py-3"><p>{m.a.text}</p>{m.a.bullets && <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-ink2">{m.a.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}{m.a.link && <button className="mt-1 min-h-10 text-sm font-semibold text-accent-text" onClick={() => go(m.a.link!.to)}>{m.a.link.label}</button>}</div></div>)}<div ref={end} /></div>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(q) }}><input className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Last bench press?" aria-label="Ask your coach" enterKeyHint="send" /><Btn variant="primary" type="submit" aria-label="Ask" disabled={!q.trim()}><SendHorizontal size={20} /></Btn></form>
      <div className="scroll-x -mx-4 mt-3 flex gap-2 px-4">{EXAMPLES.map((e) => <button key={e} onClick={() => send(e)} className="min-h-10 shrink-0 rounded-full bg-raised px-4 text-sm">{e}</button>)}</div></Card>
    <h2 className="px-1 text-[1.0625rem] font-semibold">What your data shows</h2>
    {ins.length ? ins.map((i) => <InsightCard key={i.id} i={i} />) : <Empty title="Not enough data yet" text="Advice starts after about a week of food logs, a few weigh-ins and two weeks of training. Nothing is made up before then." />}
  </Screen>
}
