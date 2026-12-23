# Miusk — Repository Guide for Agents

## 项目定位

基于 Kotlin、**Ktor 3** 与 Netty 的插件化自托管音乐流媒体后端系统，兼容 **OpenSubsonic** 协议（XML/JSON 双格式），并提供特殊 REST 管理接口

## 本机环境现状与常用命令

- **操作系统 / Shell**：Windows，PowerShell 5.1（命令串联使用 `;`，不要使用 `&&` 或假定 POSIX 工具可用）。
- **JDK / Gradle**：JDK 21（`C:\Users\Moyy\.jdks\jbr-21.0.13.1`；若 Shell 未配置 `JAVA_HOME`，执行 Gradle 前需手动设置）。
- **Bun / 前端工作区**：Bun `1.5.0`（根目录 `package.json` 启用 Bun Workspaces：`["apps/*", "packages/*"]`，统一锁文件 `bun.lock`）。
  - `bun run dev:web`：启动 `apps/web`（TanStack Start 开发服务，默认 `http://localhost:3000`）
  - `bun run build:web`：构建 `apps/web` 并生成 `routeTree.gen.ts`
  - `bun run typecheck:web`：对 `apps/web` 执行 `tsc --noEmit`
- **Docker**：本机未安装 `docker` CLI，无法直接执行 `docker` / `docker compose`；容器打包校验请使用 `.\gradlew.bat buildFatJar`。

## 技术栈与依赖基线

- **后端（仓库根目录）**：
  - **Gradle**：`9.9.4` / **JVM Toolchain**：`21` / **Kotlin**：`2.4.20`（启用 `kotlin-jvm` 与 `kotlin-serialization` 插件）
  - **Ktor**：`3.6.3`（通过 `settings.gradle.kts` 中的 `ktorLibs` 版本目录 `io.ktor:ktor-version-catalog:3.6.3` 引入）
  - **Exposed / SQLite / HikariCP**：Exposed `1.6.2`（`org.jetbrains.exposed.v1.*`）、`sqlite-jdbc` `3.55.0.0`、`HikariCP` `7.1.0`
  - **认证、限流与密码**：`ktor-server-auth`、`ktor-server-auth-jwt`、`ktor-server-rate-limit`、`at.favre.lib:bcrypt` `0.10.2`
  - **Logback**：`1.6.3`
  - 依赖管理统一使用 `gradle/libs.versions.toml` 与 `ktorLibs`，不要在 `build.gradle.kts` 中硬编码版本号。
- **前端与共享包（Bun Workspaces）**：
  - `apps/web`（`@miusk/web`）：TanStack Start（`@tanstack/react-start` + `@tanstack/react-router` + `@tanstack/react-query`）+ Vite 8 + Tailwind CSS v4 + `@coss/ui`（`@base-ui/react`，通过 `bunx --bun shadcn@latest` 安装，不要混入 Radix）
  - `packages/shared`（`@miusk/shared`）：前后端共享 TypeScript 类型契约与 RBAC 权限判断辅助函数
  - 如后续需要引入独立的 Hono 前后端过渡层，可新增 `apps/bff` 接入现有 Bun Workspaces；当前直接通过 TanStack Start Server Functions 与 HttpOnly Cookie（`miusk_token`）对接 Ktor `MIUSK_API_URL`（默认 `http://127.0.0.1:8080`）。

## 目录结构与模块装配

