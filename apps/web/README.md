# @miusk/web

Miusk 的 Web 管理后台，基于 TanStack Start、Tailwind CSS v4 与 Base UI。

## 本地运行

在仓库根目录执行：

```bash
bun install
bun run dev:web
```

访问 <http://localhost:3000>。需要先启动 Miusk 后端，默认连接 `http://127.0.0.1:8080`。

## 环境变量

| 变量 | 说明 |
| --- | --- |
| `MIUSK_API_URL` | 后端地址，默认 `http://127.0.0.1:8080` |
| `MIUSK_COOKIE_SECURE` | 设为 `true` 或 `false` 可强制指定 Cookie 的 Secure 属性，默认按请求协议判断 |

## 构建与检查

```bash
bun run typecheck:web
bun run build:web
```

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
