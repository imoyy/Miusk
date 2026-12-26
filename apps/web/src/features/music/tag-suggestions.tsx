import { useEffect, useState } from 'react'
import { useServerFn } from '@tanstack/react-start'
import { useQuery } from '@tanstack/react-query'
import type { AlbumResponse } from '@miusk/shared'
import { searchCatalogFn } from '@/server/catalog.functions'
import { Button } from '@/components/ui/button'
import { ArtworkImage } from './artwork'

export function TagSuggestions({
  value,
  album,
  choose,
  selectAlbum,
}: {
  value: string
  album: boolean
  choose: (value: string) => void
  selectAlbum?: (album: AlbumResponse) => void
}) {
  const search = useServerFn(searchCatalogFn)
  const parts = album ? [value] : value.split(/\s+\/\s+|[;；]/)
  const term = parts.pop()?.trim() ?? ''
  const [q, setQ] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQ(term), 220)
    return () => clearTimeout(timer)
  }, [term])
  const { data } = useQuery({
    queryKey: ['tag-suggestions', album, q],
    enabled: !!q && q === term,
    queryFn: async () => {
      const result = await search({ data: { q, type: album ? 'ALBUM' : 'ARTIST', limit: 5 } })
      return result.ok ? result.data : null
    },
  })
  if (!data || q !== term) return null
  return album ? (
    data.albums.map((item) => (
      <Button
        type="button"
        key={item.id}
        className="w-full justify-start"
        variant="ghost"
        onClick={() => selectAlbum?.(item)}
      >
        <ArtworkImage kind="album" artworkId={item.artworkId} className="size-8 rounded-lg" />
        <span className="truncate">{item.title}</span>
        <span className="min-w-0 truncate text-muted-foreground">
          {item.displayArtist} {item.year}
        </span>
      </Button>
    ))
  ) : (
    <div className="flex max-w-full flex-wrap gap-1">
      {data.artists.map((item) => (
        <Button
          type="button"
          key={item.id}
          size="sm"
          variant="secondary"
          className="max-w-full"
          onClick={() => choose([...parts, item.name].join(' / '))}
        >
          <span className="truncate">{item.name}</span>
        </Button>
      ))}
    </div>
  )
}
