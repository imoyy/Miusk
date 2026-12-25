import { Link, useMatch, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { AuthStage } from '@/components/layout/auth-stage'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { CAT_BODY } from '@/lib/favicon'
import { cn } from '@/lib/utils'

const ERROR_TITLE = '页面加载失败'
const ERROR_DESCRIPTION = '服务可能暂时不可用，请稍后重试。'

/** 是否位于带侧边栏的应用壳内；登录、注册等页面没有应用壳。 */
function useInAppShell(): boolean {
  return (
    useMatch({
      from: '/_authenticated',
      shouldThrow: false,
      select: () => true,
    }) ?? false
  )
}

/** 闭眼的品牌猫脸，表示页面暂时没有响应。 */
function SleepingCat() {
  return (
    <svg aria-hidden="true" className="size-24" viewBox="0 0 64 64">
      <path className="fill-primary" d={CAT_BODY} />
      <path
        className="fill-none stroke-primary-foreground"
        d="M16.5 36Q22 42 27.5 36M36.5 36Q42 42 47.5 36"
        strokeLinecap="round"
        strokeWidth="3.5"
      />
    </svg>
  )
}

function RetryButton() {
  const router = useRouter()
  const [retrying, setRetrying] = useState(false)

  const handleRetry = async () => {
    setRetrying(true)
    try {
      await router.invalidate()
    } finally {
      setRetrying(false)
    }
  }

  return (
    <Button loading={retrying} onClick={handleRetry} type="button">
      重试
    </Button>
  )
}

export function NotFoundPage() {
  return (
    <AuthStage
      description="链接可能已失效，或地址输入有误。"
      maxWidth="sm"
      title="页面不存在"
    >
      <div>
        <Button render={<Link to="/" />}>返回首页</Button>
      </div>
    </AuthStage>
  )
}

/** 应用壳本身无法加载时使用，占满全屏。 */
export function FullPageError() {
  return (
    <AuthStage
      description={ERROR_DESCRIPTION}
      maxWidth="sm"
      title={ERROR_TITLE}
    >
      <div>
        <RetryButton />
      </div>
    </AuthStage>
  )
}

/** 路由默认的错误页：应用壳内保留侧边栏与顶栏，壳外占满全屏。 */
export function PageError() {
  const inAppShell = useInAppShell()
  if (!inAppShell) return <FullPageError />

  return (
    <div className="flex flex-1 rounded-[20px] bg-card">
      <Empty>
        <EmptyHeader>
          <EmptyMedia>
            <SleepingCat />
          </EmptyMedia>
          <EmptyTitle className="text-xl">{ERROR_TITLE}</EmptyTitle>
          <EmptyDescription>{ERROR_DESCRIPTION}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <RetryButton />
        </EmptyContent>
      </Empty>
    </div>
  )
}

export function PagePending() {
  const inAppShell = useInAppShell()

  return (
    <div
      className={cn(
        'flex flex-1 items-center justify-center py-24 text-muted-foreground',
        !inAppShell && 'min-h-dvh',
      )}
    >
      <Spinner className="size-6" />
    </div>
  )
}
