import {
  type CSSProperties,
  type Ref,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { linePosition, type LyricLine } from './lyrics-timeline'
import {
  type AudioSource,
  type ClockSnapshot,
  type WordAnimationItem,
  resolveAudioElement,
  subscribeAudioClock,
  syncWordAnimations,
} from './playback-clock'

export interface LyricsCssVariables {
  '--miusk-lc-font-size'?: string
  '--miusk-lc-font-weight'?: number | string
  '--miusk-lc-line-height'?: number | string
  '--miusk-lc-line-gap'?: string
  '--miusk-lc-active-color'?: string
  '--miusk-lc-inactive-opacity'?: number | string
  '--miusk-lc-past-blur'?: string
  '--miusk-lc-translation-size'?: string
  '--miusk-lc-translation-weight'?: number | string
  '--miusk-lc-romanization-size'?: string
  '--miusk-lc-romanization-weight'?: number | string
}

export type LyricsStyle = CSSProperties & LyricsCssVariables

export interface LyricsHandle {
  scrollToCurrent: () => void
}

export interface LyricsProps {
  ref?: Ref<LyricsHandle>
  className?: string
  style?: LyricsStyle
  fontSize?: number | string
  pastBlur?: number | string
  fontWeight?: number | string
  activeColor?: string
  showTranslation?: boolean
  showRomanization?: boolean
  blurPlayedLines?: boolean
  /** Fraction of the viewport above the current line, between 0 and 1. */
  alignPosition?: number
  onSeek?: (seconds: number) => void
  lines: LyricLine[]
  audio: AudioSource
}

function toCssLength(value?: number | string): string | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? `${value}px` : undefined
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed : undefined
  }
  return undefined
}

function isZeroCssLength(value?: number | string): boolean {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value <= 0
  }
  if (typeof value === 'string') {
    return /^0+(?:\.0+)?(?:[a-z%]+)?$/i.test(value.trim())
  }
  return false
}

export function resolveLyricsAppearance({
  style,
  fontSize,
  pastBlur,
  fontWeight,
  activeColor,
  blurPlayedLines = true,
  anchor,
}: {
  style?: LyricsStyle
  fontSize?: number | string
  pastBlur?: number | string
  fontWeight?: number | string
  activeColor?: string
  blurPlayedLines?: boolean
  anchor: number
}): {
  blurEnabled: boolean
  rootStyle: LyricsStyle & { '--miusk-lc-anchor': number }
} {
  const blurEnabled = blurPlayedLines && !isZeroCssLength(pastBlur)
  const rootStyle: LyricsStyle & { '--miusk-lc-anchor': number } = {
    ...style,
    '--miusk-lc-anchor': anchor,
  }

  const resolvedFontSize = toCssLength(fontSize)
  if (resolvedFontSize !== undefined) {
    rootStyle['--miusk-lc-font-size'] = resolvedFontSize
  }

  const resolvedPastBlur = toCssLength(pastBlur)
  if (resolvedPastBlur !== undefined) {
    rootStyle['--miusk-lc-past-blur'] = resolvedPastBlur
  }

  if (typeof fontWeight === 'number') {
    if (Number.isFinite(fontWeight) && fontWeight > 0) {
      rootStyle['--miusk-lc-font-weight'] = fontWeight
    }
  } else if (typeof fontWeight === 'string') {
    const trimmed = fontWeight.trim()
    if (trimmed) {
      rootStyle['--miusk-lc-font-weight'] = trimmed
    }
  }

  if (typeof activeColor === 'string') {
    const trimmed = activeColor.trim()
    if (trimmed) {
      rootStyle['--miusk-lc-active-color'] = trimmed
    }
  }

  rootStyle['--miusk-lc-anchor'] = anchor
  return { blurEnabled, rootStyle }
}

const IDLE_SNAPSHOT: ClockSnapshot = {
  timeMs: 0,
  playbackRate: 1,
  running: false,
}

function isDifferentLyrics(
  prev: readonly LyricLine[],
  next: readonly LyricLine[],
): boolean {
  if (prev === next) return false
  if (prev.length !== next.length) return true
  if (prev.length === 0) return false
  const prevFirst = prev[0]
  const nextFirst = next[0]
  const prevLast = prev[prev.length - 1]
  const nextLast = next[next.length - 1]
  return (
    prevFirst.timeMs !== nextFirst.timeMs ||
    prevFirst.words[0]?.word !== nextFirst.words[0]?.word ||
    prevLast.timeMs !== nextLast.timeMs ||
    prevLast.words[0]?.word !== nextLast.words[0]?.word
  )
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
  const reduceMotion =
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({
    top: row.offsetTop - el.clientHeight * anchor,
    behavior: smooth && !reduceMotion ? 'smooth' : 'instant',
  })
}

