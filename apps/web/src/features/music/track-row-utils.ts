import type { TrackResponse } from '@miusk/shared'

/** Returns a shuffled copy of the track list (Fisher-Yates). */
export function shuffleTracks(tracks: TrackResponse[]): TrackResponse[] {
  const next = tracks.slice()
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = next[i]
    next[i] = next[j]
    next[j] = temp
  }
  return next
}
