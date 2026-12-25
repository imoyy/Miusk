import type { ReactNode } from 'react'

interface PageSectionProps {
  title: string
  description?: ReactNode
  children: ReactNode
}

/** 双栏分区：左侧标题与说明，右侧内容铺满；窄屏折叠为单栏。 */
export function PageSection({ title, description, children }: PageSectionProps) {
  return (
    <section className="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
      <div className="flex flex-col gap-1 lg:pt-4">
        <h2 className="font-medium text-base text-primary">{title}</h2>
        {description && (
          <p className="text-muted-foreground text-sm">{description}</p>
        )}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
