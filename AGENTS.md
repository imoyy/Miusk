# Miusk — Repository Guide for Agents

## 项目定位

基于 Kotlin、**Ktor 3** 与 Netty 的插件化自托管音乐流媒体后端系统，兼容 **OpenSubsonic** 协议（XML/JSON 双格式），配套独立纯 Kotlin 音频标签引擎 **`miusk-tagger`** 与 **TanStack Start + `@coss/ui`** Web 管理后台。

仓库采用根目录 Ktor/Gradle 后端（含子模块 `miusk-tagger`）与 Bun Workspaces 管理 TS 子包的混合 Monorepo 结构。

## 子模块指南索引

进入对应目录开展工作时，请优先阅读对应的专属说明文件：

| 范围 | 指南文件 | 主要内容 |
| --- | --- | --- |
| **Ktor 后端**（`src/main`、`src/test`、Gradle / Docker） | [src/AGENTS.md](src/AGENTS.md) | 装配顺序、Exposed 1.x / SQLite WAL、音乐库与扫描器、双轨鉴权、OpenAPI、测试隔离 |
| **音频标签引擎**（`miusk-tagger/`） | [miusk-tagger/AGENTS.md](miusk-tagger/AGENTS.md) | 零依赖纯 Kotlin 音频标签解析库、双模式 Gradle 配置与解析规范 |
| **Web 管理后台**（`apps/web`，`@miusk/web`） | [apps/web/AGENTS.md](apps/web/AGENTS.md) | TanStack Start `1.170.1`、双 Cookie 无感刷新、Monet 动态配色、`@coss/ui` / `@base-ui/react` 规范与避坑 |
| **共享契约包**（`packages/shared`，`@miusk/shared`） | [packages/shared/AGENTS.md](packages/shared/AGENTS.md) | 与后端同步的 TS 类型、RBAC 判断函数、错误码与审计文案映射 |
| **歌词引擎**（`packages/lyrics`，`@miusk/lyrics`） | [packages/lyrics/README.md](packages/lyrics/README.md) | 零业务依赖的 React 原生滚动逐字歌词渲染器、LRC/eLRC 解析与时间轴归一化 |

## 本机环境现状与常用命令

- **操作系统 / Shell**：Windows，PowerShell 5.1（命令串联使用 `;`，不要使用 `&&` 或假定 POSIX 工具可用）。
- **JDK / Gradle**：JDK 21（`C:\Users\Moyy\.jdks\jbr-21.0.13.1`；若 Shell 未配置 `JAVA_HOME`，执行 Gradle 前需手动设置）。
- **Bun / 前端工作区**：Bun `1.5.0`（根目录 `package.json` 启用 Bun Workspaces，统一锁文件 `bun.lock`）。
  - `bun run dev:web`：启动 `apps/web`（默认 `0.0.0.0:3000`）
  - `bun run build:web`：构建 `apps/web`（client + SSR）并生成 `routeTree.gen.ts`
  - `bun run typecheck:web`：对 `@miusk/lyrics` 与 `@miusk/web` 执行类型校验
  - `bun run test:web`：运行 `@miusk/web` 与 `@miusk/lyrics` 测试
  - `apps\web\node_modules\.bin\tsc -p packages/shared/tsconfig.json`：校验 `@miusk/shared` 类型
- **IDE 运行配置**：`.idea/runConfigurations/` 已预置 `Web Dev` 与 `Miusk FullStack`（Compound：同时拉起 Ktor `EngineMain` 与 `Web Dev`）。
- **Docker**：本机未安装 `docker` CLI；容器打包校验请使用 `.\gradlew.bat buildFatJar`。

## 顶层目录结构

```text
Miusk/
├── AGENTS.md                            # 仓库总览（本文件）
├── build.gradle.kts / settings.gradle.kts / gradle/libs.versions.toml
├── Dockerfile / docker-compose.yml / .dockerignore / .env.example
├── package.json / bun.lock              # Bun Workspaces 根配置与统一锁文件
├── miusk-tagger/                        # 独立纯 Kotlin 音频标签引擎子模块
├── apps/
│   └── web/                             # @miusk/web（见 apps/web/AGENTS.md）
├── packages/
│   ├── lyrics/                          # @miusk/lyrics（见 packages/lyrics/README.md）
│   └── shared/                          # @miusk/shared（见 packages/shared/AGENTS.md）
└── src/                                 # Ktor 后端源码与测试（见 src/AGENTS.md）
```

## 跨模块关键约定

1. **前后端对接与部署**：
   - 采用 Ktor 后端与 TanStack Start Web/BFF 双服务架构。普通 CRUD 走 `createServerFn` 与双 HttpOnly Cookie（`miusk_token` + `miusk_refresh_token`），直接对接 `MIUSK_API_URL`（默认 `http://127.0.0.1:8080`）。
   - SSE 扫描/同步进度流与 HTTP Range 音频直出不要塞进 Server Function，应通过 TanStack Start raw API route 或同源反向代理对接 Ktor。
2. **音频标签引擎**：`miusk-tagger/` 为自研纯 Kotlin 零运行时依赖库，支持 `MP3`/`FLAC`/`MP4`/`Ogg Vorbis`/`Ogg Opus`/`WAV`/`DSF` 只读解析，后续补齐原子写回；已具备独立 Gradle 配置并按 Git Submodule 方式维护。
3. **音乐库与扫描**：`com.youmy.library` 已预留 `music_libraries`、`track_artists`/`album_artists`、`artworks`、`lyrics`、`track_fingerprints`、`external_metadata_links`、`library_settings` 及 SQLite FTS5 `trigram` 检索（1–2 字短词回退 `LIKE`）。
4. **前端模块组织**：新增曲库、扫描、刮削、歌单、插件、播放器等业务模块优先按域聚拢在 `apps/web/src/features/<domain>/`，`routes/` 保持薄壳。
5. **契约一致性**：修改后端 DTO、枚举、错误码或审计事件时，须同步更新 `packages/shared/src/` 对应文件。
6. **环境变量同步**：新增后端配置项时，须同步更新 `src/main/resources/application.yaml`、`src/main/kotlin/com/youmy/config/AppConfig.kt`、`.env.example`、`Dockerfile` 与 `docker-compose.yml`。
7. **锁文件与镜像边界**：JS/TS 依赖统一在根目录 `bun install` 维护单一 `bun.lock`；`.dockerignore` 排除 `apps/`、`packages/`、`node_modules/`、`package.json`、`bun.lock` 等前端目录与产物，保留 `miusk-tagger/`。
