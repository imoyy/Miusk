import { Link, createFileRoute } from '@tanstack/react-router'
import { AuthStage } from '@/components/layout/auth-stage'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/forbidden')({
  head: () => ({ meta: [{ title: '无权访问 · Miusk' }] }),
  component: ForbiddenPage,
})

function ForbiddenPage() {
  return (
    <AuthStage
      description="当前账户没有查看此页面的权限，如需协助请联系管理员。"
      maxWidth="sm"
      title="无权访问"
    >
      <div>
        <Button render={<Link to="/dashboard" />}>返回概览</Button>
      </div>
    </AuthStage>
  )
}
