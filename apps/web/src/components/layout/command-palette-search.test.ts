import { describe, expect, test } from 'bun:test'
import type {
  AlbumResponse,
  ArtistResponse,
  SearchResponse,
  TrackResponse,
} from '@miusk/shared'
import {
  INITIAL_CATALOG_SEARCH_STATE,
  buildCatalogResultGroups,
  buildCommandPaletteGroups,
  formatAlbumSubtitle,
  formatArtistSubtitle,
  formatTrackSubtitle,
  getCommandPaletteItemValue,
  matchesCommandPaletteItem,
  normalizeCommandQuery,
  resolveCatalogSearchView,
} from './command-palette-search'
import type {
  CommandActionItem,
  CommandPaletteGroup,
} from './command-palette-search'

function makeTrack(overrides: Partial<TrackResponse> = {}): TrackResponse {
  return {
    id: 't1',
    libraryId: 'lib1',
    relativePath: 'a/b.flac',
    directoryPath: 'a',
    mediaType: 'AUDIO',
    storageType: 'LOCAL',
    fileSize: 1024,
    fileMtimeMs: 1,
    title: '夜曲',
    sortTitle: 'ye qu',
    displayArtist: '周杰伦',
    discNumber: 1,
    year: 2005,
    durationMs: 226_000,
    bitrateKbps: 900,
    containerFormat: 'FLAC',
    codec: 'FLAC',
    mimeType: 'audio/flac',
    isLossless: true,
    streamUrl: '/api/v1/tracks/t1/stream',
    hasEmbeddedCover: true,
    hasLyrics: true,
    metadataSource: 'FILE_TAG',
    writebackStatus: 'SYNCED',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

function makeAlbum(overrides: Partial<AlbumResponse> = {}): AlbumResponse {
  return {
    id: 'al1',
    title: '十一月的萧邦',
    sortTitle: 'shi yi yue de xiao bang',
    displayArtist: '周杰伦',
    year: 2005,
    isCompilation: false,
    discTotal: 1,
    trackCount: 12,
    totalDurationMs: 2_800_000,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

function makeArtist(overrides: Partial<ArtistResponse> = {}): ArtistResponse {
  return {
    id: 'ar1',
    name: '周杰伦',
    sortName: 'zhou jie lun',
    albumCount: 15,
    trackCount: 160,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

function makeStaticCommand(
  overrides: Partial<CommandActionItem> = {},
): CommandActionItem {
  return {
    kind: 'command',
    id: 'nav-albums',
    label: '专辑',
    keywords: 'albums cover 唱片',
    icon: (() => null) as unknown as CommandActionItem['icon'],
    onSelect: () => {},
    ...overrides,
  }
}

describe('normalizeCommandQuery', () => {
  test('trims surrounding whitespace and collapses whitespace-only input to empty', () => {
    expect(normalizeCommandQuery('')).toBe('')
    expect(normalizeCommandQuery('   \t\n ')).toBe('')
    expect(normalizeCommandQuery('  周杰伦  ')).toBe('周杰伦')
  })
})

describe('resolveCatalogSearchView', () => {
  test('returns idle view when user lacks LIBRARY_READ or query is blank', () => {
    expect(
      resolveCatalogSearchView(
        { status: 'success', query: 'jay', data: { query: 'jay', tracks: [], albums: [], artists: [] }, error: null },
        'jay',
        false,
      ),
    ).toEqual({ isSearching: false, error: null, data: null })

    expect(
      resolveCatalogSearchView(
        { status: 'error', query: 'jay', data: null, error: '请求失败' },
        '',
        true,
      ),
    ).toEqual({ isSearching: false, error: null, data: null })
  })

  test('treats mismatched query state as searching and suppresses stale data or errors', () => {
    const staleData: SearchResponse = {
      query: 'old',
      tracks: [makeTrack()],
      albums: [],
      artists: [],
    }
    expect(
      resolveCatalogSearchView(
        { status: 'success', query: 'old', data: staleData, error: null },
        'new',
        true,
      ),
    ).toEqual({ isSearching: true, error: null, data: null })

    expect(
      resolveCatalogSearchView(INITIAL_CATALOG_SEARCH_STATE, 'jay', true),
    ).toEqual({ isSearching: true, error: null, data: null })
  })

  test('surfaces data or error only when state matches active query', () => {
    const data: SearchResponse = {
      query: 'jay',
      tracks: [makeTrack()],
      albums: [makeAlbum()],
      artists: [makeArtist()],
    }
    expect(
      resolveCatalogSearchView(
        { status: 'success', query: 'jay', data, error: null },
        'jay',
        true,
      ),
    ).toEqual({ isSearching: false, error: null, data })

    expect(
      resolveCatalogSearchView(
        { status: 'error', query: 'jay', data: null, error: '无法连接后端' },
        'jay',
        true,
      ),
    ).toEqual({ isSearching: false, error: '无法连接后端', data: null })
  })
})

describe('catalog result grouping & formatting', () => {
  test('formats concise subtitles with fallbacks', () => {
    expect(formatTrackSubtitle(makeTrack({ displayArtist: '周杰伦', year: 2005 }))).toBe(
      '周杰伦 · 2005',
    )
    expect(formatTrackSubtitle(makeTrack({ displayArtist: '  ', year: null }))).toBe(
      '未知艺术家',
    )
    expect(formatAlbumSubtitle(makeAlbum({ displayArtist: '周杰伦', year: null }))).toBe(
      '周杰伦',
    )
    expect(formatArtistSubtitle(makeArtist({ albumCount: 3, trackCount: 28 }))).toBe(
      '3 张专辑 · 28 首曲目',
    )
  })

  test('builds sections in track -> album -> artist order, caps per section, and attaches queue context', () => {
    const tracks = [
      makeTrack({ id: 't1', title: '曲目 1', durationMs: 185_000 }),
      makeTrack({ id: 't2', title: '曲目 2', durationMs: 240_000 }),
      makeTrack({ id: 't3', title: '曲目 3', durationMs: 200_000 }),
    ]
    const result: SearchResponse = {
      query: 'test',
      tracks,
      albums: [makeAlbum({ id: 'al1' })],
      artists: [],
    }

    const groups = buildCatalogResultGroups(result, 2)
    expect(groups.map((g) => g.value)).toEqual(['曲目', '专辑'])
    expect(groups[0]?.items).toHaveLength(2)

    const secondTrack = groups[0]?.items[1]
    expect(secondTrack?.kind).toBe('track')
    if (secondTrack?.kind === 'track') {
      expect(secondTrack.id).toBe('track:t2')
      expect(secondTrack.durationLabel).toBe('4:00')
      expect(secondTrack.queueIndex).toBe(1)
      expect(secondTrack.queue.map((t) => t.id)).toEqual(['t1', 't2'])
    }
  })

  test('omits catalog groups when query is empty and places catalog before static groups when searching', () => {
    const staticGroups: CommandPaletteGroup[] = [
      { id: 'nav', value: '导航', items: [makeStaticCommand()] },
    ]
    const catalogResult: SearchResponse = {
      query: '周',
      tracks: [makeTrack()],
      albums: [makeAlbum()],
      artists: [makeArtist()],
    }

    expect(
      buildCommandPaletteGroups({
        normalizedQuery: '',
        staticGroups,
        catalogResult,
      }).map((g) => g.id),
    ).toEqual(['nav'])

    expect(
      buildCommandPaletteGroups({
        normalizedQuery: '周',
        staticGroups,
        catalogResult,
      }).map((g) => g.id),
    ).toEqual(['catalog-tracks', 'catalog-albums', 'catalog-artists', 'nav'])
  })
})

describe('matchesCommandPaletteItem & value extraction', () => {
  test('never filters out server-matched track, album, or artist items', () => {
    const groups = buildCatalogResultGroups({
      query: 'jay fts fuzzy',
      tracks: [makeTrack({ title: '夜曲', displayArtist: '周杰伦' })],
      albums: [makeAlbum({ title: '十一月的萧邦' })],
      artists: [makeArtist({ name: '周杰伦' })],
    })

    for (const group of groups) {
      for (const item of group.items) {
        expect(matchesCommandPaletteItem(item, 'jay fts fuzzy')).toBe(true)
        expect(matchesCommandPaletteItem(item, 'completely-unrelated-token')).toBe(
          true,
        )
      }
    }
  })

  test('filters static commands by label and keywords case-insensitively', () => {
    const cmd = makeStaticCommand({
      label: '专辑',
      keywords: 'albums cover 唱片',
    })

    expect(matchesCommandPaletteItem(cmd, '')).toBe(true)
    expect(matchesCommandPaletteItem(cmd, '专辑')).toBe(true)
    expect(matchesCommandPaletteItem(cmd, 'ALBUM')).toBe(true)
    expect(matchesCommandPaletteItem(cmd, '唱片')).toBe(true)
    expect(matchesCommandPaletteItem(cmd, '周杰伦')).toBe(false)
  })

  test('extracts display label for itemToStringValue', () => {
    expect(getCommandPaletteItemValue(makeStaticCommand({ label: '概览' }))).toBe(
      '概览',
    )
    const trackItem = buildCatalogResultGroups({
      query: '夜',
      tracks: [makeTrack({ title: '夜曲' })],
      albums: [],
      artists: [],
    })[0]?.items[0]
    expect(getCommandPaletteItemValue(trackItem)).toBe('夜曲')
  })
})
