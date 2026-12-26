"use client";

import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { errorKey } from "@/lib/admin/api";
import { ConfirmDialog, secondaryButton } from "../ui";
import type { EventDetail } from "./types";

/**
 * Poster upload (PRD-0005 §3.4, SPEC-0004 §10.4). Uploads as soon as a file is chosen and shows
 * progress; the server removes location data, resizes and converts to WebP.
 */
const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function PosterField({
  event,
  editable,
  onChange,
}: {
  event: EventDetail;
  editable: boolean;
  onChange: (event: EventDetail) => void;
}) {
  const t = useTranslations("events.poster");
  const tc = useTranslations();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  function upload(file: File) {
    setError(null);
    if (!TYPES.includes(file.type)) return setError(tc("errors.UNSUPPORTED_IMAGE"));
    if (file.size > MAX_BYTES) return setError(tc("errors.IMAGE_TOO_LARGE"));
    const form = new FormData();
    form.append("file", file);
    // XMLHttpRequest rather than fetch: it reports upload progress.
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/admin/events/${event.id}/poster`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setProgress(null);
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // Not JSON (e.g. a proxy error page).
      }
      if (xhr.status >= 200 && xhr.status < 300) return onChange(data as EventDetail);
      const code =
        xhr.status === 413
          ? "IMAGE_TOO_LARGE"
          : ((data as { error?: { code?: string } })?.error?.code ?? "generic");
      setError(tc(`errors.${errorKey(code)}`));
    };
    xhr.onerror = () => {
      setProgress(null);
      setError(tc("errors.generic"));
    };
    setProgress(0);
    xhr.send(form);
  }

  async function remove() {
    const res = await fetch(`/api/admin/events/${event.id}/poster`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    if (res.ok) onChange((await res.json()) as EventDetail);
    else setError(tc("errors.generic"));
  }

  const busy = progress !== null;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-neutral-700">{t("label")}</p>
      <div className="flex flex-wrap items-start gap-4">
        {event.poster ? (
          // eslint-disable-next-line @next/next/no-img-element -- already resized; a thumbnail in the back office
          <img
            src={event.poster.url}
            alt=""
            width={event.poster.width}
            height={event.poster.height}
            className="h-32 w-auto rounded-xl border border-neutral-200 object-contain"
          />
        ) : (
          <div className="flex h-32 w-48 items-center justify-center rounded-xl border-2 border-dashed border-neutral-300 text-sm text-neutral-500">
            {t("none")}
          </div>
        )}
        {editable && (
          <div className="flex flex-col gap-2">
            <input
              ref={input}
              type="file"
              accept={TYPES.join(",")}
              className="sr-only"
              aria-label={event.poster ? t("replace") : t("upload")}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload(file);
              }}
            />
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <ImagePlus className="size-4" aria-hidden />
              )}
              {busy ? t("uploading", { progress: progress ?? 0 }) : event.poster ? t("replace") : t("upload")}
            </button>
            {event.poster && !busy && (
              <button
                type="button"
                onClick={() => setConfirm(true)}
                className="inline-flex items-center gap-1 self-start rounded-lg px-2 py-1 text-sm text-red-700 hover:bg-red-50"
              >
                <Trash2 className="size-4" aria-hidden />
                {t("remove")}
              </button>
            )}
          </div>
        )}
      </div>
      <p className="text-xs text-neutral-500">{t("hint")}</p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        message={t("confirmRemove")}
        danger
        onConfirm={remove}
      />
    </div>
  );
}
