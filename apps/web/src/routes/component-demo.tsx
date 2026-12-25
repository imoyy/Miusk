import { createFileRoute } from '@tanstack/react-router'
import { ComponentDemoPage } from '@/features/component-demo/component-demo-page'

export const Route = createFileRoute('/component-demo')({
  head: () => ({
    meta: [{ title: '组件展示 · Miusk' }],
  }),
  component: ComponentDemoPage,
})
