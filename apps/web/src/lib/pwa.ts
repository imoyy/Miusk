export function registerPwa(
  onUpdateReady: (activate: () => void) => void,
): () => void {
  if (!import.meta.env.PROD || !window.isSecureContext || !('serviceWorker' in navigator)) {
    return () => {}
  }

  const serviceWorker = navigator.serviceWorker
  let disposed = false
  let registration: ServiceWorkerRegistration | undefined
  let installing: ServiceWorker | null = null
  let notified: ServiceWorker | null = null
  let updateRequested = false

  const handleControllerChange = () => {
    // 首次安装和其他标签页发起的更新都不应中断当前播放。
    if (!updateRequested) return
    updateRequested = false
    window.location.reload()
  }

  const notify = (worker: ServiceWorker) => {
    if (!serviceWorker.controller || notified === worker) return
    notified = worker
    onUpdateReady(() => {
      const waiting = registration?.waiting
      if (!waiting) {
        // 其他标签页已完成更新，用户此时选择刷新。
        window.location.reload()
        return
      }
      updateRequested = true
      waiting.postMessage({ type: 'SKIP_WAITING' })
    })
  }

  const handleStateChange = () => {
    if (installing?.state === 'installed') notify(installing)
  }

  const watchInstalling = () => {
    installing?.removeEventListener('statechange', handleStateChange)
    installing = registration?.installing ?? null
    installing?.addEventListener('statechange', handleStateChange)
  }

  serviceWorker.addEventListener('controllerchange', handleControllerChange)
  serviceWorker.register('/sw.js', { scope: '/' })
    .then((result) => {
      if (disposed) return
      registration = result
      registration.addEventListener('updatefound', watchInstalling)
      watchInstalling()
      if (registration.waiting) notify(registration.waiting)
    })
    .catch((err) => {
      console.error('[miusk-pwa] Service worker registration failed:', err)
    })

  return () => {
    disposed = true
    installing?.removeEventListener('statechange', handleStateChange)
    registration?.removeEventListener('updatefound', watchInstalling)
    serviceWorker.removeEventListener('controllerchange', handleControllerChange)
  }
}
