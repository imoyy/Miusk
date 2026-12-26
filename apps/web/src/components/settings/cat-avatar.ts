export interface CatAvatar {
  head: number
  eyes: number
  detail: number
  color: number
  right: boolean
}

export const palettes = [
  ['#ddf19d', '#294529', '#fffddd', '#fbb85d', '青柠'],
  ['#ffc7af', '#742f39', '#fff5df', '#ed7970', '蜜桃'],
  ['#c0d7ff', '#243976', '#fffbea', '#80b7ff', '晴蓝'],
  ['#d9c9ff', '#493478', '#fcf3fc', '#b299fc', '紫藤'],
  ['#fae296', '#5b3425', '#fff9ee', '#fa8654', '蜂蜜'],
  ['#96e3d4', '#194b50', '#f6ffe6', '#51baa8', '薄荷'],
] as const

const heads = [
  'M13 55 Q11 39 15 22 Q16 16 21 19 L36 29 Q50 25 64 29 L79 19 Q84 16 85 22 Q89 39 87 55 C88 91 12 91 13 55Z',
  'M14 57 Q12 42 25 33 L25 18 Q25 14 29 17 L43 26 Q50 25 57 26 L71 17 Q75 14 75 18 L75 33 Q88 42 86 57 C84 92 16 92 14 57Z',
  'M12 57 Q11 42 20 24 Q23 18 29 23 L39 29 Q50 27 61 29 L71 23 Q77 18 80 24 Q89 42 88 57 Q87 79 69 79 H31 Q13 79 12 57Z',
]

const eyes = [
  '<path d="M37 45v10M63 45v10"/>',
  '<path d="M31 51q6-10 12 0M57 51q6-10 12 0"/>',
  '<path d="M37 45v10M57 50h12"/>',
  '<path d="M31 49q6 9 12 0M57 49q6 9 12 0"/>',
  '<circle cx="37" cy="50" r="4"/><circle cx="63" cy="50" r="4"/>',
  '<path d="M32 44l9 6-9 6M68 44l-9 6 9 6"/>',
]

const details = [
  '',
  '<path d="M46 29l1 6m7-6-1 6"/>',
  '<path d="M23 54l6-1m48 1-6-1"/>',
  '<path d="M12 46q0-33 38-33t38 33" stroke-width="5"/><path d="M13 47v12m74-12v12" stroke-width="12"/>',
]

export function catImage(cat: CatAvatar) {
  const [background, fur, face, accent] = palettes[cat.color]
  const mirror = cat.right ? 'translate(100 0) scale(-1 1)' : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">
    <rect width="100" height="100" fill="${background}"/>
    <g transform="${mirror} translate(32 73) rotate(31) scale(1.19) translate(-50 -50)" stroke-linecap="round" fill="none">
      <path d="${heads[cat.head]}" fill="${fur}"/>
      <g transform="translate(0 -5)" stroke="${face}">
        <g stroke-width="5">${eyes[cat.eyes]}</g>
        <path d="M44 62q6 7 12 0" stroke-width="3.4"/>
      </g>
      <g stroke="${accent}" stroke-width="4">${details[cat.detail]}</g>
    </g>
  </svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

function pick(count: number) {
  return Math.floor(Math.random() * count)
}

export function randomCat(current?: CatAvatar, lockColor = false): CatAvatar {
  return {
    head: pick(heads.length),
    eyes: current
      ? (current.eyes + 1 + pick(eyes.length - 1)) % eyes.length
      : pick(eyes.length),
    detail: pick(details.length),
    color: current && lockColor ? current.color : pick(palettes.length),
    right: Math.random() < 0.5,
  }
}

export function nextStyle(cat: CatAvatar): CatAvatar {
  return {
    ...cat,
    head: (cat.head + 1) % heads.length,
    detail: (cat.detail + 1) % details.length,
  }
}

export function catChoices(cat: CatAvatar): CatAvatar[] {
  return eyes.map((_, index) => ({ ...cat, eyes: index }))
}
