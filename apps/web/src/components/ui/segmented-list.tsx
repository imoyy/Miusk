import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import * as React from "react";
import { Switch, type SwitchPrimitive } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

// 内角通过 --inner 变化，整组的外角始终不变。
const rowClassName =
  "relative flex min-h-14 w-full items-center gap-4 rounded-(--inner) bg-card px-4 py-2.5 text-card-foreground transition-[border-radius,background-color,color] duration-250 ease-spring [--inner:4px] in-[li:first-child]:rounded-t-[20px] in-[li:last-child]:rounded-b-[20px] motion-reduce:transition-colors";

const interactiveClassName =
  "cursor-pointer hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_5%)] hover:[--inner:12px] active:[--inner:16px]";

export function SegmentedList({
  className,
  ...props
}: React.ComponentProps<"ul">): React.ReactElement {
  return (
    <ul
      className={cn("flex w-full flex-col gap-0.5", className)}
      data-slot="segmented-list"
      {...props}
    />
  );
}

interface RowContentProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
}

function RowIcon({ icon }: Pick<RowContentProps, "icon">) {
  if (!icon) return null;
  return (
    <span
      aria-hidden="true"
      className="flex size-6 shrink-0 items-center justify-center text-muted-foreground in-data-selected:text-selected-foreground/85 [&_svg:not([class*='size-'])]:size-5"
    >
      {icon}
    </span>
  );
}

const titleClassName = "font-medium text-sm";
const descriptionClassName =
  "text-muted-foreground text-sm in-data-selected:text-selected-foreground/80";

export interface SegmentedListItemProps extends RowContentProps {
  /** 右侧的状态文字或控件，例如 ConnectedButtonGroup。 */
  trailing?: React.ReactNode;
  className?: string;
}

/** 静态行，或右侧自带控件的行。 */
export function SegmentedListItem({
  icon,
  title,
  description,
  trailing,
  className,
}: SegmentedListItemProps): React.ReactElement {
  return (
    <li data-slot="segmented-list-item">
      <div className={cn(rowClassName, "flex-wrap sm:flex-nowrap", className)}>
        <RowIcon icon={icon} />
        {/* 窄屏下保留最小宽度，放不下时右侧控件换到下一行，而不是把标题挤成竖排 */}
        <div className="flex min-w-24 flex-1 flex-col gap-0.5 sm:min-w-0">
          <span className={titleClassName}>{title}</span>
          {description && (
            <span className={descriptionClassName}>{description}</span>
          )}
        </div>
        {trailing && (
          <div className="flex max-w-full flex-wrap items-center gap-2 text-muted-foreground text-sm sm:shrink-0 sm:flex-nowrap">
            {trailing}
          </div>
        )}
      </div>
    </li>
  );
}

export interface SegmentedListActionItemProps
  extends Omit<useRender.ComponentProps<"button">, "title">,
    SegmentedListItemProps {
  selected?: boolean;
}

/** 整行可点，例如打开弹窗。跳转页面时传入 render={<Link … />}。 */
export function SegmentedListActionItem({
  icon,
  title,
  description,
  trailing,
  selected = false,
  className,
  render,
  ...props
}: SegmentedListActionItemProps): React.ReactElement {
  const titleId = React.useId();
  const descriptionId = React.useId();

  const defaultProps = {
    "aria-describedby": description ? descriptionId : undefined,
    "aria-labelledby": titleId,
    // 点击区域覆盖整行；右侧控件浮在其上，不会触发整行动作。
    className:
      "cursor-pointer text-start outline-none after:absolute after:inset-0 after:rounded-[inherit]",
    "data-slot": "segmented-list-action",
    id: titleId,
    type: render ? undefined : ("button" as const),
    children: title,
  };
  const action = useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });

  return (
    <li data-slot="segmented-list-item">
      <div
        className={cn(
          rowClassName,
          "has-[[data-slot=segmented-list-action]:hover]:bg-[color-mix(in_srgb,var(--card),var(--foreground)_5%)] has-[[data-slot=segmented-list-action]:active]:[--inner:16px] has-[[data-slot=segmented-list-action]:hover]:[--inner:12px] has-[[data-slot=segmented-list-action]:focus-visible]:ring-2 has-[[data-slot=segmented-list-action]:focus-visible]:ring-ring has-[[data-slot=segmented-list-action]:focus-visible]:ring-inset has-[[data-slot=segmented-list-action]:disabled]:opacity-50",
          selected &&
            "rounded-[20px] bg-selected text-selected-foreground has-[[data-slot=segmented-list-action]:hover]:bg-selected",
          className,
        )}
        data-selected={selected ? "" : undefined}
      >
        <RowIcon icon={icon} />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span className={titleClassName}>{action}</span>
          {description && (
            <span className={descriptionClassName} id={descriptionId}>
              {description}
            </span>
          )}
        </div>
        {trailing && (
          <div className="pointer-events-none relative z-1 flex shrink-0 items-center gap-2 text-muted-foreground text-sm in-data-selected:text-selected-foreground/85 [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_select]:pointer-events-auto [&_textarea]:pointer-events-auto [&_[role=button]]:pointer-events-auto [&_[role=combobox]]:pointer-events-auto [&_[role=switch]]:pointer-events-auto">
            {trailing}
          </div>
        )}
      </div>
    </li>
  );
}

export interface SegmentedListSwitchItemProps extends RowContentProps {
  checked: boolean;
  onCheckedChange: NonNullable<SwitchPrimitive.Root.Props["onCheckedChange"]>;
  disabled?: boolean;
  /** 关闭状态是否显示 × 图标，默认不显示。 */
  showUncheckedIcon?: boolean;
  className?: string;
}

/** 开关行，点整行即可切换。 */
export function SegmentedListSwitchItem({
  icon,
  title,
  description,
  checked,
  onCheckedChange,
  disabled,
  showUncheckedIcon,
  className,
}: SegmentedListSwitchItemProps): React.ReactElement {
  const titleId = React.useId();
  const descriptionId = React.useId();

  return (
    <li data-slot="segmented-list-item">
      <label
        className={cn(
          rowClassName,
          disabled ? "cursor-not-allowed" : interactiveClassName,
          className,
        )}
      >
        <RowIcon icon={icon} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={titleClassName} id={titleId}>
            {title}
          </span>
          {description && (
            <span className={descriptionClassName} id={descriptionId}>
              {description}
            </span>
          )}
        </span>
        <Switch
          aria-describedby={description ? descriptionId : undefined}
          aria-labelledby={titleId}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
          showUncheckedIcon={showUncheckedIcon}
        />
      </label>
    </li>
  );
}
