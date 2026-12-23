---
name: miusk-admin-ui
description: >-
  Guides UI/UX architecture, rational backend navigation, visual taste,
  typography, surface layering, microcopy, and @coss/ui page composition for the
  Miusk Web Admin console (apps/web). Use whenever designing, building,
  refactoring, or reviewing pages, navigation shells, sidebars, headers, tables,
  forms, settings views, auth screens, empty/loading states, or styles in
  apps/web.
---

# Miusk Admin UI — Design & Navigation Playbook

本 Skill 定义 `@miusk/web`（Miusk 自托管音乐流媒体管理后台）的 UI/UX 品位、理性导航架构与 `@coss/ui` 落地规范。在修改 `apps/web/src/routes/**`、`src/styles.css` 或业务组件前，先按本流程做设计决策，再编写代码；涉及具体 Base UI / coss API 细节时，同步查阅 `coss` 与 `coss-particles` Skill。

## 三大设计基准（融合原则）

1. **coss ui（精密的工程工艺）**
   - 用分层中性表面（`bg-sidebar` / `bg-muted/72` + `Frame` / `CardFrame` + `bg-background` / `bg-card`）与 `--alpha()` 半透明细边框表达层次，而不是生硬实线与大阴影。
   - 优先使用 `src/components/ui/` 中已安装的 55+ 原语与官方 Particle 组合，拒绝手写下拉、弹窗、表格壳或混入 Radix。
2. **Apple HIG（Clarity / Deference / Depth）**
   - **清晰（Clarity）**：导航层级一眼可读，当前位置明确，数字/时间等宽对齐，操作后果可预期。
   - **克制让位（Deference）**：侧边栏与顶栏 Chrome 安静低饱和，永远服务于内容、数据表格与配置表单，不与内容抢注意力。
   - **空间深度（Depth）**：全局侧边栏**最多 2 层分组**；深层任务通过面包屑、页内 Tabs、右侧 `Drawer` / 模态 `Dialog` 就地展开，不动态篡改全局导航树。
3. **OpenAI Design Language（Radical Restraint）**
   - **近单色画布**：页面 95%+ 由中性灰阶构成；**彩色仅表达语义状态**（运行正常/警告/错误/关键提示），禁止装饰性渐变、花哨主色调或彩虹徽章墙。
   - **字阶与留白驱动秩序**：靠字号、字重、字距与充足负空间划分信息块，而不是给每三行内容都套一个 `Card`。
   - **人类可读的产品文案**：不把后端框架名、接口路径、HTTP 状态码、协议鉴权公式直接扔到主界面给管理员看。

## 参考规范（按需加载）

- **导航与信息架构**：[references/navigation-ia.md](./references/navigation-ia.md) — 可折叠侧边栏结构、2 层分组表、个人 vs. 系统分离、二级交互选型矩阵、RBAC 显隐规则、`⌘K` 与移动端适配。
- **视觉系统与文案**：[references/visual-system.md](./references/visual-system.md) — 中英混排字体栈（含修复全局 `font-mono`）、字阶与 `tabular-nums`、表面层次模型、色彩克制、间距/阅读宽度、暗色模式与文案改写对照。
- **页面原型与 Particle 映射**：[references/page-archetypes.md](./references/page-archetypes.md) — 应用壳、概览页、资源表格页、设置页、认证/错误页的蓝图与已核实的 `@coss` Particle 列表。

## 强制设计工作流（先设计，后写代码）

1. **定导航归属**：判断新功能属于「全局主域（侧栏）」还是「个人账户（侧栏底部菜单）」还是「页内二级分区（URL 同步 `Tabs`）」还是「对象详情/操作（`Drawer` / `Dialog` / `AlertDialog`）」。详见 `navigation-ia.md`。
2. **选页面原型**：归入 `page-archetypes.md` 中的一种原型（概览 / 资源表格 / 分区设置 / 认证舞台），保持全站页眉、间距与操作位完全一致。
3. **控表面层级**：检查容器嵌套深度——允许 `画布 → Frame/CardFrame → Panel/Table`，**严禁 `Card` 内再套带边框 `Card` 再套持久 `Alert`**。
4. **过排版与文案关**：确认中文使用无衬线回退栈、仅代码/密钥/IP/哈希用 `font-mono`、时间与计数加 `tabular-nums`；清理所有泄露后端实现的文案。
5. **选 coss 原语与反馈模式**：
   - 瞬态反馈（复制成功、保存、吊销）→ `toastManager` / `anchoredToastManager`
   - 持久重要警告（后端不可达、一次性密钥展示、危险区说明）→ `Alert`
   - 空数据 / 筛选无结果 → `Empty`
   - 加载占位 → `Skeleton`（不让整页白屏跳动）
   - 表格筛选 / 创建 → `CardFrameHeader` + 工具栏（搜索、状态筛选、刷新、主操作按钮）
6. **守住严格与无障碍约束**：
   - 装饰性图标加 `aria-hidden="true"`，不用数字 `size` prop。
   - 所有 `button` / `input` 显式写 `type`；弹窗/抽屉取消按钮用 `variant="ghost"`。
   - 从 `Menu` 唤起的 `Dialog` / `AlertDialog` 必须作为兄弟节点渲染。
   - `Select` 用 `items`-first 且含 `SelectValue`。
   - 保留 `body.relative` 与 `.isolate` 根包装。

## 绝不可犯的反模式（Anti-Taste Red Lines）

- ❌ 把所有导航项平铺塞进顶部单行 Header，或把个人设置与系统管理并列在同一排。
- ❌ 在 `html` 或正文/标题/中文上应用 `font-mono`。
- ❌ 页面顶部出现 `来自 Ktor /api/v1/auth/me`、`路由守卫`、`HTTP 403`、`JWT + Refresh Token`、`u + t + s` 等开发期术语。
- ❌ 满屏 `Badge` 墙或用 `Card` 套 `Card` 制造“仪表盘感”。
- ❌ 表单输入框在 1440px 宽屏上拉成 1000px 长条（未限制 `max-w-lg` / `max-w-2xl`）。
- ❌ 用持久页面内 `Alert` 当 Toast 使用，或用 `<td>暂无数据</td>` 替代 `Empty`。
- ❌ 在非 HTTPS 局域网 HTTP 环境中直接调用 `window.cookieStore.set`（无特性检测）或写死 HTTPS-only Cookie。
- ❌ 忽略暗色模式、移动端（390px）横向溢出或键盘焦点可见性。

## 完成前自检与验证

每次完成 UI 实现或重构后，按顺序检查：

1. **视觉与品味自查**：
   - 首屏是否安静、有呼吸感？去掉多余边框后是否更清晰？
   - 主操作按钮每区是否只有一个视觉重心（Primary）？其余退为 `outline` / `ghost`？
   - 侧边栏是否 ≤ 2 层且选中态清晰不刺眼？
   - 亮色与暗色模式下边框、文字对比度、选中态是否均和谐？
   - 1440px、1280px、390px 下无横向溢出与关键信息截断。
2. **代码与构建校验**（仓库根目录 PowerShell 5.1）：
   ```powershell
   bun run build:web
   bun run typecheck:web
   ```
   若修改了 `apps/web/src/routes/` 下文件，先 `bun run build:web` 刷新 `routeTree.gen.ts`，再跑 `bun run typecheck:web`。
3. **浏览器实景核验**（如果服务已启动或用户允许）：
   - 实际打开页面检查字体渲染（中文是否为无衬线、等宽仅限技术值）、侧边栏折叠、表格密度、弹窗/菜单/Toast 与暗色切换，确认没有控制台报错与 hydration 警告。
