import { checkPublish } from '../../src/core/publish'

interface Env { DB: D1Database; ADMIN_TOKEN: string; SALT: string }

const HIDE_AT_REPORTS = 3        // a dance disappears from the gallery after this many reports
const PUBLISH_PER_HOUR = 5       // per person (hashed IP)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS', 'access-control-allow-headers': 'content-type,authorization' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

async function ipHash(req: Request, salt: string) {
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ip))
  return [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')
}

const SCORE = '(plays + 3.0*challenges + 5.0*reshares) / (1.0 + (?1 - created_at) / 2592000000.0)'   // plan: popularity with age decay
const PUBLIC = 'id, name, bpm, frames, created_at, plays, challenges, reshares'

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
    const url = new URL(req.url)
    const parts = url.pathname.split('/').filter(Boolean)   // api, dances, :id, :action
    if (parts[0] !== 'api' || parts[1] !== 'dances') return json({ error: 'not_found' }, 404)
    const id = parts[2], action = parts[3], now = Date.now()

    // GET /api/dances?sort=popular|new  (no movement data, so the list stays light)
    if (!id && req.method === 'GET') {
      const order = url.searchParams.get('sort') === 'new' ? 'created_at DESC' : `${SCORE} DESC`
      const statement = env.DB.prepare(`SELECT ${PUBLIC} FROM dances WHERE status='live' ORDER BY ${order} LIMIT 60`)
      const rows = url.searchParams.get('sort') === 'new'
        ? await statement.all()
        : await statement.bind(now).all()
      return json({ dances: rows.results })
    }

    // POST /api/dances  { name, data, bpm }
    if (!id && req.method === 'POST') {
      const check = checkPublish(await req.json().catch(() => null))
      if (!check.ok) return json({ error: check.error }, 400)
      const who = await ipHash(req, env.SALT)
      const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM dances WHERE ip_hash=?1 AND created_at>?2').bind(who, now - 3_600_000).first<{ n: number }>()
      if ((recent?.n ?? 0) >= PUBLISH_PER_HOUR) return json({ error: 'slow_down' }, 429)
      const newId = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      await env.DB.prepare('INSERT INTO dances (id,name,bpm,frames,data,created_at,ip_hash) VALUES (?1,?2,?3,?4,?5,?6,?7)')
        .bind(newId, check.name, check.bpm, check.frames, check.data, now, who).run()
      return json({ id: newId }, 201)
    }

    if (!id) return json({ error: 'not_found' }, 404)

    // GET /api/dances/:id  full dance
    if (!action && req.method === 'GET') {
      const row = await env.DB.prepare(`SELECT ${PUBLIC}, data FROM dances WHERE id=?1 AND status='live'`).bind(id).first()
      return row ? json(row) : json({ error: 'not_found' }, 404)
    }

    // POST /api/dances/:id/(play|challenge|reshare|report)
    if (action && req.method === 'POST') {
      const column = { play: 'plays', challenge: 'challenges', reshare: 'reshares' }[action]
      if (column) {
        await env.DB.prepare(`UPDATE dances SET ${column}=${column}+1 WHERE id=?1 AND status='live'`).bind(id).run()
        return json({ ok: true })
      }
      if (action === 'report') {
        await env.DB.prepare(`UPDATE dances SET reports=reports+1, status=CASE WHEN reports+1>=?2 THEN 'hidden' ELSE status END WHERE id=?1`).bind(id, HIDE_AT_REPORTS).run()
        return json({ ok: true })
      }
    }

    // DELETE /api/dances/:id  owner only: Authorization: Bearer <ADMIN_TOKEN>
    if (!action && req.method === 'DELETE') {
      if (!env.ADMIN_TOKEN || req.headers.get('authorization') !== `Bearer ${env.ADMIN_TOKEN}`) return json({ error: 'forbidden' }, 403)
      await env.DB.prepare('DELETE FROM dances WHERE id=?1').bind(id).run()
      return json({ ok: true })
    }
    return json({ error: 'not_found' }, 404)
  },
}
