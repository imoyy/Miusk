"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import CheckIcon from "~icons/material-symbols/check-rounded";
import ChevronDownIcon from "~icons/material-symbols/keyboard-arrow-down-rounded";
import ChevronsUpDownIcon from "~icons/material-symbols/unfold-more-rounded";
import ChevronUpIcon from "~icons/material-symbols/keyboard-arrow-up-rounded";
import type * as React from "react";
import { cn } from "@/lib/utils";

export const Select: typeof SelectPrimitive.Root = SelectPrimitive.Root;

export const selectTriggerVariants = cva(
  "relative inline-flex w-full min-w-36 cursor-pointer select-none items-center justify-between gap-2 border border-transparent bg-secondary text-left text-foreground text-sm outline-none transition-[border-radius,background-color,border-color,box-shadow] duration-250 ease-spring hover:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_5%)] active:rounded-[10px] focus-visible:border-primary focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-primary/20 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 motion-reduce:transition-colors [&_svg:not([class*='size-'])]:size-4.5 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
    },
    variants: {
      size: {
        default: "min-h-10 rounded-[14px] px-3.5",
        lg: "min-h-11 rounded-[16px] px-4",
        sm: "min-h-8 gap-1 rounded-[12px] px-2.5",
      },
    },
  },
);

export const selectTriggerIconClassName = "-me-1 size-4.5 text-muted-foreground";

export interface SelectButtonProps extends useRender.ComponentProps<"button"> {
  size?: VariantProps<typeof selectTriggerVariants>["size"];
}

export function SelectButton({
  className,
  size,
  render,
  children,
  ...props
}: SelectButtonProps): React.ReactElement {
  const typeValue: React.ButtonHTMLAttributes<HTMLButtonElement>["type"] =
    render ? undefined : "button";

  const defaultProps = {
    children: (
      <>
        <span className="flex-1 truncate in-data-placeholder:text-muted-foreground/72">
          {children}
        </span>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className={selectTriggerIconClassName}
        />
      </>
    ),
    className: cn(selectTriggerVariants({ size }), "min-w-0", className),
    "data-slot": "select-button",
    type: typeValue,
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}

export function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props &
  VariantProps<typeof selectTriggerVariants>): React.ReactElement {
  return (
    <SelectPrimitive.Trigger
      className={cn(selectTriggerVariants({ size }), className)}
      data-slot="select-trigger"
      {...props}
    >
      {children}
      <SelectPrimitive.Icon data-slot="select-icon">
        <ChevronsUpDownIcon
          aria-hidden="true"
          className={selectTriggerIconClassName}
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectValue({
  className,
  ...props
}: SelectPrimitive.Value.Props): React.ReactElement {
  return (
    <SelectPrimitive.Value
      className={cn(
        "flex-1 truncate data-placeholder:text-muted-foreground",
        className,
      )}
      data-slot="select-value"
      {...props}
    />
  );
}

export function SelectPopup({
  className,
  children,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = true,
  anchor,
  portalProps,
  ...props
}: SelectPrimitive.Popup.Props & {
  portalProps?: SelectPrimitive.Portal.Props;
  side?: SelectPrimitive.Positioner.Props["side"];
  sideOffset?: SelectPrimitive.Positioner.Props["sideOffset"];
  align?: SelectPrimitive.Positioner.Props["align"];
  alignOffset?: SelectPrimitive.Positioner.Props["alignOffset"];
  alignItemWithTrigger?: SelectPrimitive.Positioner.Props["alignItemWithTrigger"];
  anchor?: SelectPrimitive.Positioner.Props["anchor"];
}): React.ReactElement {
  return (
    <SelectPrimitive.Portal {...portalProps}>
      <SelectPrimitive.Positioner
        align={align}
        alignItemWithTrigger={alignItemWithTrigger}
        alignOffset={alignOffset}
        anchor={anchor}
        className="z-50 select-none"
        data-slot="select-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <SelectPrimitive.Popup
          className="origin-(--transform-origin) text-foreground outline-none transition-[opacity,scale] duration-150 ease-out will-change-[opacity,scale] data-ending-style:scale-96 data-instant:transition-none data-starting-style:scale-96 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none"
          data-slot="select-popup"
          {...props}
        >
          <SelectPrimitive.ScrollUpArrow
            className="top-0 z-50 flex h-6 w-full cursor-default items-center justify-center rounded-t-[24px] bg-linear-to-b from-popover to-transparent text-muted-foreground"
            data-slot="select-scroll-up-arrow"
          >
            <ChevronUpIcon aria-hidden="true" className="relative size-4" />
          </SelectPrimitive.ScrollUpArrow>
          <div className="relative h-full min-w-(--anchor-width) overflow-hidden rounded-[24px] border border-border/70 bg-popover text-popover-foreground shadow-lg/10 dark:shadow-lg/40">
            <SelectPrimitive.List
              className={cn(
                "flex max-h-(--available-height) flex-col gap-0.5 overflow-y-auto p-1.5",
                className,
              )}
              data-slot="select-list"
            >
              {children}
            </SelectPrimitive.List>
          </div>
          <SelectPrimitive.ScrollDownArrow
            className="bottom-0 z-50 flex h-6 w-full cursor-default items-center justify-center rounded-b-[24px] bg-linear-to-t from-popover to-transparent text-muted-foreground"
            data-slot="select-scroll-down-arrow"
          >
            <ChevronDownIcon aria-hidden="true" className="relative size-4" />
          </SelectPrimitive.ScrollDownArrow>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props): React.ReactElement {
  return (
    <SelectPrimitive.Item
      className={cn(
        "flex min-h-10 cursor-pointer select-none items-center justify-between gap-3 rounded-[18px] px-3.5 py-2 text-foreground text-sm outline-none transition-[border-radius,background-color,color] duration-250 ease-spring active:rounded-[10px] data-disabled:pointer-events-none data-highlighted:bg-accent data-selected:bg-selected data-selected:font-medium data-highlighted:text-accent-foreground data-selected:text-selected-foreground data-selected:data-highlighted:bg-[color-mix(in_srgb,var(--selected),var(--foreground)_6%)] data-disabled:opacity-50 motion-reduce:transition-colors",
        className,
      )}
      data-slot="select-item"
      {...props}
    >
      <SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="ms-auto flex shrink-0 items-center">
        <CheckIcon aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

export function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props): React.ReactElement {
  return (
    <SelectPrimitive.Separator
      className={cn("mx-3 my-1 h-px bg-border", className)}
      data-slot="select-separator"
      {...props}
    />
  );
}

export function SelectGroup({
  className,
  ...props
}: SelectPrimitive.Group.Props): React.ReactElement {
  return (
    <SelectPrimitive.Group
      className={cn("flex flex-col gap-0.5", className)}
      data-slot="select-group"
      {...props}
    />
  );
}

export function SelectLabel({
  className,
  ...props
}: SelectPrimitive.Label.Props): React.ReactElement {
  return (
    <SelectPrimitive.Label
      className={cn(
        "not-in-data-[slot=field]:mb-2 inline-flex cursor-default items-center gap-2 font-medium text-foreground text-sm",
        className,
      )}
      data-slot="select-label"
      {...props}
    />
  );
}

export function SelectGroupLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props): React.ReactElement {
  return (
    <SelectPrimitive.GroupLabel
      className={cn(
        "px-3.5 pt-2 pb-1 font-medium text-muted-foreground text-xs",
        className,
      )}
      data-slot="select-group-label"
      {...props}
    />
  );
}

export { SelectPrimitive, SelectPopup as SelectContent };
