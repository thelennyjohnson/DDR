import './gallery.css'
import { myDances, storeDances } from './dances'
import { loadPoses } from './gallery/pose'
import { renderStage, type Dance } from './gallery/club'
import { icon } from './ui/icons'
import * as api from './api'
import { popularity } from './core/popularity'
import { beatPulse } from './core/beatPulse'

// SAMPLE DATA: every entry reuses the one recorded choreography, varied by character, venue colour,
// mirroring and start offset. Real entries will come from the "create your own dance" flow.
const DANCES: Dance[] = [
  { id: 'shakara-shuffle', name: 'Shakara Shuffle', author: 'Zuri', look: 0, hue: 300, mirror: false, offset: 0, challenged: 12400, shared: 8100, age: 9 },
  { id: 'lagos-lightwork', name: 'Lagos Lightwork', author: 'Mo', look: 2, hue: 190, mirror: true, offset: 8, challenged: 9800, shared: 6400, age: 7 },
  { id: 'pulse-check', name: 'Pulse Check', author: 'Kai', look: 1, hue: 50, mirror: false, offset: 16, challenged: 7300, shared: 9100, age: 4 },
  { id: 'neon-naija', name: 'Neon Naija', author: 'Bea', look: 3, hue: 140, mirror: true, offset: 24, challenged: 5200, shared: 3300, age: 2 },
  { id: 'midnight-mashup', name: 'Midnight Mashup', author: 'Zuri', look: 0, hue: 250, mirror: true, offset: 40, challenged: 3100, shared: 2200, age: 1 },
  { id: 'gbedu-glide', name: 'Gbedu Glide', author: 'Mo', look: 2, hue: 20, mirror: false, offset: 56, challenged: 1900, shared: 1500, age: 0 },
]

/** Dances from the gallery server. Movement data is fetched when a card first appears, so the list stays light. */
let onlineList: Dance[] = []
const allDances = () => [...(api.online ? onlineList : DANCES), ...mine()]
async function refreshOnline() {
  if (!api.online) return
  try {
    onlineList = (await api.listDances('popular')).map(o => ({ id: o.id, name: o.name, author: 'player', look: parseInt(o.id.slice(0, 2), 16) % 4,
      hue: parseInt(o.id.slice(2, 5), 16) % 360, mirror: true, offset: 0, challenged: o.challenges, shared: o.reshares, age: (Date.now() - o.created_at) / 86_400_000, online: true }))
  } catch { toast('Could not reach the gallery') }
}
async function loadFrames(d: Dance) {
  if (d.frames || d.loading) return
  d.loading = true
  const full = await api.getDance(d.id)
  if (full) d.frames = full.keyframes
  d.loading = false
}

