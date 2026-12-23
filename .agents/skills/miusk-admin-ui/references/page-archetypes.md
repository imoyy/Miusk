# Miusk 页面原型蓝图与 coss Particle 映射

本文档为 `@miusk/web` 的 5 类核心页面提供标准结构与已核实的 `@coss` Particle 参考，确保新增页面与旧页重构在视觉和交互上保持高度统一。

获取任意 Particle 完整源码时，访问 `https://coss.com/ui/r/<particle-name>.json` 或使用 `coss-particles` Skill。

---

## 原型 1：全局应用壳（`/_authenticated.tsx`）

**结构**：
- `SidebarProvider`（注意修补 `cookieStore.set` 的非 HTTPS 兼容）
- 左侧 `Sidebar`（`variant="inset"` 或细边框 `collapsible="icon"`）：
  - `SidebarHeader`：品牌标识（精致单色 `MusicIcon` 容器 + `Miusk`）
  - `SidebarContent`：置顶 `概览` + 按 RBAC 显隐的 `SidebarGroup`（最多 2 层）
  - `SidebarFooter`：账户 `Menu` Trigger（头像首字母 `Avatar` + 显示名 + `@username`），菜单内含个人设置、Subsonic 凭据、主题切换、退出登录
- 右侧 `SidebarInset`：
  - `header`（`h-12`~`h-14`，sticky，底边细线 + 微模糊）：左 `SidebarTrigger` + `Separator` + `Breadcrumb`；右 `⌘K` 触发按钮 + 轻量主题切换按钮
  - `main`：渲染 `<Outlet />`，留白充足
- 全局挂载（可在 `__root.tsx`）：`ToastProvider` + `AnchoredToastProvider` + `CommandDialog`（`⌘K` / `Ctrl+K`）

**参考 Particles**：`p-command-1`、`p-breadcrumb-1`、`p-breadcrumb-2`、`p-drawer-11`、`p-toast-1`、`p-toast-2`

---

## 原型 2：概览仪表盘（`/dashboard`）

**目标**：打开后 2 秒内看清「我是谁、服务/账户是否健康、下一步常用去哪」，拒绝把 `/api/v1/auth/me` 字段像数据库表一样倾倒在屏幕中央。

**推荐布局**：
1. **Editorial Page Header**：问候语 + 简洁日期/角色副文案（如 `欢迎回来，管理员` / `管理账户、设备连接与系统安全`）。
2. **精简 KPI 指标条（3–4 列网格，`Frame` 或无重阴影细边卡）**：
   - 使用 `tabular-nums` 大字号数字 + 小标签 + 1 行状态/快捷链接。
   - 例如（仅展示后端真实有数据的指标，不伪造假数据）：当前身份与角色状态、活跃登录设备 / Subsonic 应用密码状态、活跃 API Key 数量、（管理员可见）账户总数 / 近期异常审计事件数。
3. **双栏主体（桌面 `lg:grid-cols-3`，2:1 比例）**：
   - 主列（2/3）：**快捷入口**（前往用户管理、查看审计日志、配置 Subsonic 客户端）或后续接入的**近期审计动态 / 曲库扫描状态**（精简时间线列表，不用重卡片）。
   - 侧列（1/3）：**账户摘要**（用户名、邮箱、最近登录、注册时间；权限改为折叠详情或简洁数量描述，不再平铺枚举徽章墙）。

**参考 Particles**：`p-frame-1`、`p-frame-3`、`p-frame-4`、`p-card-11`

---

## 原型 3：资源表格页（`/admin/users`、`/admin/audit` 及未来曲库/会话）

**目标**：高密度但绝对清爽、可扫描、可搜索、可恢复（空状态/错误/刷新齐全）。

**标准结构**：
1. **Page Header**：标题 + 简洁计数副标题 + 右侧单一主操作按钮（如 `创建用户`，无创建动作的审计页可放 `刷新` 次级按钮）。
2. **统一 `CardFrame` 容器**：
   - `CardFrameHeader` 或内嵌工具栏：左侧搜索框（`InputGroup` + 搜索图标 + 清除按钮）+ `Select` 筛选（角色 / 状态 / 结果）；右侧数量或刷新按钮。
   - `Table variant="card"`：
     - 表头文字低调（`text-muted-foreground text-xs`），不喧宾夺主。
     - 第一列为主标识（用户名/显示名可组合两行：粗体显示名 + 小号灰字 `@username`），减少列数、提高阅读效率。
     - 时间、计数列统一 `tabular-nums`；IP/前缀/ID 用 `font-mono text-xs text-muted-foreground`。
     - 操作列固定最右（`text-end`），≥3 个操作收进 `Menu`（`...` 按钮），行内最多保留 1 个高价值快捷操作。
   - **空状态**：无数据或筛选无匹配时，使用 `Empty`（`EmptyMedia variant="icon"` + `EmptyTitle` + `EmptyDescription` + 清除筛选/创建引导按钮）。
   - **分页栏**：数据量增长后置于底部 `CardFrameFooter` / `FrameFooter`（`Pagination` + 每页条数或结果范围）。
