"use client";

import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, Search } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import type { SelectOption } from "./select";

/**
 * A select with a search box, for long lists such as counties and constituencies. Looks like
 * Select; typing filters the options (ignoring case and accents, so "dun" finds "Dún Laoghaire").
 * The trigger is a combobox and the options are a listbox, as with Select.
 */

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function SearchableSelect({
  label,
  value,
  options,
  onValueChange,
  placeholder,
  searchPlaceholder,
  noResults,
  disabled,
  invalid,
  fullWidth = true,
  className,
}: {
  label: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Placeholder of the search box. */
  searchPlaceholder: string;
  /** Shown when nothing matches. */
  noResults: string;
  disabled?: boolean;
  invalid?: boolean;
  fullWidth?: boolean;
  className?: string;
}) {
  const labelId = useId();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.value === value);

  const matches = useMemo(() => {
    const q = fold(query.trim());
    return q ? options.filter((o) => fold(o.label).includes(q)) : options;
  }, [options, query]);

  const choose = (v: string) => {
    onValueChange(v);
    setOpen(false);
  };
  const scrollTo = (i: number) => listRef.current?.children[i]?.scrollIntoView({ block: "nearest" });

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(Math.max(active + (e.key === "ArrowDown" ? 1 : -1), 0), matches.length - 1);
      setActive(next);
      scrollTo(next);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const option = matches[active];
      if (option) choose(option.value);
    }
  };

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span id={labelId} className="text-sm font-medium text-neutral-700">
        {label}
      </span>
      <Popover.Root
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) {
            setQuery("");
            const i = Math.max(
              options.findIndex((x) => x.value === value),
              0,
            );
            setActive(i);
            requestAnimationFrame(() => scrollTo(i));
          }
        }}
      >
        <Popover.Trigger
          type="button"
          role="combobox"
          aria-labelledby={labelId}
          aria-expanded={open}
          aria-controls={listId}
          aria-haspopup="listbox"
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            "group inline-flex min-h-11 items-center justify-between gap-3 rounded-xl border border-neutral-300 bg-white ps-4 pe-3 text-[15px] text-neutral-800 transition",
            "hover:border-brand-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500",
            "data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-100",
            "disabled:cursor-not-allowed disabled:bg-neutral-50 disabled:text-neutral-400 disabled:hover:border-neutral-300",
            "aria-[invalid=true]:border-red-500",
            fullWidth ? "w-full" : "min-w-40",
          )}
        >
          <span className={cn("truncate", !current && "text-neutral-400")}>
            {current?.label ?? placeholder}
          </span>
          <ChevronDown
            className="size-4 shrink-0 text-brand-500 transition group-disabled:text-neutral-300 group-data-[state=open]:rotate-180"
            aria-hidden
          />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className="z-[60] w-[var(--radix-popover-trigger-width)] min-w-56 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
          >
            <div className="relative mb-1.5">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400"
                aria-hidden
              />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                aria-controls={listId}
                aria-activedescendant={matches[active] ? `${listId}-${active}` : undefined}
                className="block min-h-10 w-full rounded-lg border border-neutral-200 bg-neutral-50 ps-9 pe-3 text-[15px] outline-none focus:border-brand-500 focus:bg-white"
              />
            </div>
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-labelledby={labelId}
              className="max-h-[min(var(--radix-popover-content-available-height),18rem)] overflow-y-auto"
            >
              {matches.map((o, i) => (
                <li
                  key={o.value}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={o.value === value}
                  lang={o.lang}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(o.value)}
                  className={cn(
                    "relative flex min-h-11 cursor-pointer items-center rounded-lg ps-3 pe-9 text-[15px] text-neutral-700 select-none",
                    i === active && "bg-brand-50 text-brand-700",
                    o.value === value && "font-semibold text-brand-700",
                  )}
                >
                  {o.label}
                  {o.value === value && <Check className="absolute end-3 size-4" aria-hidden />}
                </li>
              ))}
              {matches.length === 0 && <li className="px-3 py-3 text-sm text-neutral-500">{noResults}</li>}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
