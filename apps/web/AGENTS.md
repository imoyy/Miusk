# Miusk Web Admin — Agent Guide (`apps/web`)

## 定位与技术栈

`@miusk/web` 是 Miusk 的管理后台前端，位于根仓库 Bun Workspaces 中：

- **框架**：TanStack Start `1.170.1` + TanStack Router + TanStack Query
- **构建 / 样式**：Vite 8 + Tailwind CSS v4
- **组件库**：`@coss/ui`（基于 `@base-ui/react`，已安装于 `src/components/ui/`；新增组件用 `bunx --bun shadcn@latest add @coss/<name>`，**严禁混入 Radix 原语**）
- **动态配色**：`@material/material-color-utilities` `^0.4.0`（官方 Monet 引擎，`specVersion: '2025'`，固定使用 `EXPRESSIVE`）
- **动效**：`motion`（`MotionProvider` 异步加载引擎，组件用 `m.*`；弹簧参数在 `src/lib/motion.ts`）
- **校验与图标**：Zod + Material Symbols Rounded（`unplugin-icons` + `@iconify-json/material-symbols`）
- **共享契约**：`@miusk/shared`（`workspace:*`）
- **同步歌词**：[包接口与样式](../../packages/lyrics/README.md)，由 `features/player/lyrics-drawer.tsx` 接入，样式从 `src/styles.css` 导入

## UI/UX 设计指导

开展前端界面工作时，先阅读 miusk-admin-ui Skill，按需读取其 references 下的说明。整体气质是活泼但克制，组件外观以 [component-style.md](../../.agents/skills/miusk-admin-ui/references/component-style.md) 为准。组件正在从 coss 默认样式逐步改为项目自维护，行为继续使用 Base UI；已自维护的组件不要再用 CLI 覆盖。

