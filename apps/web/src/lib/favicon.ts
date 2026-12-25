/** 猫脸轮廓与两只眼睛，三段相连须与 public/favicon.svg 的 path 一致。 */
export const CAT_BODY =
  'M6 13Q6 2 15 7L27 14.5Q32 17 37 14.5L49 7Q58 2 58 13V36C58 51 47 60 32 60S6 51 6 36Z'
export const CAT_EYES = [
  'M22.5 27A4.5 4.5 0 0 0 18 31.5V42.5A4.5 4.5 0 0 0 27 42.5V31.5A4.5 4.5 0 0 0 22.5 27Z',
  'M41.5 27A4.5 4.5 0 0 0 37 31.5V42.5A4.5 4.5 0 0 0 46 42.5V31.5A4.5 4.5 0 0 0 41.5 27Z',
] as const

const CAT_PATH = CAT_BODY + CAT_EYES.join('')
const FAVICON_ATTR = 'data-miusk-favicon'
const STATIC_FAVICON = '/favicon.svg'

function buildSvgDataUrl(body: string, eyes: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="${eyes}" d="M16 25h32v24H16z"/><path fill="${body}" fill-rule="evenodd" d="${CAT_PATH}"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** 供首屏内联脚本定义 setFavicon(body, eyes)，与 applyFavicon 共用同一套规则。 */
export const FAVICON_INIT_HELPER = [
  'function setFavicon(body,eyes){',
  'if(!document.head)return;',
  `var href=body&&eyes?'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="'+eyes+'" d="M16 25h32v24H16z"/><path fill="'+body+'" fill-rule="evenodd" d="${CAT_PATH}"/></svg>'):'${STATIC_FAVICON}';`,
  `var l=document.querySelector('link[rel="icon"][type="image/svg+xml"][${FAVICON_ATTR}]');`,
  `if(!l){l=document.createElement('link');l.rel='icon';l.type='image/svg+xml';l.setAttribute('${FAVICON_ATTR}','');document.head.appendChild(l);}`,
  `if(l.getAttribute('href')!==href)l.setAttribute('href',href);`,
  '}',
].join('')

/**
 * 独立于 React <HeadContent /> 维护标签页 SVG 图标，避免路由切换时被重置。
 * 不传颜色时使用静态中性图标 /favicon.svg。
 */
export function applyFavicon(colors: { body: string; eyes: string } | null): void {
  if (typeof document === 'undefined' || !document.head) return
  const href = colors ? buildSvgDataUrl(colors.body, colors.eyes) : STATIC_FAVICON

  let link = document.querySelector<HTMLLinkElement>(
    `link[rel="icon"][type="image/svg+xml"][${FAVICON_ATTR}]`,
  )
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    link.type = 'image/svg+xml'
    link.setAttribute(FAVICON_ATTR, '')
    document.head.appendChild(link)
  }
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href)
  }
}
