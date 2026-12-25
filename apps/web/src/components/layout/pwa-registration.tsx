import { useEffect, useRef } from 'react'
import { toastManager } from '@/components/ui/toast'
import { activateWaitingWorker, registerPwa } from '@/lib/pwa'

export function PwaRegistration() {
  const notifiedRef = useRef(false)

  useEffect(() => {
    return registerPwa((waitingWorker) => {
      if (notifiedRef.current) return
      notifiedRef.current = true
      toastManager.add({
        title: '发现新版本',
        description: '更新时会刷新页面，可等播放结束后再点击。',
        type: 'info',
        timeout: 0,
        actionProps: {
          children: '立即更新',
          onClick: () => activateWaitingWorker(waitingWorker),
        },
      })
    })
  }, [])

  return null
}
