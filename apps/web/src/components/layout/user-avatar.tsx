import type { UserProfileResponse } from '@miusk/shared'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { getUserInitials } from '@/lib/format'

interface UserAvatarProps {
  user: UserProfileResponse
  className?: string
  preview?: string
}

export function UserAvatar({ user, className, preview }: UserAvatarProps) {
  const hasImage = user.hasAvatar || user.email
  const src = preview ?? (hasImage
    ? `/api/avatars/${encodeURIComponent(user.id)}?v=${user.updatedAt}`
    : undefined)

  return (
    <Avatar className={className}>
      {src && <AvatarImage alt="" key={src} src={src} />}
      <AvatarFallback className="bg-primary/12 text-foreground">
        {getUserInitials(user.displayName, user.username)}
      </AvatarFallback>
    </Avatar>
  )
}
