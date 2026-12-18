import { beatPulse } from '../core'

interface HomeOpts { screen: () => HTMLElement; bpm: () => number; url: () => string }

/**
 * Home-screen music + beat pulse. Browsers block audio until a user gesture, so music starts on the
 * first tap anywhere; until then the pulse runs off the clock. Music pauses when the home screen is
 * hidden and resumes when it is shown again. Sets --beat (1 on the beat, decaying to 0) on the home screen.
 */
export function initHomeMusic(o: HomeOpts) {
  const audio = new Audio(); audio.loop = true; audio.volume = 0.9; audio.preload = 'auto'
  let unlocked = false, srcSet = false
  const pill = () => document.querySelector<HTMLElement>('#sound-pill')
  const ensureSrc = () => { if (!srcSet) { audio.src = o.url(); srcSet = true } }
  const unlock = () => {
    ensureSrc()
    audio.play().then(() => { unlocked = true; pill()?.classList.add('on') }).catch(() => {})
  }
  window.addEventListener('pointerdown', () => { if (!unlocked) unlock() }, { passive: true })
  const t0 = performance.now()
  const tick = () => {
    const el = o.screen()
    const visible = !el.classList.contains('hidden')
    if (unlocked) {
      if (visible && audio.paused) audio.play().catch(() => {})
      if (!visible && !audio.paused) audio.pause()
    }
    if (visible) {
      const t = unlocked && !audio.paused ? audio.currentTime : (performance.now() - t0) / 1000
      el.style.setProperty('--beat', beatPulse(t, o.bpm()).toFixed(3))
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
