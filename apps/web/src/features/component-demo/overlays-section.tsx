import { useState } from 'react'
import ErrorIcon from '~icons/material-symbols/error-outline-rounded'
import InfoIcon from '~icons/material-symbols/info-outline-rounded'
import WarningIcon from '~icons/material-symbols/warning-outline-rounded'
import { PageSection } from '@/components/layout/page-section'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  SegmentedList,
  SegmentedListItem,
} from '@/components/ui/segmented-list'
import { Tooltip, TooltipPopup, TooltipTrigger } from '@/components/ui/tooltip'

export function OverlaysDemoSection() {
  const [name, setName] = useState('客厅曲库')

  return (
    <PageSection
      description="Dialog、AlertDialog、Tooltip 与 Alert。Drawer 见上方分段表格，Popover 见取色器。"
      title="弹窗与提示"
    >
      <div className="flex flex-col gap-4">
        <SegmentedList>
          <SegmentedListItem
            description="用于编辑，表单放在标题与操作按钮之间"
            title="弹窗（Dialog）"
            trailing={
              <Dialog>
                <DialogTrigger
                  render={<Button size="sm" type="button" variant="secondary" />}
                >
                  打开弹窗
                </DialogTrigger>
                <DialogPopup>
                  <DialogHeader>
                    <DialogTitle>重命名曲库</DialogTitle>
                    <DialogDescription>
                      只改变显示名称，不移动文件。
                    </DialogDescription>
                  </DialogHeader>
                  <DialogPanel className="flex flex-col gap-4">
                    <Alert variant="error">
                      <ErrorIcon aria-hidden="true" />
                      <AlertDescription>名称已被使用，请换一个。</AlertDescription>
                    </Alert>
                    <Field>
                      <FieldLabel htmlFor="demo-library-name">名称</FieldLabel>
                      <Input
                        id="demo-library-name"
                        onChange={(event) => setName(event.target.value)}
                        value={name}
                      />
                    </Field>
                  </DialogPanel>
                  <DialogFooter>
                    <DialogClose
                      render={<Button type="button" variant="ghost" />}
                    >
                      取消
                    </DialogClose>
                    <DialogClose render={<Button type="button" />}>
                      保存
                    </DialogClose>
                  </DialogFooter>
                </DialogPopup>
              </Dialog>
            }
          />
          <SegmentedListItem
            description="只用于无法挽回的操作"
            title="确认框（AlertDialog）"
            trailing={
              <AlertDialog>
                <AlertDialogTrigger
                  render={
                    <Button
                      size="sm"
                      type="button"
                      variant="destructive-outline"
                    />
                  }
                >
                  打开确认框
                </AlertDialogTrigger>
                <AlertDialogPopup>
                  <AlertDialogHeader>
                    <AlertDialogTitle>删除曲库？</AlertDialogTitle>
                    <AlertDialogDescription>
                      扫描记录和歌单引用会一并删除，无法撤销。音乐文件不受影响。
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogClose
                      render={<Button type="button" variant="ghost" />}
                    >
                      取消
                    </AlertDialogClose>
                    <AlertDialogClose
                      render={<Button type="button" variant="destructive" />}
                    >
                      删除
                    </AlertDialogClose>
                  </AlertDialogFooter>
                </AlertDialogPopup>
              </AlertDialog>
            }
          />
          <SegmentedListItem
            description="只补充图标按钮的名称"
            title="悬浮提示（Tooltip）"
            trailing={
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label="曲库信息"
                      size="icon-sm"
                      type="button"
                      variant="secondary"
                    />
                  }
                >
                  <InfoIcon aria-hidden="true" />
                </TooltipTrigger>
                <TooltipPopup>曲库信息</TooltipPopup>
              </Tooltip>
            }
          />
        </SegmentedList>

        <div className="flex flex-col gap-2">
          <Alert variant="error">
            <ErrorIcon aria-hidden="true" />
            <AlertTitle>登录失败</AlertTitle>
            <AlertDescription>用户名或密码不正确。</AlertDescription>
          </Alert>
          <Alert variant="warning">
            <WarningIcon aria-hidden="true" />
            <AlertDescription>服务暂不可达，稍后会自动重试。</AlertDescription>
          </Alert>
          <Alert variant="info">
            <InfoIcon aria-hidden="true" />
            <AlertDescription>密钥只显示一次，离开后无法再次查看。</AlertDescription>
          </Alert>
        </div>
      </div>
    </PageSection>
  )
}
