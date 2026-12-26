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

export interface MessageResponse {
  message: string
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

export interface RefreshTokenRequest {
  refreshToken: string
}

export interface UpdateProfileRequest {
  avatarBase64?: string | null
  displayName?: string | null
  email?: string | null
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
}

export interface AdminCreateUserRequest {
  username: string
  password: string
  displayName?: string | null
  email?: string | null
  role: UserRole
  isActive: boolean
}

export interface AdminUpdateUserRequest {
  displayName?: string | null
  email?: string | null
  role?: UserRole | null
  isActive?: boolean | null
}

export interface AdminResetPasswordRequest {
  newPassword: string
}

export interface UserProfileResponse {
  id: string
  username: string
  displayName: string
  email?: string | null
  role: UserRole
  permissions: Permission[]
  isActive: boolean
  lastLoginAt?: number | null
  hasSubsonicPassword: boolean
  hasAvatar: boolean
  createdAt: number
  updatedAt: number
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresIn: number
  refreshExpiresIn: number
  sessionId: string
  user: UserProfileResponse
}

export interface UserListResponse {
  users: UserProfileResponse[]
}

export interface SessionInfoResponse {
  id: string
  ipAddress?: string | null
  userAgent?: string | null
  createdAt: number
  lastUsedAt: number
  expiresAt: number
  isCurrent: boolean
}

export interface SessionListResponse {
  sessions: SessionInfoResponse[]
}

export interface RevokeSessionsResponse {
  revokedCount: number
}

export interface SubsonicCredentialStatusResponse {
  hasSubsonicPassword: boolean
  activeApiKeyCount: number
}

export interface SetSubsonicPasswordRequest {
  password?: string | null
}

export interface SubsonicPasswordResponse {
  subsonicPassword: string
}

export interface CreateApiKeyRequest {
  name: string
  expiresInDays?: number | null
}

export interface ApiKeyInfoResponse {
  id: string
  name: string
  keyPrefix: string
  createdAt: number
  lastUsedAt?: number | null
  expiresAt?: number | null
  revokedAt?: number | null
}

export interface CreatedApiKeyResponse {
  apiKey: ApiKeyInfoResponse
  rawKey: string
}

export interface ApiKeyListResponse {
  apiKeys: ApiKeyInfoResponse[]
}

export interface AuditLogResponse {
  id: string
  eventType: string
  actorUserId?: string | null
  actorUsername?: string | null
  targetUserId?: string | null
  targetUsername?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  success: boolean
  detail?: string | null
  createdAt: number
}

export interface AuditLogListResponse {
  logs: AuditLogResponse[]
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

const ERROR_CODE_MESSAGES: Record<string, string> = {
  INVALID_AVATAR: '头像无效，请重新选择图片',
  INVALID_CREDENTIALS: '用户名、邮箱或密码不正确',
  INVALID_REFRESH_TOKEN: '登录会话已过期，请重新登录',
  USERNAME_TAKEN: '该用户名已被占用',
  EMAIL_TAKEN: '该邮箱已被注册',
  REGISTRATION_DISABLED: '当前实例已关闭公开注册，请联系管理员创建账户',
  ACCOUNT_DISABLED: '该账户已被禁用，请联系管理员',
  LAST_ADMIN_PROTECTED: '必须保留至少一位启用的管理员账户，无法执行此操作',
  CANNOT_DELETE_SELF: '不能删除当前正在登录的账户',
  RATE_LIMITED: '请求过于频繁，请稍后再试',
  BACKEND_UNAVAILABLE: '无法连接到 Miusk 后端服务，请确认后端服务已启动',
  UNAUTHORIZED: '登录已失效，请重新登录',
  FORBIDDEN: '当前账户没有执行该操作的权限',
  VALIDATION_ERROR: '请求参数校验失败，请检查输入内容',
  BAD_REQUEST: '请求格式无效',
  NOT_FOUND: '请求的资源不存在',
  CONFLICT: '操作与当前资源状态冲突',
  INTERNAL_SERVER_ERROR: '服务端发生内部错误，请稍后重试',
  USER_NOT_FOUND: '未找到目标用户',
  SESSION_NOT_FOUND: '未找到目标会话或会话已失效',
  API_KEY_NOT_FOUND: '未找到目标 API Key 或已被吊销',
}

export function formatAuthError(error: ApiErrorResponse): string {
  return ERROR_CODE_MESSAGES[error.code] ?? error.message
}

// 只描述事件本身，成功与否由 AuditLogResponse.success 单独展示。
const AUDIT_EVENT_LABELS: Record<string, string> = {
  METADATA_UPDATED: '编辑曲目元数据',
  SCRAPING_POLICY_UPDATED: '修改全局刮削策略',
  REGISTER: '用户注册',
  LOGIN_SUCCESS: '登录',
  LOGIN_FAILED: '登录',
  TOKEN_REFRESHED: '令牌刷新',
  TOKEN_REUSE_DETECTED: '检测到令牌重放',
  LOGOUT: '主动登出',
  PROFILE_UPDATED: '资料更新',
  PASSWORD_CHANGED: '修改密码',
  PASSWORD_CHANGE_FAILED: '修改密码',
  SESSION_REVOKED: '吊销会话',
  SESSIONS_REVOKED_OTHERS: '踢出其他设备',
  ADMIN_USER_CREATED: '管理员创建用户',
  ADMIN_USER_UPDATED: '管理员更新用户',
  ADMIN_PASSWORD_RESET: '管理员重置密码',
  ADMIN_USER_DELETED: '管理员删除用户',
  SUBSONIC_PASSWORD_UPDATED: '设置 Subsonic 密码',
  SUBSONIC_PASSWORD_CLEARED: '清除 Subsonic 密码',
  API_KEY_CREATED: '创建 API Key',
  API_KEY_REVOKED: '吊销 API Key',
}

export function formatAuditEventType(eventType: string): string {
  return AUDIT_EVENT_LABELS[eventType] ?? eventType
}
