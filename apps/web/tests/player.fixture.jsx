import { createRef } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Lyrics, buildLyricsTimeline, parseLyrics } from '@miusk/lyrics'
import { PlayerProvider, usePlayer } from '../src/features/player/player-context'

// Drive the real provider and DOM events without depending on audio codecs.
let player
let plays = 0
HTMLMediaElement.prototype.play = async () => { plays++ }
HTMLMediaElement.prototype.load = () => {}

function Probe() {
  player = usePlayer()
  return null
}

const audio = createRef()
const lines = buildLyricsTimeline(parseLyrics('[00:00]first\n[00:10]second').lines, 20000)
const root = createRoot(document.body)
function render(mounted) {
  flushSync(() => root.render(
    <PlayerProvider userId="test">
      <Probe />
      <Lyrics lines={lines} audio={audio} />
      {mounted && <audio ref={audio} />}
    </PlayerProvider>,
  ))
}

function check(condition, message) {
  if (!condition) {
    document.body.dataset.result = message
    throw new Error(message)
  }
}

render(false)
const a = { id: 'a', durationMs: 20000, title: 'A', displayArtist: '', streamUrl: '' }
const b = { ...a, id: 'b' }
flushSync(() => player.playQueue([a, a, b]))
const media = document.querySelector('audio')
flushSync(() => player.seek(15))
const before = plays
flushSync(() => media.dispatchEvent(new Event('ended')))
check(player.currentIndex === 1 && plays === before + 1 && player.currentTime === 0,
  'duplicate did not restart')
flushSync(() => player.seek(8))
flushSync(() => player.removeFromQueue(0))
check(player.currentIndex === 0 && player.currentTime === 8 && plays === before + 1,
  'reindex restarted the track')
flushSync(() => player.next())
check(player.currentTrack.id === 'b' && plays === before + 2, 'failed to advance')

render(true)
audio.current.currentTime = 12
setTimeout(() => {
  check(document.querySelector('[aria-current]')?.textContent === 'second',
    'late audio did not bind')
  document.body.dataset.result = 'passed'
}, 500)
