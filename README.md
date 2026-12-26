# Miusk

基于 Kotlin 与 **Ktor 3** 的插件化自托管音乐流媒体后端系统，兼容 **OpenSubsonic** 协议（XML/JSON 双格式）。

[Web 后台](apps/web/README.md) 支持扫描本地音乐、浏览专辑和艺术家、管理收藏与歌单，以及播放音乐和查看[同步歌词](packages/lyrics/README.md)。[miusk-tagger](miusk-tagger/README.zh-CN.md) 只读解析音频文件，后端 API 对曲目元数据的编辑保存在数据库中。

## 已集成的基础插件与能力

| 模块 / 插件 | 说明 |
| --- | --- |
| **OpenAPI + Swagger UI** | 使用 Ktor 3.6 原生 OpenAPI 编译器插件自动分析路由并暴露 `/openapi` 与 `/swagger`（可通过 `MIUSK_OPENAPI_ENABLED` 开关） |
| **ContentNegotiation (`kotlinx-json`)** | 统一 JSON 序列化/反序列化 |
| **StatusPages** | 统一异常捕获与结构化 JSON 错误响应（含 `requestId`） |
| **CallId + CallLogging** | `X-Request-Id` 透传/生成，接入 Logback MDC，自动过滤 `/health` 探针日志 |
| **CORS** | 支持通过环境变量配置允许的来源与凭据，放行 `Range` 与响应头暴露 |
| **DefaultHeaders** | 注入基础安全响应头（`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy` 等） |
| **PartialContent** | 原文件播放支持 HTTP `Range` 分段读取 |

## 基础端点

| 路径 | 方法 | 说明 |
| --- | --- | --- |
| `/` | `GET` | 服务标识响应 |
| `/health` | `GET` | 健康检查（JSON，供 Docker / 负载均衡探针使用） |
| `/openapi` | `GET` | OpenAPI 3.1 JSON 规范文档（默认开启） |
| `/swagger` | `GET` | 交互式 Swagger UI（默认开启） |

## 准备源码

在仓库根目录运行 `git submodule update --init --recursive`。本地构建和 Docker 构建都需要 `miusk-tagger`，当前 [.gitmodules](.gitmodules) 使用 GitHub SSH 地址。

## 本地构建与运行

后端使用 JDK 21。

```bash
sh ./gradlew test          # 运行测试
sh ./gradlew build         # 构建项目
sh ./gradlew buildFatJar   # 生成可执行 Fat JAR: build/libs/miusk.jar
sh ./gradlew run           # 本地启动服务（默认 http://0.0.0.0:8080）
```

保持后端运行，在另一个终端从仓库根目录启动 Web 服务（需要 Bun）。

```bash
bun install
bun run dev:web
```

打开 [Web 后台](http://localhost:3000)，首次注册的用户为管理员。将音乐放入后端的 `./volumes/music`，在「曲库」页发起扫描。启动时会创建默认曲库，扫描需手动触发。若仅供自己使用，可设置 `MIUSK_AUTH_ALLOW_REGISTRATION=false` 关闭后续注册。

## Docker 部署

当前 Compose 只启动后端。Web 服务需单独运行，跨主机时将 Web 服务的 `MIUSK_API_URL` 设为它能访问的后端地址。

1. 复制环境变量模板并按需修改：

```bash
cp .env.example .env
```

2. 构建并启动服务：

```bash
docker compose up -d --build
```

默认挂载目录：
- `${HOST_MUSIC_DIR:-./volumes/music}` -> `/music`（只读）
- `${HOST_DATA_DIR:-./volumes/data}` -> `/data`
- `${HOST_PLUGINS_DIR:-./volumes/plugins}` -> `/plugins`
- `${HOST_CACHE_DIR:-./volumes/cache}` -> `/cache`

## 配置项

主要环境变量（默认值见 `src/main/resources/application.yaml` 与 `.env.example`）：

- `PORT` / `MIUSK_HOST`：后端监听端口与地址。Compose 用 `MIUSK_PORT` 设置宿主机映射端口
- `MIUSK_MUSIC_DIR`、`MIUSK_DATA_DIR`、`MIUSK_PLUGINS_DIR`、`MIUSK_CACHE_DIR`：数据目录
- `MIUSK_CORS_ALLOWED_HOSTS`、`MIUSK_CORS_ALLOW_CREDENTIALS`：CORS 规则
- `MIUSK_OPENAPI_ENABLED`：是否暴露 `/openapi` 与 `/swagger`
- `MIUSK_SCAN_CONCURRENCY`、`MIUSK_SCAN_BATCH_SIZE`、`MIUSK_SCAN_MISSING_GRACE_HOURS`：扫描并发数、入库批量和缺失文件清理宽限期
- `LOG_LEVEL`：Logback 日志级别

## OpenSubsonic 音频播放

`/rest/stream` 默认发送原文件，支持 HTTP Range。客户端可通过以下参数请求实时转码，参数也适用于 `/rest/stream.view`。

| 参数 | 行为 |
| --- | --- |
| `format=raw` | 始终直出，忽略码率和转码偏移 |
| `format=mp3` 或 `format=opus` | 输出 MP3 或 Ogg Opus。源格式和码率已符合要求且没有偏移时，直接发送原文件 |
| `maxBitRate` | 单位为 kbps，0 表示不限制。仅要求限速时，超出上限或码率未知才转码，优先选 MP3 |
| `timeOffset` | 从指定的整数秒开始转码。支持时服务器声明 `transcodeOffset` v1 |

转码默认使用 192 kbps，目标范围为 8–320 kbps，MP3 取不超过上限的可用档位。转码流按需生成，使用 `timeOffset` 跳转，不提供字节范围或预估长度。下载原文件可使用 `/rest/download` 或 `/rest/download.view`。

Docker 镜像包含 FFmpeg。本地运行可用 `MIUSK_FFMPEG_PATH` 指定可执行文件，默认从 PATH 查找 `ffmpeg`。启动时检测 `libmp3lame` 和 `libopus`。通过 `MIUSK_TRANSCODE_CONCURRENCY` 控制同时转码数，默认 2，设为 0 可关闭。编码器不可用或名额已满时，需转码的请求返回 Subsonic 错误，原文件播放和下载仍可用。
