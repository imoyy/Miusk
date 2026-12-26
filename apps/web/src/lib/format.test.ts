import { describe, expect, test } from 'bun:test'
import {
  buildLyricsVariantLabels,
  formatAudioBadgeLabel,
  formatAudioCodec,
  formatAudioContainerAndCodec,
  formatAudioSpecSummary,
  formatChannels,
  formatContainerFormat,
  formatCreditRole,
  formatLyricsFormat,
  formatLyricsLang,
  formatLyricsMeta,
  formatLyricsSource,
  formatSampleRate,
  getDsdRateLabel,
} from './format'

describe('audio container & codec formatters', () => {
  test('formats container and codec labels cleanly without enum underscores', () => {
    expect(formatContainerFormat('OGG_OPUS')).toBe('Ogg')
    expect(formatContainerFormat('OGG_VORBIS')).toBe('Ogg')
    expect(formatContainerFormat('OGG_FLAC')).toBe('Ogg')
    expect(formatContainerFormat('MP4')).toBe('MP4')
    expect(formatContainerFormat('UNKNOWN')).toBe('未知')
    expect(formatContainerFormat(null)).toBe('—')
    expect(formatContainerFormat('CUSTOM_FMT')).toBe('CUSTOM FMT')

    expect(formatAudioCodec('OPUS')).toBe('Opus')
    expect(formatAudioCodec('VORBIS')).toBe('Vorbis')
    expect(formatAudioCodec('ALAC')).toBe('ALAC')
    expect(formatAudioCodec('AAC')).toBe('AAC')
    expect(formatAudioCodec('UNKNOWN')).toBe('未知')
    expect(formatAudioCodec(undefined)).toBe('—')
  })

  test('builds compact badge labels that reveal real codec for MP4 and Ogg', () => {
    expect(formatAudioBadgeLabel({ containerFormat: 'MP4', codec: 'ALAC' })).toBe('ALAC')
    expect(formatAudioBadgeLabel({ containerFormat: 'MP4', codec: 'AAC' })).toBe('AAC')
    expect(formatAudioBadgeLabel({ containerFormat: 'OGG_OPUS', codec: 'OPUS' })).toBe('Opus')
    expect(formatAudioBadgeLabel({ containerFormat: 'OGG_VORBIS', codec: 'VORBIS' })).toBe('Vorbis')
    expect(formatAudioBadgeLabel({ containerFormat: 'OGG_FLAC', codec: 'FLAC' })).toBe('Ogg FLAC')
    expect(formatAudioBadgeLabel({ containerFormat: 'ADTS', codec: 'AAC' })).toBe('AAC')
    expect(formatAudioBadgeLabel({ containerFormat: 'WAV', codec: 'PCM' })).toBe('WAV')
    expect(formatAudioBadgeLabel({ containerFormat: 'DSF', codec: 'DSD' })).toBe('DSF')
    expect(formatAudioBadgeLabel({ containerFormat: 'FLAC', codec: 'UNKNOWN' })).toBe('FLAC')
  })

  test('avoids duplicating identical container and codec names in detail view', () => {
    expect(formatAudioContainerAndCodec('FLAC', 'FLAC')).toBe('FLAC')
    expect(formatAudioContainerAndCodec('MP3', 'MP3')).toBe('MP3')
    expect(formatAudioContainerAndCodec('MP4', 'ALAC')).toBe('MP4 / ALAC')
    expect(formatAudioContainerAndCodec('MP4', 'AAC')).toBe('MP4 / AAC')
    expect(formatAudioContainerAndCodec('OGG_OPUS', 'OPUS')).toBe('Ogg / Opus')
    expect(formatAudioContainerAndCodec('OGG_VORBIS', 'VORBIS')).toBe('Ogg / Vorbis')
    expect(formatAudioContainerAndCodec('OGG_FLAC', 'FLAC')).toBe('Ogg / FLAC')
    expect(formatAudioContainerAndCodec('WAV', 'PCM')).toBe('WAV / PCM')
    expect(formatAudioContainerAndCodec('DSF', 'DSD')).toBe('DSF / DSD')
    expect(formatAudioContainerAndCodec('ADTS', 'AAC')).toBe('ADTS / AAC')
    expect(formatAudioContainerAndCodec('UNKNOWN', 'AAC')).toBe('AAC')
    expect(formatAudioContainerAndCodec('FLAC', 'UNKNOWN')).toBe('FLAC')
    expect(formatAudioContainerAndCodec('UNKNOWN', 'UNKNOWN')).toBe('未知')
  })
})

