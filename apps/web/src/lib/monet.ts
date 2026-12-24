import {
  Blend,
  DynamicScheme,
  Hct,
  QuantizerCelebi,
  Score,
  Variant,
  argbFromHex,
  hexFromArgb,
} from '@material/material-color-utilities'

export type MonetVariant =
  | 'rainbow'
  | 'tonal_spot'
  | 'expressive'
  | 'vibrant'
  | 'neutral'
  | 'content'
  | 'fidelity'
  | 'monochrome'

export interface MonetConfig {
  enabled: boolean
  seedColor: string
  variant: MonetVariant
  contrastLevel: number
}

export interface MonetSeedPreset {
  name: string
  hex: string
}

export interface MonetVariantOption {
  value: MonetVariant
  label: string
  description: string
}

export const DEFAULT_MONET_CONFIG: MonetConfig = {
  enabled: true,
  seedColor: '#4f6df5',
  variant: 'rainbow',
  contrastLevel: 0,
}

export const MONET_SEED_PRESETS: readonly MonetSeedPreset[] = [
  { name: '靛蓝', hex: '#4f6df5' },
  { name: '青瓷', hex: '#0d8a96' },
  { name: '苔绿', hex: '#2e7d5b' },
  { name: '琥珀', hex: '#c97b2c' },
  { name: '珊瑚', hex: '#d95b43' },
  { name: '玫瑰', hex: '#c94c7a' },
  { name: '紫罗兰', hex: '#7c5cdb' },
  { name: '岩灰', hex: '#64748b' },
]

export const MONET_VARIANT_OPTIONS: readonly MonetVariantOption[] = [
  {
    value: 'rainbow',
    label: '彩虹（Rainbow）',
    description: '默认风格。以中性画布搭配鲜明的主题色强调（官方 0.4.0 自动按 2021 规范回退）。',
  },
  {
    value: 'tonal_spot',
    label: '柔和色斑（Tonal Spot）',
    description: 'SPEC 2025 经典平衡风格，中性表面带柔和同色相染色。',
  },
  {
    value: 'expressive',
    label: '表现力（Expressive）',
    description: 'SPEC 2025 富有活力的多色相协调搭配。',
  },
  {
    value: 'vibrant',
    label: '鲜明（Vibrant）',
    description: 'SPEC 2025 更高彩度的主色与辅助强调色。',
  },
  {
    value: 'neutral',
    label: '中性（Neutral）',
    description: 'SPEC 2025 极低彩度，适合安静克制的控制台体验。',
  },
  {
    value: 'content',
    label: '内容忠实（Content）',
    description: '紧密贴合种子色或封面主色（自动按 2021 规范回退）。',
  },
  {
    value: 'fidelity',
    label: '高保真（Fidelity）',
    description: '最大程度保留原始种子色的色相与明度（自动按 2021 规范回退）。',
  },
  {
    value: 'monochrome',
    label: '单色（Monochrome）',
    description: '纯灰阶动态对比方案（自动按 2021 规范回退）。',
  },
]

const VARIANT_ENUM_MAP: Record<MonetVariant, Variant> = {
  rainbow: Variant.RAINBOW,
  tonal_spot: Variant.TONAL_SPOT,
  expressive: Variant.EXPRESSIVE,
  vibrant: Variant.VIBRANT,
  neutral: Variant.NEUTRAL,
  content: Variant.CONTENT,
  fidelity: Variant.FIDELITY,
  monochrome: Variant.MONOCHROME,
}

const VALID_HEX_REGEX = /^#[0-9a-fA-F]{6}$/

export const MONET_CSS_VAR_KEYS = [
  '--background',
  '--foreground',
  '--card',
  '--card-foreground',
  '--popover',
  '--popover-foreground',
  '--primary',
  '--primary-foreground',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--accent-foreground',
  '--border',
  '--input',
  '--ring',
  '--sidebar',
  '--sidebar-foreground',
  '--sidebar-primary',
  '--sidebar-primary-foreground',
  '--sidebar-accent',
  '--sidebar-accent-foreground',
  '--sidebar-border',
  '--sidebar-ring',
  '--code',
  '--code-highlight',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
  '--success',
  '--success-foreground',
  '--warning',
  '--warning-foreground',
  '--info',
  '--info-foreground',
  '--destructive',
  '--destructive-foreground',
] as const

