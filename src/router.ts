import { useSyncExternalStore } from 'react'

const read = () => window.location.hash.replace(/^#/, '') || '/'
const sub = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }
export const usePath = () => useSyncExternalStore(sub, read)

// Each open sheet owns one history entry, so Android's back gesture closes the sheet, not the page.
// `entries` lists the sheet entries sitting on top of the current page; `stack` lists the sheets on screen.
const stack: { id: number; close: () => void }[] = []
let next = Date.now(), entries: number[] = [], timer = 0, after: (() => void) | null = null
const top = () => (window.history.state as { sheet?: number } | null)?.sheet
const live = (id: number) => stack.some((s) => s.id === id)

window.addEventListener('popstate', () => {
  const t = top(), run = after
  after = null
  entries = t ? entries.slice(0, entries.indexOf(t) + 1) : []
  for (const s of [...stack].reverse()) if (!entries.includes(s.id)) { stack.splice(stack.indexOf(s), 1); s.close() }
  if (run) run()
  else if (t && !live(t)) window.history.back() // left over from an earlier visit
})
if (top()) window.history.back() // reloaded while a sheet was open

function dropClosed() {
  timer = 0
  let n = 0
  while (n < entries.length && !live(entries[entries.length - 1 - n])) n++
  if (n) window.history.go(-n)
}
export function openSheet(close: () => void): () => void {
  const id = next++, last = entries[entries.length - 1]
  if (last && !live(last)) { entries[entries.length - 1] = id; window.history.replaceState({ sheet: id }, '') } // one sheet replaced another
  else { entries.push(id); window.history.pushState({ sheet: id }, '') }
  stack.push({ id, close })
  document.body.style.overflow = 'hidden'
  return () => {
    const i = stack.findIndex((s) => s.id === id)
    if (i >= 0) stack.splice(i, 1)
    if (!stack.length) document.body.style.overflow = ''
    if (!timer) timer = window.setTimeout(dropClosed, 0)
  }
}
/** Steps off any sheet entries first, then runs `then` on the page itself. */
function leaveSheets(extra: number, then: (() => void) | null) { const n = entries.length + extra; entries = []; after = then ?? (() => {}); window.history.go(-n) }
export function go(path: string, replace = false) {
  const move = () => { if (replace) window.location.replace(`#${path}`); else window.location.hash = path; window.scrollTo(0, 0) }
  if (entries.length) leaveSheets(0, move); else move()
}
/** Back within the app, or to a safe parent when the page was opened directly. Also leaves from inside a sheet. */
export function back(fallback: string) {
  if (window.history.length > entries.length + 1) leaveSheets(1, null)
  else go(fallback, true)
}
