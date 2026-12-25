import { useCallback, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { formatLibraryError } from '@miusk/shared'
import type {
  AlbumResponse,
  ArtistResponse,
  FavoriteEntityType,
  FavoritesResponse,
  TrackResponse,
} from '@miusk/shared'
import { toastManager } from '@/components/ui/toast'
import { formatClientError } from '@/lib/format'
import {
  getFavoritesFn,
  starEntityFn,
  unstarEntityFn,
} from '@/server/collection.functions'

export const FAVORITES_QUERY_KEY = ['favorites'] as const

const EMPTY_FAVORITES: FavoritesResponse = {
  artists: [],
  albums: [],
  tracks: [],
}

export interface ToggleFavoriteMeta {
  track?: TrackResponse
  album?: AlbumResponse
  artist?: ArtistResponse
}

export function useFavorites() {
  const queryClient = useQueryClient()
  const fetchFavorites = useServerFn(getFavoritesFn)
  const doStar = useServerFn(starEntityFn)
  const doUnstar = useServerFn(unstarEntityFn)

  const query = useQuery({
    queryKey: FAVORITES_QUERY_KEY,
    queryFn: async (): Promise<FavoritesResponse> => {
      const result = await fetchFavorites()
      if (!result.ok) {
        throw new Error(formatLibraryError(result.error))
      }
      return result.data
    },
    staleTime: 30_000,
  })

  const favorites = query.data ?? EMPTY_FAVORITES

  const idSets = useMemo(
    () => ({
      TRACK: new Set(favorites.tracks.map((item) => item.id)),
      ALBUM: new Set(favorites.albums.map((item) => item.id)),
      ARTIST: new Set(favorites.artists.map((item) => item.id)),
    }),
    [favorites],
  )

  const isFavorited = useCallback(
    (entityType: FavoriteEntityType, entityId: string): boolean =>
      idSets[entityType].has(entityId),
    [idSets],
  )

  const toggleFavorite = useCallback(
    async (
      entityType: FavoriteEntityType,
      entityId: string,
      meta?: ToggleFavoriteMeta,
    ) => {
      const currentlyStarred = isFavorited(entityType, entityId)
      const previous = queryClient.getQueryData<FavoritesResponse>(
        FAVORITES_QUERY_KEY,
      )

      // Optimistic cache update.
      queryClient.setQueryData<FavoritesResponse>(
        FAVORITES_QUERY_KEY,
        (old) => {
          const base = old ?? EMPTY_FAVORITES
          if (entityType === 'TRACK') {
            return {
              ...base,
              tracks: currentlyStarred
                ? base.tracks.filter((item) => item.id !== entityId)
                : meta?.track
                  ? [
                      meta.track,
                      ...base.tracks.filter((item) => item.id !== entityId),
                    ]
                  : base.tracks,
            }
          }
          if (entityType === 'ALBUM') {
            return {
              ...base,
              albums: currentlyStarred
                ? base.albums.filter((item) => item.id !== entityId)
                : meta?.album
                  ? [
                      meta.album,
                      ...base.albums.filter((item) => item.id !== entityId),
                    ]
                  : base.albums,
            }
          }
          return {
            ...base,
            artists: currentlyStarred
              ? base.artists.filter((item) => item.id !== entityId)
              : meta?.artist
                ? [
                    meta.artist,
                    ...base.artists.filter((item) => item.id !== entityId),
                  ]
                : base.artists,
          }
        },
      )

      try {
        const result = currentlyStarred
          ? await doUnstar({ data: { entityType, entityId } })
          : await doStar({ data: { entityType, entityId } })
        if (!result.ok) {
          if (previous) {
            queryClient.setQueryData(FAVORITES_QUERY_KEY, previous)
          }
          toastManager.add({
            title: currentlyStarred ? '取消收藏失败' : '收藏失败',
            description: formatLibraryError(result.error),
            type: 'error',
          })
          return false
        }
        if (!currentlyStarred && !meta?.track && !meta?.album && !meta?.artist) {
          void queryClient.invalidateQueries({ queryKey: FAVORITES_QUERY_KEY })
        }
        return true
      } catch (error) {
        if (previous) {
          queryClient.setQueryData(FAVORITES_QUERY_KEY, previous)
        }
        toastManager.add({
          title: currentlyStarred ? '取消收藏失败' : '收藏失败',
          description: formatClientError(error, '网络异常，请稍后重试'),
          type: 'error',
        })
        return false
      }
    },
    [doStar, doUnstar, isFavorited, queryClient],
  )

  return {
    favorites,
    isLoading: query.isLoading,
    isError: query.isError,
    isFavorited,
    toggleFavorite,
    refetch: query.refetch,
  }
}