```text
X:\Miusk
├── build.gradle.kts
├── settings.gradle.kts
├── gradle/libs.versions.toml
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── package.json                         # Bun Workspaces 根配置（apps/*, packages/*）
├── bun.lock                             # 统一 Bun 锁文件
├── apps/
│   └── web/                             # @miusk/web：TanStack Start + @coss/ui 管理后台
│       ├── components.json              # shadcn CLI + @coss registry 配置
│       └── src/
│           ├── components/ui/           # @coss/ui 原语组件
│           ├── server/                  # ktor-client / session / auth.functions
│           └── routes/                  # __root / index / login / register / forbidden / _authenticated/*
├── packages/
│   └── shared/                          # @miusk/shared：共享 TS 类型与 RBAC 工具函数
└── src/
    ├── main/
    │   ├── kotlin/com/youmy/
    │   │   ├── Application.kt             # EngineMain 入口与 Application.module()
    │   │   ├── config/AppConfig.kt        # 结构化配置加载（含 database / auth）
    │   │   ├── common/
    │   │   │   ├── ApiModels.kt           # 公共可序列化模型（ApiErrorResponse、HealthResponse）
    │   │   │   └── ApiExceptions.kt       # 统一业务异常（Validation / Unauthorized / Forbidden / Conflict）
    │   │   ├── db/
    │   │   │   └── DatabaseFactory.kt     # Exposed 1.x + HikariCP + SQLite WAL + 写串行化（Mutex）
    │   │   ├── auth/
    │   │   │   ├── AuthModels.kt          # Permission / UserRole / Principal / DTO
    │   │   │   ├── UsersTable.kt          # Exposed users 表（含 token_version / last_login_at / subsonic_credential_enc）
    │   │   │   ├── AuthTables.kt          # user_sessions / user_api_keys / auth_audit_logs 表
    │   │   │   ├── TokenCrypto.kt         # SHA-256 / MD5 / 常量时间比对 / AES-256-GCM
    │   │   │   ├── UserRepository.kt      # 用户 CRUD 与最后一位管理员保护
    │   │   │   ├── SessionRepository.kt   # Refresh Token 会话轮换与吊销
    │   │   │   ├── ApiKeyRepository.kt    # OpenSubsonic API Key 仓储
    │   │   │   ├── AuditLogRepository.kt  # 认证与管理审计日志仓储
    │   │   │   ├── PasswordHasher.kt      # BCrypt 密码哈希
    │   │   │   ├── JwtService.kt          # JWT 签发与校验（含 sid / ver）
    │   │   │   ├── AuthService.kt         # 注册/登录/刷新/登出/资料/改密/管理员 CRUD/Subsonic 凭据
    │   │   │   ├── RouteGuard.kt          # 路由 Guard 插件与 DSL（requireAuth / requireRoles / requirePermissions）
    │   │   │   ├── SubsonicAuthProvider.kt # OpenSubsonic 双轨鉴权（apiKey / u+t+s / u+p）
    │   │   │   ├── AuthRoutes.kt          # /api/v1/auth/* 与 /api/v1/admin/*
    │   │   │   └── SubsonicRoutes.kt      # /rest/ping(.view) 与 /rest/getOpenSubsonicExtensions(.view)
    │   │   └── plugins/
    │   │       ├── Serialization.kt       # ContentNegotiation + kotlinx-json
    │   │       ├── Monitoring.kt          # CallId（X-Request-Id + MDC）+ CallLogging
    │   │       ├── StatusPages.kt         # 统一异常捕获与 JSON 错误响应（含 429 RATE_LIMITED）
    │   │       ├── Http.kt                # CORS、DefaultHeaders、PartialContent（HTTP Range）
    │   │       ├── RateLimiting.kt        # Ktor RateLimit（auth-public）
    │   │       ├── Security.kt            # auth-jwt（校验 sid + ver）与 auth-subsonic 双轨配置
    │   │       ├── Routing.kt             # GET /、GET /health 与业务路由装配
    │   │       └── OpenApi.kt             # GET /openapi（3.1 JSON）与 /swagger（Swagger UI 5+）
    │   └── resources/
    │       ├── application.yaml           # Ktor 与 miusk 配置（支持环境变量与默认值）
    │       └── logback.xml                # 日志格式含 %X{call-id:-no-id}，支持 LOG_LEVEL
    └── test/kotlin/com/youmy/
        ├── TestAppHelper.kt               # 临时 dataDir 与测试配置辅助
        ├── ServerTest.kt                  # 基础插件、健康检查、404、OpenAPI/Swagger 测试
        └── AuthTest.kt                    # 注册/登录、首位 ADMIN、路由 Guard、WAL 与并发注册测试
```

`Application.module()` 的装配顺序为：

1. `AppConfig.from(environment.config)`
2. `DatabaseFactory.init(appConfig, UsersTable)`（并订阅 `ApplicationStopped` 关闭连接池）
3. 初始化 `ExposedUserRepository`、`BCryptPasswordHasher`、`JwtService`、`AuthService`
4. `configureSerialization()`
5. `configureMonitoring()`
6. `configureStatusPages()`
7. `configureHttp(appConfig)`
8. `configureSecurity(appConfig, jwtService, userRepository)`（**必须在 `configureRouting` 之前调用**）
9. `configureRouting(appConfig, authService)`
10. `configureOpenApi(appConfig)`（**必须在业务路由注册之后调用**，以确保 `routingRoot.descendants()` 能收集到完整路由）

## 关键工程约定与避坑指南

1. **OpenAPI / Swagger UI**：
   - 启用了 Ktor 3.6 原生 OpenAPI 编译器插件（`ktor.openApi.enabled = true`），运行时搭配 `ktor-server-routing-openapi` 与 `ktor-server-swagger`。
   - `/openapi` 通过 `OpenApiDocSource.Routing` 懒加载并直接返回 OpenAPI 3.1 JSON，`/swagger` 渲染 Swagger UI 5+，二者统一受环境变量 `MIUSK_OPENAPI_ENABLED` 控制；使用 `io.ktor.server.routing.routingRoot` 扩展属性访问路由树。
   - **不要引入 `ktor-server-openapi`**：该模块会触发旧版 `swagger-codegen` 在运行时向工作目录写入 `docs/`、产生 OpenAPI 3.1.1 兼容性告警，并使 Fat JAR 体积膨胀约 20 MB。
   - 不希望暴露在文档中的内部路由，请在该路由上方标注 `/** @ignore */`。
2. **配置与环境变量**：
   - `application.yaml` 采用 Ktor 原生 `"$ENV_VAR:default"` 默认值语法。
   - 新增配置项时，请同步更新 `application.yaml`、`AppConfig.kt`、`.env.example`、`Dockerfile` 和 `docker-compose.yml`。
3. **错误响应、日志与 CORS**：
   - 异常与未匹配路由（404）统一经 `StatusPages` 返回 `ApiErrorResponse(code, message, requestId)`。
   - `CallLogging` 已过滤 `/health` 探针请求，并将 `call-id` 写入 Logback MDC。
   - `CORS` 在 `allowedHosts` 包含 `*` 时使用 `anyHost()` 且不会开启 `allowCredentials`；仅在显式配置白名单域名时生效 `allowCredentials`。
4. **Fat JAR 与 Docker**：
   - `ktor.fatJar.archiveFileName` 固定为 `miusk.jar`（输出路径 `build/libs/miusk.jar`）。
   - `Dockerfile` 基于 `eclipse-temurin:21-jre-noble`（glibc 环境，便于后续接入 SQLite JNI 与 Chromaprint `fpcalc`），并以非 root 系统用户 `miusk` 运行，预留 `/music`、`/data`、`/plugins`、`/cache` 挂载点与 `/health` 健康检查。
