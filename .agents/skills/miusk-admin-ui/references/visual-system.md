# Miusk 后台视觉系统、排版与文案规范

本规范结合 **coss ui** 语义 Token、**Apple HIG** 清晰与克制原则、**OpenAI** 近单色极简美学，针对中英文混排的自托管音乐管理后台定制。

## 1. 排版系统（修复当前全局等宽灾难）

### 致命现状
`src/styles.css` 末尾当前存在 `html { @apply font-sans font-mono; }`，导致整站（包括所有中文、标题、按钮和正文）全部被强制渲染为等宽字体。

### 目标字体变量契约

```css
/* src/styles.css @theme inline */
--font-sans: 'Inter Variable', 'Inter', 'PingFang SC', 'HarmonyOS Sans SC', 'MiSans', 'Noto Sans SC', 'Microsoft YaHei UI', 'Hiragino Sans GB', ui-sans-serif, system-ui, sans-serif;
--font-heading: var(--font-sans);
--font-mono: 'Geist Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
```

```css
/* @layer base */
html {
  @apply font-sans;
  font-feature-settings: "cv02", "cv03", "cv04", "cv11";
}
```

- **中文字体策略**：不盲目引入几十 MB 的全量 Web 字体，用高质量现代无衬线系统回退栈（macOS 苹方、HarmonyOS/MiSans、Noto Sans SC、Windows 雅黑 UI）与 `Inter Variable`（拉丁字母与数字）自然对齐。
- **`font-mono` 使用白名单（仅限以下内容）**：
  - API Key / 前缀（`msk_...`）、Subsonic 应用密码明文
  - IP 地址、哈希值、ID、审计技术字段、协议路径（`/rest/*`）
  - 键盘快捷键 `<Kbd>`、代码块 `<code>`
  - **禁止**在用户名显示名、页面标题、中文表格列、普通描述文字、审计详情中文语句上滥用 `font-mono`。
- **等宽数字（`tabular-nums`）**：所有时间戳、用户数量、设备数、密钥数、页码、统计指标、时长、码率一律添加 `tabular-nums`，保证纵向扫读像精密仪器一样整齐。

### 字阶与字重节奏

| 用途 | Tailwind 类 | 说明 |
| --- | --- | --- |
| 页面主标题（H1） | `font-heading font-semibold text-2xl tracking-tight` | 每个页面仅一个，简短有力（2–6 个中文字） |
| 页面副标题 | `text-muted-foreground text-sm` | 1 行内说明页面目的，不超过 40 字 |
| 区块 / 卡片标题 | `font-semibold text-sm` 或 `text-base tracking-tight` | 克制字号，不喧宾夺主 |
| 表格正文 / 表单标签 | `text-sm` | 中文保持舒适可读性 |
| 辅助元信息 / 描述 | `text-muted-foreground text-xs` | 说明、提示、时间戳 |
| 侧栏分组标题 | `text-sidebar-foreground/70 font-medium text-xs` | 轻量分组，不用夸张全大写拉距 |
| KPI 主数字 | `font-semibold text-3xl tracking-tight tabular-nums` | OpenAI/Linear 式紧字距数字焦点 |

## 2. 表面层级与边界（告别盒中套盒）

coss ui 的高级感来自**柔和的底色差 + 极细半透明边框（`--alpha()`）+ 几乎不可察觉的高光边**，而不是厚阴影或层层套框：

| 层级 | Token / 样式 | 典型组件 |
| --- | --- | --- |
| L0 全局底布 / 侧栏 | `bg-sidebar`（略灰于白底） | `Sidebar` 区域、`inset` 外框 |
| L1 主工作画布 | `bg-background` | 主内容区、认证舞台 |
| L2 分组托盘 | `bg-muted/72`（`Frame` / `CardFrame` 外壳） | 表格容器、分组设置面板 |
| L3 悬浮数据面 | `bg-card` + 1px `--border` + `shadow-xs/5` | `Card`、`FramePanel`、`Table variant="card"` |
| L4 浮层交互面 | `bg-popover` + `shadow-lg/5` + `backdrop-blur-sm` | `Menu`、`Select`、`Popover`、`Dialog`、`CommandDialog` |

**硬规则**：
- **禁止** `Card` 里再嵌套带边框 `Card`；需要拆分内部子块时，使用 `Frame` + 多个 `FramePanel`，或使用单层 `Separator`（`bg-border`）和留白。
- **不要**把 `--alpha(...)` 改成 `color-mix()` 或 `rgba()`。
- **不要**用原始 Tailwind 色板（如 `bg-blue-500`、`text-gray-600`、`border-slate-200`）写业务样式，全部走语义 Token。

## 3. 色彩克制（OpenAI 单色纪律）

