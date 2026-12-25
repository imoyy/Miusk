"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type React from "react";
import { cn } from "@/lib/utils";

export type TableVariant = "default" | "card" | "segmented";

export type TableProps = React.ComponentProps<"table"> & {
  variant?: TableVariant;
  render?: useRender.ComponentProps<"div">["render"];
};

export function Table({
  className,
  variant = "default",
  render,
  ...props
}: TableProps): React.ReactElement {
  const defaultProps = {
    children: (
      <table
        className={cn(
          "w-full caption-bottom in-data-[variant=card]:border-separate in-data-[variant=card]:border-spacing-0 text-sm",
          "in-data-[variant=segmented]:border-separate in-data-[variant=segmented]:border-spacing-x-0 in-data-[variant=segmented]:border-spacing-y-0.5",
          className,
        )}
        data-slot="table"
        {...props}
      />
    ),
    className: "relative w-full overflow-x-auto",
    "data-slot": "table-container",
    "data-variant": variant,
  };

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, {}),
    render,
  });
}

export function TableHeader({
  className,
  ...props
}: React.ComponentProps<"thead">): React.ReactElement {
  return (
    <thead
      className={cn(
        "[&_tr]:border-b in-data-[variant=segmented]:[&_tr]:border-0",
        className,
      )}
      data-slot="table-header"
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.ComponentProps<"tbody">): React.ReactElement {
  return (
    <tbody
      className={cn(
        "relative in-data-[variant=card]:rounded-xl in-data-[variant=card]:shadow-xs/5 before:pointer-events-none before:absolute before:inset-px not-in-data-[variant=card]:before:hidden before:rounded-[calc(var(--radius-xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/8%)] [&_tr:last-child]:border-0 in-data-[variant=card]:*:[tr]:border-0 in-data-[variant=card]:*:[tr]:*:[td]:border-b in-data-[variant=card]:*:[tr]:*:[td]:bg-card in-data-[variant=card]:*:[tr]:first:*:[td]:first:rounded-ss-xl in-data-[variant=card]:*:[tr]:*:[td]:first:border-s in-data-[variant=card]:*:[tr]:first:*:[td]:border-t in-data-[variant=card]:*:[tr]:last:*:[td]:last:rounded-ee-xl in-data-[variant=card]:*:[tr]:*:[td]:last:border-e in-data-[variant=card]:*:[tr]:first:*:[td]:last:rounded-se-xl in-data-[variant=card]:*:[tr]:last:*:[td]:first:rounded-es-xl in-data-[variant=card]:*:[tr]:hover:*:[td]:bg-[color-mix(in_srgb,var(--card),var(--color-black)_2%)] in-data-[variant=card]:*:[tr]:data-[state=selected]:*:[td]:bg-[color-mix(in_srgb,var(--card),var(--color-black)_4%)] dark:in-data-[variant=card]:*:[tr]:data-[state=selected]:*:[td]:bg-[color-mix(in_srgb,var(--card),var(--color-white)_4%)] dark:in-data-[variant=card]:*:[tr]:hover:*:[td]:bg-[color-mix(in_srgb,var(--card),var(--color-white)_2%)]",
        "in-data-[variant=segmented]:*:[tr]:*:[td]:h-12 in-data-[variant=segmented]:*:[tr]:[--row-bg:var(--card)] in-data-[variant=segmented]:*:[tr]:*:[td]:bg-(--row-bg) in-data-[variant=segmented]:*:[tr]:*:[td]:not-last:shadow-[1px_0_0_var(--row-bg)] in-data-[variant=segmented]:*:[tr]:*:[td]:px-3 in-data-[variant=segmented]:*:[tr]:*:[td]:py-1.5 in-data-[variant=segmented]:*:[tr]:*:[td]:transition-[background-color,box-shadow] in-data-[variant=segmented]:*:[tr]:*:[td]:duration-250 in-data-[variant=segmented]:*:[tr]:*:[td]:ease-spring in-data-[variant=segmented]:*:[tr]:*:[td]:motion-reduce:transition-colors",
        "in-data-[variant=segmented]:*:[tr]:*:[td]:first:rounded-s-[4px] in-data-[variant=segmented]:*:[tr]:*:[td]:first:ps-4 in-data-[variant=segmented]:*:[tr]:*:[td]:last:rounded-e-[4px] in-data-[variant=segmented]:*:[tr]:*:[td]:last:pe-4",
        "in-data-[variant=segmented]:*:[tr]:first:*:[td]:first:rounded-ss-[20px] in-data-[variant=segmented]:*:[tr]:first:*:[td]:last:rounded-se-[20px] in-data-[variant=segmented]:*:[tr]:last:*:[td]:first:rounded-es-[20px] in-data-[variant=segmented]:*:[tr]:last:*:[td]:last:rounded-ee-[20px]",
        "in-data-[variant=segmented]:*:[tr]:has-data-[slot=table-row-action]:hover:[--row-bg:color-mix(in_srgb,var(--card),var(--foreground)_5%)] in-data-[variant=segmented]:*:[tr]:data-[state=selected]:[--row-bg:var(--selected)] in-data-[variant=segmented]:*:[tr]:data-[state=selected]:*:[td]:text-selected-foreground",
        className,
      )}
      data-slot="table-body"
      {...props}
    />
  );
}

export function TableFooter({
  className,
  ...props
}: React.ComponentProps<"tfoot">): React.ReactElement {
  return (
    <tfoot
      className={cn(
        "border-t in-data-[variant=card]:border-none bg-transparent in-data-[variant=default]:bg-[color-mix(in_srgb,var(--card),var(--color-black)_2%)] font-medium dark:in-data-[variant=default]:bg-[color-mix(in_srgb,var(--card),var(--color-white)_2%)] [&>tr]:last:border-b-0",
        className,
      )}
      data-slot="table-footer"
      {...props}
    />
  );
}

export function TableRow({
  className,
  ...props
}: React.ComponentProps<"tr">): React.ReactElement {
  return (
    <tr
      className={cn(
        "relative border-b in-data-[variant=segmented]:border-0 in-data-[variant=default]:hover:bg-[color-mix(in_srgb,var(--background),var(--color-black)_2%)] in-data-[variant=default]:data-[state=selected]:bg-[color-mix(in_srgb,var(--background),var(--color-black)_4%)] dark:in-data-[variant=default]:data-[state=selected]:bg-[color-mix(in_srgb,var(--background),var(--color-white)_4%)] dark:in-data-[variant=default]:hover:bg-[color-mix(in_srgb,var(--background),var(--color-white)_2%)]",
        className,
      )}
      data-slot="table-row"
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: React.ComponentProps<"th">): React.ReactElement {
  return (
    <th
      className={cn(
        "in-data-[variant=segmented]:h-8 in-data-[variant=segmented]:px-3 in-data-[variant=segmented]:text-xs in-data-[variant=segmented]:first:ps-4 in-data-[variant=segmented]:last:pe-4",
        "h-10 whitespace-nowrap px-2.5 text-left align-middle font-medium text-muted-foreground leading-none has-[[role=checkbox]]:w-px last:has-[[role=checkbox]]:ps-0 first:has-[[role=checkbox]]:pe-0",
        className,
      )}
      data-slot="table-head"
      {...props}
    />
  );
}

export function TableCell({
  className,
  ...props
}: React.ComponentProps<"td">): React.ReactElement {
  return (
    <td
      className={cn(
        "whitespace-nowrap bg-clip-padding p-2.5 in-data-[slot=table-footer]:py-3.5 align-middle leading-none in-data-[variant=card]:first:ps-[calc(--spacing(2.5)-1px)] in-data-[variant=card]:last:pe-[calc(--spacing(2.5)-1px)] has-[[role=checkbox]]:w-px last:has-[[role=checkbox]]:ps-0 first:has-[[role=checkbox]]:pe-0",
        className,
      )}
      data-slot="table-cell"
      {...props}
    />
  );
}

/**
 * 整行的主要动作。放在主列单元格内，点击区域覆盖整行，键盘也能聚焦。
 * 同一行里的其他控件（例如“…”菜单）需放在 TableRowControls 中。
 */
export function TableRowAction({
  className,
  ...props
}: React.ComponentProps<"button">): React.ReactElement {
  return (
    <button
      className={cn(
        "cursor-pointer text-start outline-none after:absolute after:inset-0 after:rounded-[4px] focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset in-[tr:first-child]:after:rounded-t-[20px] in-[tr:last-child]:after:rounded-b-[20px]",
        className,
      )}
      data-slot="table-row-action"
      type="button"
      {...props}
    />
  );
}

/** 行内的次要控件，浮在整行动作之上，点击不会触发整行动作。 */
export function TableRowControls({
  className,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn("relative z-1 inline-flex items-center gap-1", className)}
      data-slot="table-row-controls"
      {...props}
    />
  );
}

export function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">): React.ReactElement {
  return (
    <caption
      className={cn(
        "in-data-[variant=card]:my-4 mt-4 text-muted-foreground text-sm",
        className,
      )}
      data-slot="table-caption"
      {...props}
    />
  );
}
