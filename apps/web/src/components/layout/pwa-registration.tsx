import { useEffect } from 'react'
import { toastManager } from '@/components/ui/toast'
import { registerPwa } from '@/lib/pwa'

export function PwaRegistration() {
  useEffect(() => {
    let toastId: string | undefined
    const unregister = registerPwa((activate) => {
      if (toastId) toastManager.close(toastId)
      toastId = toastManager.add({
        title: '发现新版本',
        description: '更新时会刷新页面，可等播放结束后再点击。',
        type: 'info',
        timeout: 0,
        actionProps: {
          children: '立即更新',
          onClick: activate,
        },
      })
    })
    return () => {
      unregister()
      if (toastId) toastManager.close(toastId)
    }
  }, [])

  return null
}
