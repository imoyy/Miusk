/** 猫脸轮廓与两只眼睛，三段相连须与 public/favicon.svg 的 path 一致。 */
export const CAT_BODY =
  'M6 13Q6 2 15 7L27 14.5Q32 17 37 14.5L49 7Q58 2 58 13V36C58 51 47 60 32 60S6 51 6 36Z'
export const CAT_EYES = [
  'M22.5 27A4.5 4.5 0 0 0 18 31.5V42.5A4.5 4.5 0 0 0 27 42.5V31.5A4.5 4.5 0 0 0 22.5 27Z',
  'M41.5 27A4.5 4.5 0 0 0 37 31.5V42.5A4.5 4.5 0 0 0 46 42.5V31.5A4.5 4.5 0 0 0 41.5 27Z',
] as const

/** 眼睛为镂空。 */
export const CAT_PATH = CAT_BODY + CAT_EYES.join('')

const STATIC_FAVICON = '/favicon.svg'

/** 让标签页图标跟随主题色；不传颜色时恢复为静态图标。 */
export function applyFavicon(colors: { body: string; eyes: string } | null): void {
  if (typeof document === 'undefined') return
  const link = document.querySelector<HTMLLinkElement>(
    'link[rel="icon"][type="image/svg+xml"]',
  )
  if (!link) return

  let href = STATIC_FAVICON
  if (colors) {
    // 先在眼睛位置垫一块底色，再盖上镂空的猫脸。
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${colors.eyes}" d="M16 25h32v24H16z"/><path fill="${colors.body}" fill-rule="evenodd" d="${CAT_PATH}"/></svg>`
    href = `data:image/svg+xml,${encodeURIComponent(svg)}`
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href)
}
