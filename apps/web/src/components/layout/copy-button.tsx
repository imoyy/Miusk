import { useEffect, useRef, useState } from 'react'
import CheckIcon from '~icons/material-symbols/check-rounded'
import CopyIcon from '~icons/material-symbols/content-copy-outline-rounded'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { toastManager } from '@/components/ui/toast'

interface CopyButtonProps {
  value: string
  label?: string
  copiedLabel?: string
  toastMessage?: string
  size?: ComponentProps<typeof Button>['size']
  variant?: ComponentProps<typeof Button>['variant']
  className?: string
}

export function CopyButton({
  value,
  label = '复制',
  copiedLabel = '已复制',
  toastMessage = '已复制到剪贴板',
  size = 'xs',
  variant = 'secondary',
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const copyText = async (text: string): Promise<void> => {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return
    }
    // Fallback for plain HTTP LAN deployments where navigator.clipboard is unavailable.
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.readOnly = true
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    textarea.style.pointerEvents = 'none'
    document.body.appendChild(textarea)
    try {
      textarea.select()
      if (!document.execCommand('copy')) {
        throw new Error('execCommand copy returned false')
      }
    } finally {
      document.body.removeChild(textarea)
    }
  }

  const handleCopy = async () => {
    try {
      await copyText(value)
      setCopied(true)
      toastManager.add({
        title: toastMessage,
        type: 'success',
      })
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, 1800)
    } catch {
      toastManager.add({
        title: '自动复制失败',
        description: '请手动选中内容进行复制。',
        type: 'error',
      })
    }
  }

  return (
    <Button
      className={className}
      onClick={handleCopy}
      size={size}
      type="button"
      variant={variant}
    >
      {copied ? (
        <CheckIcon aria-hidden="true" />
      ) : (
        <CopyIcon aria-hidden="true" />
      )}
      {copied ? copiedLabel : label}
    </Button>
  )
}
