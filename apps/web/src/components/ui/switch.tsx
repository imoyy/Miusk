"use client";

import { useDirection } from "@base-ui/react/direction-provider";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import * as m from "motion/react-m";
import CheckIcon from "~icons/material-symbols/check-rounded";
import XIcon from "~icons/material-symbols/close-rounded";
import type React from "react";
import { SPRING_FAST } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** 开关滑块，位移由弹簧驱动，中途反向也保持连贯。尺寸由 className 指定。 */
export function SwitchThumb({
  checked,
  className,
  showUncheckedIcon = false,
  travel,
}: {
  checked: boolean;
  className?: string;
  /** 关闭状态是否显示 × 图标，默认不显示。 */
  showUncheckedIcon?: boolean;
  /** 开启时移动的距离，单位 px。 */
  travel: number;
}): React.ReactElement {
  const direction = useDirection();
  const offset = direction === "rtl" ? -travel : travel;

  return (
    <m.span
      animate={{ x: checked ? offset : 0 }}
      className={cn(
        "pointer-events-none relative flex items-center justify-center rounded-full transition-[scale,background-color] duration-250 ease-spring motion-reduce:transition-colors [&>svg]:absolute [&>svg]:transition-opacity",
        checked ? "bg-primary-foreground" : "bg-muted-foreground",
        className,
      )}
      data-slot="switch-thumb"
      initial={false}
      transition={SPRING_FAST}
    >
      <CheckIcon
        aria-hidden="true"
        className={cn("text-primary", !checked && "opacity-0")}
      />
      {showUncheckedIcon && (
        <XIcon
          aria-hidden="true"
          className={cn("text-card", checked && "opacity-0")}
        />
      )}
    </m.span>
  );
}

export interface SwitchProps extends SwitchPrimitive.Root.Props {
  /** 关闭状态是否显示 × 图标，默认不显示。 */
  showUncheckedIcon?: boolean;
}

export function Switch({
  className,
  showUncheckedIcon = false,
  ...props
}: SwitchProps): React.ReactElement {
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
        render={(_, { checked }) => (
          <SwitchThumb
            checked={checked}
            className="size-6 group-active/switch:not-group-data-disabled/switch:scale-110 [&>svg]:size-4"
            showUncheckedIcon={showUncheckedIcon}
            travel={20}
          />
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { SwitchPrimitive };
