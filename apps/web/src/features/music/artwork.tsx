import { useEffect, useState } from 'react'
import {
  AlbumIcon,
  ArtistIcon,
  PlaylistIcon,
  TrackIcon,
} from '@/components/icons'
import { cn } from '@/lib/utils'

type ArtworkFallbackKind = 'album' | 'artist' | 'track' | 'playlist'

interface ArtworkImageProps {
  artworkId?: string | null
  thumbnail?: boolean
  alt?: string
  kind?: ArtworkFallbackKind
  shape?: 'square' | 'circle'
  className?: string
  iconClassName?: string
}

export function ArtworkImage({
  artworkId,
  thumbnail = false,
  alt = '',
  kind = 'album',
  shape = 'square',
  className,
  iconClassName,
}: ArtworkImageProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [artworkId])

  const shapeClass = shape === 'circle' ? 'rounded-full' : 'rounded-[12px]'

  if (!artworkId || failed) {
    const FallbackIcon =
      kind === 'artist'
        ? ArtistIcon
        : kind === 'track'
          ? TrackIcon
          : kind === 'playlist'
            ? PlaylistIcon
            : AlbumIcon
    return (
      <span
        aria-hidden={alt ? undefined : 'true'}
        className={cn(
          'flex shrink-0 items-center justify-center bg-secondary text-muted-foreground/75',
          shapeClass,
          className,
        )}
      >
        <FallbackIcon className={cn('size-1/2 max-h-12 max-w-12', iconClassName)} />
      </span>
    )
  }

  return (
    <img
      alt={alt}
      className={cn(
        'shrink-0 bg-muted object-cover',
        shapeClass,
        className,
      )}
      decoding="async"
      loading="lazy"
      onError={() => setFailed(true)}
      src={`/api/artworks/${encodeURIComponent(artworkId)}${thumbnail ? '?thumbnail=true' : ''}`}
    />
  )
}
