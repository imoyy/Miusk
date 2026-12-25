import { createFileRoute, redirect } from '@tanstack/react-router'
import { getAuthStatusFn, getCurrentUserFn } from '@/server/auth.functions'

export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    const user = await getCurrentUserFn().catch(() => null)
    if (user) {
      throw redirect({ to: '/dashboard' })
    }

    const authStatus = await getAuthStatusFn()
    if (!authStatus.backendUnavailable && !authStatus.status.initialized) {
      throw redirect({ to: '/register' })
    }

    throw redirect({ to: '/login' })
  },
})
