import { trendNote, type strengthTrend } from '../engine/training'
import { daysBetween, fmtDate } from '../util'
import { LineChart } from './charts'

export const StrengthChart = ({ t }: { t: ReturnType<typeof strengthTrend> }) => <><LineChart title={t.label} unit={t.unit === 'strength score' ? '' : t.unit.split(' ')[0]} labels={t.sessions.map((s) => fmtDate(s.date))} xs={t.sessions.map((s) => daysBetween(t.sessions[0].date, s.date))} series={[{ name: t.label.replace(/ \(.*/, ''), color: 1, values: t.values }]} />{trendNote(t.kind) && <p className="mt-1 text-sm text-ink3">{trendNote(t.kind)}</p>}</>
