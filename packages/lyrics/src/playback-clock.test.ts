import { describe, expect, test } from 'bun:test'
import {
  type AudioClockDocument,
  type AudioClockTarget,
  type ClockSnapshot,
  type WordAnimationItem,
  type WordAnimationLike,
  resolveAudioElement,
  subscribeAudioClock,
  syncWordAnimations,
} from './playback-clock'

function createMockAnimation(
  initial: Partial<Pick<WordAnimationLike, 'currentTime' | 'playbackRate' | 'playState'>> = {},
) {
  let playCalls = 0
  let pauseCalls = 0
  const animation: WordAnimationLike = {
    currentTime: initial.currentTime ?? 0,
    playbackRate: initial.playbackRate ?? 1,
    playState: initial.playState ?? 'paused',
    play() {
      playCalls++
      this.playState = 'running'
    },
    pause() {
      pauseCalls++
      this.playState = 'paused'
    },
  }
  return {
    animation,
    get playCalls() {
      return playCalls
    },
    get pauseCalls() {
      return pauseCalls
    },
  }
}

function createFakeAudio(
  initial: Partial<
    Pick<
      AudioClockTarget,
      'currentTime' | 'playbackRate' | 'paused' | 'ended' | 'seeking' | 'readyState'
    >
  > = {},
) {
  const target = new EventTarget()
  const audio: AudioClockTarget = {
    currentTime: initial.currentTime ?? 0,
    playbackRate: initial.playbackRate ?? 1,
    paused: initial.paused ?? true,
    ended: initial.ended ?? false,
    seeking: initial.seeking ?? false,
    readyState: initial.readyState ?? 4,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  }
  return {
    audio,
    emit(type: string) {
      target.dispatchEvent(new Event(type))
    },
  }
}

function createFakeDocument(hidden = false) {
  const target = new EventTarget()
  const doc: AudioClockDocument = {
    hidden,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  }
  return {
    doc,
    setHidden(next: boolean) {
      doc.hidden = next
      target.dispatchEvent(new Event('visibilitychange'))
    },
  }
}

function createFakeRaf() {
  let nextId = 1
  const callbacks = new Map<number, FrameRequestCallback>()
  return {
    raf(cb: FrameRequestCallback) {
      const id = nextId++
      callbacks.set(id, cb)
      return id
    },
    caf(id: number) {
      callbacks.delete(id)
    },
    get pendingCount() {
      return callbacks.size
    },
    flush() {
      const batch = Array.from(callbacks.values())
      callbacks.clear()
      for (const cb of batch) cb(performance.now())
    },
  }
}

describe('resolveAudioElement', () => {
  test('supports element, RefObject, getter, null, and undefined', () => {
    const fakeEl = {} as HTMLMediaElement
    expect(resolveAudioElement(null)).toBeNull()
    expect(resolveAudioElement(undefined)).toBeNull()
    expect(resolveAudioElement(fakeEl)).toBe(fakeEl)
    expect(resolveAudioElement({ current: fakeEl })).toBe(fakeEl)
    expect(resolveAudioElement({ current: null })).toBeNull()
    expect(resolveAudioElement(() => fakeEl)).toBe(fakeEl)
    expect(resolveAudioElement(() => null)).toBeNull()
  })
})

describe('syncWordAnimations', () => {
  test('does not call play() on already-finished words when resuming mid-line', () => {
    const finished = createMockAnimation({ currentTime: 500, playState: 'paused' })
    const active = createMockAnimation({ currentTime: 700, playState: 'paused' })
    const upcoming = createMockAnimation({ currentTime: 700, playState: 'paused' })

    const items: WordAnimationItem[] = [
      { animation: finished.animation, endOffset: 500 },
      { animation: active.animation, endOffset: 1200 },
      { animation: upcoming.animation, endOffset: 2000 },
    ]

    syncWordAnimations(
      items,
      1000,
      { timeMs: 1700, playbackRate: 1.25, running: true },
      true,
    )

    expect(finished.playCalls).toBe(0)
    expect(finished.animation.playState).toBe('paused')
    expect(finished.animation.currentTime).toBe(500)

    expect(active.playCalls).toBe(1)
    expect(active.animation.playState).toBe('running')
    expect(active.animation.playbackRate).toBe(1.25)
    expect(active.animation.currentTime).toBe(700)

    expect(upcoming.playCalls).toBe(1)
    expect(upcoming.animation.playState).toBe('running')
    expect(upcoming.animation.playbackRate).toBe(1.25)
    expect(upcoming.animation.currentTime).toBe(700)
  })

  test('restarts previously finished words when seeking backward within a line', () => {
    const first = createMockAnimation({ currentTime: 500, playState: 'paused' })
    const items: WordAnimationItem[] = [
      { animation: first.animation, endOffset: 500 },
    ]

    syncWordAnimations(
      items,
      1000,
      { timeMs: 1200, playbackRate: 1, running: true },
      true,
    )

    expect(first.playCalls).toBe(1)
    expect(first.animation.playState).toBe('running')
    expect(first.animation.currentTime).toBe(200)
  })

  test('pins newly crossed words at endOffset when seeking forward within a line', () => {
    const first = createMockAnimation({ currentTime: 200, playState: 'running' })
    const second = createMockAnimation({ currentTime: 200, playState: 'running' })
    const items: WordAnimationItem[] = [
      { animation: first.animation, endOffset: 500 },
      { animation: second.animation, endOffset: 1200 },
    ]

    syncWordAnimations(
      items,
      1000,
      { timeMs: 1800, playbackRate: 1, running: true },
      true,
    )

    expect(first.animation.playState).toBe('paused')
    expect(first.animation.currentTime).toBe(500)
    expect(second.animation.playState).toBe('running')
    expect(second.animation.currentTime).toBe(800)
  })

  test('only corrects drift beyond 80ms when force is false', () => {
    const within = createMockAnimation({ currentTime: 620, playState: 'running' })
    const drifted = createMockAnimation({ currentTime: 600, playState: 'running' })
    const finished = createMockAnimation({ currentTime: 480, playState: 'running' })
    const items: WordAnimationItem[] = [
      { animation: within.animation, endOffset: 1200 },
      { animation: drifted.animation, endOffset: 1200 },
      { animation: finished.animation, endOffset: 500 },
    ]

    syncWordAnimations(
      items,
      1000,
      { timeMs: 1700, playbackRate: 1.5, running: true },
      false,
    )

    expect(within.animation.currentTime).toBe(620)
    expect(within.animation.playbackRate).toBe(1)

    expect(drifted.animation.currentTime).toBe(700)
    expect(drifted.animation.playbackRate).toBe(1.5)

    expect(finished.animation.playState).toBe('paused')
    expect(finished.animation.currentTime).toBe(500)
  })
})