- **主色即中性色**：`--primary` 保持近黑（浅色模式）/ 近白（深色模式），主按钮清晰锐利，不需要紫色/蓝紫渐变或霓虹科技色。
- **彩色仅用于语义状态**：
  - `success`（翠绿）：已启用、正常、有效、成功
  - `warning`（琥珀）：后端不可达、需注意、未保存风险
  - `destructive` / `error`（红）：已禁用、已吊销、失败、危险操作
  - `info`（蓝）：管理员角色、关键提示、一次性凭据展示
- **徽章（Badge）克制**：
  - 表格中尽量少堆叠实心高亮徽章；普通属性（如普通用户角色、权限列表）优先用低调的文字、`secondary` 或 `outline`。
  - 在「全部状态」类密集列表中，可采用 `小圆点 + 文本`（如绿点 + 正常），仅对异常/待处理项强化存在感，一眼就能扫出问题。
  - **不要**把用户的 `permissions` 枚举数组直接铺成十几枚英文 `BADGE` 墙。

## 4. 间距与阅读宽度（留白即呼吸）

- **主内容容器**：
  - 表格 / 仪表盘页：`w-full max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8`
  - 表单 / 设置页：页面标题可随容器宽，**表单主体限制 `max-w-2xl`（单列）或左右分栏（左说明 240px + 右控件 `max-w-md`）**，严禁把输入框拉满 1200px 宽。
  - 认证页（`/login`、`/register`）：`max-w-sm` ~ `max-w-md`，上下留白充足。
- **垂直节奏**：
  - 页面级板块之间：`gap-6` 或 `gap-8`
  - 页眉标题与副标题：`gap-1`
  - 表单字段之间：`gap-4` ~ `gap-5`
  - 工具栏控件之间：`gap-2`
  - 优先使用父级 flex/grid `gap-*` 与逻辑方向 `ms-*` / `me-*` / `ps-*` / `pe-*`。

## 5. 暗色模式与质感细节

- `styles.css` 已完整定义 `:root` 与 `.dark` 变量，必须在根文档（`__root.tsx`）接线**无闪烁主题初始化脚本**（读取 `localStorage` 或 `prefers-color-scheme` 设置 `.dark` class），并提供 `浅色 / 深色 / 跟随系统` 切换。
- 图标风格统一使用 `lucide-react` 线框图标，保持统一描边视觉；不随意混入 Emoji 或实心图标。
- 过渡动效保持物理克制（`150ms–200ms ease-out`），遵循 `motion-reduce:transition-none` / `motion-reduce:animate-none`。

## 6. 文案语气规范（去开发期术语）

品位不只是像素，更是**文字**。面向管理员的 UI 应像成熟商业产品（Apple / OpenAI / Linear / 1Password），简洁、平实、尊重用户，**不泄露后端架构与协议细节**。

| ❌ 临时开发期文案（禁止） | ✅ 合格产品文案（推荐） |
| --- | --- |
| `当前会话由短效 JWT + Refresh Token 轮换（HttpOnly Cookie）协同保护。` | `账户状态与近期活动概览` |
| `来自 Ktor /api/v1/auth/me 的实时身份信息。` | `当前账户` |
| `共 3 个账户（需 ADMIN 角色与 USERS_MANAGE 权限）。` | `共 3 个账户`（需要说明时放简短提示，不写英文枚举） |
| `ADMIN` / `USER`（直接裸露） | `管理员` / `成员`（技术详情或下拉备注中才按需保留英文） |
| `Subsonic 应用密码（兼容 u + t + s / u + p）` | `Subsonic 应用密码` |
| `独立于主登录密码并使用 AES-256-GCM 加密存储，仅供 Symfonium、Feishin、音流等客户端连接 /rest/* 使用。` | `用于 Symfonium、Feishin、音流等音乐客户端连接。与主登录密码相互独立，可随时重置。` |
| `支持现代客户端 apiKeyAuthentication 扩展；仅可访问 /rest/* 协议端点，无法访问 Web 管理接口。` | `用于支持 API Key 登录的音乐客户端。仅限访问曲库与播放接口。` |
| `HTTP 403 · 权限不足` / `访问被路由守卫拒绝` | `无权访问此页面` / `当前账户没有查看此页面的权限，如需协助请联系管理员。` |
| `修改后将自动递增令牌版本并吊销所有其他设备会话` | `修改后，其他设备将需要重新登录。您的 Subsonic 客户端密码不受影响。` |
| `退出其他全部设备` / `踢下线` | `登出其他设备` / `移除` 或 `下线` |
| `密码修改成功，旧设备会话已全部失效，当前设备已自动切换为新会话。` | `密码已更新，其他设备已退出登录。`（通过 Toast 展示） |
