# 组件风格

## 用哪个组件

以下组件已经实现。遇到对应场景必须使用它们，不要另写样式或改用右列的旧做法。示例见[用法示例](#用法示例)。

| 场景 | 使用 | 不要用 |
| --- | --- | --- |
| 页面分区（左标题、右内容） | `PageSection`（`components/layout/page-section`） | 用 `CardFrame` 包住分区，或限宽后靠左 |
| 页面标题与顶栏 | `TopBar`（`components/layout/top-bar`） | 自写 `<header>`、`Breadcrumb`、正文大标题 |
| 设置项、简单列表 | `SegmentedList`（`ui/segmented-list`），行组件见下 | `Card` 内的 `Field` 堆叠、`Separator` 分行 |
| ├ 点整行打开弹窗或跳转 | `SegmentedListActionItem` | 行尾单独放“编辑”按钮 |
| ├ 开关 | `SegmentedListSwitchItem` | 自行拼接 `Label` 与 `Switch` |
| └ 静态信息，或右侧放按钮组、颜色 | `SegmentedListItem` | |
| 多列数据 | `Table variant="segmented"`（`ui/table`） | `CardFrame` 加 `Table variant="card"` |
| ├ 点整行的主要动作 | `TableRowAction`，放在主列单元格内 | `<tr onClick>`、行尾“查看”按钮 |
| └ 行尾“…”菜单 | 用 `TableRowControls` 包住菜单触发器 | |
| 几个选项里选一个 | `ConnectedButtonGroup` 与 `ConnectedButtonGroupItem`（`ui/button-group`） | `SegmentedControl`、`ToggleGroup` |
| 一组相关动作 | `ButtonGroup`（`ui/button-group`） | 散放的按钮、`Group` 拼接 |
| 单个按钮 | `Button`（`ui/button`） | 自定义高度和圆角的 `<button>` |
| 搜索栏 | `InputGroup variant="pill"`（`ui/input-group`） | 细边框方角搜索框 |
| 文本输入 | `Input`（`ui/input`） | |
| 下拉选择 | `Select`（`ui/select`） | |
| 状态标签 | `Badge`（`ui/badge`） | 矩形小圆角标签 |
| 空状态 | `Empty`（`ui/empty`） | 叠放斜角边框小方块 |
| 复制按钮 | `CopyButton`（`components/layout/copy-button`，默认 `secondary`） | |
| 列表外的开关 | `Switch`（`ui/switch`） | `Checkbox` 充当开关 |
| 选择颜色 | `ColorPicker`（`components/color-picker`） | `<input type="color">` |
| 预设颜色圆点 | `ColorSwatch`（`components/color-picker`） | |
| 侧边栏开合 | `SidebarTrigger`，已放在 `AppSidebar` 头部 | 在桌面端顶栏再放一个 |
| 查看详情 | `Drawer`（`ui/drawer`），右侧 `variant="inset"`，内容用 `SegmentedList` | `dl` 或 `Separator` 分行 |
| 编辑表单 | `Dialog`（`ui/dialog`） | 灰底或带分隔线的页脚 |
| 无法挽回的确认 | `AlertDialog`（`ui/alert-dialog`） | |
| 表单报错、需要留在页面上的提示 | `Alert`（`ui/alert`），首个子元素放图标 | 细边框提示条、用 toast 报表单错误 |
| 图标按钮的名称 | `Tooltip`（`ui/tooltip`） | 用它放必要说明 |
| 点开的小面板 | `Popover`（`ui/popover`） | 用它放菜单或表单 |
| 弹出菜单与层叠子菜单 | `Menu`、`MenuSub`（`ui/menu`） | |
| 短暂的结果反馈 | `toastManager.add`（`ui/toast`），`type` 决定图标与颜色 | 自写浮层，或给整条提示铺状态色 |
| 可撤销的轻量操作 | `useUndoableAction`（`hooks/use-undoable-action`） | 弹出确认框或已提交后仍显示“撤销” |
| 品牌图形 | `Logo`（`components/layout/logo`） | 图标库里的音符 |
| 定制分段双色块图标 | `@/components/icons`（按 `layout` / `navigation` / `appearance` / `media` 分域，24×24 无描边双色块，状态动效用 `ICON_MOTION`） | 细描边多元素方框图标 |
| 404、加载失败、加载中 | `route-fallbacks`（`components/layout/route-fallbacks`），已在路由中默认启用 | 各页面自写报错文字 |
| 认证与阻断页分屏 | `AuthStage`（`components/layout/auth-stage`） | 居中小卡片 |

- `ui/` 与 `layout/` 均位于 `apps/web/src/components/`，`hooks/` 位于 `apps/web/src/hooks/`。
- 现有页面还没有全部换成这些组件。改到某个页面时一并替换，旧写法不能作为参考。

## 目标气质

活泼但克制。活泼来自带主题色的底、饱满的色块、大外角配小内角、按下时有弹性的形状变化。克制来自清楚的对齐、统一的间距、稳定的布局和安静的静止状态。

- 参考 Linear 的秩序与 Material 3 Expressive 的色彩和形状，浓度偏向后者。Linear 单独使用过于单调，M3 Expressive 照搬则过于奔放。
- **Google 的规范只作数值参考，不是审美标准。** 官方做法不好看时不必遵守，以本文件和用户给出的参考图为准。
- 一个区域只有一个最强色块，留给主操作或选中项。不同时使用多种鲜艳色相。
- 不靠边框和阴影分层，靠底色深浅区分。

## 颜色角色

| 用途 | 类名 | Material 角色 |
| --- | --- | --- |
| 页面底色 | `bg-background` | `surfaceContainer` |
| 列表项、表格行、面板、弹层 | `bg-card`、`bg-popover` | `surfaceBright` |
| 选中项 | `bg-selected text-selected-foreground` | `primaryContainer` / `onPrimaryContainer` |
| 主按钮、开启的开关 | `bg-primary text-primary-foreground` | `primary` / `onPrimary` |
| 次要按钮、未选中的按钮组项 | `bg-secondary` | `primary` 的半透明叠色 |
| 次要说明、图标 | `text-muted-foreground` | `onSurfaceVariant` |

映射集中在 `lib/monet.ts` 的 `generateMonetCssVars`，关闭动态色彩时的中性配色在 `styles.css`，两处保持同样的深浅关系。组件里不写死颜色。

## 分段列表

设置项和简单列表的标准样式。每一行是独立色块，整组看起来仍是一个整体。

```text
分组标题
╭──────────────────────────────────────╮  外角 20px
│ ◐  外观模式          [浅色|深色|系统] │
├──────────────────────────────────────┤  行距 2px，内角 4px
│ ◆  动态色彩                     (●✓) │
│    界面颜色跟随主题色                 │
╰──────────────────────────────────────╯
```

- 行间距 2px，露出页面底色。不画分隔线，不加边框，不把每行做成彼此远离的独立大圆角卡片。
- 首行上方两角和末行下方两角用大圆角，其余为 4px。只有一行时四角都是大圆角。
- 行内从左到右：图标、标题与说明、右侧控件或状态。标题用正文字号并稍加重，说明小一号且颜色较浅。
- 单行最小高度 56px，两行 72px，左右内边距 16px。说明较长时自然换行增高。
- 可点击的行整行响应：悬停时叠一层淡色并把圆角放大到 12px，按下或选中时变为 16px。
- 开关行点整行即可切换。开启时为主题色实底并显示勾图标，关闭时为描边（默认不显示叉图标，可通过 `showUncheckedIcon` 开启）。

## 分段表格

用户管理、审计日志等多列数据使用分段行，但保留表头和列对齐。

- 行与行间距 2px，首末行大外角、内角 4px，规则同分段列表。圆角加在行首和行尾单元格上，保留语义化的 `<table>`。
- 比设置列表紧凑，行高 44–52px。表头不加底色，文字小而浅。
- 用户名、邮箱等长度不定的内容要限宽截断，并用 `title` 提供全文。窄屏先隐藏次要列，不出现横向滚动。
- 点整行执行最常用的动作（编辑用户、查看详情），其余动作放进行尾“…”菜单。不另设“查看”按钮。
- 行内仍须有可用键盘聚焦的入口（例如把主列文字做成按钮），不能只在 `<tr>` 上绑定点击。点菜单不触发整行动作。

## 按钮组

两个以上相关按钮放在一起时使用按钮组，不散放，也不用灰底滑块式的分段控件。

- **连接式**：用于单选或多选，例如外观模式、对比度、结果筛选。按钮间距 2px，整组两端全圆，内角 8px。按下时内角缩为 4px，选中项变为全圆胶囊并换成选中色。选中不改变相邻按钮的宽度。
- **标准式**：用于一组相关动作。间距 8px，按下的按钮略微变宽，相邻按钮随之收窄，整组总宽不变。
- 组内按钮大小一致，保持单行。放不下时收进菜单。全部是普通动作、没有选中状态时，不用连接式。

## 按钮

- 默认高度 40px，全圆角。工具栏用 `size="sm"`（32px），表格行内的图标按钮用 `size="icon-sm"`。
- 按下时圆角收小到 8–12px，松开后弹回。
- 主按钮用默认变体，次要按钮用 `secondary`，取消用 `ghost`，删除用 `destructive`，列表内的吊销等轻量危险操作用 `destructive-outline`。少用 `outline`。

## 菜单

弹出菜单与层叠展开子菜单统一使用 `src/components/ui/menu.tsx`：

- 外层容器 `rounded-[24px]`、`p-1.5`、`gap-0.5`；菜单项为同心圆角 `rounded-[18px]`，按下时收小到 `10px`（`duration-250 ease-spring`）。
- `MenuRadioItem` 与默认 `MenuCheckboxItem` 的对勾放在右侧，选中项使用 `bg-selected text-selected-foreground` 主题色胶囊底。`MenuCheckboxItem` 的 `variant="switch"` 使用与 `ui/switch.tsx` 一致的小开关。
- `MenuSubTrigger` 默认 `openOnHover={false}`，点击或键盘触发后展开层叠子菜单；`MenuSubPopup` 以略宽、更高阴影的 `rounded-[24px]` 卡片就地盖在触发行上，顶部渲染可点击的标题栏（带向下的箭头）用于收起当前子菜单。`MenuSub` 自动复用直接子级 `MenuSubTrigger` 的内容，也可通过 `header` 覆盖或传 `false` 隐藏。

## 浮层与提示

所有浮层使用 `bg-popover`、`border-border/70` 细描边和柔和阴影，不加内侧高光线。圆角随尺寸递减：

| 组件 | 圆角 | 阴影 |
| --- | --- | --- |
| `Dialog`、`AlertDialog`、`Drawer` | 28px | `shadow-xl/14` |
| `Popover`、`Menu`、toast | 24px | `shadow-lg/10` |
| `Tooltip` | 12px | `shadow-md/10` |

- 弹窗、确认框和抽屉的页脚与内容同底色，不加分隔线。手机上弹窗贴底，只保留上方两个大圆角。
- 抽屉底色与列表行同色，`DrawerPanel` 已把其中的行底色换成页面底色，分段列表直接放入即可。短内容放 `trailing`，长文本放 `description`。
- `Alert` 圆角 20px，浅状态色底加圆形图标，不加边框。只有一句话时省略 `AlertTitle`。toast 用同样的圆形图标，但底色保持 `bg-popover`。

## 动效

- 只给状态变化加弹性：按下、选中、开关、按钮组切换。以圆角和颜色变化为主。
- 按下时的圆角、颜色变化用 CSS `duration-250 ease-spring`。位移、旋转、缩放、变形这类可能中途反向的状态变化用 `motion`，参数取自 `src/lib/motion.ts`，不在组件里另写数值。
- 普通页面和组件使用 `motion/react-m` 的 `m.*`。`motion.*` 会把整个动画引擎打进首屏，已由 `MotionProvider` 的 `strict` 禁止。
- 页面切换、列表加载不做入场动画。弹窗和抽屉只用简短过渡，不回弹。
- 认证页右侧图形是唯一可以夸张弹动的地方，只在点击后动。
- 静止的内容不动，动效不得推动周围布局。`prefers-reduced-motion` 下只保留颜色变化。

## Color picker

项目自行维护的通用组件，取代浏览器原生的 `<input type="color">`，位于 `src/components/color-picker.tsx`，颜色换算在 `src/lib/color.ts`。点击圆点打开弹层，自上而下：

1. **饱和度与明度面板**：圆角矩形，圆形手柄指示当前颜色。
2. **滑条区**：左侧为吸管按钮，右侧为胶囊形色相滑条，下方可选透明度滑条（棋盘格底）。
3. **数值行**：格式下拉（Hex、RGB、HSL）与对应的数值输入，启用透明度时末尾增加百分比输入。
4. **分隔线与收藏颜色**：小圆角方块，末尾的虚线“+”把当前颜色加入收藏，收藏保存在本机。当前颜色已收藏时变为“−”，点击取消收藏。

约定：

- 透明度由 `alpha` 参数控制，默认关闭。关闭时滑条和百分比输入都不渲染，输出不带透明度。主题色不启用它，因为透明度不影响配色生成。
- 吸管依赖浏览器的 `EyeDropper` API，仅部分浏览器支持，且要求 HTTPS 或 localhost。不可用时隐藏按钮，滑条占满整行。
- 面板和滑条支持键盘方向键调整，并有可访问名称。拖动时实时更新颜色。
- 组件只处理颜色值，不包含主题逻辑。颜色与圆角使用语义 Token，适配深浅主题。

## 组件维护

目标是外观、变体和动效全部由项目自己定义，焦点管理、键盘操作和弹层定位等行为继续使用 Base UI。

- 这是渐进过程，随用户的需要逐个改写。已自维护：`button`、`button-group`、`switch`、`input`、`input-group`、`select`、`kbd`、`command`、`empty`、`badge`、`segmented-list`、`table`、`sidebar`、`menu`、`color-picker`、`page-section`、`top-bar`、`toast`、`dialog`、`alert-dialog`、`drawer`、`alert`、`tooltip`、`popover`。其余沿用 coss，用到时再改。
- 不主动一次性重写全部组件。改到某个页面时，只改写该页面用到且本文件已有规则的组件。
- 已自维护的组件不再用 shadcn CLI 覆盖。直接改 `src/components/ui/` 中的文件，不在外面再包一层。

## 用法示例

设置分区：

```tsx
<PageSection title="外观">
  <SegmentedList>
    <SegmentedListItem
      icon={<MoonIcon />}
      title="外观模式"
      trailing={
        <ConnectedButtonGroup aria-label="外观模式" onValueChange={setTheme} value={theme}>
          <ConnectedButtonGroupItem value="light">浅色</ConnectedButtonGroupItem>
          <ConnectedButtonGroupItem value="dark">深色</ConnectedButtonGroupItem>
        </ConnectedButtonGroup>
      }
    />
    <SegmentedListSwitchItem
      checked={monet.enabled}
      onCheckedChange={(enabled) => setMonet({ enabled })}
      title="动态色彩"
    />
    <SegmentedListActionItem
      description={user.displayName}
      onClick={() => setNameDialogOpen(true)}
      title="显示名称"
    />
  </SegmentedList>
</PageSection>
```

`SegmentedListActionItem` 跳转页面时传入 `render={<Link to="…" />}`。

数据表格：

```tsx
<Table variant="segmented">
  <TableHeader>…</TableHeader>
  <TableBody>
    <TableRow>
      <TableCell>
        <TableRowAction onClick={() => openEditor(user)}>{user.username}</TableRowAction>
      </TableCell>
      <TableCell className="text-end">
        <TableRowControls>{/* “…”菜单 */}</TableRowControls>
      </TableCell>
    </TableRow>
  </TableBody>
</Table>
```

颜色选择：

```tsx
<ColorPicker label="自定义主题色" onValueChange={setColor} value={color} />
<ColorPicker alpha label="叠加颜色" onValueChange={setColor} value={color} /> {/* 输出 #rrggbbaa */}
```
