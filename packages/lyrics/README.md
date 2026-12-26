# @miusk/lyrics

Miusk 的 React 歌词组件，支持 LRC、eLRC、译文和罗马音。解析器以毫秒为单位，播放器跳转回调使用秒。

## 接入

```tsx
import { useMemo, type RefObject } from 'react'
import { Lyrics, buildLyricsTimeline, parseLyrics } from '@miusk/lyrics'
import '@miusk/lyrics/style.css'

function TrackLyrics({ content, durationMs, audioRef }: {
  content: string
  durationMs: number
  audioRef: RefObject<HTMLAudioElement | null>
}) {
  const parsed = useMemo(() => parseLyrics(content), [content])
  const lines = useMemo(
    () => buildLyricsTimeline(parsed.lines, durationMs),
    [parsed, durationMs],
  )

  if (!parsed.isSynced) return <pre>{parsed.plainText}</pre>

  return (
    <div style={{ height: '60dvh', display: 'flex', flexDirection: 'column' }}>
      <Lyrics
        lines={lines}
        getAudioElement={() => audioRef.current}
        onSeekSeconds={(seconds) => {
          if (audioRef.current) audioRef.current.currentTime = seconds
        }}
      />
    </div>
  )
}
```

音频元素应在歌词挂载时可用。使用稳定的音频引用和时间轴数组，切换歌曲或歌词版本时用对应 ID 作为 React 的 `key`。手动滚动结束约 3 秒后恢复跟随。

`translations`、`showRomanization` 和 `blurPlayedLines` 默认开启。用 `alignPosition` 设置当前行在视口内的位置，默认值为 `0.3`。

在容器上设置 CSS 变量可调整外观。常用变量包括 `--lyrics-font-size`、`--lyrics-font-weight`、`--lyrics-active-color`、`--lyrics-inactive-opacity`、`--lyrics-line-padding` 和 `--lyrics-past-blur`。

在仓库根目录运行 `bun --filter @miusk/lyrics test` 和 `bun --filter @miusk/lyrics typecheck`。
