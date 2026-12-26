# @miusk/lyrics

Miusk 的 React 19 歌词组件，支持 LRC、eLRC、译文和罗马音。解析器以毫秒为单位，播放器跳转回调使用秒。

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
        audio={audioRef}
        onSeek={(seconds) => {
          if (audioRef.current) audioRef.current.currentTime = seconds
        }}
      />
    </div>
  )
}
```

`audio` 支持直接传入 `HTMLMediaElement`、`RefObject<HTMLMediaElement | null>`、getter 函数或 `null`；音频元素与歌词同批或稍后挂载时会自动绑定。`onSeek` 为可选回调，不传时点击歌词行会直接更新 `audio.currentTime`。切换歌曲或歌词版本时建议用对应 ID 作为 React 的 `key`，手动滚动结束约 3 秒后恢复跟随。

`showTranslation`、`showRomanization` 和 `blurPlayedLines` 默认开启。用 `alignPosition` 设置当前行在视口内的位置，默认值为 `0.3`。

### 定位当前行

在上例中从 React 导入 `useRef`，从 `@miusk/lyrics` 导入类型 `LyricsHandle`。在组件顶层创建 `const lyricsRef = useRef<LyricsHandle>(null)`，给 `<Lyrics>` 传入 `ref={lyricsRef}`。调用 `lyricsRef.current?.scrollToCurrent()` 可立即恢复跟随，播放进度保持不变。

### 外观定制

组件类名前缀为 `.miusk-lc`（子元素为 `.miusk-lc-row`、`.miusk-lc-text`、`.miusk-lc-word`、`.miusk-lc-romanization`、`.miusk-lc-translation`），CSS 变量前缀为 `--miusk-lc-*`：

- 快捷 Props（可选，传入时才写入对应内联变量，不传时不覆盖外部 CSS / `@media`）：
  - `fontSize`：`number | string`（数字按 `px` 处理）
  - `pastBlur`：`number | string`（数字按 `px` 处理；设为 `0` / `'0px'` 时自动关闭模糊）
  - `fontWeight`：`number | string`
  - `activeColor`：`string`
- 类型化 `style`（`LyricsStyle`）：可直接传入 `--miusk-lc-*` 变量并获得类型提示与自动补全。
- 支持的 CSS 变量：
  - `--miusk-lc-font-size`（默认 `1.35rem`）
  - `--miusk-lc-font-weight`（默认 `700`）
  - `--miusk-lc-line-height`（默认 `1.375`）
  - `--miusk-lc-line-gap`（默认 `0.8em`）
  - `--miusk-lc-active-color`（默认 `inherit`）
  - `--miusk-lc-inactive-opacity`（默认 `0.4`，同时联动未唱字透明度）
  - `--miusk-lc-past-blur`（默认 `1px`）
  - `--miusk-lc-translation-size`（默认 `0.78em`）
  - `--miusk-lc-translation-weight`（默认 `600`）
  - `--miusk-lc-romanization-size`（默认 `0.48em`）
  - `--miusk-lc-romanization-weight`（默认 `inherit`）

开启模糊时，组件仅模糊已播放行，并通过 `IntersectionObserver`（上下 200px 缓冲区）自动剥离视口外行的 `filter`，同时在手动浏览期间关闭模糊以保持原生滚动流畅度。

在仓库根目录运行 `bun --filter @miusk/lyrics test` 和 `bun --filter @miusk/lyrics typecheck`。