export function normalizeHexColor(value: string): string {
  const trimmed = value.trim()
  if (VALID_HEX_REGEX.test(trimmed)) {
    return trimmed.toLowerCase()
  }
  return DEFAULT_MONET_CONFIG.seedColor
}

export function isValidHexColor(value: string): boolean {
  return VALID_HEX_REGEX.test(value.trim())
}

export function isMonetVariant(value: unknown): value is MonetVariant {
  return typeof value === 'string' && value in VARIANT_ENUM_MAP
}

export function sanitizeContrastLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_MONET_CONFIG.contrastLevel
  }
  return Math.min(1, Math.max(0, value))
}

export function sanitizeMonetConfig(raw: unknown): MonetConfig {
  if (typeof raw !== 'object' || raw === null) {
    return { ...DEFAULT_MONET_CONFIG }
  }
  const obj = raw as Record<string, unknown>
  return {
    enabled:
      typeof obj.enabled === 'boolean'
        ? obj.enabled
        : DEFAULT_MONET_CONFIG.enabled,
    seedColor:
      typeof obj.seedColor === 'string'
        ? normalizeHexColor(obj.seedColor)
        : DEFAULT_MONET_CONFIG.seedColor,
    variant: isMonetVariant(obj.variant)
      ? obj.variant
      : DEFAULT_MONET_CONFIG.variant,
    contrastLevel: sanitizeContrastLevel(obj.contrastLevel),
  }
}

function harmonizeHex(baseHex: string, sourceArgb: number): string {
  return hexFromArgb(Blend.harmonize(argbFromHex(baseHex), sourceArgb))
}

