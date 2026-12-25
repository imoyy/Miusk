# Miusk

基于 Kotlin 与 **Ktor 3** 的插件化自托管音乐流媒体后端系统，兼容 **OpenSubsonic** 协议（XML/JSON 双格式）。

## 已集成的基础插件与能力

| 模块 / 插件 | 说明 |
| --- | --- |
| **OpenAPI + Swagger UI** | 使用 Ktor 3.6 原生 OpenAPI 编译器插件自动分析路由并暴露 `/openapi` 与 `/swagger`（可通过 `MIUSK_OPENAPI_ENABLED` 开关） |
| **ContentNegotiation (`kotlinx-json`)** | 统一 JSON 序列化/反序列化 |
| **StatusPages** | 统一异常捕获与结构化 JSON 错误响应（含 `requestId`） |
| **CallId + CallLogging** | `X-Request-Id` 透传/生成，接入 Logback MDC，自动过滤 `/health` 探针日志 |
| **CORS** | 支持通过环境变量配置允许的来源与凭据，放行 `Range` 与响应头暴露 |
| **DefaultHeaders** | 注入基础安全响应头（`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy` 等） |
| **PartialContent** | 支持 HTTP `Range` 分段读取，为后续音频流直出做准备 |

## 基础端点

| 路径 | 方法 | 说明 |
| --- | --- | --- |
| `/` | `GET` | 服务标识响应 |
| `/health` | `GET` | 健康检查（JSON，供 Docker / 负载均衡探针使用） |
| `/openapi` | `GET` | OpenAPI 3.1 JSON 规范文档（默认开启） |
| `/swagger` | `GET` | 交互式 Swagger UI（默认开启） |

## 本地构建与运行

```bash
./gradlew test          # 运行测试
./gradlew build         # 构建项目
./gradlew buildFatJar   # 生成可执行 Fat JAR: build/libs/miusk.jar
./gradlew run           # 本地启动服务（默认 http://0.0.0.0:8080）
```

## Docker 部署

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

- `PORT` / `MIUSK_HOST`：监听端口与地址
- `MIUSK_MUSIC_DIR`、`MIUSK_DATA_DIR`、`MIUSK_PLUGINS_DIR`、`MIUSK_CACHE_DIR`：数据目录
- `MIUSK_CORS_ALLOWED_HOSTS`、`MIUSK_CORS_ALLOW_CREDENTIALS`：CORS 规则
- `MIUSK_OPENAPI_ENABLED`：是否暴露 `/openapi` 与 `/swagger`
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
