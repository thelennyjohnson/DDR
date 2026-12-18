/** Records the game canvas (camera + skeleton) on the device only; nothing is uploaded. */
let recorder: MediaRecorder | null = null
let chunks: Blob[] = []

export function startReplay(canvas: HTMLCanvasElement, audio: HTMLAudioElement) {
  if (recorder && recorder.state !== 'inactive') recorder.stop()
  recorder = null; chunks = []
  try {
    const stream = canvas.captureStream(30)
    // Song track where the browser allows it (not Safari/Firefox), without rerouting what the player hears.
    const song = (audio as HTMLAudioElement & { captureStream?: () => MediaStream }).captureStream?.()
    song?.getAudioTracks().forEach(t => stream.addTrack(t))
    // Only H.264 counts as a regular MP4; a bare "video/mp4" can hide VP9 or Opus, which many phones will not open.
    const withSound = 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"'
    const silent = 'video/mp4;codecs="avc1.42E01E"'
    let mimeType = [withSound, silent].find(t => MediaRecorder.isTypeSupported(t))
    if (mimeType === silent) stream.getAudioTracks().forEach(t => stream.removeTrack(t))
    mimeType ??= 'video/webm'   // on-screen replay only; never downloaded or shared
    const parts = chunks
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 })
    recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data) }
    recorder.start(1000)
  } catch { recorder = null }   // recording unsupported: results fall back to the score card
}

/** Resolves with the finished video, or null when nothing was recorded. */
export function stopReplay(): Promise<File | null> {
  const r = recorder
  recorder = null
  if (!r || r.state === 'inactive') return Promise.resolve(null)
  return new Promise(resolve => {
    r.onstop = () => {
      const type = r.mimeType.split(';')[0] || 'video/webm'
      resolve(chunks.length ? new File(chunks, `my-dance.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }) : null)
    }
    r.stop()
  })
}
