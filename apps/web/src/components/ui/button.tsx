"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

// 圆角写成具体数值（高度的一半）而不是 rounded-full，按下时才能平滑过渡到小圆角。
export const buttonVariants = cva(
  "relative inline-flex h-(--button-h) shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-[calc(var(--button-h)/2)] border border-transparent px-(--button-px) font-medium text-sm outline-none transition-[border-radius,padding,background-color,color] duration-250 ease-spring active:rounded-(--button-pressed) motion-reduce:transition-colors pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 data-loading:text-transparent! [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:-mx-0.5 [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        xs: "gap-1 text-xs [--button-h:--spacing(7)] [--button-pressed:6px] [--button-px:--spacing(2.5)] [&_svg:not([class*='size-'])]:size-3.5",
        sm: "gap-1.5 [--button-h:--spacing(8)] [--button-pressed:8px] [--button-px:--spacing(3)]",
        default:
          "[--button-h:--spacing(10)] [--button-pressed:10px] [--button-px:--spacing(4)]",
        lg: "[--button-h:--spacing(11)] [--button-pressed:12px] [--button-px:--spacing(5)]",
        xl: "text-base [--button-h:--spacing(13)] [--button-pressed:14px] [--button-px:--spacing(6)] [&_svg:not([class*='size-'])]:size-5",
        "icon-xs":
          "w-(--button-h) [--button-h:--spacing(6)] [--button-pressed:6px] [--button-px:0px] [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm":
          "w-(--button-h) [--button-h:--spacing(8)] [--button-pressed:8px] [--button-px:0px]",
        icon: "w-(--button-h) [--button-h:--spacing(10)] [--button-pressed:10px] [--button-px:0px]",
        "icon-lg":
          "w-(--button-h) [--button-h:--spacing(11)] [--button-pressed:12px] [--button-px:0px]",
        "icon-xl":
          "w-(--button-h) [--button-h:--spacing(13)] [--button-pressed:14px] [--button-px:0px] [&_svg:not([class*='size-'])]:size-5",
      },
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-primary/90 data-pressed:bg-primary/90 *:data-[slot=button-loading-indicator]:text-primary-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_8%)] data-pressed:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_8%)] *:data-[slot=button-loading-indicator]:text-secondary-foreground",
        outline:
          "border-input text-foreground hover:bg-accent data-pressed:bg-accent *:data-[slot=button-loading-indicator]:text-foreground",
        ghost:
          "text-foreground hover:bg-accent data-pressed:bg-accent *:data-[slot=button-loading-indicator]:text-foreground",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 data-pressed:bg-destructive/90 dark:text-background *:data-[slot=button-loading-indicator]:text-white dark:*:data-[slot=button-loading-indicator]:text-background",
        "destructive-outline":
          "bg-destructive/10 text-destructive-foreground hover:bg-destructive/18 data-pressed:bg-destructive/18 *:data-[slot=button-loading-indicator]:text-destructive-foreground",
        link: "text-foreground underline-offset-4 hover:underline data-pressed:underline *:data-[slot=button-loading-indicator]:text-foreground",
      },
    },
  },
);

export interface ButtonProps extends useRender.ComponentProps<"button"> {
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  render,
  children,
  loading = false,
  disabled: disabledProp,
  ...props
}: ButtonProps): React.ReactElement {
  const isDisabled: boolean = Boolean(loading || disabledProp);
  const typeValue: React.ButtonHTMLAttributes<HTMLButtonElement>["type"] =
    render ? undefined : "button";

  const defaultProps = {
    children: (
      <>
        {children}
        {loading && (
          <Spinner
            className="pointer-events-none absolute"
            data-slot="button-loading-indicator"
          />
        )}
      </>
    ),
    className: cn(buttonVariants({ className, size, variant })),
    "aria-disabled": loading || undefined,
    "data-loading": loading ? "" : undefined,
    "data-slot": "button",
    disabled: isDisabled,
    type: typeValue,
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}
