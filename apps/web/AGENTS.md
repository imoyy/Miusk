# Miusk Web Admin — Agent Guide (`apps/web`)

## 定位与技术栈

`@miusk/web` 是 Miusk 的管理后台前端，位于根仓库 Bun Workspaces 中：

- **框架**：TanStack Start `1.170.1` + TanStack Router + TanStack Query
- **构建 / 样式**：Vite 8 + Tailwind CSS v4
- **组件库**：`@coss/ui`（基于 `@base-ui/react`，已安装于 `src/components/ui/`；新增组件用 `bunx --bun shadcn@latest add @coss/<name>`，**严禁混入 Radix 原语**）
- **动态配色**：`@material/material-color-utilities` `^0.4.0`（官方 Monet 引擎，`specVersion: '2025'`，默认 `RAINBOW`）
- **校验与图标**：Zod + `lucide-react`
- **共享契约**：`@miusk/shared`（`workspace:*`）

## UI/UX 设计指导

开展前端界面工作时，先阅读 miusk-admin-ui Skill，按需读取其 references 下的导航、视觉和页面结构说明。coss/Base UI 是实现组件的来源，不决定页面是否需要容器、说明文案或更多配置项。

核心方向是直接、安静、耐用。先识别用户要完成的事和必要信息，再选择最少的布局和交互。Card、Frame 与 CardFrame 都需要具体理由，设置页和普通表单默认采用开放画布。为常用路径给出产品判断和可信默认值，不把实现支持的所有选项全部暴露。能由标签、值或状态读出的说明文案删掉，必要补充使用 Tooltip；输入标签、验证错误、格式约束和重要操作后果保持清楚可见。

当前导航与权限约定见 [navigation-ia.md](../../.agents/skills/miusk-admin-ui/references/navigation-ia.md)。实现页面时，按实际需要查阅 [visual-system.md](../../.agents/skills/miusk-admin-ui/references/visual-system.md) 与 [page-archetypes.md](../../.agents/skills/miusk-admin-ui/references/page-archetypes.md)。

## 常用命令（Windows PowerShell 5.1）

建议在仓库根目录执行：

```powershell
bun run dev:web        # 启动 Vite 开发服务（0.0.0.0:3000）
bun run build:web      # 生产构建（client + SSR）并生成 src/routeTree.gen.ts
bun run typecheck:web  # 执行 tsc --noEmit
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
└── src/
    ├── router.tsx               # TanStack Router + SSR Query 集成
    ├── styles.css               # Tailwind v4 + @coss/style 语义变量 + 字体导入
    ├── routeTree.gen.ts         # 自动生成的路由树（勿手改）
    ├── components/
    │   ├── ui/                  # @coss/ui 原语组件
    │   ├── layout/              # 应用壳层组件（app-sidebar / command-palette / page-header / auth-stage 等）
    │   └── settings/            # 设置页分区组件（appearance / profile / password / sessions / subsonic）
    ├── hooks/                   # @coss 相关 hooks
    ├── lib/                     # utils / format / monet / theme 等工具
    ├── integrations/            # TanStack Query 集成
    ├── server/
    │   ├── ktor-client.ts       # Ktor REST 请求封装与 KtorApiError
    │   ├── session.ts           # 双 HttpOnly Cookie（miusk_token / miusk_refresh_token）
    │   └── auth.functions.ts    # createServerFn 认证/用户/会话/Subsonic/审计 RPC
    └── routes/
        ├── __root.tsx           # 根文档壳（body.relative + .isolate + ThemeProvider + ToastProvider）
        ├── index.tsx            # 入口分流
        ├── login.tsx            # 登录页
        ├── register.tsx         # 注册 / 首次管理员初始化页
        ├── forbidden.tsx        # 403 无权访问页
        ├── _authenticated.tsx   # 登录态布局路由 Guard 与侧边栏应用壳
        └── _authenticated/
            ├── dashboard.tsx    # 账户与系统概览
            ├── settings.tsx     # 外观与主题 / 个人资料 / 改密 / 设备会话 / Subsonic 凭据
            ├── admin.users.tsx  # 管理员用户 CRUD
            └── admin.audit.tsx  # 管理员审计日志
```

## TanStack Start 与服务端对接约定

1. **API 版本与导入**：
   - `@tanstack/react-start@1.170.1` 的 `createServerFn` 使用 **`.validator(...)`**（不要误写 `.inputValidator(...)`）。
   - `getCookie` / `setCookie` / `deleteCookie` / `getRequestHeader` / `getRequestProtocol` 统一从 `@tanstack/react-start/server` 导入。
   - **所有代码默认同构**：私有逻辑与后端请求必须放在 `createServerFn`（`src/server/`）内，禁止在客户端直接读写 Cookie 或暴露服务端密钥。
2. **双 Cookie 会话与局域网 HTTP 兼容**：
   - `miusk_token`（短效 Access Token）+ `miusk_refresh_token`（轮换 Refresh Token）均为 HttpOnly Cookie。
   - `shouldUseSecureCookie()` 优先读取 `MIUSK_COOKIE_SECURE`（`true` / `false`），默认按 `X-Forwarded-Proto` 或请求协议自动判定，**不要写死 `NODE_ENV === 'production'`**，否则自托管局域网 HTTP 部署会导致 Cookie 被浏览器拒收。
   - 所有受保护 Server Function 统一走 `authenticatedKtorFetch`，遇 401 时自动调用 Ktor `/api/v1/auth/refresh` 轮换双 Cookie 并重试一次；失败则清空 Cookie。
   - 后端地址通过 `MIUSK_API_URL` 配置（默认 `http://127.0.0.1:8080`）。
3. **模块组织与流式边界**：
   - 新增曲库、扫描、刮削、歌单、插件、播放器等业务模块优先按域聚拢在 `src/features/<domain>/`，`routes/` 保持薄壳。
   - SSE 扫描/同步进度流与 HTTP Range 音频直出不要塞进 `createServerFn`，应通过 TanStack Start raw API route 或同源反向代理对接 Ktor。
4. **TypeScript 严格规则**：
   - `tsconfig.json` 开启了 `verbatimModuleSyntax: true`、`noUnusedLocals: true`、`noUnusedParameters: true`；纯类型导入必须使用 `import type`。
   - 新增或修改错误码展示时，优先复用 `@miusk/shared` 的 `formatAuthError` / `formatAuditEventType` 及 RBAC 辅助函数（`hasRole`、`hasPermission`）。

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
2. hooks/use-composer-editor.ts 与 lib/composer-*.ts 为脚手架残留；package.json 中的 TanStack Devtools 应放在开发依赖。
