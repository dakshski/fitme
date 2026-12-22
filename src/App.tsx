import { useEffect } from 'react'
import { ChartLine, Dumbbell, House, User, Utensils } from 'lucide-react'
import { registerSW } from 'virtual:pwa-register'
import { DataProvider, useData } from './store'
import { go, usePath } from './router'
import { dailySnapshot, exportJson } from './db/backup'
import { Boundary, cx, toast, Toaster } from './ui/kit'
import Home from './pages/Home'
import Onboarding from './pages/Onboarding'
import Live from './pages/Live'
import Coach from './pages/coach'
import { HistoryPage, WorkoutDetail, WorkoutHome } from './pages/workout'
import { DayEdit, PlanEdit, Plans } from './pages/plans'
import { ExerciseDetail, Library } from './pages/exercises'
import { GroceryPage, IdeasPage, NutritionPage, PlanPage, TargetsPage } from './pages/nutrition'
import { PicksPage } from './pages/picks'
import { ProgressPage } from './pages/progress'
import { DataPage, ProfileEdit, ProfilePage, SettingsPage } from './pages/Profile'

const NAV = [['/', 'Home', House], ['/workout', 'Workout', Dumbbell], ['/nutrition', 'Nutrition', Utensils], ['/progress', 'Progress', ChartLine], ['/profile', 'Profile', User]] as const
const SECTION: Record<string, string> = { '': '/', coach: '/', workout: '/workout', plan: '/workout', exercise: '/workout', history: '/workout', nutrition: '/nutrition', progress: '/progress', profile: '/profile' }

function Page({ path }: { path: string }) {
  const [clean, query] = path.split('?'), [, a = '', b = '', c = ''] = clean.split('/')
  switch (a) {
    case '': return <Home />
    case 'coach': return <Coach />
    case 'live': return <Live />
    case 'workout': return b === 'plans' ? <Plans /> : b === 'library' ? <Library /> : b === 'picks' ? <PicksPage /> : <WorkoutHome />
    case 'plan': return c ? <DayEdit planId={b} dayId={c} /> : <PlanEdit id={b} />
    case 'exercise': return <ExerciseDetail key={b} id={b} />
    case 'history': return b ? <WorkoutDetail key={b} id={b} isNew={query === 'new'} /> : <HistoryPage />
    case 'nutrition': return b === 'plan' ? <PlanPage /> : b === 'grocery' ? <GroceryPage /> : b === 'ideas' ? <IdeasPage /> : b === 'targets' ? <TargetsPage /> : <NutritionPage />
    case 'progress': return <ProgressPage tab={b || 'body'} />
    case 'profile': return b === 'settings' ? <SettingsPage /> : b === 'data' ? <DataPage /> : b ? <ProfileEdit key={b} part={b} /> : <ProfilePage />
    default: return <Home />
  }
}
function Shell() {
  const path = usePath(), sec = SECTION[path.split('?')[0].split('/')[1] ?? ''] ?? '/', live = path.startsWith('/live'), { active } = useData()
  useEffect(() => { void dailySnapshot().catch(() => {}) }, [])
  return <><Page path={path} />{!live && <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"><div className="mx-auto flex max-w-xl">{NAV.map(([to, l, I]) => { const on = sec === to; return <button key={to} aria-current={on ? 'page' : undefined} onClick={() => go(to)} className={cx('relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium', on ? 'text-accent-text' : 'text-ink2')}><I size={23} strokeWidth={on ? 2.4 : 1.9} aria-hidden />{l}{to === '/workout' && active && <span className="absolute top-2.5 left-1/2 ml-3 size-2 rounded-full bg-accent" aria-label="Workout in progress" />}</button> })}</div></nav>}</>
}
const Splash = <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading"><img src="./favicon.svg" alt="" className="size-16 rounded-2xl" /></div>

export default function App() {
  useEffect(() => { const update = registerSW({ onNeedRefresh: () => toast('An update is ready', () => void update(true), 'Restart', true) }) }, [])
  return <Boundary onExport={() => void exportJson(false)}><DataProvider loading={Splash} onboarding={<Onboarding />}><Shell /></DataProvider><Toaster /></Boundary>
}
