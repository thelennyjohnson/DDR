export interface Track {
  id: string
  title: string
  artist: string
  bpm: number
  url: string
  /** curated seed until a backend counts real plays; higher = more popular */
  popularity: number
}

const PLAYS_KEY = 'ddr_plays_v1'
const MANIFEST_URL = '/audio/tracks.json'

const FALLBACK: Track[] = [
  { id: 'unstoppable', title: 'Unstoppable (Dance Show)', artist: 'nexussoundstudio', bpm: 127, url: '/audio/song.mp3', popularity: 0 },
]

function plays(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PLAYS_KEY) ?? '{}') } catch { return {} }
}

export function recordPlay(id: string) {
  try { const p = plays(); p[id] = (p[id] ?? 0) + 1; localStorage.setItem(PLAYS_KEY, JSON.stringify(p)) } catch { /* storage unavailable */ }
}

/** Popularity score = curated seed + plays on this device. */
export const heat = (t: Track) => t.popularity + (plays()[t.id] ?? 0)

const valid = (t: unknown): t is Track => {
  const x = t as Track
  return !!x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.url === 'string' && typeof x.bpm === 'number' && x.bpm > 0
}

/** Loads /audio/tracks.json and returns tracks sorted most popular first. */
export async function loadTracks(): Promise<Track[]> {
  let list = FALLBACK
  try {
    const r = await fetch(MANIFEST_URL)
    if (r.ok) { const j = await r.json(); if (Array.isArray(j)) { const v = j.filter(valid); if (v.length) list = v } }
  } catch { /* use fallback */ }
  return [...list].sort((a, b) => heat(b) - heat(a) || a.title.localeCompare(b.title))
}
