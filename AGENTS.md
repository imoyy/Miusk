# Miusk — Repository Guide for Agents

## 项目定位

基于 Kotlin、**Ktor 3** 与 Netty 的插件化自托管音乐流媒体后端系统，兼容 **OpenSubsonic** 协议（XML/JSON 双格式），并配套 **TanStack Start + `@coss/ui`** Web 管理后台。

仓库采用“根目录保留 Ktor/Gradle 后端 + Bun Workspaces 管理 TS 子包（`apps/*`、`packages/*`）”的混合 Monorepo 结构。

## 子模块指南索引

进入对应目录开展工作时，请优先阅读对应的专属说明文件：

| 范围 | 指南文件 | 主要内容 |
| --- | --- | --- |
| **Ktor 后端**（`src/main`、`src/test`、Gradle / Docker） | [src/AGENTS.md](src/AGENTS.md) | 装配顺序、Exposed 1.x / SQLite WAL、双轨鉴权与路由 Guard、限流/审计、OpenAPI、测试隔离 |
| **Web 管理后台**（`apps/web`，`@miusk/web`） | [apps/web/AGENTS.md](apps/web/AGENTS.md) | TanStack Start `1.170.1`、双 Cookie 无感刷新、`@coss/ui` / `@base-ui/react` 规范与避坑 |
| **共享契约包**（`packages/shared`，`@miusk/shared`） | [packages/shared/AGENTS.md](packages/shared/AGENTS.md) | 与后端同步的 TS 类型、RBAC 判断函数、错误码与审计文案映射 |

## 本机环境现状与常用命令

- **操作系统 / Shell**：Windows，PowerShell 5.1（命令串联使用 `;`，不要使用 `&&` 或假定 POSIX 工具可用）。
- **JDK / Gradle**：JDK 21（`C:\Users\Moyy\.jdks\jbr-21.0.13.1`；若 Shell 未配置 `JAVA_HOME`，执行 Gradle 前需手动设置）。
- **Bun / 前端工作区**：Bun `1.5.0`（根目录 `package.json` 启用 Bun Workspaces，统一锁文件 `bun.lock`）。
  - `bun run dev:web`：启动 `apps/web`（默认 `0.0.0.0:3000`）
  - `bun run build:web`：构建 `apps/web`（client + SSR）并生成 `routeTree.gen.ts`
  - `bun run typecheck:web`：对 `apps/web` 执行 `tsc --noEmit`
  - `apps\web\node_modules\.bin\tsc -p packages/shared/tsconfig.json`：校验 `@miusk/shared` 类型
- **IDE 运行配置**：`.idea/runConfigurations/` 已预置 `Web Dev` 与 `Miusk FullStack`（Compound：同时拉起 Ktor `EngineMain` 与 `Web Dev`）。
- **Docker**：本机未安装 `docker` CLI；容器打包校验请使用 `.\gradlew.bat buildFatJar`。

## 顶层目录结构

```text
X:\Miusk
├── AGENTS.md                            # 仓库总览（本文件）
├── build.gradle.kts / settings.gradle.kts / gradle/libs.versions.toml
├── Dockerfile / docker-compose.yml / .dockerignore / .env.example
├── package.json / bun.lock              # Bun Workspaces 根配置与统一锁文件
├── apps/
│   └── web/                             # @miusk/web（见 apps/web/AGENTS.md）
├── packages/
│   └── shared/                          # @miusk/shared（见 packages/shared/AGENTS.md）
└── src/                                 # Ktor 后端源码与测试（见 src/AGENTS.md）
```

## 跨模块关键约定

1. **前后端对接**：当前暂不引入独立 Hono 进程，由 TanStack Start Server Functions 与双 HttpOnly Cookie（`miusk_token` + `miusk_refresh_token`）直接对接 Ktor `MIUSK_API_URL`（默认 `http://127.0.0.1:8080`）。后续如需引入 Hono 过渡层，可新增 `apps/bff` 接入现有 Bun Workspaces。
2. **契约一致性**：修改后端 `AuthModels.kt` 的 DTO、枚举、错误码或审计事件时，须同步更新 `packages/shared/src/auth.ts`。
3. **环境变量同步**：新增后端配置项时，须同步更新 `src/main/resources/application.yaml`、`src/main/kotlin/com/youmy/config/AppConfig.kt`、`.env.example`、`Dockerfile` 与 `docker-compose.yml`。
4. **锁文件与镜像边界**：JS/TS 依赖统一在仓库根目录 `bun install` 维护单一 `bun.lock`；`.dockerignore` 已排除 `apps/`、`packages/`、`node_modules/`、`package.json`、`bun.lock` 等前端目录与产物。
