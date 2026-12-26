import { TagSuggestions } from './tag-suggestions'
import { ArtworkImage } from './artwork'
import type { AlbumResponse } from '@miusk/shared'
import { useId, useState } from 'react'
import type { MetadataField, TrackMetadata } from '@miusk/shared'
import LockIcon from '~icons/material-symbols/lock-rounded'
import UnlockIcon from '~icons/material-symbols/lock-open-rounded'
import RestoreIcon from '~icons/material-symbols/history-rounded'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import UndoIcon from '~icons/material-symbols/undo-rounded'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'
import { numericLimit, tagLabel, tagText, tagLocked, toggleTagLock } from './track-tags'
import type { Draft } from './track-tags'

interface TagFieldProps {
  name: MetadataField
  meta: TrackMetadata
  draft: Draft
  mixed?: boolean
  covers?: string[]
  selectAlbum?: (album: AlbumResponse) => void
  error?: string
  update: (op: Draft[MetadataField]) => void
}

export function TrackTagField({
  name,
  meta,
  draft,
  error,
  update,
  mixed,
  covers,
  selectAlbum,
}: TagFieldProps) {
  const id = useId()
  const [suggest, setSuggest] = useState(false)
  const artist = name === 'artists' || name === 'albumArtists'
  const op = draft[name]
  const placeholder =
    mixed && typeof op === 'object' && !op.text
      ? '将清空'
      : mixed
        ? '多个值，留空保留原值'
        : artist
          ? name === 'artists'
            ? '多位艺术家用分号分隔'
            : '跟随艺术家'
          : undefined
  const label = tagLabel(name)
  const custom = name.startsWith('custom.')
  const value = tagText(meta, name, draft)
  const names = artist
    ? value
        .split(/\s+\/\s+|[;；]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  const file = tagText(meta, name, { [name]: 'restore' as const })
  const locked = tagLocked(meta, name, op)
  const Icon = locked ? LockIcon : UnlockIcon
  const action = locked ? '解锁' : '锁定'
  const canRestore = file !== value || meta.sources[name] === 'MANUAL'
  const edited = typeof op === 'object' || op === 'restore'
  const resetLabel = edited ? '撤销修改' : '恢复文件标签'
  const props = {
    id,
    value,
    readOnly: locked,
    name,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? id + '-error' : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const text = event.target.value
      if (locked) return
      setSuggest(true)
      const original = meta.lockedFields.includes(name) ? 'unlock' : undefined
      update((mixed && !text.trim()) || text === tagText(meta, name, {}) ? original : { text })
    },
  }
  return (
    <Field className="min-w-0 gap-1 [&>span:has(:read-only:is(input,textarea))]:opacity-70">
      <div className="flex w-full items-center justify-between gap-1">
        <FieldLabel className="min-w-0 [overflow-wrap:anywhere]" htmlFor={id}>
          {label}
        </FieldLabel>
        <div className="flex shrink-0 items-center">
          {mixed && !locked && !edited && name !== 'artists' && name !== 'artworkId' && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => update({ text: '' })}
            >
              清空
            </Button>
          )}
          {!locked && (edited || canRestore) && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={resetLabel + label}
                    onClick={() =>
                      update(
                        edited
                          ? meta.lockedFields.includes(name)
                            ? 'unlock'
                            : undefined
                          : 'restore',
                      )
                    }
                  />
                }
              >
                {edited ? <UndoIcon aria-hidden="true" /> : <RestoreIcon aria-hidden="true" />}
              </TooltipTrigger>
              <TooltipPopup className="max-w-64 break-all">
                {edited ? resetLabel : `恢复文件标签 · ${file || '空值'}`}
              </TooltipPopup>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={action + label}
                  aria-pressed={locked}
                  className={locked ? 'text-primary' : 'text-muted-foreground/70'}
                  onClick={() => update(toggleTagLock(meta, name, op))}
                />
              }
            >
              <Icon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipPopup>{action}</TooltipPopup>
          </Tooltip>
        </div>
      </div>
      {name === 'artworkId' ? (
        <div className="flex w-full flex-wrap items-center gap-1">
          {mixed && !value && <span className="text-muted-foreground text-xs">多个封面</span>}
          {Array.from(new Set([value, ...(covers ?? [])]))
            .filter(Boolean)
            .map((cover) => (
              <Button
                type="button"
                size="icon-lg"
                key={cover}
                variant="ghost"
                disabled={locked}
                aria-label="选用此封面"
                aria-pressed={cover === value}
                className={cover === value ? 'ring-2 ring-primary' : undefined}
                onClick={() => update({ text: cover })}
              >
                <ArtworkImage artworkId={cover} className="size-10 rounded-xl" />
              </Button>
            ))}
          {!locked && (value || mixed) && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => update({ text: '' })}
            >
              移除封面
            </Button>
          )}
        </div>
      ) : custom || name === 'comment' ? (
        <Textarea
          className="rounded-[14px] border-transparent bg-secondary shadow-none dark:bg-secondary"
          {...props}
          rows={2}
          maxLength={custom ? undefined : 65536}
          placeholder={placeholder ?? (custom ? '每行一个值' : undefined)}
        />
      ) : (
        <Input
          {...props}
          inputMode={numericLimit(name) ? 'numeric' : 'text'}
          maxLength={
            name === 'genres'
              ? undefined
              : name === 'grouping' || name === 'discSubtitle'
                ? 255
                : 512
          }
          placeholder={
            placeholder ??
            (name === 'genres'
              ? '多个流派用顿号分隔'
              : name === 'releaseDate'
                ? '年、年-月或年-月-日'
                : undefined)
          }
        />
      )}
      {artist && !locked && names.length > 1 && (
        <div className="flex max-w-full flex-wrap gap-1">
          {names.map((artistName, index) => (
            <Button
              key={index}
              type="button"
              size="xs"
              variant="secondary"
              disabled={index === 0}
              className="max-w-full"
              aria-label={index ? `将${artistName}前移` : `第一位艺术家${artistName}`}
              onClick={() => {
                const sorted = names.slice()
                sorted.splice(index - 1, 0, ...sorted.splice(index, 1))
                update({ text: sorted.join(' / ') })
                setSuggest(false)
              }}
            >
              <span className="truncate">
                {index ? '← ' : ''}
                {artistName}
              </span>
            </Button>
          ))}
        </div>
      )}
      {suggest && !locked && (artist || name === 'albumTitle') && (
        <TagSuggestions
          value={value}
          album={!artist}
          choose={(text) => {
            update({ text })
            setSuggest(false)
          }}
          selectAlbum={(album) => {
            selectAlbum?.(album)
            setSuggest(false)
          }}
        />
      )}
      {error && (
        <span className="text-destructive text-xs" id={id + '-error'}>
          {error}
        </span>
      )}
    </Field>
  )
}