describe('subscribeAudioClock', () => {
  test('stops and resumes rAF across buffering, pause, ended, and visibilitychange', () => {
    const { audio, emit } = createFakeAudio({
      paused: false,
      readyState: 4,
      currentTime: 2,
    })
    const { doc, setHidden } = createFakeDocument(false)
    const scheduler = createFakeRaf()
    const syncs: Array<{ snapshot: ClockSnapshot; force: boolean }> = []
    let ticks = 0

    const clock = subscribeAudioClock(
      audio,
      {
        onTick: () => ticks++,
        onSync: (snapshot, force) => syncs.push({ snapshot, force }),
      },
      { doc, raf: scheduler.raf, caf: scheduler.caf },
    )

    expect(scheduler.pendingCount).toBe(1)
    expect(syncs.at(-1)).toEqual({
      snapshot: { timeMs: 2000, playbackRate: 1, running: true },
      force: true,
    })

    scheduler.flush()
    expect(ticks).toBe(1)
    expect(scheduler.pendingCount).toBe(1)

    emit('waiting')
    expect(scheduler.pendingCount).toBe(0)
    expect(syncs.at(-1)?.snapshot.running).toBe(false)

    // Advancing timeupdate recovers from stuck buffering state.
    audio.currentTime = 2.4
    emit('timeupdate')
    expect(scheduler.pendingCount).toBe(1)
    expect(syncs.at(-1)).toEqual({
      snapshot: { timeMs: 2400, playbackRate: 1, running: true },
      force: false,
    })

    emit('stalled')
    expect(scheduler.pendingCount).toBe(0)
    emit('canplay')
    expect(scheduler.pendingCount).toBe(1)

    setHidden(true)
    expect(scheduler.pendingCount).toBe(0)
    const syncCountWhileHidden = syncs.length
    setHidden(false)
    expect(syncs.length).toBe(syncCountWhileHidden + 1)
    expect(syncs.at(-1)?.force).toBe(true)
    expect(scheduler.pendingCount).toBe(1)

    audio.paused = true
    emit('pause')
    expect(scheduler.pendingCount).toBe(0)

    audio.paused = false
    emit('playing')
    expect(scheduler.pendingCount).toBe(1)

    audio.ended = true
    emit('ended')
    expect(scheduler.pendingCount).toBe(0)
    expect(syncs.at(-1)?.snapshot.running).toBe(false)

    clock.dispose()
  })

  test('sanitizes invalid currentTime and non-positive playbackRate', () => {
    const { audio } = createFakeAudio({
      paused: false,
      readyState: 4,
      currentTime: Number.NaN,
      playbackRate: 0,
    })
    const scheduler = createFakeRaf()
    const clock = subscribeAudioClock(
      audio,
      { onTick: () => {}, onSync: () => {} },
      { doc: null, raf: scheduler.raf, caf: scheduler.caf },
    )

    expect(clock.getSnapshot()).toEqual({
      timeMs: 0,
      playbackRate: 0,
      running: false,
    })
    expect(scheduler.pendingCount).toBe(0)

    audio.playbackRate = Number.NaN
    expect(clock.getSnapshot()).toEqual({
      timeMs: 0,
      playbackRate: 0,
      running: false,
    })

    clock.dispose()
  })
})
