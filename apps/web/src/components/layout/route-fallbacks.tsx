import { Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import CloudOffIcon from '~icons/material-symbols/cloud-off-outline-rounded'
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

const ERROR_TITLE = '页面加载失败'
const ERROR_DESCRIPTION = '服务可能暂时不可用，请稍后重试。'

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

/** 单个页面加载失败时使用，保留侧边栏与顶栏。 */
export function PageError() {
  return (
    <div className="flex flex-1 rounded-[20px] bg-card">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CloudOffIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{ERROR_TITLE}</EmptyTitle>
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
  return (
    <div className="flex flex-1 items-center justify-center py-24 text-muted-foreground">
      <Spinner className="size-6" />
    </div>
  )
}
