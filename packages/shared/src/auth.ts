export type Permission =
  | 'LIBRARY_READ'
  | 'LIBRARY_SCAN'
  | 'METADATA_EDIT'
  | 'PLUGINS_MANAGE'
  | 'USERS_MANAGE'
  | 'SYSTEM_ADMIN'

export type UserRole = 'ADMIN' | 'USER'

export interface ApiErrorResponse {
  code: string
  message: string
  requestId?: string | null
}

export interface AuthStatusResponse {
  initialized: boolean
  registrationEnabled: boolean
}

export interface RegisterRequest {
  username: string
  password: string
  displayName?: string | null
  email?: string | null
}

export interface LoginRequest {
  username: string
  password: string
}

export interface UserProfileResponse {
  id: string
  username: string
  displayName: string
  email?: string | null
  role: UserRole
  permissions: Permission[]
  isActive: boolean
  createdAt: number
  updatedAt: number
}

export interface AuthResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: UserProfileResponse
}

export interface UserListResponse {
  users: UserProfileResponse[]
}

export function hasRole(
  user: Pick<UserProfileResponse, 'role'> | null | undefined,
  ...roles: UserRole[]
): boolean {
  if (!user) return false
  return roles.includes(user.role)
}

export function hasPermission(
  user: Pick<UserProfileResponse, 'permissions'> | null | undefined,
  ...permissions: Permission[]
): boolean {
  if (!user) return false
  return permissions.every((permission) => user.permissions.includes(permission))
}

export function isAdmin(
  user: Pick<UserProfileResponse, 'role'> | null | undefined,
): boolean {
  return hasRole(user, 'ADMIN')
}
