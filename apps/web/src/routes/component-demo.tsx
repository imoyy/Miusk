import { createFileRoute, redirect } from '@tanstack/react-router'
import { ComponentDemoPage } from '@/features/component-demo/component-demo-page'

export const Route = createFileRoute('/component-demo')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw redirect({ to: '/' })
    }
  },
  head: () => ({
    meta: [{ title: '组件展示 · Miusk' }],
  }),
  component: ComponentDemoPage,
})
