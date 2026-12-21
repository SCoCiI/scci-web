"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * Styled select built on Radix (keyboard and screen-reader support included).
 * Matches the header dropdown menus (docs/prd/0001-site-shell.md §3).
 */
export function Select({
  label,
  value,
  options,
  onValueChange,
  className,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
}) {
  const labelId = useId();

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span id={labelId} className="text-sm font-medium text-neutral-600">
        {label}
      </span>
      <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
        <SelectPrimitive.Trigger
          aria-labelledby={labelId}
          className={cn(
            "group inline-flex min-h-11 min-w-40 items-center justify-between gap-3 rounded-xl border border-neutral-300 bg-white ps-4 pe-3 text-[15px] text-neutral-800 transition",
            "hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
            "data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-100",
          )}
        >
          <SelectPrimitive.Value />
          <SelectPrimitive.Icon asChild>
            <ChevronDown
              className="size-4 text-brand-500 transition group-data-[state=open]:rotate-180"
              aria-hidden
            />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
          >
            <SelectPrimitive.Viewport>
              {options.map((o) => (
                <SelectPrimitive.Item
                  key={o.value}
                  value={o.value}
                  className={cn(
                    "relative flex min-h-11 cursor-pointer items-center rounded-lg ps-3 pe-9 text-[15px] text-neutral-700 outline-none select-none",
                    "data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700",
                    "data-[state=checked]:font-semibold data-[state=checked]:text-brand-700",
                  )}
                >
                  <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute end-3 inline-flex items-center">
                    <Check className="size-4" aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}
