import { useEffect, useRef, useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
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
  variant = 'outline',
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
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