3. **叠加层（一律作为 `Menu` 的兄弟节点）**：
   - 创建 / 编辑表单：`Dialog`（桌面）或响应式 `Dialog` / `Drawer`；`DialogHeader` 在表单外，`<Form className="contents">` 包裹 `DialogPanel` + `DialogFooter`；取消按钮 `variant="ghost"`。
   - 查看长详情（如审计日志完整明细、User-Agent）：右侧 `Drawer`。
   - 删除 / 强制下线 / 吊销：`AlertDialog`，异步确认按钮用 `<Button loading={...} variant="destructive">`，**不要**用 `AlertDialogClose` 包裹异步操作。
4. **反馈**：成功/失败操作走 `toastManager.add(...)`；仅表单提交验证错误保留在 `Dialog` 内部 `Alert` 或 `FieldError`。

**参考 Particles**：`p-table-2`、`p-table-4`、`p-table-7`、`p-table-8`、`p-input-group-20`、`p-input-group-22`、`p-dialog-1`、`p-dialog-2`、`p-alert-dialog-1`、`p-empty-1`、`p-drawer-3`、`p-drawer-12`、`p-pagination-3`

---

## 原型 4：设置与凭据页（`/settings`）

**目标**：像 Apple 系统设置 / OpenAI Platform Settings / Linear Preferences 一样安静清晰，杜绝 1000px 长输入框与信息串扰。

**结构建议**：
- **URL 同步分区导航**：使用下划线 `Tabs`（`p-tabs-2` / `p-tabs-4` 垂直子导航）配合 TanStack Router `validateSearch` 的 `?tab=profile|security|sessions|subsonic`，刷新不丢位置。
  - 若未来设置项继续增多，桌面端推荐采用「左侧窄分类列表（`p-tabs-11`）+ 右侧内容区 `max-w-2xl`」的双栏设置布局。
- **表单行结构**：
  - 使用 `Frame` / `FramePanel` 分组，或左右分栏行（左：标题与 1 句说明；右：控件），**单行输入最大宽度不超过 `max-w-md`**。
  - 密码输入框配套显隐切换按钮（`p-input-9`）。
  - 保存按钮仅在表单有变更（dirty）或明确分区底部显示，结果通过 `toastManager` 提示（**修复当前 API Key 复制串写到 `subsonicFeedback` 的 Bug**）。
- **敏感凭据（Subsonic 应用密码 & API Key）**：
  - 一次性展示明文时使用克制的 `Alert` 或专用 `FramePanel` + `font-mono` 只读框 + 带完成态反馈的复制按钮（`p-button-35` / `p-button-36` + `anchoredToastManager`）。
  - 清晰标注「仅展示一次，关闭后无法再次查看」。
- **危险操作**：统一使用 `variant="destructive-outline"` 触发 + `AlertDialog` 二次确认。
- **外观设置（可选归入个人资料或独立外观区）**：使用视觉卡片单选（`p-radio-group-6`：浅色 / 深色 / 跟随系统）。

**参考 Particles**：`p-tabs-2`、`p-tabs-4`、`p-tabs-11`、`p-frame-3`、`p-input-9`、`p-button-35`、`p-button-36`、`p-toast-7`、`p-radio-group-6`

---

## 原型 5：认证与异常页面（`/login`、`/register`、`/forbidden`）

**目标**：克制、可信、零噪音，像打开一台精致的自托管音频设备控制台。

**结构**：
- 居中单色画布（可选极其克制的细微径向背景层次，**禁止**花哨紫蓝渐变/粒子特效）。
- 顶部独立轻量品牌标识（`MusicIcon` + `Miusk`），清晰的大号标题（`登录` / `初始化管理员账户` / `无权访问`）与 1 行简短副文案。
- 表单容器 `max-w-sm`（注册页 `max-w-md`），`Card` 圆角柔和、边界极细。
- 后端不可达或注册已关闭等阻断状态，用语义 `Alert` 清楚说明下一步怎么办（不要抛英文堆栈）。
- 底部轻量跳转链接（`已有账户？返回登录` / `首次运行？初始化管理员`），弱化次要操作视觉权重。
- `/forbidden` 遵循同样舞台，说明简洁友好，提供单一主按钮 `返回概览`。

**参考 Particles**：`p-card-2`、`p-card-3`、`p-input-9`
