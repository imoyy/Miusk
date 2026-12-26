# Miusk Backend — Agent Guide (`src/`)

## 适用范围

本指南适用于 Ktor 后端源码与测试（`src/main`、`src/test`）以及根目录 Gradle / Docker 构建配置（`build.gradle.kts`、`settings.gradle.kts`、`gradle/libs.versions.toml`、`Dockerfile`、`docker-compose.yml`）。仓库全局约定见根目录 `AGENTS.md`。

## 常用命令

```bash
sh ./gradlew test --no-daemon         # 运行全量测试
sh ./gradlew buildFatJar --no-daemon  # 构建 Fat JAR: build/libs/miusk.jar
sh ./gradlew run                      # 本地启动服务（默认 0.0.0.0:8080）
```

- 如接入 IntelliJ IDEA / JetBrains MCP，可直接通过 `EngineMain` 运行配置启动 Ktor（或用 `Miusk FullStack` 复合配置同时拉起前后端）。
- 容器打包校验可使用 `sh ./gradlew buildFatJar` 或 `docker build .`。

## 依赖管理与技术栈

- **Gradle** `9.9.4` / **JVM Toolchain** `21` / **Kotlin** `2.4.20`（`kotlin-jvm` + `kotlin-serialization`）
- **Ktor** `3.6.3`（通过 `settings.gradle.kts` 的 `ktorLibs` 版本目录 `io.ktor:ktor-version-catalog:3.6.3` 引入）
- **数据库**：Exposed `1.6.2`（`org.jetbrains.exposed.v1.*`）、`sqlite-jdbc` `3.55.0.0`、`HikariCP` `7.1.0`
- **认证 / 限流 / 密码**：`ktor-server-auth`、`ktor-server-auth-jwt`、`ktor-server-rate-limit`、`at.favre.lib:bcrypt` `0.10.2`
- **日志**：Logback `1.6.3`
- 严禁在 `build.gradle.kts` 中硬编码版本号，统一走 `gradle/libs.versions.toml` 与 `ktorLibs`。

## 包结构

