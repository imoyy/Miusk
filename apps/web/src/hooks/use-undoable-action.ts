import { useCallback, useEffect, useRef, useState } from 'react'
import { toastManager } from '@/components/ui/toast'

export interface UndoableActionOptions {
  id: string
  title: string
  description?: string
  delayMs?: number
  onCommit: () => Promise<boolean>
  onError?: (error?: unknown) => void
}

interface PendingEntry {
  timerId: number
  toastId: string
  settled: boolean
  commit: (fromTeardown: boolean) => void
}

/** 延迟提交的乐观操作，支持在 Toast 中撤销并在离开页面时立即提交。 */
export function useUndoableAction() {
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  )
  const pendingRef = useRef<Map<string, PendingEntry>>(new Map())
  const mountedRef = useRef(true)

  const showItem = useCallback((id: string) => {
    if (!mountedRef.current) return
    setHiddenIds((prev) => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [])

  const schedule = useCallback(
    ({
      id,
      title,
      description,
      delayMs = 5000,
      onCommit,
      onError,
    }: UndoableActionOptions) => {
      const existing = pendingRef.current.get(id)
      if (existing) {
        window.clearTimeout(existing.timerId)
        toastManager.close(existing.toastId)
        pendingRef.current.delete(id)
      }

      const entry: PendingEntry = {
        timerId: 0,
        toastId: '',
        settled: false,
        commit: (fromTeardown: boolean) => {
          if (entry.settled) return
          entry.settled = true
          window.clearTimeout(entry.timerId)
          pendingRef.current.delete(id)
          // 先关闭带“撤销”按钮的提示，确保提交后不再显示撤销入口。
          if (entry.toastId) {
            toastManager.close(entry.toastId)
          }
          void onCommit()
            .then((ok) => {
              if (!ok && !fromTeardown) {
                showItem(id)
                onError?.()
              }
            })
            .catch((error: unknown) => {
              if (!fromTeardown) {
                showItem(id)
                onError?.(error)
              }
            })
        },
      }

      const toastId = toastManager.add({
        title,
        description,
        timeout: delayMs,
        actionProps: {
          children: '撤销',
          onClick: () => {
            if (entry.settled) return
            entry.settled = true
            window.clearTimeout(entry.timerId)
            pendingRef.current.delete(id)
            toastManager.close(entry.toastId)
            showItem(id)
          },
        },
      })

      entry.toastId = toastId
      entry.timerId = window.setTimeout(() => {
        entry.commit(false)
      }, delayMs)

      pendingRef.current.set(id, entry)
      setHiddenIds((prev) => {
        if (prev.has(id)) return prev
        const next = new Set(prev)
        next.add(id)
        return next
      })
    },
    [showItem],
  )

  const cancel = useCallback(
    (id: string) => {
      const entry = pendingRef.current.get(id)
      if (!entry || entry.settled) return
      entry.settled = true
      window.clearTimeout(entry.timerId)
      pendingRef.current.delete(id)
      if (entry.toastId) {
        toastManager.close(entry.toastId)
      }
      showItem(id)
    },
    [showItem],
  )

  const cancelAll = useCallback(() => {
    const entries = Array.from(pendingRef.current.values())
    pendingRef.current.clear()
    for (const entry of entries) {
      if (entry.settled) continue
      entry.settled = true
      window.clearTimeout(entry.timerId)
      if (entry.toastId) {
        toastManager.close(entry.toastId)
      }
    }
    if (mountedRef.current) {
      setHiddenIds((prev) => (prev.size === 0 ? prev : new Set()))
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const flushPending = () => {
      const entries = Array.from(pendingRef.current.values())
      for (const entry of entries) {
        entry.commit(true)
      }
    }
    window.addEventListener('pagehide', flushPending)
    return () => {
      mountedRef.current = false
      window.removeEventListener('pagehide', flushPending)
      flushPending()
    }
  }, [])

  return { hiddenIds, schedule, cancel, cancelAll }
}
