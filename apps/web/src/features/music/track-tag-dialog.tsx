import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type { MetadataField, TrackMetadata, TrackResponse } from '@miusk/shared'
import ErrorIcon from '~icons/material-symbols/error-outline-rounded'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { toastManager } from '@/components/ui/toast'
import { loadTagBatchFn, saveTagBatchFn } from '@/server/catalog.functions'
import { ArtworkImage } from './artwork'
import { TrackTagField } from './track-tag-field'
import { prepareSelection, selectionMetadata } from './tag-selection'
import { tagLocked } from './track-tags'
import type { AlbumResponse } from '@miusk/shared'
import { FAVORITES_QUERY_KEY } from './use-favorites'
import type { Draft } from './track-tags'

interface Props {
  selection?: TrackResponse[]
  track: TrackResponse
  onClose: () => void
}

export function TrackTagDialog({ track, selection = [track], onClose }: Props) {
  const ids = selection.map((item) => item.id)
  const fetchTags = useServerFn(loadTagBatchFn)
  const [pending, setPending] = useState(false)
  const query = useQuery({
    queryKey: ['track-tags', ids],
    queryFn: async () => {
      const result = await fetchTags({ data: { ids } })
      if (!result.ok) throw new Error(formatLibraryError(result.error))
      return result.data
    },
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !pending) onClose()
      }}
    >
      <DialogPopup
        className="h-[min(50rem,calc(100dvh-3rem))] max-w-xl"
        showCloseButton={false}
      >
        <DialogHeader className="flex-row items-center gap-3 pe-6">
          <ArtworkImage
            artworkId={track.artworkId}
            className="size-14 rounded-[14px]"
            kind="track"
          />
          <div className="min-w-0 space-y-1">
            <DialogTitle>编辑标签</DialogTitle>
            <DialogDescription className="truncate">
              {selection.length > 1
                ? `已选 ${selection.length} 首曲目`
                : `${track.title} · ${track.displayArtist}`}
            </DialogDescription>
          </div>
        </DialogHeader>
        {query.data ? (
          <TagForm
            key={query.dataUpdatedAt}
            selection={selection}
            items={query.data}
            track={track}
            onClose={onClose}
            pending={pending}
            setPending={setPending}
            reload={() => void query.refetch()}
          />
        ) : (
          <>
            <DialogPanel>
              {query.error ? (
                <Alert variant="error">
                  <ErrorIcon aria-hidden="true" />
                  <AlertDescription>{query.error.message}</AlertDescription>
                </Alert>
              ) : (
                <div className="grid grid-cols-2 gap-4" aria-label="正在加载标签">
                  <Skeleton className="col-span-2 h-5 w-3/4" />
                  {Array.from({ length: 12 }, (_, i) => (
                    <div key={i} className={i < 2 ? 'col-span-2' : ''}>
                      <Skeleton className="my-2 h-4 w-14" />
                      <Skeleton className="h-10 rounded-[14px]" />
                    </div>
                  ))}
                </div>
              )}
            </DialogPanel>
            <DialogFooter className="flex-row justify-end">
              <Button type="button" variant="ghost" onClick={onClose}>
                取消
              </Button>
              {!query.error && (
                <Button type="button" disabled>
                  保存
                </Button>
              )}
              {query.error && (
                <Button type="button" onClick={() => void query.refetch()}>
                  重试
                </Button>
              )}
            </DialogFooter>
          </>
        )}
      </DialogPopup>
    </Dialog>
  )
}

interface FormProps extends Props {
  items: Record<string, TrackMetadata>
  pending: boolean
  setPending: (pending: boolean) => void
  reload: () => void
}

