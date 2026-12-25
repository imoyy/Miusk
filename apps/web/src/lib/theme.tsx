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
import { CAT_PATH, applyFavicon } from '@/lib/favicon'
import {
  DEFAULT_MONET_CONFIG,
  DEFAULT_MONET_VARS_DARK,
  DEFAULT_MONET_VARS_LIGHT,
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

export const THEME_INIT_SCRIPT = `(function(){try{var tk='${THEME_STORAGE_KEY}';var v=localStorage.getItem(tk);var m=v==='light'||v==='dark'||v==='system'?v:'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');}else{r.classList.remove('dark');}var ck='${MONET_VARS_CACHE_KEY}';var raw=localStorage.getItem(ck);if(raw==='disabled'){return;}var palette=null;var lightPalette=null;if(raw){var parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object'){palette=d?parsed.dark:parsed.light;lightPalette=parsed.light;}}if(!palette){palette=d?${JSON.stringify(DEFAULT_MONET_VARS_DARK)}:${JSON.stringify(DEFAULT_MONET_VARS_LIGHT)};}if(!lightPalette){lightPalette=${JSON.stringify(DEFAULT_MONET_VARS_LIGHT)};}for(var key in palette){if(Object.prototype.hasOwnProperty.call(palette,key)){r.style.setProperty(key,palette[key]);}}var link=document.querySelector('link[rel="icon"][type="image/svg+xml"]');if(link&&lightPalette['--primary']&&lightPalette['--primary-foreground']){var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="'+lightPalette['--primary-foreground']+'" d="M16 25h32v24H16z"/><path fill="'+lightPalette['--primary']+'" fill-rule="evenodd" d="${CAT_PATH}"/></svg>';link.setAttribute('href','data:image/svg+xml,'+encodeURIComponent(svg));}}catch(e){}})();`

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
  if (!config.enabled) {
    applyMonetCssVars(null)
    applyFavicon(null)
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
  applyMonetCssVars(resolved === 'dark' ? darkVars : lightVars)
  // 标签栏深浅由浏览器决定，深色模式的浅主题色在浅色标签栏上看不清，因此固定用浅色模式的配色。
  applyFavicon({
    body: lightVars['--primary'],
    eyes: lightVars['--primary-foreground'],
  })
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
