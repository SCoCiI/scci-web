"use client";

import { CheckCircle2 } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * A page that acts on a token from an email only after a click (confirm or unsubscribe), since mail
 * scanners open links on their own (PRD-0007 §3, SPEC-0006 §7).
 */
export function TokenAction({
  endpoint,
  token,
  button,
  busyLabel,
  done,
  invalid,
  error,
}: {
  endpoint: string;
  token: string;
  button: string;
  busyLabel: string;
  done: ReactNode;
  invalid: ReactNode;
  error: string;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "invalid" | "error">(
    token ? "idle" : "invalid",
  );
  if (state === "done")
    return (
      <div role="status" className="rounded-2xl border border-brand-100 bg-brand-50 p-6 sm:p-8">
        <CheckCircle2 className="size-10 text-brand-700" aria-hidden />
        <div className="mt-4">{done}</div>
      </div>
    );
  if (state === "invalid")
    return <div className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">{invalid}</div>;
  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          try {
            const res = await fetch(endpoint, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ token }),
            });
            setState(res.ok ? "done" : res.status === 400 ? "invalid" : "error");
          } catch {
            setState("error");
          }
        }}
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-700 px-8 font-semibold text-white hover:bg-brand-900 disabled:opacity-60"
      >
        {state === "busy" ? busyLabel : button}
      </button>
      {state === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
