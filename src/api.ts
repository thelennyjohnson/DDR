import { API_BASE } from './config'
import { encodeDance, decodeDance } from './core/danceCodec'
import type { DanceFrame } from './core/dance'

export interface OnlineDance { id: string; name: string; bpm: number; frames: number; created_at: number; plays: number; challenges: number; reshares: number }
export const online = API_BASE !== ''

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API_BASE + path, init)
  if (!r.ok) throw Object.assign(new Error('api'), { status: r.status, code: (await r.json().catch(() => ({}))).error })
  return r.json()
}

export const listDances = (sort: 'popular' | 'new') => call<{ dances: OnlineDance[] }>(`/dances?sort=${sort}`).then(r => r.dances)
export async function getDance(id: string): Promise<(OnlineDance & { keyframes: DanceFrame[] }) | null> {
  try { const d = await call<OnlineDance & { data: string }>(`/dances/${encodeURIComponent(id)}`); const keyframes = decodeDance(d.data); return keyframes ? { ...d, keyframes } : null } catch { return null }
}
export const publishDance = (name: string, frames: DanceFrame[], bpm: number) =>
  call<{ id: string }>('/dances', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, bpm, data: encodeDance(frames) }) })
/** Counters are best effort: a failure never blocks the player. */
export const bump = (id: string, action: 'play' | 'challenge' | 'reshare' | 'report') =>
  fetch(`${API_BASE}/dances/${encodeURIComponent(id)}/${action}`, { method: 'POST' }).catch(() => {})
