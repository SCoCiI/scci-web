"use client";

import * as Popover from "@radix-ui/react-popover";
import { Info } from "lucide-react";

/** Small "i" button that reveals attribution for a decorative image or font. */
export function CreditPopover({
  label,
  credit,
  creditUrl,
  license,
  licenseUrl,
}: {
  label: string;
  credit: string;
  creditUrl?: string;
  license?: string;
  licenseUrl?: string;
}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        className="inline-flex size-7 items-center justify-center rounded-full text-neutral-400 transition hover:bg-brand-50 hover:text-brand-500 data-[state=open]:bg-brand-50 data-[state=open]:text-brand-500"
      >
        <Info className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          align="end"
          sideOffset={6}
          className="z-50 max-w-72 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-start text-sm leading-relaxed text-neutral-700 shadow-lg"
        >
          {creditUrl ? (
            <a
              href={creditUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-700 hover:underline"
            >
              {credit}
            </a>
          ) : (
            credit
          )}
          {license && (
            <>
              {" · "}
              {licenseUrl ? (
                <a
                  href={licenseUrl}
                  target="_blank"
                  rel="noopener noreferrer license"
                  className="whitespace-nowrap text-brand-700 hover:underline"
                >
                  {license}
                </a>
              ) : (
                <span className="whitespace-nowrap">{license}</span>
              )}
            </>
          )}
          <Popover.Arrow className="fill-white" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
