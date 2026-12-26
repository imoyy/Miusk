import type { ApiErrorResponse } from './auth'
import { formatAuthError } from './auth'

export type LibrarySourceType =
  | 'LOCAL_FS'
  | 'PLUGIN_WEBDAV'
  | 'PLUGIN_RSS'
  | 'PLUGIN_REMOTE'

export type MediaType = 'MUSIC' | 'PODCAST' | 'AUDIOBOOK'

export type StorageType = 'LOCAL' | 'REMOTE_CACHED' | 'REMOTE_STREAM'

export type MetadataSource = 'FILE_TAG' | 'PLUGIN_SCRAPE' | 'MANUAL'

export type WritebackStatus =
  | 'LIBRARY_ONLY'
  | 'SYNCED'
  | 'PENDING_WRITE'
  | 'WRITE_FAILED'
  | 'READ_ONLY'

export type LyricsSourceType =
  | 'EMBEDDED'
  | 'SIDECAR_LRC'
  | 'PLUGIN'
  | 'MANUAL'

export type ScanType = 'INCREMENTAL' | 'FULL' | 'TARGET_PATH'

export type ScanStatus =
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'

export type ScanIssueSeverity = 'WARN' | 'ERROR'

export type ScanPhase =
  | 'DISCOVERING'
  | 'DIFFING'
  | 'PARSING'
  | 'FINALIZING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'

export type SearchEntityType = 'TRACK' | 'ALBUM' | 'ARTIST'

export interface ArtistSplitConfig {
  enabled: boolean
  separators: string[]
  whitelist: string[]
  splitBracketedFeatures: boolean
}

export interface CreateLibraryRequest {
  name: string
  sourceType?: LibrarySourceType
  rootUri: string
  isReadonly?: boolean
  isEnabled?: boolean
}

export interface UpdateLibraryRequest {
  name?: string | null
  rootUri?: string | null
  isReadonly?: boolean | null
  isEnabled?: boolean | null
}

export interface LibraryResponse {
  id: string
  name: string
  sourceType: LibrarySourceType
  pluginId?: string | null
  rootUri: string
  isReadonly: boolean
  isEnabled: boolean
  trackCount: number
  isScanning: boolean
  lastScannedAt?: number | null
  createdAt: number
  updatedAt: number
}

export interface LibraryListResponse {
  libraries: LibraryResponse[]
}

export interface TriggerScanRequest {
  scanType?: ScanType
  targetSubPath?: string | null
}

export interface ScanJobResponse {
  id: string
  libraryId?: string | null
  scanType: ScanType
  status: ScanStatus
  triggerByUserId?: string | null
  totalFiles: number
  scannedFiles: number
  addedCount: number
  updatedCount: number
  unchangedCount: number
  missingCount: number
  errorCount: number
  startedAt?: number | null
  finishedAt?: number | null
  errorMessage?: string | null
}

export interface ScanIssueResponse {
  id: string
  scanJobId: string
  libraryId: string
  relativePath: string
  severity: ScanIssueSeverity
  code: string
  message: string
  createdAt: number
}

export interface ScanJobDetailResponse {
  job: ScanJobResponse
  issues: ScanIssueResponse[]
}

export interface ScanProgressEvent {
  jobId: string
  libraryId: string
  phase: ScanPhase
  status: ScanStatus
  totalFiles: number
  scannedFiles: number
  addedCount: number
  updatedCount: number
  unchangedCount: number
  missingCount: number
  errorCount: number
  currentPath?: string | null
  message?: string | null
  timestampMs: number
}

export interface ScanJobListResponse {
  jobs: ScanJobResponse[]
  activeScans: ScanProgressEvent[]
}

export interface ScanIssueListResponse {
  issues: ScanIssueResponse[]
}

export interface ScanEventSnapshot {
  activeScans: ScanProgressEvent[]
}

export interface LibraryStatsResponse {
  libraryCount: number
  trackCount: number
  albumCount: number
  artistCount: number
  genreCount: number
  totalDurationMs: number
  totalFileSizeBytes: number
  activeScanCount: number
}

