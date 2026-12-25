const PRIVATE_CACHE_PREFIX = 'miusk-artworks-'

export function canUseServiceWorker(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'serviceWorker' in navigator
  )
}

export function registerPwa(
  onUpdateReady: (worker: ServiceWorker) => void,
): () => void {
  if (!import.meta.env.PROD || !canUseServiceWorker()) {
    return () => {}
  }

  let disposed = false
  let reloading = false

  const handleControllerChange = () => {
    if (reloading) return
    reloading = true
    window.location.reload()
  }

  const watchInstalling = (worker: ServiceWorker) => {
    worker.addEventListener('statechange', () => {
      if (
        !disposed &&
        worker.state === 'installed' &&
        navigator.serviceWorker.controller
      ) {
        onUpdateReady(worker)
      }
    })
  }

  let registrationRef: ServiceWorkerRegistration | null = null
  const handleUpdateFound = () => {
    const installing = registrationRef?.installing
    if (installing) watchInstalling(installing)
  }

  navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then((registration) => {
      if (disposed) return
      registrationRef = registration
      if (registration.waiting && navigator.serviceWorker.controller) {
        onUpdateReady(registration.waiting)
      }
      registration.addEventListener('updatefound', handleUpdateFound)
    })
    .catch((err) => {
      console.error('[miusk-pwa] Service worker registration failed:', err)
    })

  navigator.serviceWorker.addEventListener(
    'controllerchange',
    handleControllerChange,
  )

  return () => {
    disposed = true
    registrationRef?.removeEventListener('updatefound', handleUpdateFound)
    navigator.serviceWorker.removeEventListener(
      'controllerchange',
      handleControllerChange,
    )
  }
}

export function activateWaitingWorker(worker: ServiceWorker): void {
  worker.postMessage({ type: 'SKIP_WAITING' })
}

export async function clearPwaPrivateCaches(): Promise<void> {
  if (typeof window === 'undefined') return

  if (canUseServiceWorker()) {
    const registration = await navigator.serviceWorker
      .getRegistration()
      .catch(() => undefined)
    registration?.active?.postMessage({ type: 'CLEAR_PRIVATE_CACHES' })
  }

  if ('caches' in window) {
    try {
      const names = await window.caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith(PRIVATE_CACHE_PREFIX))
          .map((name) => window.caches.delete(name)),
      )
    } catch {
      // Ignore cache access errors.
    }
  }
}
