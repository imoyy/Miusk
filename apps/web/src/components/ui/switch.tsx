"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import CheckIcon from "~icons/material-symbols/check-rounded";
import XIcon from "~icons/material-symbols/close-rounded";
import type React from "react";
import { cn } from "@/lib/utils";

export function Switch({
  className,
  ...props
}: SwitchPrimitive.Root.Props): React.ReactElement {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "group/switch inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full border-2 px-0.5 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-checked:border-primary data-unchecked:border-muted-foreground data-checked:bg-primary data-unchecked:bg-muted data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      data-slot="switch"
      {...props}
    >
      <SwitchPrimitive.Thumb
        className="pointer-events-none relative flex size-6 items-center justify-center rounded-full transition-[translate,scale,background-color] duration-250 ease-spring group-active/switch:not-data-disabled:scale-110 data-checked:translate-x-5 data-checked:bg-primary-foreground data-unchecked:bg-muted-foreground motion-reduce:transition-colors rtl:data-checked:-translate-x-5"
        data-slot="switch-thumb"
      >
        <CheckIcon
          aria-hidden="true"
          className="absolute size-4 text-primary opacity-0 transition-opacity group-data-checked/switch:opacity-100"
        />
        <XIcon
          aria-hidden="true"
          className="absolute size-4 text-card opacity-100 transition-opacity group-data-checked/switch:opacity-0"
        />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

export { SwitchPrimitive };
