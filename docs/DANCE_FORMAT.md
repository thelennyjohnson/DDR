# Dance format (sketch, to finalize in chunk D1)

A dance is DATA ONLY. No video, no GIF, no photo. Anyone's avatar can act it out on-device.

```ts
interface Dance {
  v: 1
  id: string              // unique; the built-in default dance uses id "default"
  name: string            // 3-30 chars, passes the name filter (chunk D3)
  songId: string          // references public/audio/tracks.json (song is NOT stored)
  bpm: number
  keyframes: Keyframe[]   // see below
  style?: AvatarStyle     // creator's avatar settings, a few bytes (web character; Snap uses Bitmoji)
  mode?: 'upper' | 'full' // detected framing when recorded (optional tag)
  createdAt: number
  stats: { plays: number; challenges: number; reshares: number; likes: number }  // server/Snap-storage side only
}
interface Keyframe {
  beat: number            // every 1 or 2 beats (denser = smoother, bigger)
  joints: Int16Array      // 33 landmarks x (x,y,z), quantized (e.g. value*1000); missing joints flagged by visibility byte
  vis: Uint8Array         // 33 visibility values 0-255
}
```

Size budget (measured on the current recording): ~7 KB per 60 s at one keyframe per 4 beats, ~30 KB at every beat,
~60 KB at every half beat. Target 10-50 KB per dance, gzip on the wire.

Popularity (chunk D4): `score = plays + 3*challenges + 5*reshares + 2*likes`, decayed by age so new dances can rise. Gallery sorted by score.

Previews: viewer's phone renders ~3 s loop live from keyframes (chunk D6). Nothing preview-related is stored.

Privacy: the data contains body-pose numbers and a name only. No camera frames, no face, no location.