export const Lyrics = memo(function Lyrics({
  ref,
  lines,
  className,
  style,
  fontSize,
  pastBlur,
  fontWeight,
  activeColor,
  showTranslation = true,
  showRomanization = true,
  blurPlayedLines = true,
  alignPosition = 0.3,
  onSeek,
  audio,
}: LyricsProps) {
  const anchor = Number.isFinite(alignPosition)
    ? Math.min(1, Math.max(0, alignPosition))
    : 0.3
  const { blurEnabled, rootStyle } = resolveLyricsAppearance({
    style,
    fontSize,
    pastBlur,
    fontWeight,
    activeColor,
    blurPlayedLines,
    anchor,
  })
  const viewport = useRef<HTMLDivElement>(null)
  const [resolvedAudio, setResolvedAudio] = useState<HTMLMediaElement | null>(
    () => resolveAudioElement(audio),
  )
  const [{ index, pastCount }, setPosition] = useState(() =>
    linePosition(lines, (resolveAudioElement(audio)?.currentTime ?? 0) * 1000),
  )

  const targetIndex =
    index >= 0
      ? index
      : lines.length > 0
        ? Math.min(lines.length - 1, Math.max(0, pastCount - 1))
        : -1

  const anchorRef = useRef(anchor)
  const targetIndexRef = useRef(targetIndex)
  const linesRef = useRef(lines)
  const prevLinesRef = useRef(lines)
  const positionRef = useRef({ index, pastCount })
  const wordSubscribersRef = useRef(
    new Set<(snapshot: ClockSnapshot, force: boolean) => void>(),
  )
  const getSnapshotRef = useRef<() => ClockSnapshot>(() => IDLE_SNAPSHOT)
  const resumeTimer = useRef(0)
  const initial = useRef(true)
  const skipScrollRef = useRef(false)

  linesRef.current = lines

  const subscribeWordSync = useCallback(
    (listener: (snapshot: ClockSnapshot, force: boolean) => void) => {
      const listeners = wordSubscribersRef.current
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    [],
  )
  const getSnapshot = useCallback(() => getSnapshotRef.current(), [])

  useImperativeHandle(
    ref,
    () => ({
      scrollToCurrent() {
        window.clearTimeout(resumeTimer.current)
        const el = viewport.current
        if (!el) return
        el.removeAttribute('data-browsing')
        const target = targetIndexRef.current
        if (target >= 0) {
          followCurrentLine(el, target, anchorRef.current, true)
        } else if (linesRef.current.length > 0) {
          const reduceMotion =
            typeof matchMedia === 'function' &&
            matchMedia('(prefers-reduced-motion: reduce)').matches
          el.scrollTo({
            top: 0,
            behavior: reduceMotion ? 'instant' : 'smooth',
          })
        }
      },
    }),
    [],
  )

  // Refs attached in the same commit are available before paint.
  useLayoutEffect(() => {
    const next = resolveAudioElement(audio)
    if (next !== resolvedAudio) {
      setResolvedAudio(next)
    }
  })

  // A ref assignment alone cannot re-render a memoized Lyrics. Retry only
  // while waiting for a dynamic source, never for an intentionally null prop.
  useEffect(() => {
    if (!audio || resolvedAudio) return
    const timer = window.setInterval(() => {
      const element = resolveAudioElement(audio)
      if (element) {
        window.clearInterval(timer)
        setResolvedAudio(element)
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [audio, resolvedAudio])

  useLayoutEffect(() => {
    const prevLines = prevLinesRef.current
    prevLinesRef.current = lines
    if (isDifferentLyrics(prevLines, lines)) {
      window.clearTimeout(resumeTimer.current)
      viewport.current?.removeAttribute('data-browsing')
      initial.current = true
    }
    const next = linePosition(lines, getSnapshotRef.current().timeMs)
    const prev = positionRef.current
    if (next.index !== prev.index || next.pastCount !== prev.pastCount) {
      positionRef.current = next
      skipScrollRef.current = true
      setPosition(next)
    }
  }, [lines])

  useLayoutEffect(() => {
    anchorRef.current = anchor
    targetIndexRef.current = targetIndex
    if (skipScrollRef.current) {
      skipScrollRef.current = false
      return
    }
    const el = viewport.current
    if (!el || el.hasAttribute('data-browsing')) return
    followCurrentLine(el, targetIndex, anchor, !initial.current)
    initial.current = false
  }, [targetIndex, showTranslation, showRomanization, anchor, lines])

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
    const applyPosition = (timeMs: number) => {
      const next = linePosition(linesRef.current, timeMs)
      const prev = positionRef.current
      if (next.index !== prev.index || next.pastCount !== prev.pastCount) {
        positionRef.current = next
        setPosition(next)
      }
    }

    if (!resolvedAudio) {
      getSnapshotRef.current = () => IDLE_SNAPSHOT
      applyPosition(0)
      return
    }

    const clock = subscribeAudioClock(resolvedAudio, {
      onTick: (snapshot) => {
        applyPosition(snapshot.timeMs)
      },
      onSync: (snapshot, force) => {
        applyPosition(snapshot.timeMs)
        for (const listener of wordSubscribersRef.current) {
          listener(snapshot, force)
        }
      },
    })
    getSnapshotRef.current = clock.getSnapshot

    return () => {
      clock.dispose()
      getSnapshotRef.current = () => IDLE_SNAPSHOT
    }
  }, [resolvedAudio])

  useEffect(() => {
    const el = viewport.current
    if (!el || !blurEnabled || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.removeAttribute('data-far')
          } else {
            entry.target.setAttribute('data-far', '')
          }
        }
      },
      {
        root: el,
        rootMargin: '200px 0px',
        threshold: 0,
      },
    )
    for (const child of el.children) {
      observer.observe(child)
    }
    return () => {
      observer.disconnect()
      for (const child of el.children) {
        child.removeAttribute('data-far')
      }
    }
  }, [lines, blurEnabled])

  return (
    <div
      ref={viewport}
      className={className ? 'miusk-lc ' + className : 'miusk-lc'}
      data-blur={blurEnabled || undefined}
      style={rootStyle}
    >
      {lines.map((line, i) => (
        <button
          key={i}
          type="button"
          onClick={() => {
            window.clearTimeout(resumeTimer.current)
            viewport.current?.removeAttribute('data-browsing')
            const seconds = line.timeMs / 1000
            if (onSeek) {
              onSeek(seconds)
            } else if (resolvedAudio) {
              resolvedAudio.currentTime = seconds
            }
            if (i === targetIndex && viewport.current)
              followCurrentLine(viewport.current, i, anchor, true)
          }}
          aria-current={index === i || undefined}
          data-past={i < pastCount || undefined}
          className="miusk-lc-row"
        >
          {showRomanization && line.romanization && (
            <span className="miusk-lc-romanization">
              {line.romanization}
            </span>
          )}
          <span className="miusk-lc-text">
            {index === i && (line.isWordSynced ?? line.words.length > 1) ? (
              <TimedWords
                line={line}
                getSnapshot={getSnapshot}
                subscribe={subscribeWordSync}
              />
            ) : (
              line.words.map((word) => word.word).join('')
            )}
          </span>
          {showTranslation && line.translation && (
            <span className="miusk-lc-translation">{line.translation}</span>
          )}
        </button>
      ))}
    </div>
  )
})

