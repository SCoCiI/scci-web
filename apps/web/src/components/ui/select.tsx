"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
  /** Language of the label, e.g. language names shown in their own script. */
  lang?: string;
}

const TRIGGER_SIZE = {
  sm: "min-h-9 rounded-lg ps-3 pe-2 text-sm gap-2",
  md: "min-h-11 rounded-xl ps-4 pe-3 text-[15px] gap-3",
  lg: "min-h-12 rounded-xl ps-4 pe-3 text-base gap-3",
} as const;

const ITEM_SIZE = {
  sm: "min-h-9 text-sm",
  md: "min-h-11 text-[15px]",
  lg: "min-h-11 text-base",
} as const;

/** Radix reserves "" for "nothing chosen"; an option whose value is "" (e.g. "All") uses this instead. */
const EMPTY = "\u0000empty";
const toRadix = (v: string) => (v === "" ? EMPTY : v);
const fromRadix = (v: string) => (v === EMPTY ? "" : v);

/**
 * Styled select built on Radix (keyboard and screen-reader support included); used for every
 * dropdown on the site and in the back office instead of the browser's own.
 * Matches the header dropdown menus (docs/prd/0001-site-shell.md §3).
 */
export function Select({
  label,
  value,
  options,
  onValueChange,
  className,
  triggerClassName,
  labelPosition = "top",
  size = "md",
  fullWidth = false,
  disabled,
  invalid,
  placeholder,
  hint,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
  triggerClassName?: string;
  /** "top": label above; "inline": label beside; "hidden": label for screen readers only. */
  labelPosition?: "top" | "inline" | "hidden";
  size?: keyof typeof TRIGGER_SIZE;
  fullWidth?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  /** Shown while `value` is "" (no option chosen). */
  placeholder?: string;
  /** Small text under the select. */
  hint?: ReactNode;
}) {
  const labelId = useId();
  const current = options.find((o) => o.value === value);
  // Without a matching option, "" means nothing is chosen and the placeholder shows.
  const rootValue = current ? toRadix(value) : "";

  return (
    <div
      className={cn(
        labelPosition === "inline" ? "flex items-center gap-2" : "flex flex-col gap-1",
        className,
      )}
    >
      <span
        id={labelId}
        className={cn(
          "text-sm font-medium text-neutral-700",
          labelPosition === "inline" && "font-normal text-neutral-600",
          labelPosition === "hidden" && "sr-only",
        )}
      >
        {label}
      </span>
      <SelectPrimitive.Root
        value={rootValue}
        onValueChange={(v) => onValueChange(fromRadix(v))}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          aria-labelledby={labelId}
          aria-invalid={invalid || undefined}
          className={cn(
            "group inline-flex items-center justify-between border border-neutral-300 bg-white text-neutral-800 transition",
            "hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
            "data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-100",
            "disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400 disabled:hover:border-neutral-300",
            "aria-[invalid=true]:border-red-500 data-[placeholder]:text-neutral-400",
            TRIGGER_SIZE[size],
            fullWidth ? "w-full" : size === "sm" ? "min-w-16" : "min-w-40",
            triggerClassName,
          )}
        >
          <span lang={current?.lang} className="truncate">
            <SelectPrimitive.Value placeholder={placeholder} />
          </span>
          <SelectPrimitive.Icon asChild>
            <ChevronDown
              className="size-4 shrink-0 text-brand-500 transition group-disabled:text-neutral-300 group-data-[state=open]:rotate-180"
              aria-hidden
            />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            className="z-[60] max-h-[min(var(--radix-select-content-available-height),20rem)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
          >
            <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-brand-500">
              <ChevronDown className="size-4 rotate-180" aria-hidden />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport>
              {options.map((o) => (
                <SelectPrimitive.Item
                  key={o.value}
                  value={toRadix(o.value)}
                  lang={o.lang}
                  className={cn(
                    "relative flex cursor-pointer items-center rounded-lg ps-3 pe-9 text-neutral-700 outline-none select-none",
                    "data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700",
                    "data-[state=checked]:font-semibold data-[state=checked]:text-brand-700",
                    ITEM_SIZE[size],
                  )}
                >
                  <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute end-3 inline-flex items-center">
                    <Check className="size-4" aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-brand-500">
              <ChevronDown className="size-4" aria-hidden />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {hint && <span className="block text-xs text-neutral-500">{hint}</span>}
    </div>
  );
}