describe('sample rate, DSD, and channels formatters', () => {
  test('formats DSD rates in MHz and detects DSD tier labels', () => {
    expect(getDsdRateLabel(2_822_400)).toBe('DSD64')
    expect(getDsdRateLabel(3_072_000)).toBe('DSD64')
    expect(getDsdRateLabel(5_644_800)).toBe('DSD128')
    expect(getDsdRateLabel(11_289_600)).toBe('DSD256')
    expect(getDsdRateLabel(22_579_200)).toBe('DSD512')
    expect(getDsdRateLabel(45_158_400)).toBe('DSD1024')
    expect(getDsdRateLabel(96_000)).toBeNull()

    expect(formatSampleRate(2_822_400)).toBe('2.82 MHz')
    expect(formatSampleRate(5_644_800)).toBe('5.64 MHz')
    expect(formatSampleRate(44_100)).toBe('44.1 kHz')
    expect(formatSampleRate(96_000)).toBe('96 kHz')
    expect(formatSampleRate(0)).toBe('—')
  })

  test('formats audio spec summary for DSD, PCM lossless, and lossy tracks', () => {
    expect(
      formatAudioSpecSummary({
        codec: 'DSD',
        isLossless: true,
        bitDepth: 1,
        sampleRate: 2_822_400,
        bitrateKbps: 5644,
      }),
    ).toBe('DSD64 · 2.82 MHz')
    expect(
      formatAudioSpecSummary({
        isLossless: true,
        bitDepth: 1,
        sampleRate: 5_644_800,
        bitrateKbps: 11289,
      }),
    ).toBe('DSD128 · 5.64 MHz')
    expect(
      formatAudioSpecSummary({
        codec: 'DSD',
        isLossless: true,
        bitDepth: 1,
        sampleRate: 4_000_000,
        bitrateKbps: 8000,
      }),
    ).toBe('1-bit · 4 MHz')
    expect(
      formatAudioSpecSummary({
        codec: 'FLAC',
        isLossless: true,
        bitDepth: 24,
        sampleRate: 96_000,
        bitrateKbps: 2800,
      }),
    ).toBe('24-bit · 96 kHz')
    expect(
      formatAudioSpecSummary({
        codec: 'MP3',
        isLossless: false,
        bitDepth: null,
        sampleRate: 44_100,
        bitrateKbps: 320,
      }),
    ).toBe('320 kbps')
  })

  test('formats channels consistently with ch suffix', () => {
    expect(formatChannels(1)).toBe('单声道 (1ch)')
    expect(formatChannels(2)).toBe('立体声 (2ch)')
    expect(formatChannels(6)).toBe('5.1 (6ch)')
    expect(formatChannels(8)).toBe('7.1 (8ch)')
    expect(formatChannels(4)).toBe('4ch')
    expect(formatChannels(null)).toBe('—')
  })
})

describe('credit role formatter', () => {
  test('maps MIXER, REMIXER, and PERFORMER accurately', () => {
    expect(formatCreditRole('MIXER')).toBe('混音')
    expect(formatCreditRole('REMIXER')).toBe('Remix')
    expect(formatCreditRole('PERFORMER')).toBe('演绎')
    expect(formatCreditRole('composer')).toBe('作曲')
    expect(formatCreditRole('CUSTOM_ROLE')).toBe('CUSTOM_ROLE')
  })
})

describe('lyrics metadata formatters', () => {
  test('filters und language tags and formats source types accurately', () => {
    expect(formatLyricsSource('EMBEDDED')).toBe('内嵌')
    expect(formatLyricsSource('SIDECAR_LRC')).toBe('外挂文件')
    expect(formatLyricsSource('PLUGIN')).toBe('插件')
    expect(formatLyricsSource('MANUAL')).toBe('手动')

    expect(formatLyricsLang('und')).toBeNull()
    expect(formatLyricsLang('UND')).toBeNull()
    expect(formatLyricsLang('  ')).toBeNull()
    expect(formatLyricsLang('zh')).toBe('zh')
  })

  test('distinguishes eLRC, LRC, SYLT, and Plain formats', () => {
    expect(formatLyricsFormat({ format: 'LRC', isSynced: true, isWordSynced: true })).toBe('eLRC')
    expect(formatLyricsFormat({ format: 'LRC', isSynced: true, isWordSynced: false })).toBe('LRC')
    expect(formatLyricsFormat({ format: 'SYLT', isSynced: true, isWordSynced: false })).toBe('SYLT')
    expect(formatLyricsFormat({ format: 'SYLT', isSynced: true, isWordSynced: true })).toBe('SYLT (逐字)')
    expect(formatLyricsFormat({ format: 'PLAIN', isSynced: false })).toBe('Plain')
    expect(formatLyricsFormat({ format: 'CUSTOM', isSynced: true })).toBe('LRC')
  })

  test('formats lyrics meta with optional offset and hides und', () => {
    expect(
      formatLyricsMeta(
        { format: 'LRC', isSynced: true, sourceType: 'EMBEDDED', lang: 'und' },
        { isWordSynced: true, offsetMs: 200 },
      ),
    ).toBe('eLRC · 内嵌 · offset +200ms')
    expect(
      formatLyricsMeta(
        { format: 'LRC', isSynced: true, sourceType: 'SIDECAR_LRC', lang: 'jpn' },
        { isWordSynced: false, offsetMs: -150 },
      ),
    ).toBe('LRC · 外挂文件 · jpn · offset -150ms')
    expect(
      formatLyricsMeta(
        { format: 'PLAIN', isSynced: false, sourceType: 'SIDECAR_LRC', lang: 'und' },
        { offsetMs: 0 },
      ),
    ).toBe('Plain · 外挂文件')
  })

  test('disambiguates duplicate lyrics variant labels with numeric suffixes', () => {
    expect(
      buildLyricsVariantLabels([
        {
          lyrics: { format: 'SYLT', isSynced: true, sourceType: 'EMBEDDED', lang: 'und' },
          isWordSynced: false,
        },
        {
          lyrics: { format: 'PLAIN', isSynced: false, sourceType: 'EMBEDDED', lang: 'und' },
          isWordSynced: false,
        },
      ]),
    ).toEqual(['SYLT · 内嵌', 'Plain · 内嵌'])

    expect(
      buildLyricsVariantLabels([
        {
          lyrics: { format: 'LRC', isSynced: true, sourceType: 'EMBEDDED', lang: 'zh' },
          isWordSynced: false,
        },
        {
          lyrics: { format: 'LRC', isSynced: true, sourceType: 'EMBEDDED', lang: 'zh' },
          isWordSynced: false,
        },
        {
          lyrics: { format: 'PLAIN', isSynced: false, sourceType: 'SIDECAR_LRC', lang: 'und' },
          isWordSynced: false,
        },
      ]),
    ).toEqual(['LRC · 内嵌 · zh #1', 'LRC · 内嵌 · zh #2', 'Plain · 外挂文件'])
  })
})
