"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-transparent font-medium outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg:not([class*='size-'])]:size-3.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [button&,a&]:cursor-pointer [button&,a&]:pointer-coarse:after:absolute [button&,a&]:pointer-coarse:after:size-full [button&,a&]:pointer-coarse:after:min-h-11 [button&,a&]:pointer-coarse:after:min-w-11",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-6 min-w-6 px-2.5 text-xs",
        lg: "h-7 min-w-7 px-3 text-sm",
        sm: "h-5 min-w-5 px-2 text-[11px]",
      },
      variant: {
        default:
          "bg-primary text-primary-foreground [button&,a&]:hover:bg-primary/90",
        destructive:
          "bg-destructive text-white [button&,a&]:hover:bg-destructive/90 dark:text-background",
        error:
          "bg-destructive/12 text-destructive-foreground dark:bg-destructive/18",
        info: "bg-info/12 text-info-foreground dark:bg-info/18",
        outline:
          "border-input text-foreground [button&,a&]:hover:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground [button&,a&]:hover:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_8%)]",
        selected:
          "bg-selected text-selected-foreground [button&,a&]:hover:bg-[color-mix(in_srgb,var(--selected),var(--foreground)_6%)]",
        success: "bg-success/12 text-success-foreground dark:bg-success/18",
        warning: "bg-warning/12 text-warning-foreground dark:bg-warning/18",
      },
    },
  },
);

export interface BadgeProps extends useRender.ComponentProps<"span"> {
  variant?: VariantProps<typeof badgeVariants>["variant"];
  size?: VariantProps<typeof badgeVariants>["size"];
}

export function Badge({
  className,
  variant,
  size,
  render,
  ...props
}: BadgeProps): React.ReactElement {
  const defaultProps = {
    className: cn(badgeVariants({ className, size, variant })),
    "data-slot": "badge",
  };

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(defaultProps, props),
    render,
  });
}
