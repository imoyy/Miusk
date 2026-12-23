import { MoonIcon, MusicIcon, SunIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

interface AuthStageProps {
  children: ReactNode
  maxWidth?: 'sm' | 'md'
}

export function AuthStage({ children, maxWidth = 'sm' }: AuthStageProps) {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-sidebar/50 px-4 py-12 dark:bg-background">
      <div className="absolute end-4 top-4">
        <Button
          aria-label={
            resolvedTheme === 'dark' ? '切换为浅色外观' : '切换为深色外观'
          }
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          {resolvedTheme === 'dark' ? (
            <SunIcon aria-hidden="true" />
          ) : (
            <MoonIcon aria-hidden="true" />
          )}
        </Button>
      </div>

      <div
        className={cn(
          'flex w-full flex-col items-center gap-6',
          maxWidth === 'sm' ? 'max-w-sm' : 'max-w-md',
        )}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs/5">
            <MusicIcon aria-hidden="true" className="size-4" />
          </div>
          <span className="font-heading font-semibold text-base tracking-tight">
            Miusk
          </span>
        </div>

        <div className="w-full">{children}</div>
      </div>
    </main>
  )
}
