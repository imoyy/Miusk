"use client";

import { Input as InputPrimitive } from "@base-ui/react/input";
import type * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = Omit<
  InputPrimitive.Props & React.RefAttributes<HTMLInputElement>,
  "size"
> & {
  size?: "sm" | "default" | "lg" | number;
  unstyled?: boolean;
  nativeInput?: boolean;
};

export function Input({
  className,
  size = "default",
  unstyled = false,
  nativeInput = false,
  style,
  ...props
}: InputProps): React.ReactElement {
  const inputClassName = cn(
    "h-10 w-full min-w-0 rounded-[inherit] px-3.5 text-foreground text-sm leading-10 outline-none [transition:background-color_5000000s_ease-in-out_0s] placeholder:text-muted-foreground/72 autofill:[-webkit-text-fill-color:var(--foreground)]",
    size === "sm" && "h-8 px-2.5 leading-8",
    size === "lg" && "h-11 px-4 leading-11",
    props.type === "search" &&
      "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-results-button]:appearance-none [&::-webkit-search-results-decoration]:appearance-none",
    props.type === "file" &&
      "text-muted-foreground file:me-3 file:bg-transparent file:font-medium file:text-foreground file:text-sm",
  );

  return (
    <span
      className={
        cn(
          !unstyled &&
            cn(
              "relative inline-flex w-full items-center rounded-[14px] border border-transparent bg-secondary text-foreground text-sm transition-[border-color,background-color,box-shadow] duration-200 hover:bg-[color-mix(in_srgb,var(--secondary),var(--foreground)_5%)] has-aria-invalid:border-destructive has-focus-visible:border-primary has-focus-visible:bg-card has-disabled:pointer-events-none has-disabled:opacity-50 has-aria-invalid:ring-2 has-aria-invalid:ring-destructive/20 has-focus-visible:ring-2 has-focus-visible:ring-primary/20",
              size === "sm" && "rounded-[12px]",
              size === "lg" && "rounded-[16px]",
            ),
          className,
        ) || undefined
      }
      data-size={size}
      data-slot="input-control"
    >
      {nativeInput ? (
        <input
          className={inputClassName}
          data-slot="input"
          size={typeof size === "number" ? size : undefined}
          style={typeof style === "function" ? undefined : style}
          {...props}
        />
      ) : (
        <InputPrimitive
          className={inputClassName}
          data-slot="input"
          size={typeof size === "number" ? size : undefined}
          style={style}
          {...props}
        />
      )}
    </span>
  );
}

export { InputPrimitive };
