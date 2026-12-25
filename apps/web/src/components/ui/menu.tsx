"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import CheckIcon from "~icons/material-symbols/check-rounded";
import ChevronDownIcon from "~icons/material-symbols/keyboard-arrow-down-rounded";
import ChevronRightIcon from "~icons/material-symbols/chevron-right-rounded";
import XIcon from "~icons/material-symbols/close-rounded";
import * as React from "react";
import { cn } from "@/lib/utils";

const MenuSubContext = React.createContext<{
  close: () => void;
  triggerContent: React.ReactNode;
} | null>(null);

const menuItemClassName =
  "flex min-h-10 cursor-pointer select-none items-center gap-3 rounded-[18px] px-3.5 py-2 text-foreground text-sm outline-none transition-[border-radius,background-color,color] duration-250 ease-spring active:rounded-[10px] motion-reduce:transition-colors data-disabled:pointer-events-none data-highlighted:bg-accent data-inset:ps-10 data-[variant=destructive]:text-destructive-foreground data-highlighted:text-accent-foreground data-disabled:opacity-50 data-[variant=destructive]:data-highlighted:bg-destructive/12 data-[variant=destructive]:data-highlighted:text-destructive-foreground [&>svg:not([class*='size-'])]:size-4.5 [&>svg]:pointer-events-none [&>svg]:shrink-0 [&>svg]:text-muted-foreground data-[variant=destructive]:[&>svg]:text-destructive-foreground";

const checkedItemClassName =
  "data-checked:bg-selected data-checked:font-medium data-checked:text-selected-foreground data-checked:data-highlighted:bg-[color-mix(in_srgb,var(--selected),var(--foreground)_6%)] data-checked:[&>svg]:text-selected-foreground";

const SUBMENU_SIDE_OFFSET: NonNullable<
  MenuPrimitive.Positioner.Props["sideOffset"]
> = ({ anchor }) => -(anchor.height + 6);

const SUBMENU_COLLISION_AVOIDANCE: NonNullable<
  MenuPrimitive.Positioner.Props["collisionAvoidance"]
> = {
  side: "shift",
  align: "shift",
  fallbackAxisSide: "none",
};

export const MenuCreateHandle: typeof MenuPrimitive.createHandle =
  MenuPrimitive.createHandle;

export function Menu<Payload = unknown>({
  modal = false,
  ...props
}: MenuPrimitive.Root.Props<Payload>): React.ReactElement {
  return <MenuPrimitive.Root modal={modal} {...props} />;
}

export const MenuPortal: typeof MenuPrimitive.Portal = MenuPrimitive.Portal;

export function MenuTrigger({
  className,
  children,
  ...props
}: MenuPrimitive.Trigger.Props): React.ReactElement {
  return (
    <MenuPrimitive.Trigger
      className={className}
      data-slot="menu-trigger"
      {...props}
    >
      {children}
    </MenuPrimitive.Trigger>
  );
}

export function MenuPopup({
  children,
  className,
  sideOffset = 6,
  align = "center",
  alignOffset,
  side = "bottom",
  anchor,
  collisionAvoidance,
  portalProps,
  ...props
}: MenuPrimitive.Popup.Props & {
  align?: MenuPrimitive.Positioner.Props["align"];
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: MenuPrimitive.Positioner.Props["alignOffset"];
  side?: MenuPrimitive.Positioner.Props["side"];
  anchor?: MenuPrimitive.Positioner.Props["anchor"];
  collisionAvoidance?: MenuPrimitive.Positioner.Props["collisionAvoidance"];
  portalProps?: MenuPrimitive.Portal.Props;
}): React.ReactElement {
  return (
    <MenuPortal {...portalProps}>
      <MenuPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="z-50"
        collisionAvoidance={collisionAvoidance}
        data-slot="menu-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <MenuPrimitive.Popup
          className={cn(
            "relative flex not-[class*='w-']:min-w-44 origin-(--transform-origin) rounded-[24px] border border-border/70 bg-popover text-popover-foreground shadow-lg/10 outline-none transition-[opacity,scale] duration-150 ease-out will-change-[opacity,scale] focus:outline-none data-ending-style:scale-96 data-instant:transition-none data-starting-style:scale-96 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none dark:shadow-lg/40",
            className,
          )}
          data-slot="menu-popup"
          {...props}
        >
          <div className="flex max-h-(--available-height) w-full flex-col gap-0.5 overflow-y-auto p-1.5">
            {children}
          </div>
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPortal>
  );
}

export function MenuGroup({
  className,
  ...props
}: MenuPrimitive.Group.Props): React.ReactElement {
  return (
    <MenuPrimitive.Group
      className={cn("flex flex-col gap-0.5", className)}
      data-slot="menu-group"
      {...props}
    />
  );
}

export function MenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
}): React.ReactElement {
  return (
    <MenuPrimitive.Item
      className={cn(menuItemClassName, className)}
      data-inset={inset}
      data-slot="menu-item"
      data-variant={variant}
      {...props}
    />
  );
}

