import { describe, expect, it } from 'vitest'
import { exerciseHistory, strengthProgress, strengthTrend } from '../src/engine/training'
import { exs, wk } from './helpers'
const trend = (ws: ReturnType<typeof wk>[], id: string) => strengthTrend(exerciseHistory(id, ws, exs.get(id)), exs.get(id)!)
describe('strength trend', () => {
  it('claims a 1RM only when every session supports one', () => {
    expect(trend([wk('2026-06-01', { leg_press: [[40, 10]] }), wk('2026-06-05', { leg_press: [[42.5, 8]] })], 'leg_press').kind).toBe('e1rm')
    const ws = [wk('2026-06-01', { leg_press: [[40, 10]] }), wk('2026-06-05', { leg_press: [[40, 15]] })], t = trend(ws, 'leg_press'), p = strengthProgress(ws, exs, '2026-05-01')[0]
    expect(t.kind).toBe('score'); expect(t.values).toHaveLength(2)
    expect(p.unit).not.toContain('1RM'); expect(p.to).toBe(t.values[1])
  })
  it('counts reps when no weight was logged and seconds when timed', () => {
    const ws = [wk('2026-06-01', { leg_press: [[0, 10]], plank: [[0, 30]] }), wk('2026-06-05', { leg_press: [[0, 14]], plank: [[0, 45]] })]
    expect(trend(ws, 'leg_press')).toMatchObject({ kind: 'reps', values: [10, 14] })
    expect(trend(ws, 'plank')).toMatchObject({ kind: 'time', values: [30, 45] })
  })
})
