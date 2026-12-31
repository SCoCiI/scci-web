"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { QrCode, X } from "lucide-react";

/**
 * A channel's QR code in a dialog (SPEC-0010 §3.4), mainly for visitors on a computer. Closes with
 * its button, Escape or a click outside; focus returns to the trigger.
 *
 * `svg` comes from the server (lib/qr.ts) for a link in the site configuration, never from input.
 */
export function QrDialog({
  channel,
  url,
  svg,
  labels,
}: {
  channel: string;
  url: string;
  svg: string;
  labels: { open: string; image: string; hint: string; close: string };
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-500 px-4 text-sm font-medium text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
        <QrCode className="size-4" aria-hidden />
        {labels.open}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content className="fixed inset-x-0 top-1/2 z-50 mx-auto w-[min(22rem,calc(100vw-2rem))] -translate-y-1/2 rounded-2xl bg-white p-6 text-center shadow-xl focus:outline-none">
          <Dialog.Title className="text-lg font-semibold text-brand-900">{channel}</Dialog.Title>
          <div
            role="img"
            aria-label={labels.image}
            className="mx-auto mt-4 w-60 [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <p dir="ltr" className="mt-3 text-sm break-all text-neutral-700">
            {url}
          </p>
          <Dialog.Description className="mt-2 text-sm text-neutral-600">{labels.hint}</Dialog.Description>
          <Dialog.Close
            aria-label={labels.close}
            className="absolute end-3 top-3 inline-flex size-10 items-center justify-center rounded-full text-neutral-600 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <X className="size-5" aria-hidden />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
