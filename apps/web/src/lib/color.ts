export interface Hsv {
  h: number // 0–360
  s: number // 0–100
  v: number // 0–100
}

export type ColorTriplet = [number, number, number]

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

/** 接受 3、6、8 位十六进制（可省略 #），返回小写的 #rrggbb 或 #rrggbbaa。 */
export function parseHex(input: string): string | null {
  const raw = input.trim().replace(/^#/, '').toLowerCase()
  if (!/^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(raw)) return null
  return `#${raw.length === 3 ? raw.replace(/./g, '$&$&') : raw}`
}

export function hexToRgb(hex: string): ColorTriplet {
  const value = Number.parseInt(hex.slice(1, 7), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function rgbToHex(rgb: ColorTriplet): string {
  return `#${rgb
    .map((channel) =>
      Math.round(clamp(channel, 255)).toString(16).padStart(2, '0'),
    )
    .join('')}`
}

export function rgbToHsv([r, g, b]: ColorTriplet): Hsv {
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  let h = 0
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) % 6
    else if (max === g) h = (b - r) / delta + 2
    else h = (r - g) / delta + 4
  }
  return {
    h: (h * 60 + 360) % 360,
    s: max === 0 ? 0 : (delta / max) * 100,
    v: (max / 255) * 100,
  }
}

export function hsvToRgb({ h, s, v }: Hsv): ColorTriplet {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    const value = v / 100
    return 255 * (value - (value * s * Math.max(0, Math.min(k, 4 - k, 1))) / 100)
  }
  return [channel(5), channel(3), channel(1)]
}

export function hsvToHsl({ h, s, v }: Hsv): ColorTriplet {
  const value = v / 100
  const l = value * (1 - s / 200)
  const range = Math.min(l, 1 - l)
  return [h, range === 0 ? 0 : ((value - l) / range) * 100, l * 100]
}

export function hslToHsv([h, s, l]: ColorTriplet): Hsv {
  const light = clamp(l, 100) / 100
  const v = light + (clamp(s, 100) / 100) * Math.min(light, 1 - light)
  return {
    h: clamp(h, 360),
    s: v === 0 ? 0 : 200 * (1 - light / v),
    v: v * 100,
  }
}

export function hexToHsv(hex: string): Hsv {
  return rgbToHsv(hexToRgb(hex))
}

export function hsvToHex(hsv: Hsv): string {
  return rgbToHex(hsvToRgb(hsv))
}
