import {
  type CSSProperties,
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { linePosition, type LyricLine } from './lyrics-timeline'

export interface LyricsProps {
  className?: string
  translations?: boolean
  showRomanization?: boolean
  blurPlayedLines?: boolean
  /** Fraction of the viewport above the current line, between 0 and 1. */
  alignPosition?: number
  onSeekSeconds: (seconds: number) => void
  lines: LyricLine[]
  getAudioElement: () => HTMLAudioElement | null
}

function followCurrentLine(
  el: HTMLElement,
  targetIndex: number,
  anchor: number,
  smooth: boolean,
) {
  if (targetIndex < 0) return
  const row = el.children[targetIndex]
  if (!(row instanceof HTMLElement)) return
  el.scrollTo({
    top: row.offsetTop - el.clientHeight * anchor,
    behavior:
      smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'smooth'
        : 'instant',
  })
}

export const Lyrics = memo(function Lyrics({
  lines,
  className,
  translations = true,
  showRomanization = true,
  blurPlayedLines = true,
  alignPosition = 0.3,
  onSeekSeconds,
  getAudioElement,
}: LyricsProps) {
  const anchor = Number.isFinite(alignPosition)
    ? Math.min(1, Math.max(0, alignPosition))
    : 0.3
  const viewport = useRef<HTMLDivElement>(null)
  const [{ index, pastCount }, setPosition] = useState(() =>
    linePosition(lines, (getAudioElement()?.currentTime ?? 0) * 1000),
  )

  const targetIndex =
    index >= 0
      ? index
      : lines.length > 0
        ? Math.min(lines.length - 1, Math.max(0, pastCount - 1))
        : -1

  const anchorRef = useRef(anchor)
  const targetIndexRef = useRef(targetIndex)
  const resumeTimer = useRef(0)
  const initial = useRef(true)

  useLayoutEffect(() => {
    anchorRef.current = anchor
    targetIndexRef.current = targetIndex
    const el = viewport.current
    if (!el || el.hasAttribute('data-browsing')) return
    followCurrentLine(el, targetIndex, anchor, !initial.current)
    initial.current = false
  }, [targetIndex, translations, showRomanization, anchor, lines])

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    let touching = false
    const resumeLater = () => {
      if (!el.hasAttribute('data-browsing') || touching) return
      window.clearTimeout(resumeTimer.current)
      resumeTimer.current = window.setTimeout(() => {
        el.removeAttribute('data-browsing')
        followCurrentLine(el, targetIndexRef.current, anchorRef.current, true)
      }, 3000)
    }
    const start = () => {
      touching = true
      el.setAttribute('data-browsing', '')
      window.clearTimeout(resumeTimer.current)
    }
    const release = () => {
      touching = false
      resumeLater()
    }
    const wheel = () => {
      el.setAttribute('data-browsing', '')
      resumeLater()
    }
    const controller = new AbortController()
    const options = { passive: true, signal: controller.signal }
    el.addEventListener('touchstart', start, options)
    el.addEventListener('touchend', release, options)
    el.addEventListener('touchcancel', release, options)
    el.addEventListener('wheel', wheel, options)
    el.addEventListener('scroll', resumeLater, options)
    return () => {
      controller.abort()
      window.clearTimeout(resumeTimer.current)
    }
  }, [])

  useEffect(() => {
    const audio = getAudioElement()
    if (!audio) return
    let frame = 0
    let current = linePosition(lines, audio.currentTime * 1000)
    setPosition(current)
    const tick = () => {
      const next = linePosition(lines, audio.currentTime * 1000)
      if (
        next.index !== current.index ||
        next.pastCount !== current.pastCount
      ) {
        current = next
        setPosition(next)
      }
      if (!audio.paused) frame = requestAnimationFrame(tick)
    }
    function restart() {
      cancelAnimationFrame(frame)
      tick()
    }
    restart()
    const events = ['play', 'pause', 'seeking', 'seeked']
    for (const event of events) audio.addEventListener(event, restart)
    return () => {
      cancelAnimationFrame(frame)
      for (const event of events) audio.removeEventListener(event, restart)
    }
  }, [lines, getAudioElement])

  return (
    <div
      ref={viewport}
      className={className ? 'miusk-lyrics ' + className : 'miusk-lyrics'}
      data-blur={blurPlayedLines || undefined}
      style={{ '--lyrics-anchor': anchor } as CSSProperties}
    >
      {lines.map((line, i) => (
        <button
          key={i}
          type="button"
          onClick={() => {
            window.clearTimeout(resumeTimer.current)
            viewport.current?.removeAttribute('data-browsing')
            onSeekSeconds(line.timeMs / 1000)
            if (i === targetIndex && viewport.current)
              followCurrentLine(viewport.current, i, anchor, true)
          }}
          aria-current={index === i || undefined}
          data-past={i < pastCount || undefined}
          className="miusk-lyrics-row"
        >
          {showRomanization && line.romanization && (
            <span className="miusk-lyrics-romanization">
              {line.romanization}
            </span>
          )}
          <span className="miusk-lyrics-text">
            {index === i && line.words.length > 1 ? (
              <TimedWords line={line} audio={getAudioElement()} />
            ) : (
              line.words.map((word) => word.word).join('')
            )}
          </span>
          {translations && line.translation && (
            <span className="miusk-lyrics-translation">{line.translation}</span>
          )}
        </button>
      ))}
    </div>
  )
})

function TimedWords({
  line,
  audio,
}: {
  line: LyricLine
  audio: HTMLAudioElement | null
}) {
  const text = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!audio || !text.current) return
    const elements = text.current.children
    const animations = line.words.map((word, i) =>
      elements[i].animate(
        [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }],
        {
          delay: word.timeMs - line.timeMs,
          duration: Math.max(1, word.endTimeMs - word.timeMs),
          fill: 'both',
        },
      ),
    )
    const sync = () => {
      for (const animation of animations) {
        animation.currentTime = audio.currentTime * 1000 - line.timeMs
        animation.playbackRate = audio.playbackRate
        if (audio.paused || audio.seeking || audio.readyState < 3)
          animation.pause()
        else if (animation.playState === 'paused') animation.play()
      }
    }
    const events = [
      'playing',
      'pause',
      'waiting',
      'seeking',
      'seeked',
      'ratechange',
    ]
    for (const event of events) audio.addEventListener(event, sync)
    sync()
    return () => {
      for (const event of events) audio.removeEventListener(event, sync)
      for (const animation of animations) animation.cancel()
    }
  }, [line, audio])
  return (
    <span ref={text}>
      {line.words.map((word, i) => (
        <span className="miusk-lyrics-word" key={i}>
          {word.word}
        </span>
      ))}
    </span>
  )
}
