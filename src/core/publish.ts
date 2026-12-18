import { cleanName } from './dance'
import { decodeDance } from './danceCodec'

export const MAX_DATA_CHARS = 60_000   // about 300 frames
export type Publish = { ok: true; name: string; data: string; frames: number; bpm: number } | { ok: false; error: string }

/** Checks what a player sends to publish a dance. Used by the server; the game uses the same rules. */
export function checkPublish(body: unknown): Publish {
  const b = body as { name?: unknown; data?: unknown; bpm?: unknown }
  if (typeof b?.name !== 'string' || typeof b.data !== 'string') return { ok: false, error: 'bad_request' }
  const name = cleanName(b.name)
  if (!name) return { ok: false, error: 'bad_name' }
  if (b.data.length > MAX_DATA_CHARS) return { ok: false, error: 'too_big' }
  const frames = decodeDance(b.data)
  if (!frames) return { ok: false, error: 'bad_dance' }
  const bpm = typeof b.bpm === 'number' && b.bpm >= 60 && b.bpm <= 200 ? b.bpm : 127
  return { ok: true, name, data: b.data, frames: frames.length, bpm }
}