const BPM = 127
const HIDDEN_KEY = 'ddr.hiddenDances'
const fmt = (n: number) => n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K' : String(n)
function hiddenIds(): string[] {
  try { return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]') } catch { return [] }
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
  <header class="top">
    <a class="round" href="/" aria-label="Back">${icon('back')}</a>
    <nav><button data-tab="foryou" class="on">Popular</button><button data-tab="new">New</button><button data-tab="mine">Yours</button><button data-tab="plays">Plays</button></nav>
    <button class="round" id="sound" aria-label="Turn sound on" aria-pressed="false">${icon('sound')}</button>
  </header>
  <main id="feed"></main>
  <div id="toast" role="status"></div>`
const feed = document.querySelector<HTMLElement>('#feed')!
const soundBtn = document.querySelector<HTMLButtonElement>('#sound')!

function toast(text: string) {
  const el = document.querySelector<HTMLElement>('#toast')!
  el.textContent = text
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop')
}

async function share(d: Dance) {
  const url = `${location.origin}/?dance=${d.id}`
  try {
    if (navigator.share) await navigator.share({ title: d.name, text: `Can you beat ${d.name}?`, url })
    else { await navigator.clipboard.writeText(url); toast('Link copied') }
  } catch { /* share sheet closed */ }
}

const io = new IntersectionObserver(entries => {
  for (const e of entries) {
    const el = e.target as HTMLElement, canvas = el.querySelector('canvas')!
    const d = allDances().find(x => x.id === el.dataset.id)
    if (e.isIntersecting && d) { onScreen.set(canvas, d); if (d.online) void loadFrames(d); if (open && audio) audio.currentTime = 0 }
    else onScreen.delete(canvas)
  }
}, { root: feed, threshold: 0.4 })

/** Score cards the game saved on this device (see saveToGallery in main.ts). */
const PLAYS_KEY = 'ddr_gallery_v1'
interface Play { dataUrl: string; score: number; ts: number }
function plays(): Play[] {
  try {
    const items = JSON.parse(localStorage.getItem(PLAYS_KEY) ?? '[]')
    return Array.isArray(items) ? items.filter(p => typeof p?.dataUrl === 'string' && p.dataUrl.startsWith('data:image/')) : []
  } catch { return [] }
}

function download(p: Play) {
  Object.assign(document.createElement('a'), { href: p.dataUrl, download: `dance-${p.score}.jpg` }).click()
}

async function sharePlay(p: Play) {
  try {
    const file = new File([await (await fetch(p.dataUrl)).blob()], 'dance-score.jpg', { type: 'image/jpeg' })
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] })
    else { download(p); toast('Card saved') }
  } catch { /* share sheet closed */ }
}

/** The player's own recordings, shown with a character like everyone else's. */
function mine(): Dance[] {
  return myDances().map(d => ({ id: d.id, name: d.name, author: 'you', look: 1, hue: 280, mirror: true, offset: 0,
    challenged: 0, shared: 0, age: (Date.now() - d.createdAt) / 86_400_000, frames: d.keyframes, published: !!d.remoteId }))
}

/** Every dance for the current tab, in order. */
function dances(): Dance[] {
  if (tab === 'mine') return mine()
  const hidden = hiddenIds()
  const score = (d: Dance) => popularity({ challenges: d.challenged, reshares: d.shared }, d.age)
  return allDances().filter(d => !hidden.includes(d.id) && !(d.frames && d.published))
    .sort((a, b) => tab === 'new' ? a.age - b.age : score(b) - score(a))
}

let open: string | null = null   // dance shown full screen; null = grid
let onScreen = new Map<HTMLCanvasElement, Dance>()

function buildGrid(list: Dance[]) {
  const grid = Object.assign(document.createElement('div'), { className: 'grid' })
  list.forEach((d, i) => {
    const card = Object.assign(document.createElement('button'), { className: 'card' })
    card.dataset.id = d.id
    card.innerHTML = '<canvas></canvas><b></b><small></small>'
    card.querySelector('b')!.textContent = d.name
    card.querySelector('small')!.textContent = (tab === 'foryou' ? `#${i + 1} · ` : '') + (d.frames ? 'yours' : `${fmt(d.challenged)} challenges`)
    card.addEventListener('click', () => { open = d.id; build() })
    grid.append(card); io.observe(card)
  })
  feed.append(grid)
}

