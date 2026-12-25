import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { FAVICON_INIT_HELPER, applyFavicon } from '@/lib/favicon'
import {
  DEFAULT_MONET_CONFIG,
  applyMonetCssVars,
  generateMonetCssVars,
  sanitizeMonetConfig,
} from '@/lib/monet'
import type { MonetConfig } from '@/lib/monet'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'miusk_theme'
export const MONET_CONFIG_STORAGE_KEY = 'miusk_monet_config'
export const MONET_VARS_CACHE_KEY = 'miusk_monet_vars_cache'

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

const DEFAULT_LIGHT_BG = '#f5f5f5'
const DEFAULT_DARK_BG = '#161616'

const THEME_COLOR_INIT_HELPER = [
  'function setThemeColor(c){',
  'if(!document.head)return;',
  "var ms=document.querySelectorAll('meta[name=\"theme-color\"]');",
  'var t=ms[0];',
  "if(!t){t=document.createElement('meta');t.name='theme-color';document.head.appendChild(t);}",
  "t.removeAttribute('media');",
  "if(t.getAttribute('content')!==c)t.setAttribute('content',c);",
  'for(var i=1;i<ms.length;i++){ms[i].remove();}',
  '}',
].join('')

function applyThemeColor(color: string): void {
  if (typeof document === 'undefined' || !document.head) return
  const metas = document.querySelectorAll<HTMLMetaElement>(
    'meta[name="theme-color"]',
  )
  let primary = metas[0]
  if (!primary) {
    primary = document.createElement('meta')
    primary.name = 'theme-color'
    document.head.appendChild(primary)
  }
  primary.removeAttribute('media')
  if (primary.getAttribute('content') !== color) {
    primary.setAttribute('content', color)
  }
  for (let i = 1; i < metas.length; i += 1) {
    metas[i].remove()
  }
}

export const THEME_INIT_SCRIPT = [
  '(function(){try{',
  `var v=localStorage.getItem('${THEME_STORAGE_KEY}');`,
  "var m=v==='light'||v==='dark'||v==='system'?v:'system';",
  "var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);",
  "document.documentElement.classList.toggle('dark',d);",
  FAVICON_INIT_HELPER,
  THEME_COLOR_INIT_HELPER,
  `var fallbackBg=d?'${DEFAULT_DARK_BG}':'${DEFAULT_LIGHT_BG}';`,
  `var raw=localStorage.getItem('${MONET_VARS_CACHE_KEY}');`,
  "if(!raw||raw==='disabled'){setFavicon();setThemeColor(fallbackBg);return;}",
  'var parsed=JSON.parse(raw);',
  'var palette=d?parsed.dark:parsed.light;',
  'var lightPalette=parsed.light;',
  'if(!palette||!lightPalette){setFavicon();setThemeColor(fallbackBg);return;}',
  'for(var key in palette){if(Object.prototype.hasOwnProperty.call(palette,key)){document.documentElement.style.setProperty(key,palette[key]);}}',
  "setFavicon(lightPalette['--primary'],lightPalette['--primary-foreground']);",
  "setThemeColor(palette['--background']||fallbackBg);",
  '}catch(e){}})();',
].join('')

interface ThemeContextValue {
  theme: ThemeMode
  resolvedTheme: ResolvedTheme
  setTheme: (mode: ThemeMode) => void
  monet: MonetConfig
  setMonet: (patch: Partial<MonetConfig>) => void
  resetMonet: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored
    }
  } catch {
    // ignore storage access errors
  }
  return 'system'
}

function readStoredMonet(): MonetConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_MONET_CONFIG }
  try {
    const raw = window.localStorage.getItem(MONET_CONFIG_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_MONET_CONFIG }
    return sanitizeMonetConfig(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_MONET_CONFIG }
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeClass(resolved: ResolvedTheme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (resolved === 'dark') {
    root.classList.add('dark')
  } else {
    root.classList.remove('dark')
  }
}

function persistMonetVars(config: MonetConfig, resolved: ResolvedTheme): void {
  const fallbackBg = resolved === 'dark' ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG
  if (!config.enabled) {
    applyMonetCssVars(null)
    applyFavicon(null)
    applyThemeColor(fallbackBg)
    try {
      window.localStorage.setItem(MONET_CONFIG_STORAGE_KEY, JSON.stringify(config))
      window.localStorage.setItem(MONET_VARS_CACHE_KEY, 'disabled')
    } catch {
      // ignore storage access errors
    }
    return
  }

  const lightVars = generateMonetCssVars(config, false)
  const darkVars = generateMonetCssVars(config, true)
  const activeVars = resolved === 'dark' ? darkVars : lightVars
  applyMonetCssVars(activeVars)
  // 标签栏深浅由浏览器决定，深色模式的浅主题色在浅色标签栏上看不清，因此固定用浅色模式的配色。
  applyFavicon({
    body: lightVars['--primary'],
    eyes: lightVars['--primary-foreground'],
  })
  applyThemeColor(activeVars['--background'] || fallbackBg)
  try {
    window.localStorage.setItem(MONET_CONFIG_STORAGE_KEY, JSON.stringify(config))
    window.localStorage.setItem(
      MONET_VARS_CACHE_KEY,
      JSON.stringify({ light: lightVars, dark: darkVars }),
    )
  } catch {
    // ignore storage access errors
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('system')
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>('light')
  const [monet, setMonetState] = useState<MonetConfig>(DEFAULT_MONET_CONFIG)
  const [hydrated, setHydrated] = useState(false)

  useIsomorphicLayoutEffect(() => {
    const storedTheme = readStoredTheme()
    const storedMonet = readStoredMonet()
    const initialSystem = getSystemTheme()
    const initialResolved: ResolvedTheme =
      storedTheme === 'system' ? initialSystem : storedTheme

    setThemeState(storedTheme)
    setSystemTheme(initialSystem)
    setMonetState(storedMonet)
    applyThemeClass(initialResolved)
    persistMonetVars(storedMonet, initialResolved)
    setHydrated(true)

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event: MediaQueryListEvent) => {
      const nextSystem: ResolvedTheme = event.matches ? 'dark' : 'light'
      setSystemTheme(nextSystem)
    }
    media.addEventListener('change', handleChange)
    return () => media.removeEventListener('change', handleChange)
  }, [])

  const resolvedTheme: ResolvedTheme = theme === 'system' ? systemTheme : theme

  useEffect(() => {
    if (!hydrated) return
    applyThemeClass(resolvedTheme)
    persistMonetVars(monet, resolvedTheme)
  }, [hydrated, resolvedTheme, monet])

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode)
    } catch {
      // ignore storage access errors
    }
  }, [])

  const setMonet = useCallback((patch: Partial<MonetConfig>) => {
    setMonetState((prev) => sanitizeMonetConfig({ ...prev, ...patch }))
  }, [])

  const resetMonet = useCallback(() => {
    setMonetState({ ...DEFAULT_MONET_CONFIG })
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme, monet, setMonet, resetMonet }),
    [theme, resolvedTheme, setTheme, monet, setMonet, resetMonet],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider.')
  }
  return context
}
