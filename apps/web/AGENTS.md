# Miusk Web Admin — Agent Guide (`apps/web`)

## 定位与技术栈

`@miusk/web` 是 Miusk 的管理后台前端，位于根仓库 Bun Workspaces 中：

- **框架**：TanStack Start `1.170.1` + TanStack Router + TanStack Query
- **构建 / 样式**：Vite 8 + Tailwind CSS v4
- **组件库**：`@coss/ui`（基于 `@base-ui/react`，已安装于 `src/components/ui/`；新增组件用 `bunx --bun shadcn@latest add @coss/<name>`，**严禁混入 Radix 原语**）
- **校验与图标**：Zod + `lucide-react`
- **共享契约**：`@miusk/shared`（`workspace:*`）

## UI/UX 设计宪法（强制遵循）

> **在进行任何页面、布局、导航、样式、表单、表格、文案或交互改造前，必须先激活并阅读 [miusk-admin-ui](../../.agents/skills/miusk-admin-ui/SKILL.md) Skill**（及其 `references/` 下的导航架构、视觉系统与页面原型规范），并在需要核对组件 API 时同时参考 `coss` / `coss-particles` Skill。

设计品位融合三大官方基准，核心目标是**克制、精密、安静、高效**：

1. **coss ui（工艺与组件秩序）**：使用语义 Token、`--alpha()` 清晰边框、分层表面（`Sidebar` / `Frame` / `CardFrame` / `Popover`）与 Base UI 原生组合，拒绝手写魔改弹窗/菜单与“盒中套盒”的卡片堆砌。
2. **Apple HIG（Clarity / Deference / Depth）**：侧边栏严格限制 **最多 2 层层级**；导航 Chrome 保持低饱和退后，把舞台让给数据与操作；钻取上下文通过面包屑、页内 Tabs、右侧 `Drawer` / `Dialog` 完成，避免全局导航来回跳变。
3. **OpenAI Design Language（Radical Restraint）**：近乎单色的中性画布，**颜色只承载语义**（成功/警告/危险/信息），拒绝装饰性渐变与花哨配色；依靠字体层级、字重、字距与留白建立秩序，而非到处画边框；文案直白专业，不向用户泄露后端实现细节。

### 理性导航架构（替代临时顶部平铺导航）

自托管音乐流媒体后端后续会持续扩展（曲库、扫描/转码、播放器/客户端、用户与权限、API Key、审计日志、系统设置、插件等）。**禁止继续在顶部 Header 平铺所有页面按钮**，统一收敛为：

- **全局壳（`/_authenticated`）**：可折叠左侧 `Sidebar`（支持桌面图标折叠与移动端 `Drawer` 抽屉，最多 2 层分组），顶部仅保留极简上下文栏（折叠触发器 + 面包屑 + `⌘K` 命令面板入口 + 主题切换/轻量操作）。
- **个人与系统分离**：**个人设置**（资料、密码、登录设备、个人 Subsonic 应用密码 / API Key）收口到**侧栏底部账户菜单**；**系统管理**（用户管理、审计日志及未来系统配置/曲库/插件）放在主侧栏分组内，按 RBAC 权限显隐。
- **页内二级导航**：使用 URL 同步的 `Tabs`（`?tab=...`）或 `SegmentedControl`；详情/轻量编辑优先右侧 `Drawer`，聚焦表单使用 `Dialog`，高危确认使用 `AlertDialog`。
- **认证与错误页（`/login`、`/register`、`/forbidden`）**：独立居中单色画布，不渲染后台侧边栏。

完整信息架构表、组件选型矩阵与页面原型见 `.agents/skills/miusk-admin-ui/references/`：
- [navigation-ia.md](../../.agents/skills/miusk-admin-ui/references/navigation-ia.md) — 导航结构、RBAC 显隐与二级交互选型
- [visual-system.md](../../.agents/skills/miusk-admin-ui/references/visual-system.md) — 排版（含中文字体回退）、色彩表面层级、留白与文案规范
- [page-archetypes.md](../../.agents/skills/miusk-admin-ui/references/page-archetypes.md) — 壳层、概览、表格、设置、认证页原型与 coss Particle 映射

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
    │   └── settings/            # 设置页分区组件（profile / password / sessions / subsonic）
    ├── hooks/                   # @coss 相关 hooks
    ├── lib/                     # utils / format / theme 等工具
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
            ├── settings.tsx     # 个人资料 / 改密 / 设备会话 / Subsonic 凭据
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
- **组件组合规范**：
  - 表单控件一律使用 `Field` + `FieldLabel` + `Input`（显式声明 `type`）+ `FieldDescription` / `FieldError`；按钮显式声明 `type="button"` / `type="submit"`。
  - `Dialog` 内含表单时：`DialogHeader` 放在表单外，`<Form className="contents">` 仅包裹 `DialogPanel` + `DialogFooter`。
  - `Dialog` / `AlertDialog` / `Drawer` 的取消/关闭按钮统一使用 `variant="ghost"`；`variant="outline"` 留给打开叠加层的触发器或次级按钮。
  - 从 `Menu` 打开的 `Dialog` / `AlertDialog` 必须作为 `Menu` 的**兄弟节点**受控渲染，禁止嵌套在 `MenuPopup` 内。
  - `AlertDialog` 的异步确认按钮使用普通 `<Button loading={...}>`，不要用 `AlertDialogClose` 包裹异步提交。
  - `Select` 采用 `items`-first 模式，触发器内必须包含 `SelectValue`。
  - 轻量操作反馈（复制成功、保存成功、吊销完成等）优先使用 `@/components/ui/toast` 的 `toastManager` / `anchoredToastManager`（需在根壳挂载 `ToastProvider` / `AnchoredToastProvider`），而非在页面或卡片内堆积持久 `Alert`；空数据态统一使用 `@/components/ui/empty` 的 `Empty` 组件，加载态使用 `Skeleton`。
  - 装饰性图标加 `aria-hidden="true"`，不使用数字 `size` prop。
  - 业务代码中新增侧边/边缘抽屉一律使用 `Drawer`，不要引入已废弃的 `Sheet`。

## 当前待清理项

1. **`__root.tsx` 无条件渲染 Devtools**：`<TanStackDevtools>` 应按 `import.meta.env.DEV` 控制。
2. **`sidebar.tsx` 局域网 HTTP 隐患**：`src/components/ui/sidebar.tsx` 如直接调用 `cookieStore.set(...)`，在非 HTTPS 局域网 HTTP 环境下会报错，需保留降级处理。
3. **模板残留与依赖归类**：`hooks/use-composer-editor.ts` 与 `lib/composer-*.ts` 为脚手架残留；`package.json` 中 `@tanstack/*devtools*` 应放在 `devDependencies`。