function buildPlays() {
  const items = plays()
  if (!items.length) {
    feed.innerHTML = '<div class="empty"><h2>No plays yet</h2><p>Finish a dance and your score card lands here</p><a href="/">Dance now</a></div>'
    return
  }
  for (const p of items) {
    const el = document.createElement('article')
    el.className = 'slide play'
    el.innerHTML = `
      <div class="title"><p></p></div>
      <img alt="Score card">
      <div class="actions">
        <button data-a="share">${icon('share')}<span>Share</span></button>
        <button data-a="save">${icon('download')}<span>Save</span></button>
        <button data-a="delete">${icon('close')}<span>Delete</span></button>
      </div>`
    el.querySelector('p')!.textContent = new Date(p.ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
    el.querySelector('img')!.src = p.dataUrl
    el.querySelector('[data-a=share]')!.addEventListener('click', () => sharePlay(p))
    el.querySelector('[data-a=save]')!.addEventListener('click', () => download(p))
    let armed = false   // deleting takes two taps
    el.querySelector('[data-a=delete]')!.addEventListener('click', () => {
      if (!armed) { armed = true; toast('Tap again to delete'); setTimeout(() => { armed = false }, 3000); return }
      try { localStorage.setItem(PLAYS_KEY, JSON.stringify(plays().filter(x => x.ts !== p.ts))) } catch { return }
      build()
    })
    feed.appendChild(el)
  }
}

let tab = ['plays', 'mine'].find(t => t === new URLSearchParams(location.search).get('tab')) ?? 'foryou'
function build() {
  io.disconnect(); onScreen = new Map(); feed.innerHTML = ''; feed.scrollTop = 0
  feed.classList.toggle('snap', open !== null)
  soundBtn.style.visibility = open ? '' : 'hidden'
  document.querySelectorAll<HTMLElement>('nav button').forEach(x => x.classList.toggle('on', x.dataset.tab === tab))
  if (tab === 'plays') { audio?.pause(); soundBtn.setAttribute('aria-pressed', 'false'); buildPlays(); return }
  const list = dances()
  if (!open) { audio?.pause(); soundBtn.setAttribute('aria-pressed', 'false') }
  if (!list.length) { feed.innerHTML = tab === 'mine'
    ? '<div class="empty"><h2>No dances yet</h2><p>Finish a game, then tap Create your dance</p><a href="/">Dance now</a></div>'
    : '<p class="empty">No dances left to show</p>'; return }
  if (!open) { buildGrid(list); return }
  for (const d of list) {
    const el = document.createElement('article')
    el.className = 'slide'; el.dataset.id = d.id
    el.innerHTML = `
      <canvas></canvas>
      <div class="title"><h2>${d.name}</h2><p>by ${d.author}</p></div>
      <div class="rail">
        <a href="/?dance=${d.id}" class="go" data-challenge>${icon('play')}<span>Challenge</span><small>${fmt(d.challenged)}</small></a>
        <button data-a="share">${icon('share')}<span>Share</span><small>${fmt(d.shared)}</small></button>
        <button data-a="report">${icon('flag')}<span>Report</span></button>
      </div>`
    el.querySelector('[data-a=share]')!.addEventListener('click', () => share(d))
    // No moderation backend yet: a report hides the dance on this device only, and says so.
    el.querySelector('[data-a=report]')!.addEventListener('click', () => {
      try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hiddenIds(), d.id])) } catch { /* private mode */ }
      if (d.online) void api.bump(d.id, 'report')
      el.remove(); toast(d.online ? 'Reported. Thank you' : 'Hidden on this device')
      if (!feed.children.length) feed.innerHTML = '<p class="empty">No dances left to show</p>'
    })
    if (d.frames) {   // your own dance: delete (two taps) instead of report
      const del = el.querySelector<HTMLButtonElement>('[data-a=report]')!.cloneNode(true) as HTMLButtonElement
      del.querySelector('span')!.textContent = 'Delete'
      let armed = false
      del.addEventListener('click', () => {
        if (!armed) { armed = true; toast('Tap again to delete'); setTimeout(() => { armed = false }, 3000); return }
        storeDances(myDances().filter(x => x.id !== d.id)); open = null; build()
      })
      el.querySelector('[data-a=report]')!.replaceWith(del)
      el.querySelector<HTMLElement>('[data-a=share]')!.remove()
      el.querySelector('.go small')!.textContent = ''
    }
    feed.appendChild(el); io.observe(el)
  }
  feed.querySelector(`[data-id="${CSS.escape(open)}"]`)?.scrollIntoView()
}

let audio: HTMLAudioElement | null = null
soundBtn.addEventListener('click', () => {
  audio ??= Object.assign(new Audio('/audio/song.mp3'), { loop: true })
  const on = audio.paused
  if (on) audio.play().catch(() => {}); else audio.pause()
  soundBtn.setAttribute('aria-pressed', String(on))
  soundBtn.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on')
})
document.querySelectorAll<HTMLButtonElement>('nav button').forEach(b => b.addEventListener('click', () => {
  tab = b.dataset.tab!; open = null
  build()
}))

// Only the dance on screen is drawn.
const t0 = performance.now()
const freeze = new URLSearchParams(location.search).get('freeze') // debug: ?freeze=12.5 pins the clock
function frame(now: number) {
  const clock = freeze !== null ? Number(freeze) : audio && !audio.paused ? audio.currentTime : (now - t0) / 1000
  const dpr = Math.min(window.devicePixelRatio || 1, open ? 2 : 1.5)
  for (const [canvas, d] of onScreen) {
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr)
    if (!w || !h) continue
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    if (d.online && !d.frames) continue   // data still loading
    renderStage(canvas.getContext('2d')!, w, h, open ? clock : clock % 3, d)   // grid cards loop 3 seconds
  }
  document.documentElement.style.setProperty('--beat', beatPulse(clock, BPM).toFixed(3))
  requestAnimationFrame(frame)
}

document.querySelector('.top a')!.addEventListener('click', e => { if (open) { e.preventDefault(); open = null; build() } })
loadPoses().then(refreshOnline).then(() => { build(); requestAnimationFrame(frame) })