```text
src/
├── main/
│   ├── kotlin/com/youmy/
│   │   ├── Application.kt                 # EngineMain 入口与 Application.module()
│   │   ├── config/AppConfig.kt            # 结构化配置加载（paths / http / cors / openApi / database / auth / transcode / library）
│   │   ├── common/
│   │   │   ├── ApiModels.kt               # ApiErrorResponse / HealthResponse
│   │   │   └── ApiExceptions.kt           # Validation / Unauthorized / Forbidden / Conflict / NotFoundApiException
│   │   ├── db/
│   │   │   └── DatabaseFactory.kt         # Exposed 1.x + HikariCP + SQLite WAL + Mutex 写串行化 + isSqlite
│   │   ├── library/
│   │   │   ├── LibraryTables.kt           # 16 张曲库/资产/声纹/外部映射/扫描表与 AllLibraryTables
│   │   │   ├── LibraryModels.kt           # 领域模型、ArtistSplitConfig、扫描事件与检索契约
│   │   │   ├── LibraryRoutes.kt           # 曲库、检索、扫描 SSE、封面与音频直出
│   │   │   ├── LibraryService.kt          # 协调扫描、检索、元数据与媒体读取
│   │   │   ├── metadata/                  # 曲目元数据、字段锁、合并与刮削策略
│   │   │   ├── LibrarySettingsRepository.kt # 动态设置仓储
│   │   │   ├── LibraryRepository.kt       # music_libraries CRUD 与默认本地库幂等初始化
│   │   │   ├── ArtworkStore.kt            # SHA-256 内容寻址封面去重与原子落盘
│   │   │   ├── LibrarySearchIndex.kt      # SQLite FTS5 trigram 检索与短词 LIKE 回退
│   │   │   ├── ScanJobRepository.kt       # scan_jobs 与 scan_issues 仓储
│   │   │   ├── LibraryCatalogRepository.kt # 批量入库、移动追踪、缺失宽限清理与统计聚合
│   │   │   └── scanner/
│   │   │       ├── AudioFileLockManager.kt # 256 分片路径级读写锁
│   │   │       ├── ArtistNameSplitter.kt  # 白名单保护、动态分隔符拆分与专辑归并键
│   │   │       ├── LibrarySourceScanner.kt # 数据源扫描 SPI
│   │   │       ├── LocalFsLibraryScanner.kt # 本地遍历与旁车封面/LRC 发现
│   │   │       ├── ScanEventBus.kt        # SharedFlow/StateFlow 实时扫描进度总线
│   │   │       └── LibraryScannerEngine.kt # 5 阶段增量扫描流水线
│   │   ├── auth/
│   │   │   ├── AuthModels.kt              # Permission / UserRole / Principal / DTO
│   │   │   ├── UsersTable.kt              # users 表（含 token_version / last_login_at / subsonic_credential_enc）
│   │   │   ├── AuthTables.kt              # user_sessions / user_api_keys / auth_audit_logs 表
│   │   │   ├── TokenCrypto.kt             # SHA-256 / MD5 / 常量时间比对 / AES-256-GCM (SubsonicCrypto)
│   │   │   ├── UserRepository.kt          # 用户 CRUD 与最后一位活跃管理员保护
│   │   │   ├── SessionRepository.kt       # Refresh Token 会话轮换与吊销
│   │   │   ├── ApiKeyRepository.kt        # OpenSubsonic API Key 仓储
│   │   │   ├── AuditLogRepository.kt      # 认证与管理审计日志仓储
│   │   │   ├── PasswordHasher.kt          # BCrypt 密码哈希
│   │   │   ├── JwtService.kt              # JWT 签发与校验（含 sid / ver）
│   │   │   ├── AuthService.kt             # 注册/登录/刷新/登出/资料/改密/会话/管理员 CRUD/Subsonic 凭据
│   │   │   ├── RouteGuard.kt              # MiuskRouteGuard 与 DSL
│   │   │   ├── SubsonicAuthProvider.kt    # OpenSubsonic 鉴权（apiKey / u+t+s / u+p）
│   │   │   ├── Avatars.kt                 # 用户头像
│   │   │   └── AuthRoutes.kt              # /api/v1/auth/* 与 /api/v1/admin/*
│   │   ├── collection/                    # 收藏、歌单、播放上报与统计
│   │   ├── media/FfmpegTranscoder.kt      # FFmpeg 探测、转码并发与进程清理
│   │   ├── subsonic/                      # /rest/* 路由、服务、XML/JSON 序列化与音频响应
│   │   └── plugins/
│   │       ├── Serialization.kt           # ContentNegotiation + kotlinx-json
│   │       ├── Monitoring.kt              # CallId（X-Request-Id + MDC）+ CallLogging（过滤 /health）
│   │       ├── StatusPages.kt             # 统一 JSON 错误响应（含 404 NOT_FOUND / 429 RATE_LIMITED）
│   │       ├── Http.kt                    # CORS、DefaultHeaders、PartialContent（HTTP Range）
│   │       ├── RateLimiting.kt            # Ktor RateLimit（AUTH_PUBLIC_RATE_LIMIT）
│   │       ├── Security.kt                # auth-jwt 与 auth-subsonic 双轨配置
│   │       ├── Routing.kt                 # GET /、GET /health 与业务路由装配
│   │       └── OpenApi.kt                 # GET /openapi（3.1 JSON）与 /swagger（Swagger UI 5+）
│   └── resources/
│       ├── application.yaml               # Ktor 与 miusk 配置（"$ENV_VAR:default"）
│       └── logback.xml                    # 日志含 %X{call-id:-no-id}，支持 LOG_LEVEL
└── test/kotlin/com/youmy/
    ├── TestAppHelper.kt                   # 临时 dataDir 隔离、测试密钥、默认关闭限流
    ├── ServerTest.kt                      # 基础插件、健康检查、404、OpenAPI/Swagger
    ├── AuthTest.kt                        # 注册/登录、首位 ADMIN、并发竞争、WAL、JWT 密钥持久化
    ├── LibraryRoutesTest.kt               # 曲库 API
    ├── LibraryScannerLifecycleTest.kt     # 扫描生命周期
    ├── MetadataRoutesTest.kt              # 元数据与策略
    ├── OpenSubsonicBrowseAndStreamTest.kt # 客户端浏览与播放
    ├── OpenSubsonicFullClientTest.kt      # 扩展客户端接口
    ├── TranscodeRequestTest.kt            # 转码参数
    ├── CollectionPlayStatsTest.kt         # 播放统计
    ├── AvatarTest.kt                      # 用户头像
    └── AuthLifecycleAndSubsonicTest.kt    # 管理员 CRUD、最后管理员保护、改密/刷新/登出/会话、限流、审计、Subsonic 双轨、旧表迁移
```

## `Application.module()` 装配顺序

以 [Application.kt](main/kotlin/com/youmy/Application.kt) 为准。调整装配时保留以下依赖关系。

1. 读取配置，初始化数据库，注册用户、头像、会话、API Key、审计表以及 `AllLibraryTables` 和 `AllCollectionTables`。
2. 装配曲库仓储、索引、扫描器和 `LibraryService`。依次调用 `recoverInterruptedJobs()`、`initSchema()`、`ensureDefaultLocalLibrary(...)`。中断的任务标为 `FAILED`，启动时不自动重扫。
3. 上述初始化失败或应用停止时，先关闭扫描器，再关闭数据库。
4. 装配收藏、OpenSubsonic、认证服务和 `ClientIpResolver`。依次配置序列化、监控、异常处理、HTTP 与限流。限流和路由共用同一个客户端 IP 解析器。
5. 在 `configureRouting` 前调用 `configureSecurity`。注册完所有业务路由后再调用 `configureOpenApi`，确保 `routingRoot.descendants()` 收集完整路由。

