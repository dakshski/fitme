import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Eye } from 'lucide-react'
import { EXAMPLES, insights, type Insight } from '../engine/coach'
import { COMMAND_EXAMPLES } from '../engine/command'
import { useData } from '../store'
import { go } from '../router'
import { Card, cx, Empty, H2, Screen } from '../ui/kit'
import { ReplyView, SayChips, SayForm, useReply, type Reply } from './change'

const TONE = { act: [CircleAlert, 'text-warn', 'Act on this'], watch: [Eye, 'text-ink2', 'Keep an eye on'], good: [CircleCheck, 'text-good', 'Going well'] } as const
export function InsightCard({ i }: { i: Insight }) {
  const [I, c, l] = TONE[i.tone]
  return <Card><div className="flex gap-3"><I size={21} className={cx('mt-0.5 shrink-0', c)} aria-label={l} /><div className="min-w-0 flex-1"><h3 className="font-semibold">{i.title}</h3><p className="mt-0.5 text-sm text-ink2">{i.evidence}</p><p className="mt-2">{i.action}</p>{i.link && <button className="-ml-2 mt-1 min-h-10 px-2 text-sm font-semibold text-accent-text" onClick={() => go(i.link!)}>Open</button>}</div></div></Card>
}
export default function Coach() {
  const { coach, plan } = useData(), ins = insights(coach), reply = useReply(plan), [chat, setChat] = useState<{ q: string; reply: Reply }[]>([]), end = useRef<HTMLDivElement>(null)
  const send = (q: string) => setChat((c) => [...c, { q, reply: reply(q) }])
  useEffect(() => { if (chat.length) end.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [chat.length])
  return <Screen title="My Fitness Coach" sub="Works offline from your own logs" backTo="/">
    <Card><H2>Ask, or change your plan</H2>
      {chat.length > 0 && <div className="mb-4 flex flex-col gap-3" aria-live="polite">{chat.map((m, i) => <div key={i} className="flex flex-col gap-2"><p className="ml-10 self-end rounded-2xl rounded-br-md bg-accent px-4 py-2 font-medium text-on-accent">{m.q}</p><div className="mr-4 rounded-2xl rounded-bl-md bg-raised px-4 py-3"><ReplyView reply={m.reply} onSay={send} /></div></div>)}<div ref={end} /></div>}
      <SayForm onSend={send} placeholder="Last bench press?" label="Ask your coach" />
      <SayChips items={[...EXAMPLES.slice(0, 2), ...COMMAND_EXAMPLES.slice(0, 3), ...EXAMPLES.slice(2)]} onSend={send} /></Card>
    <h2 className="px-1 text-[1.0625rem] font-semibold">What your data shows</h2>
    {ins.length ? ins.map((i) => <InsightCard key={i.id} i={i} />) : <Empty title="Not enough data yet" text="Advice starts after about a week of food logs, a few weigh-ins and two weeks of training. Nothing is made up before then." />}
  </Screen>
}
