import { Link, createFileRoute } from '@tanstack/react-router'
import { ShieldAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardPanel,
  CardTitle,
} from '@/components/ui/card'

export const Route = createFileRoute('/forbidden')({
  component: ForbiddenPage,
})

function ForbiddenPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>无权访问</CardTitle>
          <CardDescription>HTTP 403 · 权限不足</CardDescription>
        </CardHeader>
        <CardPanel>
          <Alert variant="error">
            <ShieldAlertIcon aria-hidden="true" />
            <AlertTitle>访问被路由守卫拒绝</AlertTitle>
            <AlertDescription>
              当前账户缺少访问该页面所需的角色或权限。如需开通权限，请联系管理员。
            </AlertDescription>
          </Alert>
        </CardPanel>
        <CardFooter className="justify-end border-t">
          <Button render={<Link to="/dashboard" />} variant="outline">
            返回概览
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
