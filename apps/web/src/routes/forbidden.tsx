import { Link, createFileRoute } from '@tanstack/react-router'
import { ShieldAlertIcon } from 'lucide-react'
import { AuthStage } from '@/components/layout/auth-stage'
import { Button } from '@/components/ui/button'
import { Card, CardPanel } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'

export const Route = createFileRoute('/forbidden')({
  component: ForbiddenPage,
})

function ForbiddenPage() {
  return (
    <AuthStage maxWidth="sm">
      <Card>
        <CardPanel className="p-2">
          <Empty className="py-10 md:py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlertIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-lg">无权访问此页面</EmptyTitle>
              <EmptyDescription>
                当前账户没有查看此页面的权限，如需协助请联系管理员。
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button render={<Link to="/dashboard" />} size="sm">
                返回概览
              </Button>
            </EmptyContent>
          </Empty>
        </CardPanel>
      </Card>
    </AuthStage>
  )
}