**写页面前先查 [“用哪个组件”](../../.agents/skills/miusk-admin-ui/references/component-style.md#用哪个组件)**：分区用 `PageSection`，设置项用 `SegmentedList`，数据用 `Table variant="segmented"`，单选用 `ConnectedButtonGroup`，颜色用 `ColorPicker`。

最容易做错的四点：

1. **页面要饱满**：不允许一整页只有一小块 Card 有内容、其余全空。去掉边框但内容仍缩在一角，同样不合格。能铺满页面的容器可以使用。
2. **替用户做决定**：指删去“从图片取色”这类意义不明的功能，不是删减现有功能。用途清楚的功能必须保留，想删去指导未点名的功能先问用户。
3. **说明只删废话**：删去复述标题的句子和技术术语，有用的说明直接显示，不藏进 Tooltip。
4. **切换控件不位移**：侧边栏切换按钮等控件在切换前后停在同一屏幕位置。

当前导航与权限约定见 [navigation-ia.md](../../.agents/skills/miusk-admin-ui/references/navigation-ia.md)。实现页面时，按实际需要查阅 [visual-system.md](../../.agents/skills/miusk-admin-ui/references/visual-system.md) 与 [page-archetypes.md](../../.agents/skills/miusk-admin-ui/references/page-archetypes.md)。

## 常用命令

建议在仓库根目录执行：

```bash
bun run dev:web        # 启动 Vite 开发服务（0.0.0.0:3000）
bun run build:web      # 生产构建（client + SSR）并生成 src/routeTree.gen.ts
bun run typecheck:web  # 校验歌词包、Web 和 Service Worker
bun run test:web       # 运行 Web 与歌词包测试，浏览器依赖见 README.md
```

- **依赖安装**：新增或升级依赖后，统一回到**仓库根目录**执行 `bun install`，确保锁文件只存在于根目录 `bun.lock`，**不要在 `apps/web` 下保留子 `bun.lock` / `bun.lockb`**。
- **路由生成**：新增/重命名 `src/routes/` 文件后，先执行 `bun run build:web`（或保持 `dev:web` 运行）刷新 `src/routeTree.gen.ts`，再运行 `bun run typecheck:web`。

## 目录结构

```text
apps/web/
├── components.json              # shadcn CLI + @coss registry 配置
├── package.json                 # @miusk/web
├── tsconfig.json                # strict + verbatimModuleSyntax + noUnusedLocals
├── vite.config.ts               # devtools + tailwindcss + tanstackStart + react
├── public/                      # 网站图标，更换方法见 README.md
└── src/
    ├── router.tsx               # TanStack Router + SSR Query 集成，默认的报错 / 404 / 加载页
    ├── styles.css               # Tailwind v4 + @coss/style 语义变量 + 字体导入
    ├── routeTree.gen.ts         # 自动生成的路由树（勿手改）
    ├── components/
    │   ├── color-picker.tsx     # 自维护取色器（ColorPicker / ColorSwatch）
    │   ├── icons/               # 自维护分段双色块定制图标（按 layout / navigation / appearance / media 分域）
    │   ├── ui/                  # 基础组件（coss 与自维护，清单见 component-style.md）
    │   ├── layout/              # 应用壳层组件（app-sidebar / command-palette / top-bar / page-section / auth-stage / auth-shapes / logo / route-fallbacks 等）
    │   └── settings/            # 设置页分区组件（appearance / profile / password / sessions / subsonic）
    ├── features/                # dashboard / library / music / player / component-demo
    ├── sw.ts                    # Serwist，静态资源缓存与离线回退
    ├── hooks/                   # 媒体查询与可撤销操作
    ├── lib/                     # utils / format / monet / color / theme / motion / loader-result / request-env 等工具
    ├── integrations/            # TanStack Query 与 motion 集成
    ├── server/
    │   ├── ktor-client.ts       # Ktor REST 请求封装与 KtorApiError
    │   ├── session.ts           # 双 HttpOnly Cookie（miusk_token / miusk_refresh_token）
    │   ├── authed-ktor.ts       # 鉴权请求、刷新会话与原始响应转发
    │   └── *.functions.ts       # auth / library / catalog / collection 的 Server Functions
    └── routes/
        ├── api/                 # 扫描 SSE、音频流、封面与头像
        ├── __root.tsx           # 根文档壳（body.relative + .isolate + ThemeProvider + ToastProvider）
        ├── index.tsx            # 入口分流
        ├── login.tsx            # 登录页
        ├── register.tsx         # 注册 / 首次管理员初始化页
        ├── forbidden.tsx        # 403 无权访问页
        ├── _authenticated.tsx   # 登录态布局路由 Guard 与侧边栏应用壳
        └── _authenticated/
            ├── dashboard.tsx    # 曲库、扫描、最近添加与收听统计
            ├── libraries.tsx    # 曲库与扫描管理
            ├── tracks.tsx       # 曲目列表
            ├── albums.* / artists.* / playlists.*  # 列表与详情
            ├── settings.tsx     # 外观与主题 / 个人资料 / 改密 / 设备会话 / Subsonic 凭据
            ├── admin.users.tsx  # 管理员用户 CRUD
            └── admin.audit.tsx  # 管理员审计日志
```

## TanStack Start 与服务端对接约定

1. **API 版本与导入**：
   - `@tanstack/react-start@1.170.1` 的 `createServerFn` 使用 **`.validator(...)`**（不要误写 `.inputValidator(...)`）。
   - `getCookie` / `setCookie` / `deleteCookie` / `getRequestHeader` / `getRequestProtocol` 统一从 `@tanstack/react-start/server` 导入。
   - **所有代码默认同构**：私有逻辑与后端请求放在服务端，普通请求走 `src/server/` 的 `createServerFn`，流式请求见下文，禁止在客户端直接读写 Cookie 或暴露服务端密钥。
2. **双 Cookie 会话与局域网 HTTP 兼容**：
   - `miusk_token`（短效 Access Token）+ `miusk_refresh_token`（轮换 Refresh Token）均为 HttpOnly Cookie。
   - `shouldUseSecureCookie()` 优先读取 `MIUSK_COOKIE_SECURE`（`true` / `false`），默认按 `X-Forwarded-Proto` 或请求协议自动判定，**不要写死 `NODE_ENV === 'production'`**，否则自托管局域网 HTTP 部署会导致 Cookie 被浏览器拒收。
   - 所有受保护 Server Function 统一走 `authenticatedKtorFetch`，遇 401 时自动调用 Ktor `/api/v1/auth/refresh` 轮换双 Cookie 并重试一次；仅当刷新令牌被明确拒绝时清空 Cookie；后端不可用时抛出 503，不当作退出登录。
   - 路由 loader 用 `unwrapResult`（`lib/loader-result.ts`）取数据，失败交给错误页，**不要用 0 或空数组代替**。
   - 后端地址通过 `MIUSK_API_URL` 配置（默认 `http://127.0.0.1:8080`）。
3. **模块组织与流式边界**：
   - 新增曲库、扫描、刮削、歌单、插件、播放器等业务模块优先按域聚拢在 `src/features/<domain>/`，`routes/` 保持薄壳。
   - 扫描 SSE 与音频直出使用 `routes/api/` 下的 `scans.events.ts` 和 `tracks.$id.stream.ts`，通过 `authenticatedRawFetch` 转发。保留取消信号、流式响应及音频的 Range 请求头、响应状态和范围头。
   - 播放器状态由 `features/player/player-context.tsx` 管理。队列可重复收录同一曲目，恢复时用队列索引区分。持久化由 `player-storage.ts` 与 `playback-writer.ts` 处理，恢复、媒体事件和自动切歌都不能抢走其他标签页的写入权。
4. **TypeScript 严格规则**：
   - `tsconfig.json` 开启了 `verbatimModuleSyntax: true`、`noUnusedLocals: true`、`noUnusedParameters: true`；纯类型导入必须使用 `import type`。
   - 新增或修改错误码展示时，优先复用 `@miusk/shared` 的 `formatLibraryError` / `formatAuthError` / `formatAuditEventType` 及 RBAC 辅助函数（`hasRole`、`hasPermission`）。

## `@coss/ui` 与样式避坑指南

- **安装组件**：`bunx --bun shadcn@latest add @coss/<name>`（`components.json` 已配置 `"@coss": "https://coss.com/ui/r/{name}.json"`）。
- **样式与字体**：
  - `src/styles.css` 中 **不要把 `--alpha(...)` 改成 `color-mix()` 或 `rgba()`**（这是合法的 Tailwind v4 语法）。
  - `geist` 包未导出 `.`，字体引入保持 `@import "geist/css/mono.css";` 与 `@import "@fontsource-variable/inter";`。
  - **`html` 全局字体必须是 `--font-sans`（配合中文无衬线回退栈），严禁再挂 `font-mono`**；等宽字体仅用于 Token、API Key、前缀、IP、哈希、端点路径和 `<kbd>`/`<code>`。
  - `src/routes/__root.tsx` 保持 `<body className="relative ...">` 与 `<div className="isolate min-h-dvh">` 包装，确保 Base UI Portal 层叠正常。
  - Monet 动态色彩改动需同步检查变量映射与主题初始化缓存，具体产品选项由 UI 设计判断决定。
  - 表单控件使用可访问的标签与错误关联。仅当用途或格式需要补充解释时添加 FieldDescription；按钮显式声明 type。
  - 对话框表单将标题与表单内容正确组合。菜单唤起的对话框作为菜单的兄弟节点受控渲染。异步确认期间由普通按钮承载提交。
  - Select 使用 items-first 组合并包含 SelectValue。装饰性图标使用 aria-hidden 属性。
  - 短暂操作反馈使用 Toast；持续且需要处理的状态留在页面。按内容需要使用 Empty 和 Skeleton，不要求附加重复说明文案。
  - 侧边抽屉使用项目现有的 Drawer 实现。
  - Dialog、AlertDialog 与 Drawer 的取消/关闭按钮使用 ghost 样式，outline 留给打开浮层的触发器或次级动作。
  - Dialog 内含表单时，DialogHeader 放在表单外，Form 使用 contents 布局包裹 DialogPanel 与 DialogFooter。
  - AlertDialog 异步确认使用普通 Button 承载 loading 状态，不用 AlertDialogClose 包裹异步提交。

## 当前待清理项

1. src/components/ui/sidebar.tsx 的局域网 HTTP Cookie 持久化需要保留特性检测与回退处理。
2. package.json 中的 TanStack Devtools 应放在开发依赖。