export function MenuLinkItem({
  className,
  inset,
  variant = "default",
  closeOnClick = true,
  ...props
}: MenuPrimitive.LinkItem.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
}): React.ReactElement {
  return (
    <MenuPrimitive.LinkItem
      className={cn(menuItemClassName, className)}
      closeOnClick={closeOnClick}
      data-inset={inset}
      data-slot="menu-link-item"
      data-variant={variant}
      {...props}
    />
  );
}

export function MenuCheckboxItem({
  className,
  children,
  checked,
  variant = "default",
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  variant?: "default" | "switch";
}): React.ReactElement {
  return (
    <MenuPrimitive.CheckboxItem
      checked={checked}
      className={cn(
        menuItemClassName,
        variant === "switch"
          ? "group/menu-switch justify-between gap-4 pe-2.5"
          : cn("justify-between gap-4", checkedItemClassName),
        className,
      )}
      data-slot="menu-checkbox-item"
      {...props}
    >
      {variant === "switch" ? (
        <>
          <span className="flex min-w-0 flex-1 items-center gap-3 [&>svg:not([class*='size-'])]:size-4.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
            {children}
          </span>
          <MenuPrimitive.CheckboxItemIndicator
            className="inline-flex h-6 w-10 shrink-0 items-center rounded-full border-2 p-0.5 transition-colors duration-200 data-checked:border-primary data-unchecked:border-muted-foreground data-checked:bg-primary data-unchecked:bg-muted"
            keepMounted
          >
            <span className="pointer-events-none relative flex size-4 items-center justify-center rounded-full transition-[translate,scale,background-color] duration-250 ease-spring group-active/menu-switch:not-data-disabled:scale-110 group-data-checked/menu-switch:translate-x-4 group-data-checked/menu-switch:bg-primary-foreground group-data-unchecked/menu-switch:bg-muted-foreground motion-reduce:transition-colors rtl:group-data-checked/menu-switch:-translate-x-4">
              <CheckIcon
                aria-hidden="true"
                className="absolute size-3 text-primary opacity-0 transition-opacity group-data-checked/menu-switch:opacity-100"
              />
              <XIcon
                aria-hidden="true"
                className="absolute size-3 text-card opacity-100 transition-opacity group-data-checked/menu-switch:opacity-0"
              />
            </span>
          </MenuPrimitive.CheckboxItemIndicator>
        </>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 items-center gap-3 [&>svg:not([class*='size-'])]:size-4.5 [&>svg]:shrink-0">
            {children}
          </span>
          <MenuPrimitive.CheckboxItemIndicator className="ms-auto flex shrink-0 items-center">
            <CheckIcon aria-hidden="true" className="size-4" />
          </MenuPrimitive.CheckboxItemIndicator>
        </>
      )}
    </MenuPrimitive.CheckboxItem>
  );
}

export function MenuRadioGroup({
  className,
  ...props
}: MenuPrimitive.RadioGroup.Props): React.ReactElement {
  return (
    <MenuPrimitive.RadioGroup
      className={cn("flex flex-col gap-0.5", className)}
      data-slot="menu-radio-group"
      {...props}
    />
  );
}

export function MenuRadioItem({
  className,
  children,
  ...props
}: MenuPrimitive.RadioItem.Props): React.ReactElement {
  return (
    <MenuPrimitive.RadioItem
      className={cn(
        menuItemClassName,
        "justify-between gap-4",
        checkedItemClassName,
        className,
      )}
      data-slot="menu-radio-item"
      {...props}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3 [&>svg:not([class*='size-'])]:size-4.5 [&>svg]:shrink-0">
        {children}
      </span>
      <MenuPrimitive.RadioItemIndicator className="ms-auto flex shrink-0 items-center">
        <CheckIcon aria-hidden="true" className="size-4" />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export function MenuGroupLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean;
}): React.ReactElement {
  return (
    <MenuPrimitive.GroupLabel
      className={cn(
        "px-3.5 pt-2 pb-1 font-medium text-muted-foreground text-xs data-inset:ps-10",
        className,
      )}
      data-inset={inset}
      data-slot="menu-label"
      {...props}
    />
  );
}

export function MenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props): React.ReactElement {
  return (
    <MenuPrimitive.Separator
      className={cn("mx-3 my-1 h-px bg-border", className)}
      data-slot="menu-separator"
      {...props}
    />
  );
}

export function MenuShortcut({
  className,
  ...props
}: React.ComponentProps<"kbd">): React.ReactElement {
  return (
    <kbd
      className={cn(
        "ms-auto font-mono text-muted-foreground text-xs",
        className,
      )}
      data-slot="menu-shortcut"
      {...props}
    />
  );
}

