import { cn } from '@/lib/utils'

/** 品牌图形。形状只取自 public/favicon.svg，颜色跟随主题色。 */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-5 shrink-0 bg-primary mask-[url(/favicon.svg)] mask-contain mask-center mask-no-repeat',
        className,
      )}
    />
  )
}
