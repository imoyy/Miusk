import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * 一组相关动作，直接放入带文字的 Button。
 * 按下的按钮变宽，相邻按钮等量收窄，整组总宽不变。
 */
export function ButtonGroup({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "flex w-fit items-center gap-2",
        "[&>:active]:px-[calc(var(--button-px)+6px)]",
        "[&>:active+*]:px-[calc(var(--button-px)-3px)] [&>:has(+:active)]:px-[calc(var(--button-px)-3px)]",
        "[&>:first-child:active+*]:px-[calc(var(--button-px)-6px)] [&>:has(+:last-child:active)]:px-[calc(var(--button-px)-6px)]",
        className,
      )}
      data-slot="button-group"
      role="group"
      {...props}
    />
  );
}

/** 单选的连接式按钮组，用于切换视图、筛选和少量选项的设置。 */
export function ConnectedButtonGroup<Value extends string>({
  className,
  size = "default",
  ...props
}: Omit<RadioGroupPrimitive.Props<Value>, "className"> & {
  className?: string;
  size?: "sm" | "default";
}): React.ReactElement {
  return (
    <RadioGroupPrimitive<Value>
      className={cn(
        "flex w-fit gap-0.5",
        size === "sm"
          ? "[--group-h:--spacing(8)] [--group-px:--spacing(3)]"
          : "[--group-h:--spacing(10)] [--group-px:--spacing(4)]",
        className,
      )}
      data-slot="connected-button-group"
      {...props}
    />
  );
}

export function ConnectedButtonGroupItem({
  className,
  ...props
}: Omit<RadioPrimitive.Root.Props<string>, "className"> & {
  className?: string;
}): React.ReactElement {
  return (
    <RadioPrimitive.Root
      className={cn(
        "relative flex h-(--group-h) flex-1 cursor-pointer select-none items-center justify-center gap-1.5 [--inner:8px] active:[--inner:4px] whitespace-nowrap rounded-(--inner) bg-secondary px-(--group-px) font-medium text-secondary-foreground text-sm outline-none transition-[border-radius,background-color,color] duration-250 ease-spring motion-reduce:transition-colors",
        "first-of-type:rounded-s-[calc(var(--group-h)/2)] last-of-type:rounded-e-[calc(var(--group-h)/2)]",
        "not-data-checked:hover:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_8%)]",
        "data-checked:rounded-[calc(var(--group-h)/2)] data-checked:bg-selected data-checked:text-selected-foreground",
        "focus-visible:z-1 focus-visible:ring-2 focus-visible:ring-ring data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
        className,
      )}
      data-slot="connected-button-group-item"
      {...props}
    />
  );
}