## 关键工程约定与避坑指南

1. **Exposed 1.6.2 与 SQLite WAL**：
   - 必须使用 `org.jetbrains.exposed.v1.*` 包路径（不要混用旧版 `org.jetbrains.exposed.sql.*`）。
   - SQLite 使用 `SQLiteConfig` 配置 `WAL`、外键、`busy_timeout=5000`、`NORMAL` 同步级别（不要用分号拼接多条 PRAGMA 到 `connectionInitSql`）。
   - 写操作统一通过 `DatabaseManager.dbWrite`（内部 `Mutex` 串行化），读操作通过 `dbRead`。
   - 当前启动时使用 `SchemaUtils.createMissingTablesAndColumns(*tables)` 兼容旧库；**向已有表新增列必须带 `.default(...)` 或 `.nullable()`**。
2. **双轨鉴权与路由 Guard 隔离**：
   - `auth-jwt` 签发 `UserPrincipal(userId, username, role, permissions, sessionId)`，每次请求校验 `user.isActive`、`ver == user.tokenVersion`、`sid` 对应会话存在且未吊销/未过期。
   - `auth-subsonic` 签发独立的 `SubsonicPrincipal`，仅校验 AES-256-GCM 加密的独立应用密码或 SHA-256 哈希的 API Key，**绝不可用于访问 `/api/v1/*` 管理接口**。
   - 主登录密码（BCrypt）不得直接用于 Subsonic `u+t+s` / `u+p` 认证。
   - 受保护路由使用 `RouteGuard.kt` DSL：`requireAuth`、`requireRoles`、`requirePermissions`、`guardRoles`、`guardPermissions`；管理员修改/删除用户必须保留“最后一位活跃管理员保护”与“禁止自删”。
   - 公开认证接口（`/register`、`/login`、`/refresh`）包裹在 `rateLimit(AUTH_PUBLIC_RATE_LIMIT)` 中。
   - 契约变更（DTO、枚举、错误码）按域同步更新 `packages/shared/src/` 下的 `auth.ts`、`library.ts` 或 `collection.ts`。
3. **OpenAPI / Swagger UI**：
   - 仅使用 Ktor 3.6 原生 OpenAPI 编译器插件 + `ktor-server-routing-openapi` + `ktor-server-swagger`。
   - **不要引入 `ktor-server-openapi`**（会触发旧版 `swagger-codegen` 向工作目录写 `docs/` 并使 Fat JAR 膨胀约 20 MB）。
   - 内部路由可通过 `/** @ignore */` 排除出文档。
4. **配置项 5 处同步**：
   - 新增环境变量时，必须同步更新：`src/main/resources/application.yaml`、`src/main/kotlin/com/youmy/config/AppConfig.kt`、`.env.example`、`Dockerfile`、`docker-compose.yml`。
5. **CORS / 错误响应 / 日志**：
   - 异常与未匹配路由（404 / 429）统一经 `StatusPages` 返回 `ApiErrorResponse(code, message, requestId)`。
   - `CORS` 仅在显式配置白名单域名时开启 `allowCredentials`；包含 `*` 时使用 `anyHost()`。
   - `CallLogging` 已过滤 `/health`，日志格式携带 `%X{call-id:-no-id}`。
6. **测试隔离**：
   - 新增集成测试一律使用 `TestAppHelper.kt` 的 `withTempDataDir` + `testMiuskApplication`，避免在仓库根目录生成 `volumes/` 脏数据；测试默认关闭限流，仅在限流专项用例中显式开启。
7. **音频标签引擎与 Fat JAR / Docker**：
   - 主工程通过 `implementation(project(":miusk-tagger"))` 引入零外部运行时依赖的纯 Kotlin 标签库 `miusk-tagger/`。
   - `ktor.fatJar.archiveFileName` 固定为 `miusk.jar`（`build/libs/miusk.jar`）。
   - `Dockerfile` 须同步 `COPY miusk-tagger ./miusk-tagger`；运行镜像基于 `eclipse-temurin:21-jre-noble`，以非 root 用户 `miusk` 运行，预留 `/music`、`/data`、`/plugins`、`/cache` 挂载点。
8. **音乐库与扫描约定**：
   - `DatabaseManager.dbWrite` 对扫描批次采用微批提交，避免单一大事务长期持锁。
   - SQLite FTS5 `trigram` 检索要求查询至少 3 个字符，1–2 字短词自动回退 `LIKE`。
   - 修改播放接口时区分原文件和实时转码。原文件支持 Range，OpenSubsonic 转码使用 `timeOffset` 定位，参数与并发处理见 `SubsonicAudio.kt` 和 `FfmpegTranscoder.kt`。
   - 音频文件读取与未来写回统一经过 `AudioFileLockManager` 分片读写锁。