export interface TrackResponse {
  id: string
  libraryId: string
  relativePath: string
  directoryPath: string
  mediaType: MediaType
  storageType: StorageType
  fileSize: number
  fileMtimeMs: number
  missingSince?: number | null
  title: string
  sortTitle: string
  albumId?: string | null
  displayArtist: string
  displayAlbumArtist?: string | null
  trackNumber?: number | null
  trackTotal?: number | null
  discNumber: number
  discTotal?: number | null
  discSubtitle?: string | null
  year?: number | null
  releaseDate?: string | null
  originalYear?: number | null
  bpm?: number | null
  comment?: string | null
  grouping?: string | null
  musicbrainzRecordingId?: string | null
  musicbrainzTrackId?: string | null
  durationMs: number
  bitrateKbps: number
  sampleRate?: number | null
  bitDepth?: number | null
  channels?: number | null
  containerFormat: string
  codec: string
  mimeType: string
  isLossless: boolean
  rgTrackGain?: number | null
  rgTrackPeak?: number | null
  rgAlbumGain?: number | null
  rgAlbumPeak?: number | null
  artworkId?: string | null
  artworkUrl?: string | null
  streamUrl: string
  hasEmbeddedCover: boolean
  hasLyrics: boolean
  metadataSource: MetadataSource
  writebackStatus: WritebackStatus
  lastWrittenAt?: number | null
  createdAt: number
  updatedAt: number
}

export interface TrackArtistCreditResponse {
  artistId: string
  name: string
  role: string
  subRole?: string | null
  position: number
}

export interface LyricsResponse {
  id: string
  trackId: string
  lang: string
  format: string
  isSynced: boolean
  content: string
  sourceType: LyricsSourceType
  providerId?: string | null
  isPrimary: boolean
  updatedAt: number
}

export interface LyricsListResponse {
  lyrics: LyricsResponse[]
}

export interface GenreResponse {
  id: string
  name: string
  trackCount: number
  albumCount: number
}

export interface GenreListResponse {
  genres: GenreResponse[]
}

export interface AlbumResponse {
  id: string
  title: string
  sortTitle: string
  displayArtist: string
  primaryArtistId?: string | null
  year?: number | null
  releaseDate?: string | null
  originalYear?: number | null
  originalDate?: string | null
  isCompilation: boolean
  discTotal: number
  trackCount: number
  totalDurationMs: number
  artworkId?: string | null
  artworkUrl?: string | null
  musicbrainzReleaseId?: string | null
  musicbrainzReleaseGroupId?: string | null
  createdAt: number
  updatedAt: number
}

export interface ArtistResponse {
  id: string
  name: string
  sortName: string
  artworkId?: string | null
  artworkUrl?: string | null
  biography?: string | null
  musicbrainzId?: string | null
  albumCount: number
  trackCount: number
  createdAt: number
  updatedAt: number
}

export interface TrackDetailResponse {
  track: TrackResponse
  album?: AlbumResponse | null
  credits: TrackArtistCreditResponse[]
  genres: GenreResponse[]
  lyrics: LyricsResponse[]
}

export interface AlbumDetailResponse {
  album: AlbumResponse
  artists: TrackArtistCreditResponse[]
  genres: GenreResponse[]
  tracks: TrackResponse[]
}

export interface ArtistDetailResponse {
  artist: ArtistResponse
  albums: AlbumResponse[]
  tracks: TrackResponse[]
}

export interface TrackPageResponse {
  items: TrackResponse[]
  total: number
  limit: number
  offset: number
}

export interface AlbumPageResponse {
  items: AlbumResponse[]
  total: number
  limit: number
  offset: number
}

export interface ArtistPageResponse {
  items: ArtistResponse[]
  total: number
  limit: number
  offset: number
}

export interface SearchResponse {
  query: string
  artists: ArtistResponse[]
  albums: AlbumResponse[]
  tracks: TrackResponse[]
}

