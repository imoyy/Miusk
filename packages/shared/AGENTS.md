# Miusk Shared — Agent Guide (`packages/shared`)

## 定位

`@miusk/shared` 是 Bun Workspaces 下的纯 TypeScript 共享契约包，供 `apps/web`通过 `"@miusk/shared": "workspace:*"` 引用。

## 目录结构

```text
packages/shared/
├── package.json         # @miusk/shared，导出 "./src/index.ts"
├── tsconfig.json        # strict + noEmit
└── src/
    ├── index.ts         # 统一导出入口
    ├── library.ts       # 曲库、扫描事件、检索、歌词、元数据编辑与刮削策略
    ├── collection.ts    # 收藏、歌单、播放上报与播放统计
    └── auth.ts          # 权限/角色枚举、DTO 类型、RBAC 辅助函数、错误码与审计事件中文映射
```

## 关键约定

1. **前后端契约同步**：
   - 修改 `src/auth.ts` 中的 `Permission`、`UserRole`、请求/响应 DTO 时，必须与后端 `src/main/kotlin/com/youmy/auth/AuthModels.kt` 严格保持字段名与可选性一致。
   - `library.ts` 对照后端 `library/LibraryApiModels.kt`、`library/LibraryModels.kt` 与 `library/metadata/MetadataModels.kt`，曲库错误提示用 `formatLibraryError`。
   - `collection.ts` 对照 `collection/CollectionModels.kt`。新增契约文件时同步从 `src/index.ts` 导出。
   - 新增认证错误码（`ApiException` / `StatusPages`）时，同步补充 `formatAuthError` 映射；新增审计事件类型（`AuthService`）时，同步补充 `formatAuditEventType` 映射。
2. **保持零运行时框架依赖**：
   - 不要在本包中引入 React、Ktor/Node 专属 API 或浏览器 DOM API，确保可同时在浏览器、SSR 与 Bun 中安全导入。
3. **类型校验命令**（仓库根目录执行）：

```bash
apps/web/node_modules/.bin/tsc -p packages/shared/tsconfig.json
```