function TagForm({ items, selection = [], pending, setPending, onClose, reload }: FormProps) {
  const save = useServerFn(saveTagBatchFn)
  const batch = selection.length > 1
  const { meta, mixed } = useMemo(() => selectionMetadata(Object.values(items)), [items])
  const [album, setAlbum] = useState<AlbumResponse>()
  const covers = [
    ...new Set(
      [...selection.map((t) => t.artworkId), album?.artworkId].filter(
        (id): id is string => !!id,
      ),
    ),
  ]
  const router = useRouter()
  const client = useQueryClient()
  const [draft, setDraft] = useState<Draft>({})
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [customName, setCustomName] = useState('')
  const [added, setAdded] = useState<MetadataField[]>([])
  const custom = [
    ...new Set([
      ...Object.keys(meta.values),
      ...Object.keys(meta.fileValues),
      ...meta.lockedFields,
      ...added,
    ]),
  ].filter((key): key is `custom.${string}` => key.startsWith('custom.'))
  const name = customName.trim()
  const key = `custom.${name}` as const
  const nameError = !name
    ? ''
    : custom.includes(key)
      ? '标签已存在'
      : /^[\p{L}\p{N}_][\p{L}\p{N}_.: -]{0,95}$/u.test(name)
        ? ''
        : '请以文字、数字或下划线开头，仅可包含空格和 _ . : -'
  function addCustom() {
    setAdded([...added, key])
    setCustomName('')
  }
  const { patches, dirty, errors, dateHint } = prepareSelection(items, draft, album?.id)
  function selectAlbum(item: AlbumResponse) {
    if (tagLocked(meta, 'albumArtists', draft.albumArtists)) {
      setError('请先解锁专辑艺术家，再关联已有专辑')
      return
    }
    setError('')
    setAlbum(item)
    setDraft((prev) => ({
      ...prev,
      albumTitle: { text: item.title },
      albumArtists: { text: item.displayArtist },
    }))
  }
  const field = (name: MetadataField) => (
    <TrackTagField
      key={name}
      name={name}
      meta={meta}
      draft={draft}
      error={errors[name]}
      mixed={mixed.has(name)}
      covers={covers}
      selectAlbum={selectAlbum}
      update={(op) => {
        if (album && (name === 'albumTitle' || name === 'albumArtists')) {
          setAlbum(undefined)
          if (name === 'albumTitle' && (op === undefined || op === 'unlock')) {
            setDraft((prev) => ({ ...prev, albumArtists: undefined }))
          }
        }
        setDraft((prev) => ({ ...prev, [name]: op }))
        if (!conflict) setError('')
      }}
    />
  )

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || conflict || !dirty || Object.keys(errors).length) return
    setPending(true)
    try {
      const result = await save({ data: { patches } })
      if (!result.ok) {
        setConflict(result.error.code === 'METADATA_VERSION_CONFLICT')
        setError(formatLibraryError(result.error))
        return
      }
      onClose()
      toastManager.add({
        title: batch ? `已更新 ${Object.keys(patches).length} 首曲目` : '标签已保存',
        type: 'success',
      })
      void client.invalidateQueries({ queryKey: ['track-detail'] })
      void client.invalidateQueries({ queryKey: ['track-picker'] })
      void client.invalidateQueries({ queryKey: FAVORITES_QUERY_KEY })
      void client.invalidateQueries({ queryKey: ['tag-suggestions'] })
      void router.invalidate()
    } catch {
      setError('保存失败，请稍后重试')
    } finally {
      setPending(false)
    }
  }

  return (
    <Form className="contents" onSubmit={submit}>
      <DialogPanel>
        <fieldset disabled={pending} className="grid min-w-0 gap-3">
          <p className="text-muted-foreground text-xs leading-5">
            {batch
              ? '仅统一修改填写过的标签。解锁会作用于全部所选曲目。'
              : '仅更新曲库。保存后自动锁定改过的标签，解锁后可编辑。'}
          </p>
          {!batch && field('title')}
          {field('artists')}
          {field('albumTitle')}
          {field('albumArtists')}
          {album && (
            <div className="flex items-center gap-2 text-sm">
              <ArtworkImage
                artworkId={album.artworkId}
                className="size-10 rounded-lg"
                kind="album"
              />
              <span className="min-w-0 truncate">
                {album.title} · {album.displayArtist} {album.year}
              </span>
            </div>
          )}
          {(draft.albumTitle || draft.albumArtists) && (
            <p className="text-xs text-muted-foreground">
              保存后将按专辑名和专辑艺术家重新归组。
            </p>
          )}
          {(covers.length > 0 || !!meta.fileValues.artworkId) && field('artworkId')}
          {field('genres')}
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {!batch && field('trackNumber')}
            {field('trackTotal')}
            {field('discNumber')}
            {field('discTotal')}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            <div className="col-span-2">{field('releaseDate')}</div>
            {field('year')}
            {field('originalYear')}
          </div>
          {dateHint && (
            <p className="text-xs text-muted-foreground" role="status">
              {dateHint}
            </p>
          )}
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4">
            {!batch && field('sortTitle')}
            {field('discSubtitle')}
            {field('grouping')}
            {field('bpm')}
          </div>
          {field('comment')}
          <section className="mt-2 grid min-w-0 gap-3 border-t pt-5">
            <h3 className="font-medium text-sm">自定义标签</h3>
            {custom.map(field)}
            <div className="flex items-center gap-2">
              <Input
                aria-label="新标签名称"
                placeholder="标签名称"
                maxLength={96}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    if (name && !nameError) addCustom()
                  }
                }}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                disabled={!name || !!nameError}
                onClick={addCustom}
              >
                添加
              </Button>
            </div>
            {nameError && (
              <span role="alert" className="text-xs text-destructive">
                {nameError}
              </span>
            )}
          </section>
        </fieldset>
      </DialogPanel>
      {error && (
        <Alert className="mx-6 mt-3 w-auto" variant="error">
          <ErrorIcon aria-hidden="true" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <DialogFooter className="flex-row justify-end">
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose}>
          取消
        </Button>
        {conflict ? (
          <Button type="button" onClick={reload}>
            放弃修改并重新加载
          </Button>
        ) : (
          <Button type="submit" disabled={pending || !dirty || !!Object.keys(errors).length}>
            {pending ? '保存中…' : '保存'}
          </Button>
        )}
      </DialogFooter>
    </Form>
  )
}