function TimedWords({
  line,
  getSnapshot,
  subscribe,
}: {
  line: LyricLine
  getSnapshot: () => ClockSnapshot
  subscribe: (
    listener: (snapshot: ClockSnapshot, force: boolean) => void,
  ) => () => void
}) {
  const text = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const container = text.current
    if (!container) return
    const elements = container.children
    const items: Array<WordAnimationItem & { animation: Animation }> =
      line.words.map((word, i) => {
      const delay = word.timeMs - line.timeMs
      const duration = Math.max(1, word.endTimeMs - word.timeMs)
      return {
        animation: elements[i].animate(
          [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }],
          {
            delay,
            duration,
            fill: 'both',
          },
        ),
        endOffset: delay + duration,
      }
    })
    syncWordAnimations(items, line.timeMs, getSnapshot(), true)
    const unsubscribe = subscribe((snapshot, force) => {
      syncWordAnimations(items, line.timeMs, snapshot, force)
    })
    return () => {
      unsubscribe()
      for (const item of items) item.animation.cancel()
    }
  }, [line, getSnapshot, subscribe])
  return (
    <span ref={text}>
      {line.words.map((word, i) => (
        <span className="miusk-lc-word" key={i}>
          {word.word}
        </span>
      ))}
    </span>
  )
}