const LIBRARY_ERROR_MESSAGES: Record<string, string> = {
  LIBRARY_NOT_FOUND: '未找到目标曲库',
  LIBRARY_PATH_CONFLICT: '该本地目录路径已被其他曲库占用',
  SCAN_ALREADY_RUNNING: '该曲库正在扫描中，请稍后再试',
  SCAN_IN_PROGRESS: '曲库正在扫描中，暂时无法删除',
  SCAN_NOT_RUNNING: '当前没有正在进行的扫描任务',
  SCAN_JOB_NOT_FOUND: '未找到指定的扫描任务',
  METADATA_VERSION_CONFLICT: '元数据已更新，请重新加载后再保存',
  INVALID_METADATA: '元数据字段或操作无效',
  TRACK_NOT_FOUND: '未找到目标曲目',
  TRACK_FILE_MISSING: '音频文件不存在或已离线',
  ALBUM_NOT_FOUND: '未找到目标专辑',
  ARTIST_NOT_FOUND: '未找到目标艺术家',
  ARTWORK_NOT_FOUND: '未找到目标封面图片',
  PLAYLIST_NOT_FOUND: '未找到目标歌单',
  PLAYLIST_FORBIDDEN: '无权访问或修改该歌单',
}

export function formatLibraryError(error: ApiErrorResponse): string {
  return LIBRARY_ERROR_MESSAGES[error.code] ?? formatAuthError(error)
}

const SCAN_STATUS_LABELS: Record<ScanStatus, string> = {
  QUEUED: '排队中',
  RUNNING: '扫描中',
  COMPLETED: '已完成',
  FAILED: '失败',
  CANCELLED: '已取消',
}

export function formatScanStatus(status: ScanStatus): string {
  return SCAN_STATUS_LABELS[status] ?? status
}

const SCAN_PHASE_LABELS: Record<ScanPhase, string> = {
  DISCOVERING: '正在遍历文件',
  DIFFING: '正在增量比对',
  PARSING: '正在解析标签',
  FINALIZING: '正在更新索引',
  COMPLETED: '扫描完成',
  FAILED: '扫描失败',
  CANCELLED: '扫描已取消',
}

export function formatScanPhase(phase: ScanPhase): string {
  return SCAN_PHASE_LABELS[phase] ?? phase
}

const SCAN_TYPE_LABELS: Record<ScanType, string> = {
  INCREMENTAL: '增量扫描',
  FULL: '全量扫描',
  TARGET_PATH: '指定路径',
}

export function formatScanType(scanType: ScanType): string {
  return SCAN_TYPE_LABELS[scanType] ?? scanType
}

const LIBRARY_SOURCE_TYPE_LABELS: Record<LibrarySourceType, string> = {
  LOCAL_FS: '本地目录',
  PLUGIN_WEBDAV: 'WebDAV',
  PLUGIN_RSS: 'RSS 订阅',
  PLUGIN_REMOTE: '远程源',
}

export function formatLibrarySourceType(sourceType: LibrarySourceType): string {
  return LIBRARY_SOURCE_TYPE_LABELS[sourceType] ?? sourceType
}

export type MetadataField =
  | 'artists' | 'albumTitle' | 'albumArtists' | 'artworkId'
  | 'title' | 'sortTitle' | 'genres' | 'trackNumber' | 'trackTotal'
  | 'discNumber' | 'discTotal' | 'discSubtitle' | 'year' | 'originalYear'
  | 'releaseDate' | 'bpm' | 'grouping' | 'comment' | `custom.${string}`

export type ScrapingMode = 'DISABLED' | 'FILL_MISSING' | 'PREFER_FILE' | 'PREFER_ONLINE'

export interface ScrapingPolicy {
  mode: ScrapingMode
  fields?: Partial<Record<MetadataField, ScrapingMode>>
}

export type MetadataValues = Partial<Record<MetadataField, string | number | string[] | null>>

export interface TrackMetadata {
  revision: number
  values: MetadataValues
  fileValues: MetadataValues
  lockedFields: MetadataField[]
  sources: Partial<Record<MetadataField, MetadataSource>>
}

export interface MetadataPatch {
  targetAlbumId?: string
  revision: number
  changes?: MetadataValues
  clear?: MetadataField[]
  lock?: MetadataField[]
  unlock?: MetadataField[]
  restore?: MetadataField[]
}