export function generateMonetCssVars(
  config: MonetConfig,
  isDark: boolean,
): Record<string, string> {
  const sourceHex = normalizeHexColor(config.seedColor)
  const sourceArgb = argbFromHex(sourceHex)
  const contrastLevel = sanitizeContrastLevel(config.contrastLevel)

  const scheme = new DynamicScheme({
    sourceColorHct: Hct.fromInt(sourceArgb),
    variant: VARIANT_ENUM_MAP[config.variant],
    isDark,
    contrastLevel,
    specVersion: '2025',
    platform: 'phone',
  })

  const surface = hexFromArgb(scheme.surface)
  const onSurface = hexFromArgb(scheme.onSurface)
  const onSurfaceVariant = hexFromArgb(scheme.onSurfaceVariant)
  const surfaceLowest = hexFromArgb(scheme.surfaceContainerLowest)
  const surfaceLow = hexFromArgb(scheme.surfaceContainerLow)
  const surfaceContainer = hexFromArgb(scheme.surfaceContainer)
  const surfaceHigh = hexFromArgb(scheme.surfaceContainerHigh)
  const primary = hexFromArgb(scheme.primary)
  const onPrimary = hexFromArgb(scheme.onPrimary)
  const primaryContainer = hexFromArgb(scheme.primaryContainer)
  const secondary = hexFromArgb(scheme.secondary)
  const secondaryContainer = hexFromArgb(scheme.secondaryContainer)
  const onSecondaryContainer = hexFromArgb(scheme.onSecondaryContainer)
  const tertiary = hexFromArgb(scheme.tertiary)
  const tertiaryContainer = hexFromArgb(scheme.tertiaryContainer)
  const outline = hexFromArgb(scheme.outline)
  const outlineVariant = hexFromArgb(scheme.outlineVariant)
  const error = hexFromArgb(scheme.error)

  const card = isDark ? surfaceLow : surfaceLowest
  const popover = isDark ? surfaceContainer : surfaceLowest
  const sidebar = isDark ? surfaceLowest : surfaceLow
  const border = isDark
    ? `color-mix(in srgb, ${outlineVariant} 56%, transparent)`
    : `color-mix(in srgb, ${outlineVariant} 72%, transparent)`
  const input = isDark
    ? `color-mix(in srgb, ${outline} 42%, transparent)`
    : `color-mix(in srgb, ${outline} 35%, transparent)`
  const sidebarBorder = isDark
    ? `color-mix(in srgb, ${outlineVariant} 48%, transparent)`
    : `color-mix(in srgb, ${outlineVariant} 64%, transparent)`

  return {
    '--background': surface,
    '--foreground': onSurface,
    '--card': card,
    '--card-foreground': onSurface,
    '--popover': popover,
    '--popover-foreground': onSurface,
    '--primary': primary,
    '--primary-foreground': onPrimary,
    '--secondary': secondaryContainer,
    '--secondary-foreground': onSecondaryContainer,
    '--muted': surfaceHigh,
    '--muted-foreground': onSurfaceVariant,
    '--accent': secondaryContainer,
    '--accent-foreground': onSecondaryContainer,
    '--border': border,
    '--input': input,
    '--ring': primary,
    '--sidebar': sidebar,
    '--sidebar-foreground': onSurfaceVariant,
    '--sidebar-primary': primary,
    '--sidebar-primary-foreground': onPrimary,
    '--sidebar-accent': secondaryContainer,
    '--sidebar-accent-foreground': onSecondaryContainer,
    '--sidebar-border': sidebarBorder,
    '--sidebar-ring': primary,
    '--code': card,
    '--code-highlight': surfaceHigh,
    '--chart-1': primary,
    '--chart-2': tertiary,
    '--chart-3': secondary,
    '--chart-4': primaryContainer,
    '--chart-5': tertiaryContainer,
    '--success': harmonizeHex('#10b981', sourceArgb),
    '--success-foreground': harmonizeHex(
      isDark ? '#34d399' : '#047857',
      sourceArgb,
    ),
    '--warning': harmonizeHex('#f59e0b', sourceArgb),
    '--warning-foreground': harmonizeHex(
      isDark ? '#fbbf24' : '#b45309',
      sourceArgb,
    ),
    '--info': harmonizeHex('#3b82f6', sourceArgb),
    '--info-foreground': harmonizeHex(
      isDark ? '#60a5fa' : '#1d4ed8',
      sourceArgb,
    ),
    '--destructive': error,
    '--destructive-foreground': error,
  }
}

export function applyMonetCssVars(vars: Record<string, string> | null): void {
  if (typeof document === 'undefined') return
  const style = document.documentElement.style
  if (!vars) {
    for (const key of MONET_CSS_VAR_KEYS) {
      style.removeProperty(key)
    }
    return
  }
  for (const [key, value] of Object.entries(vars)) {
    style.setProperty(key, value)
  }
}

export const DEFAULT_MONET_VARS_LIGHT: Record<string, string> =
  generateMonetCssVars(DEFAULT_MONET_CONFIG, false)

export const DEFAULT_MONET_VARS_DARK: Record<string, string> =
  generateMonetCssVars(DEFAULT_MONET_CONFIG, true)

export async function extractSeedColorFromImageFile(
  file: File,
): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('无法读取图片文件'))
      img.src = objectUrl
    })

    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('浏览器不支持 Canvas 取色')
    }

    context.drawImage(img, 0, 0, size, size)
    const { data } = context.getImageData(0, 0, size, size)
    const pixels: number[] = []

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] ?? 0
      if (alpha < 255) continue
      const r = data[i] ?? 0
      const g = data[i + 1] ?? 0
      const b = data[i + 2] ?? 0
      const argb = ((0xff << 24) | (r << 16) | (g << 8) | b) >>> 0
      pixels.push(argb)
    }

    if (pixels.length === 0) {
      throw new Error('图片中没有可用的不透明像素')
    }

    const quantized = QuantizerCelebi.quantize(pixels, 128)
    const scored = Score.score(quantized)
    const topArgb = scored[0]
    if (topArgb === undefined) {
      throw new Error('未能从图片中提取到合适的主题色')
    }
    return hexFromArgb(topArgb).toLowerCase()
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