export function MenuSub({
  actionsRef,
  children,
  ...props
}: MenuPrimitive.SubmenuRoot.Props): React.ReactElement {
  const internalActionsRef =
    React.useRef<MenuPrimitive.Root.Actions | null>(null);
  const resolvedActionsRef = actionsRef ?? internalActionsRef;

  let triggerContent: React.ReactNode = null;
  for (const child of React.Children.toArray(children)) {
    if (
      React.isValidElement<{ children?: React.ReactNode }>(child) &&
      child.type === MenuSubTrigger
    ) {
      triggerContent = child.props.children;
      break;
    }
  }

  const contextValue = React.useMemo(
    () => ({
      close: () => resolvedActionsRef.current?.close(),
      triggerContent,
    }),
    [resolvedActionsRef, triggerContent],
  );

  return (
    <MenuSubContext.Provider value={contextValue}>
      <MenuPrimitive.SubmenuRoot
        actionsRef={resolvedActionsRef}
        data-slot="menu-sub"
        {...props}
      >
        {children}
      </MenuPrimitive.SubmenuRoot>
    </MenuSubContext.Provider>
  );
}

export function MenuSubTrigger({
  className,
  inset,
  openOnHover = false,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean;
}): React.ReactElement {
  return (
    <MenuPrimitive.SubmenuTrigger
      className={cn(
        menuItemClassName,
        "data-popup-open:bg-accent data-popup-open:text-accent-foreground",
        className,
      )}
      data-inset={inset}
      data-slot="menu-sub-trigger"
      openOnHover={openOnHover}
      {...props}
    >
      {children}
      <ChevronRightIcon
        aria-hidden="true"
        className="ms-auto size-4 text-muted-foreground rtl:rotate-180"
      />
    </MenuPrimitive.SubmenuTrigger>
  );
}

export function MenuSubPopup({
  className,
  children,
  header,
  side = "bottom",
  align = "end",
  alignOffset = -6,
  sideOffset = SUBMENU_SIDE_OFFSET,
  collisionAvoidance = SUBMENU_COLLISION_AVOIDANCE,
  ...props
}: MenuPrimitive.Popup.Props & {
  align?: MenuPrimitive.Positioner.Props["align"];
  side?: MenuPrimitive.Positioner.Props["side"];
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: MenuPrimitive.Positioner.Props["alignOffset"];
  collisionAvoidance?: MenuPrimitive.Positioner.Props["collisionAvoidance"];
  portalProps?: MenuPrimitive.Portal.Props;
  header?: React.ReactNode | false;
}): React.ReactElement {
  const subContext = React.useContext(MenuSubContext);
  const resolvedHeader =
    header === false ? null : (header ?? subContext?.triggerContent ?? null);

  return (
    <MenuPopup
      align={align}
      alignOffset={alignOffset}
      className={cn(
        "not-[class*='w-']:min-w-[calc(var(--anchor-width)+2.25rem)] origin-top border-border/80 shadow-xl/14 dark:shadow-xl/50",
        className,
      )}
      collisionAvoidance={collisionAvoidance}
      data-slot="menu-sub-content"
      side={side}
      sideOffset={sideOffset}
      {...props}
    >
      {resolvedHeader !== null && (
        <>
          <button
            aria-expanded="true"
            className="flex min-h-10 w-full cursor-pointer select-none items-center gap-3 rounded-[18px] px-3.5 py-2 text-start font-medium text-foreground text-sm outline-none transition-[border-radius,background-color,color] duration-250 ease-spring hover:bg-accent active:rounded-[10px] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-colors [&>svg:not([class*='size-'])]:size-4.5 [&>svg]:pointer-events-none [&>svg]:shrink-0 [&>svg]:text-foreground"
            data-slot="menu-sub-header"
            onClick={() => subContext?.close()}
            type="button"
          >
            {resolvedHeader}
            <ChevronDownIcon
              aria-hidden="true"
              className="ms-auto size-4 text-muted-foreground"
            />
          </button>
          <MenuSeparator />
        </>
      )}
      {children}
    </MenuPopup>
  );
}

export {
  MenuPrimitive,
  MenuCreateHandle as DropdownMenuCreateHandle,
  Menu as DropdownMenu,
  MenuPortal as DropdownMenuPortal,
  MenuTrigger as DropdownMenuTrigger,
  MenuPopup as DropdownMenuContent,
  MenuGroup as DropdownMenuGroup,
  MenuItem as DropdownMenuItem,
  MenuCheckboxItem as DropdownMenuCheckboxItem,
  MenuRadioGroup as DropdownMenuRadioGroup,
  MenuRadioItem as DropdownMenuRadioItem,
  MenuGroupLabel as DropdownMenuLabel,
  MenuSeparator as DropdownMenuSeparator,
  MenuShortcut as DropdownMenuShortcut,
  MenuSub as DropdownMenuSub,
  MenuSubTrigger as DropdownMenuSubTrigger,
  MenuSubPopup as DropdownMenuSubContent,
};
