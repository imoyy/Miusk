import { describe, expect, test } from 'bun:test'
import { resolveLyricsAppearance } from './synced-lyrics'

describe('resolveLyricsAppearance', () => {
  test('only writes internal anchor when appearance props are omitted', () => {
    const result = resolveLyricsAppearance({ anchor: 0.3 })
    expect(result.blurEnabled).toBe(true)
    expect(result.rootStyle).toEqual({
      '--miusk-lc-anchor': 0.3,
    })
  })

  test('converts numeric fontSize and pastBlur to px and preserves string values', () => {
    const numeric = resolveLyricsAppearance({
      anchor: 0.3,
      fontSize: 28,
      pastBlur: 2,
      fontWeight: 600,
      activeColor: '#ffffff',
    })
    expect(numeric.blurEnabled).toBe(true)
    expect(numeric.rootStyle).toEqual({
      '--miusk-lc-anchor': 0.3,
      '--miusk-lc-font-size': '28px',
      '--miusk-lc-past-blur': '2px',
      '--miusk-lc-font-weight': 600,
      '--miusk-lc-active-color': '#ffffff',
    })

    const stringValues = resolveLyricsAppearance({
      anchor: 0.4,
      fontSize: 'clamp(1.5rem, 6vw, 2.5rem)',
      pastBlur: '0.15rem',
      fontWeight: 'bold',
      activeColor: 'var(--foreground)',
    })
    expect(stringValues.blurEnabled).toBe(true)
    expect(stringValues.rootStyle).toEqual({
      '--miusk-lc-anchor': 0.4,
      '--miusk-lc-font-size': 'clamp(1.5rem, 6vw, 2.5rem)',
      '--miusk-lc-past-blur': '0.15rem',
      '--miusk-lc-font-weight': 'bold',
      '--miusk-lc-active-color': 'var(--foreground)',
    })
  })

  test('disables blur when blurPlayedLines is false or pastBlur is zero or negative', () => {
    expect(
      resolveLyricsAppearance({ anchor: 0.3, blurPlayedLines: false })
        .blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: 0 }).blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: '0' }).blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: '0px' }).blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: '0.0rem' }).blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: -1 }).blurEnabled,
    ).toBe(false)
    expect(
      resolveLyricsAppearance({ anchor: 0.3, pastBlur: -1 }).rootStyle,
    ).toEqual({
      '--miusk-lc-anchor': 0.3,
    })
  })

  test('keeps style CSS variables and lets explicit props override matching ones', () => {
    const result = resolveLyricsAppearance({
      anchor: 0.25,
      style: {
        '--miusk-lc-font-size': '20px',
        '--miusk-lc-translation-size': '0.72em',
        '--miusk-lc-romanization-weight': 500,
        '--miusk-lc-line-gap': '1.2em',
        borderRadius: 12,
      },
      fontSize: 32,
    })

    expect(result.rootStyle).toEqual({
      '--miusk-lc-anchor': 0.25,
      '--miusk-lc-font-size': '32px',
      '--miusk-lc-translation-size': '0.72em',
      '--miusk-lc-romanization-weight': 500,
      '--miusk-lc-line-gap': '1.2em',
      borderRadius: 12,
    })
  })

  test('ignores invalid numeric values and blank strings', () => {
    const result = resolveLyricsAppearance({
      anchor: 0.3,
      fontSize: Number.NaN,
      pastBlur: '   ',
      fontWeight: 0,
      activeColor: '  ',
    })

    expect(result.blurEnabled).toBe(true)
    expect(result.rootStyle).toEqual({
      '--miusk-lc-anchor': 0.3,
    })
  })
})
