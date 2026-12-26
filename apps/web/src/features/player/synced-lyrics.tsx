import { memo, useEffect, useEffectEvent, useRef, useState } from 'react'
import type {
  LyricLine,
  LyricLineMouseEvent,
  LyricPlayer,
} from '@applemusic-like-lyrics/core'
import { Skeleton } from '@/components/ui/skeleton'

interface SyncedLyricsProps {
  lines: LyricLine[]
  onSeekSeconds: (seconds: number) => void
  getAudioElement: () => HTMLAudioElement | null
}

// AMLL blurs both sides of the active line. Only allow its blur on finished
// groups. End times may be out of order for overlapping vocals.
function createPastLineTracker(player: LyricPlayer) {
  const groups = player.currentLyricGroups
    .map((group) => ({
      end: group.mainLine.getLine().endTime,
      element: group.getElement(),
    }))
    .sort((a, b) => a.end - b.end)
  let cursor = 0
  return (ms: number) => {
    while (cursor < groups.length && groups[cursor].end <= ms) {
      groups[cursor++].element.setAttribute('data-past', '')
    }
    while (cursor > 0 && groups[cursor - 1].end > ms) {
      groups[--cursor].element.removeAttribute('data-past')
    }
  }
}

function startLyricsClock(
  player: LyricPlayer,
  audio: HTMLAudioElement,
  signal: AbortSignal,
) {
  const updatePast = createPastLineTracker(player)
  updatePast(player.getCurrentTime())
  let frame = 0
  // AMLL needs update even while paused for manual scrolling and layout.
  let jumped = false
  audio.addEventListener(
    'seeking',
    () => {
      jumped = true
    },
    { signal },
  )
  let previous = 0
  const tick = (now: number) => {
    const playing = !audio.paused && !audio.ended
    if (playing !== player.getIsPlaying()) {
      if (playing) player.resume()
      else player.pause()
    }
    const ms = Math.round(audio.currentTime * 1000)
    if (jumped || ms !== player.getCurrentTime()) {
      player.setCurrentTime(ms, jumped)
      updatePast(ms)
      jumped = false
    }
    player.update(previous ? now - previous : 0)
    previous = now
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)

  signal.addEventListener('abort', () => cancelAnimationFrame(frame))
}

export const SyncedLyrics = memo(function SyncedLyrics({
  lines,
  onSeekSeconds,
  getAudioElement,
}: SyncedLyricsProps) {
  const host = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  )
  const seek = useEffectEvent((seconds: number) => onSeekSeconds(seconds))

  useEffect(() => {
    const container = host.current
    const audio = getAudioElement()
    if (!container || !audio) return

    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      import('@applemusic-like-lyrics/core'),
      import('@applemusic-like-lyrics/core/style.css'),
    ])
      .then(([{ LyricPlayer }]) => {
        if (signal.aborted) return
        const player = new LyricPlayer()
        container.appendChild(player.getElement())
        signal.addEventListener('abort', () => {
          player.dispose()
        })

        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
        player.setEnableSpring(!reduced)
        player.setEnableScale(!reduced)
        player.setAlignAnchor('center')
        player.setAlignPosition(0.35)
        player.setLyricLines(lines, Math.round(audio.currentTime * 1000))
        player.addEventListener('line-click', (event) => {
          player.resetScroll()
          seek((event as LyricLineMouseEvent).line.getLine().startTime / 1000)
        })

        startLyricsClock(player, audio, signal)
        setStatus('ready')
      })
      .catch(() => {
        if (signal.aborted) return
        controller.abort()
        setStatus('failed')
      })
    return () => controller.abort()
  }, [lines, getAudioElement])

  if (status === 'failed') {
    return (
      <div className="lyrics-plain overflow-y-auto whitespace-pre-wrap p-4 leading-loose">
        {lines.map((line, i) => (
          <p key={i}>
            {line.romanLyric && (
              <span className="block text-sm">{line.romanLyric}</span>
            )}
            {line.words.map((word) => word.word).join('')}
            <span data-amll-role="translation" className="block">
              {line.translatedLyric}
            </span>
          </p>
        ))}
      </div>
    )
  }

  return (
    <div
      className="lyrics-scroll relative min-h-0 flex-1 touch-none overflow-hidden rounded-[20px] bg-background"
      data-base-ui-swipe-ignore
      ref={host}
    >
      {status === 'loading' && (
        <Skeleton className="absolute mt-12 h-7 w-4/5" />
      )}
    </div>
  )
})
