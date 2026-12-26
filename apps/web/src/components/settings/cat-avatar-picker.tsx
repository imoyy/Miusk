import { useState } from 'react'
import { ColorSwatch } from '@/components/color-picker'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  catChoices,
  catImage,
  nextStyle,
  palettes,
  randomCat,
} from './cat-avatar'
import type { CatAvatar } from './cat-avatar'

interface CatAvatarPickerProps {
  cat: CatAvatar
  onChange: (cat: CatAvatar) => void
  disabled: boolean
}

export function CatAvatarPicker({
  cat,
  onChange,
  disabled,
}: CatAvatarPickerProps) {
  const [history, setHistory] = useState<CatAvatar[]>([])
  const [locked, setLocked] = useState(false)
  const src = catImage(cat)

  function change(next: CatAvatar) {
    setHistory((previous) => [...previous.slice(-29), cat])
    onChange(next)
  }

  function undo() {
    const previous = history.at(-1)
    if (!previous) return
    setHistory(history.slice(0, -1))
    onChange(previous)
  }

  return (
    <fieldset
      disabled={disabled}
      className="flex min-w-0 flex-col gap-3 [@media(max-height:660px)]:gap-2"
    >
      <img
        alt={cat.right ? '从右下角探头的猫' : '从左下角探头的猫'}
        className="mx-auto size-32 rounded-full [@media(max-height:660px)]:size-20"
        src={src}
      />
      <div className="grid grid-cols-[1fr_auto_1fr] gap-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={undo}
          disabled={!history.length}
        >
          撤销
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => change(randomCat(cat, locked))}
        >
          随机一下
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => change({ ...cat, right: !cat.right })}
        >
          换一侧
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm">表情</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => change(nextStyle(cat))}
          >
            换造型
          </Button>
        </div>
        <div className="grid grid-cols-6 gap-2 sm:gap-3">
          {catChoices(cat).map((choice) => {
            const selected = choice.eyes === cat.eyes
            return (
              <button
                key={choice.eyes}
                type="button"
                aria-label={
                  ['微笑', '眯眼', '眨眼', '小憩', '圆眼', '大笑'][choice.eyes]
                }
                aria-pressed={selected}
                className={cn(
                  'aspect-square cursor-pointer rounded-full outline-none ring-offset-popover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  selected && 'ring-2 ring-foreground ring-offset-2',
                )}
                onClick={() => {
                  if (!selected) change(choice)
                }}
              >
                <img
                  alt=""
                  className="size-full rounded-full"
                  src={catImage(choice)}
                />
              </button>
            )
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2 pb-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-sm">配色</span>
          <Button
            size="sm"
            variant={locked ? 'secondary' : 'ghost'}
            aria-pressed={locked}
            onClick={() => setLocked(!locked)}
          >
            {locked ? '解锁配色' : '锁定配色'}
          </Button>
        </div>
        <div className="grid grid-cols-6 justify-items-center gap-2 sm:gap-3">
          {palettes.map(([background, , , , label], color) => (
            <ColorSwatch
              key={label}
              color={background}
              label={label}
              className="ring-offset-popover sm:size-10 sm:rounded-[20px]"
              selected={cat.color === color}
              onClick={() => {
                if (cat.color !== color) change({ ...cat, color })
              }}
            />
          ))}
        </div>
      </div>
    </fieldset>
  )
}
