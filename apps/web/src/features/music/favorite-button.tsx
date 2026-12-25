import FavoriteIcon from '~icons/material-symbols/favorite-rounded'
import FavoriteOutlineIcon from '~icons/material-symbols/favorite-outline-rounded'
import type { FavoriteEntityType } from '@miusk/shared'
import { Button } from '@/components/ui/button'
import type { ButtonProps } from '@/components/ui/button'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useFavorites } from './use-favorites'
import type { ToggleFavoriteMeta } from './use-favorites'

interface FavoriteButtonProps {
  entityType: FavoriteEntityType
  entityId: string
  meta?: ToggleFavoriteMeta
  label?: string
  showLabel?: boolean
  size?: ButtonProps['size']
  variant?: ButtonProps['variant']
  className?: string
}

export function FavoriteButton({
  entityType,
  entityId,
  meta,
  label,
  showLabel = false,
  size = 'icon-sm',
  variant = 'ghost',
  className,
}: FavoriteButtonProps) {
  const { isFavorited, toggleFavorite } = useFavorites()
  const starred = isFavorited(entityType, entityId)
  const actionText = starred ? '取消收藏' : '收藏'
  const ariaLabel = label ? `${actionText}「${label}」` : actionText

  const button = (
    <Button
      aria-label={showLabel ? undefined : ariaLabel}
      aria-pressed={starred}
      className={cn(
        starred && 'text-destructive-foreground hover:text-destructive-foreground',
        !starred && 'text-muted-foreground hover:text-foreground',
        className,
      )}
      onClick={(event) => {
        event.stopPropagation()
        void toggleFavorite(entityType, entityId, meta)
      }}
      size={size}
      type="button"
      variant={variant}
    >
      {starred ? (
        <FavoriteIcon aria-hidden="true" />
      ) : (
        <FavoriteOutlineIcon aria-hidden="true" />
      )}
      {showLabel && <span>{starred ? '已收藏' : '收藏'}</span>}
    </Button>
  )

  if (showLabel) {
    return button
  }

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipPopup>{actionText}</TooltipPopup>
    </Tooltip>
  )
}
