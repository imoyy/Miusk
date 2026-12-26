# @miusk/web

Miusk 的 Web 管理后台，基于 TanStack Start、Tailwind CSS v4 与 Base UI。

## 本地运行

在仓库根目录执行：

```bash
bun install
bun run dev:web
```

访问 <http://localhost:3000>。需要先启动 Miusk 后端，默认连接 `http://127.0.0.1:8080`。

首次使用时注册管理员，在「曲库」中扫描后端可访问的音乐目录。扫描期间可查看进度和扫描记录。入库后可浏览专辑、艺术家和曲目，管理收藏与歌单。

## 播放与歌词

播放器按用户在当前浏览器保存队列和进度。刷新后可继续播放，长队列最多恢复当前曲目附近的 500 项。多个标签页同时打开时，最近主动操作播放器的页面负责保存进度。

同步歌词支持点击跳转和手动滚动。手动浏览约 3 秒后恢复跟随，也可立即定位当前行。组件接口见 [@miusk/lyrics](../../packages/lyrics/README.md)。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `MIUSK_API_URL` | 后端地址，默认 `http://127.0.0.1:8080` |
| `MIUSK_COOKIE_SECURE` | 设为 `true` 或 `false` 可强制指定 Cookie 的 Secure 属性，默认按请求协议判断 |

## 构建与检查

```bash
bun run test:web
bun run typecheck:web
bun run build:web
```

播放器浏览器测试会查找 `chromium`、`google-chrome` 或 `helium`，也可用 `CHROME_BIN` 指定可执行文件。未找到浏览器时该用例会跳过。

## 更换网站图标

图形以 `public/favicon.svg` 为准。侧边栏和登录页的 Logo 取它的轮廓并填充当前主题色，因此图形需保持透明背景、单色。

标签页图标由 `src/lib/favicon.ts` 按当前主题色生成，关闭动态色彩时使用静态的 `favicon.svg`。更换图形时需同步其中的 `CAT_BODY` 与 `CAT_EYES`，登录页右侧的猫脸也使用它们。

修改后在 `apps/web` 下重新生成位图（需要 ImageMagick 与 librsvg）：

```bash
magick -background none -density 1536 public/favicon.svg -resize 32x32 public/favicon.ico
magick -background white -density 1536 public/favicon.svg -resize 132x132 -gravity center -extent 180x180 -flatten public/apple-touch-icon.png
magick -background white -density 1536 public/favicon.svg -resize 140x140 -gravity center -extent 192x192 -flatten public/icon-192.png
magick -background white -density 1536 public/favicon.svg -resize 374x374 -gravity center -extent 512x512 -flatten public/icon-512.png
magick -background white -density 1536 public/favicon.svg -resize 308x308 -gravity center -extent 512x512 -flatten public/icon-maskable-512.png
```

开发约定见 [AGENTS.md](./AGENTS.md)。
