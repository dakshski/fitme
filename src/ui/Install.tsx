import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { Btn } from './kit'
interface BIP extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let saved: BIP | null = null; const subs = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as BIP; subs.forEach((f) => f()) })
window.addEventListener('appinstalled', () => { saved = null; subs.forEach((f) => f()); void navigator.storage?.persist?.() })
/** Appears only when Android offers installation, and never once installed. */
export function InstallHint() {
  const [, r] = useState(0); useEffect(() => { const f = () => r((n) => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  if (!saved) return null
  return <div className="flex items-center gap-3 card rounded-3xl bg-surface p-4"><div className="flex-1"><p className="font-semibold">Install on this phone</p><p className="text-sm text-ink2">Opens full screen, works offline and protects your data.</p></div><Btn size="sm" variant="primary" icon={Download} onClick={async () => { const e = saved; if (!e) return; await e.prompt(); await e.userChoice; saved = null; subs.forEach((f) => f()) }}>Install</Btn></div>
}
