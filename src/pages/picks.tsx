import { MuscleThumb } from '../ui/body'
import { useState } from 'react'
import { Ban, Check, Sparkles } from 'lucide-react'
import type { Exercise, Profile } from '../db/types'
import { choices } from '../data/splits'
import { useData } from '../store'
import { plural } from '../util'
import { Btn, Card, List, Screen, Seg, Sheet } from '../ui/kit'
import { ChoiceButtons, HowTo, line, useExerciseSearch } from './exercises'
import { NewPlanSheet } from './plans'

export const picksText = (p: Profile) => { const { picks, skips } = choices(p); return picks.size || skips.size ? `${picks.size} picked, ${skips.size} never suggested` : 'Choose what goes into your plans' }

export function PicksPage() {
  const { profile, plan } = useData(), [status, setStatus] = useState<'all' | 'pick' | 'skip'>('all'), s = useExerciseSearch({ status }), [make, setMake] = useState(false), [info, setInfo] = useState<Exercise | null>(null)
  const { picks, skips } = choices(profile)
  return <Screen title="My exercises" sub={picksText(profile)} backTo="/workout">
    <Card><p className="text-sm text-ink2"><Check size={16} className="mr-1 inline align-text-bottom text-accent-text" aria-hidden /><b className="font-semibold text-ink">I do this</b> puts it in new plans and at the top of swap lists. <Ban size={15} className="mr-1 inline align-text-bottom text-bad" aria-hidden /><b className="font-semibold text-ink">Never suggest</b> keeps it out of both. Muscles without a pick are filled from your equipment.</p>
      {picks.size > 0 && <><Btn full variant="primary" icon={Sparkles} className="mt-4" onClick={() => setMake(true)}>Make a plan from {plural(picks.size, 'pick')}</Btn>{plan && <p className="mt-2 text-center text-sm text-ink3">Adds a new plan. {plan.name} is not changed.</p>}</>}</Card>
    {s.ui}
    <Seg label="Show" value={status} onChange={setStatus} options={[{ id: 'all', label: 'All' }, { id: 'pick', label: `I do this (${picks.size})` }, { id: 'skip', label: `Never (${skips.size})` }]} />
    <Card className="py-1"><List>{s.shown.map((e) => <div key={e.id} className="flex items-center gap-2 py-1"><button className="flex min-h-13 min-w-0 flex-1 items-center gap-3 text-left active:opacity-70" onClick={() => setInfo(e)}><MuscleThumb ex={e} size={44} /><span className="min-w-0"><span className="font-medium">{e.name}</span><span className="block text-sm text-ink2">{line(e)}</span></span></button><ChoiceButtons ex={e} picked={picks.has(e.id)} skipped={skips.has(e.id)} /></div>)}</List>{s.more}
      {!s.list.length && <p className="py-6 text-center text-ink2">{status === 'pick' && !picks.size ? 'Nothing picked yet. Tap the tick next to an exercise you do.' : status === 'skip' && !skips.size ? 'Nothing here yet.' : 'Nothing matches those filters.'}</p>}</Card>
    {make && <NewPlanSheet onClose={() => setMake(false)} />}
    {info && <Sheet title={info.name} onClose={() => setInfo(null)}><HowTo ex={info} /></Sheet>}
  </Screen>
}
