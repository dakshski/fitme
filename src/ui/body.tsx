import type { CSSProperties } from 'react'
import type { Exercise, Muscle } from '../db/types'

// A front and back figure drawn as one half and mirrored. Coordinates are in a 100 × 200 box.
const SKIN = 'M50 4C44 4 41.5 8.5 41.8 14C42 19 44 22 45 25L44.5 30C41 33 35 34 31 36C26 38 23.5 43 23 50C22.5 57 20.5 62 19.5 69C18 77 15.5 86 14 95C12 99 10.5 103 12.3 106.5C14.5 109 17.5 107 18.8 103C19.6 100 20 97 20.8 95C24 87 27 79 28.3 71C29 67 30 63 30.8 59C31.5 66 33 73 33.3 80C33.6 87 31.5 93 30.5 101C29 112 30 124 33 135C33.6 139 33 143 32.3 148C31.6 158 34 169 36 179C36.5 184 33.5 188 32.5 191C32.5 194.5 40 195 42.7 192C44 189 43 184 43.3 179C44.5 169 46.2 158 45.6 148C45.2 143 45.6 138 46.2 133C47.5 124 49 114 49.4 105L50 104Z'
const ARM = 'M21.2 69.5C23.5 71.5 26 71.7 27.3 71C26.3 78.5 23.3 86 20 93.5C18.2 94.6 16.5 94.2 15.7 92.8C17 84 19.2 77 21.2 69.5Z'
type Shapes = [Muscle, string][]
const FRONT: Shapes = [
  ['neck_traps', 'M45.3 26.5L44.8 31C41.5 33.3 38 34.3 35 35.3C40 35.6 45 36.2 49.3 37L49.3 31Z'],
  ['shoulders', 'M33 36.3C27 38 24.4 43 24.1 50.2C27 51.2 30 49.3 32 45.3C33.4 42.3 34.7 39.5 36.3 37.6Z'],
  ['chest', 'M49.3 39.3C44 37.6 39.5 37.6 37 39C34 42 32.6 46 33 50C34.5 55.6 41 57.6 46 55.7C48.2 54.8 49.3 53.6 49.3 52Z'],
  ['biceps', 'M23.8 52.5C27 53.7 29.6 52.2 31 49.7C31.2 56 29.6 63 27.3 69C24.7 70 22.5 69 21.7 67C22.2 61.6 23.1 57 23.8 52.5Z'],
  ['forearms', ARM],
  ['abs', 'M43.4 58.6C45 58.3 47.5 57.6 49.3 56.8L49.3 65L43.3 65.4Z'], ['abs', 'M43.3 67L49.3 66.6L49.3 74.2L43.5 74.6Z'], ['abs', 'M43.6 76.2L49.3 75.8L49.3 84L44.1 84.2Z'], ['abs', 'M44.3 85.8L49.3 85.6L49.3 100C46.8 97 45 91.5 44.3 85.8Z'],
  ['abs', 'M41.8 59C38 59.4 34.7 57.5 33.2 55C33.2 64 35 72 35 80C35 85 34.6 88 34 90.7C37.8 92 41 93.7 43.4 96.2L42 84Z'],
  ['quads', 'M33.8 93C31.3 101 30.8 112 32 121.5C33 128.5 35 133.5 37.6 133.5C40 130 41.2 122 41.6 114C42 106.5 40 98 33.8 93Z'], ['quads', 'M43 110.5C43.7 118 42.7 127 40.7 132.7C42.6 136 45 134 45.6 130C47 122 48 114.5 48.4 106.5C46.6 106.3 44.2 107.5 43 110.5Z'], ['quads', 'M36.5 93.4C40.6 97 43.4 101 44.6 105.6L48.8 104.6C48 101.5 44 96.5 36.5 93.4Z'],
  ['calves', 'M34.2 142C32.6 151 34 162 36.7 172C38.4 167 38.4 152 36.6 143Z'], ['calves', 'M44 143C46 151 44.6 162 42.4 171C41 163 41.4 150 44 143Z'],
]
const BACK: Shapes = [
  ['neck_traps', 'M45.6 24L45 30.2C42 33 38 34.4 35 35.6C40 38 43.4 44 45.7 52L49.3 66L49.3 24Z'],
  ['shoulders', 'M33 36.4C27 38 24.4 43 24.1 50C27.5 50 31 47.2 34 43.8C36 41.8 38 41 38.7 39.8C37.2 38 35 37 33 36.4Z'],
  ['triceps', 'M23.8 52C27.6 52 30.3 50 31.7 47.6C31.7 56 30 64 27.4 70C25 70.8 22.5 69.6 21.6 67.4C22.1 62 23 57 23.8 52Z'],
  ['forearms', ARM],
  ['back', 'M35 45C37.5 43.2 39.4 42.2 40.6 42.7C43 47 45 53 46.3 59L49.3 70L49.3 85.5C45 83 40 76.5 37 69.5C34.5 62.5 33 53.5 35 45Z'],
  ['glutes', 'M49.3 88.2C44 86.2 37 87.2 34 91.2C31.4 96 31.8 103 35 106.6C40 109.7 47 108.7 49.3 105.2Z'],
  ['hamstrings', 'M31.8 107.6C36 111.6 43 112 48.6 109.6C48.1 118 46.6 127 44.6 134C42.6 130 41 127.3 40 127C38.5 128.3 37 132 35.5 135.7C33 128 31 117.6 31.8 107.6Z'],
  ['calves', 'M34.6 139C31.5 146 32.6 157 36 165.4C38 164 38.9 158 38.9 150.5C38.9 145 37 141 34.6 139Z'], ['calves', 'M44 138C41.6 141 40.3 146 40.3 151C40.3 158 41 163.4 43 164.4C46 157 46.4 146 44 138Z'],
]
type Look = { heat: Partial<Record<Muscle, number>>; on?: string; off?: string; skin?: string }
function Figure({ shapes, heat, on = 'var(--accent)', off = 'var(--body-off)', skin = 'var(--body-skin)' }: Look & { shapes: Shapes }) {
  const half = <><path d={SKIN} fill={skin} />{shapes.map(([m, d], i) => { const h = heat[m] ?? 0; return <g key={i}><path d={d} fill={off} />{h > 0 && <path d={d} fill={on} opacity={0.35 + 0.65 * Math.min(1, h)} />}</g> })}</>
  return <>{half}<g transform="matrix(-1 0 0 1 100 0)">{half}</g></>
}
/** Front and back view with muscles lit from 0 (rested) to 1. */
export function BodyMap({ className, style, label, side, ...look }: Look & { className?: string; style?: CSSProperties; label?: string; side?: 'front' | 'back' }) {
  return <svg viewBox={side ? '8 2 84 194' : '8 2 176 194'} className={className} style={style} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
    {side !== 'back' && <Figure shapes={FRONT} {...look} />}{side !== 'front' && <g transform={side ? undefined : 'translate(92 0)'}><Figure shapes={BACK} {...look} /></g>}</svg>
}
const CROP: Record<Muscle, ['front' | 'back', string]> = {
  chest: ['front', '22 20 56 56'], back: ['back', '20 30 60 60'], shoulders: ['front', '18 16 64 64'], biceps: ['front', '10 32 46 46'], triceps: ['back', '10 32 46 46'], forearms: ['front', '4 58 44 44'],
  quads: ['front', '20 84 60 60'], hamstrings: ['back', '20 88 60 60'], glutes: ['back', '22 72 56 56'], calves: ['back', '22 128 56 56'], abs: ['front', '20 48 60 60'], neck_traps: ['back', '22 10 56 56'],
}
/** Small square close-up of the muscle an exercise trains. */
export function MuscleThumb({ ex, muscle = ex?.muscle, size = 48, className }: { ex?: Pick<Exercise, 'muscle' | 'secondary'>; muscle?: Muscle; size?: number; className?: string }) {
  const m = muscle ?? 'chest', [side, box] = CROP[m]
  return <span className={`muscle-thumb block shrink-0 overflow-hidden rounded-2xl ${className ?? ''}`} style={{ width: size, height: size }} aria-hidden><svg viewBox={box} width={size} height={size}><Figure shapes={side === 'front' ? FRONT : BACK} heat={{ [m]: 1 }} on={`var(--m-${GROUP_TONE[m]})`} /></svg></span>
}
export const GROUP_TONE: Record<Muscle, 'push' | 'pull' | 'legs' | 'core'> = { chest: 'push', shoulders: 'push', triceps: 'push', back: 'pull', biceps: 'pull', forearms: 'pull', neck_traps: 'pull', quads: 'legs', hamstrings: 'legs', glutes: 'legs', calves: 'legs', abs: 'core' }
