"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CATEGORY_KINDS, CATEGORY_NAME_MAX, type CategoryKind } from "@scci/shared";
import { ArrowDown, ArrowUp, ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Select } from "@/components/ui/select";
import { errorKey, postJson, sendJson, type ApiResult } from "@/lib/admin/api";
import { cn } from "@/lib/cn";
import { Alert, Field, SubmitButton } from "../form";
import { useToast } from "../toast";
import { Badge, Card, ConfirmDialog, Modal, PageHeader, primaryButton, secondaryButton } from "../ui";
import { useCategories, type Category } from "./data";

/** Admins maintain incident types, places and sources (PRD-0009 §5.5, SPEC-0007 §9.6). */

type Names = { nameZhHans: string; nameZhHant: string; nameEn: string };
const NO_NAMES: Names = { nameZhHans: "", nameZhHant: "", nameEn: "" };

const itemClass =
  "flex min-h-10 cursor-pointer items-center rounded-lg px-3 text-sm text-neutral-700 outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700";

export function CategoriesPage() {
  const t = useTranslations("incidentCategories");
  const ti = useTranslations("incidents");
  const tc = useTranslations();
  const cats = useCategories();
  const toast = useToast();
  const [kind, setKind] = useState<CategoryKind>("incident_type");
  const [editing, setEditing] = useState<{ category: Category | null } | null>(null);
  const [merging, setMerging] = useState<Category | null>(null);
  const [confirm, setConfirm] = useState<{ message: string; run: () => Promise<void> } | null>(null);

  /** Runs an API call, shows the outcome, reloads the list. */
  const act = async (call: Promise<ApiResult<unknown>>, done: string) => {
    const res = await call;
    if (!res.ok) {
      toast(tc(`errors.${errorKey(res.code)}`), "error");
      return false;
    }
    toast(done);
    await cats.reload();
    return true;
  };

  const list = (cats.categories ?? []).filter((c) => c.kind === kind);
  const movable = list.filter((c) => !c.isOther);

  const move = (index: number, by: -1 | 1) => {
    const ids = movable.map((c) => c.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id!);
    void act(sendJson("PUT", "/api/admin/incident-categories/order", { kind, ids }), t("reordered"));
  };

  return (
    <div className="space-y-5">
      <Link href="/incidents" className="text-sm font-medium text-brand-700 hover:underline">
        ← {ti("back")}
      </Link>
      <PageHeader title={t("title")}>
        <button type="button" className={primaryButton} onClick={() => setEditing({ category: null })}>
          <Plus className="size-4" aria-hidden />
          {t("add")}
        </button>
      </PageHeader>

      <nav aria-label={t("title")} className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1 border-b border-neutral-200">
          {CATEGORY_KINDS.map((k) => (
            <li key={k}>
              <button
                type="button"
                aria-current={k === kind ? "page" : undefined}
                onClick={() => setKind(k)}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap",
                  k === kind
                    ? "border-brand-700 text-brand-700"
                    : "border-transparent text-neutral-600 hover:text-brand-700",
                )}
              >
                {t(`kinds.${k}`)}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {cats.failed && <Alert>{tc("errors.generic")}</Alert>}
      {!cats.categories && !cats.failed && <p className="text-sm text-neutral-500">{tc("common.loading")}</p>}

      {cats.categories && (
        <Card className="p-0 sm:p-0">
          <ul className="divide-y divide-neutral-100">
            {list.map((c) => {
              const index = movable.findIndex((m) => m.id === c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className={cn("font-medium", c.active ? "text-neutral-900" : "text-neutral-500")}>
                      {cats.nameOf(c)}
                      {!c.active && (
                        <span className="ms-2 align-middle">
                          <Badge tone="amber">{t("inactive")}</Badge>
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {t("usage", { count: c.usage ?? 0 })}
                      {c.isOther && ` · ${t("otherFixed")}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {!c.isOther && (
                      <>
                        <button
                          type="button"
                          disabled={index <= 0}
                          onClick={() => move(index, -1)}
                          aria-label={t("moveUpLabel", { name: cats.nameOf(c) })}
                          className="inline-flex size-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-brand-50 hover:text-brand-700 disabled:text-neutral-300 disabled:hover:bg-transparent"
                        >
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          disabled={index >= movable.length - 1}
                          onClick={() => move(index, 1)}
                          aria-label={t("moveDownLabel", { name: cats.nameOf(c) })}
                          className="inline-flex size-9 items-center justify-center rounded-lg text-neutral-600 hover:bg-brand-50 hover:text-brand-700 disabled:text-neutral-300 disabled:hover:bg-transparent"
                        >
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                      </>
                    )}
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger
                        className={`${secondaryButton} min-h-9 px-3`}
                        aria-label={t("actionsLabel", { name: cats.nameOf(c) })}
                      >
                        {tc("common.actions")}
                        <ChevronDown className="size-4" aria-hidden />
                      </DropdownMenu.Trigger>
                      <DropdownMenu.Portal>
                        <DropdownMenu.Content
                          align="end"
                          sideOffset={6}
                          className="z-50 min-w-44 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
                        >
                          <DropdownMenu.Item
                            className={itemClass}
                            onSelect={() => setEditing({ category: c })}
                          >
                            {t("rename")}
                          </DropdownMenu.Item>
                          {!c.isOther && (
                            <DropdownMenu.Item
                              className={itemClass}
                              onSelect={() =>
                                c.active
                                  ? setConfirm({
                                      message: t("deactivateConfirm", { name: cats.nameOf(c) }),
                                      run: async () => {
                                        await act(
                                          postJson(`/api/admin/incident-categories/${c.id}/deactivate`, {}),
                                          t("deactivated"),
                                        );
                                      },
                                    })
                                  : void act(
                                      postJson(`/api/admin/incident-categories/${c.id}/activate`, {}),
                                      t("activated"),
                                    )
                              }
                            >
                              {c.active ? t("deactivate") : t("activate")}
                            </DropdownMenu.Item>
                          )}
                          {!c.isOther && (
                            <DropdownMenu.Item className={itemClass} onSelect={() => setMerging(c)}>
                              {t("merge")}
                            </DropdownMenu.Item>
                          )}
                          {!c.isOther && !c.usage && (
                            <DropdownMenu.Item
                              className={cn(
                                itemClass,
                                "text-red-700 data-[highlighted]:bg-red-50 data-[highlighted]:text-red-800",
                              )}
                              onSelect={() =>
                                setConfirm({
                                  message: t("deleteConfirm", { name: cats.nameOf(c) }),
                                  run: async () => {
                                    await act(
                                      sendJson("DELETE", `/api/admin/incident-categories/${c.id}`),
                                      t("deletedOk"),
                                    );
                                  },
                                })
                              }
                            >
                              {t("delete")}
                            </DropdownMenu.Item>
                          )}
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {editing && (
        <NamesDialog
          category={editing.category}
          onClose={() => setEditing(null)}
          onSave={async (names) =>
            editing.category
              ? act(
                  sendJson("PUT", `/api/admin/incident-categories/${editing.category.id}`, names),
                  t("renamed"),
                )
              : act(postJson("/api/admin/incident-categories", { kind, ...names }), t("added"))
          }
        />
      )}

      {merging && (
        <MergeDialog
          category={merging}
          options={list.filter((c) => c.id !== merging.id)}
          nameOf={cats.nameOf}
          onClose={() => setMerging(null)}
          onMerge={(intoId) =>
            act(postJson(`/api/admin/incident-categories/${merging.id}/merge`, { intoId }), t("merged"))
          }
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        danger
        message={confirm?.message ?? ""}
        onConfirm={async () => {
          await confirm?.run();
        }}
      />
    </div>
  );
}

function NamesDialog({
  category,
  onClose,
  onSave,
}: {
  category: Category | null;
  onClose: () => void;
  onSave: (names: Names) => Promise<boolean>;
}) {
  const t = useTranslations("incidentCategories");
  const [names, setNames] = useState<Names>(
    category
      ? { nameZhHans: category.nameZhHans, nameZhHant: category.nameZhHant, nameEn: category.nameEn }
      : NO_NAMES,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = Object.fromEntries(Object.entries(names).map(([k, v]) => [k, v.trim()])) as Names;
    if (Object.values(trimmed).some((v) => !v)) return setError(true);
    setBusy(true);
    const ok = await onSave(trimmed);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={category ? t("renameTitle") : t("addTitle")}
      description={category ? t("renameHint") : undefined}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert>{t("nameRequired")}</Alert>}
        {(["nameZhHans", "nameZhHant", "nameEn"] as const).map((key) => (
          <Field
            key={key}
            label={t(key)}
            value={names[key]}
            maxLength={CATEGORY_NAME_MAX}
            onChange={(e) => {
              setNames((n) => ({ ...n, [key]: e.target.value }));
              setError(false);
            }}
          />
        ))}
        <SubmitButton busy={busy}>{t("save")}</SubmitButton>
      </form>
    </Modal>
  );
}

function MergeDialog({
  category,
  options,
  nameOf,
  onClose,
  onMerge,
}: {
  category: Category;
  options: Category[];
  nameOf: (c: Category) => string;
  onClose: () => void;
  onMerge: (intoId: string) => Promise<boolean>;
}) {
  const t = useTranslations("incidentCategories");
  const [into, setInto] = useState("");
  const [busy, setBusy] = useState(false);
  const target = options.find((o) => o.id === into);

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("mergeTitle", { name: nameOf(category) })}
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!target) return;
          setBusy(true);
          const ok = await onMerge(target.id);
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <Select
          fullWidth
          label={t("mergeInto")}
          value={into}
          placeholder={"—"}
          onValueChange={setInto}
          options={options.map((o) => ({ value: o.id, label: nameOf(o) }))}
        />
        {target && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm leading-relaxed text-amber-900">
            {t("mergeConfirm", { count: category.usage ?? 0, into: nameOf(target), name: nameOf(category) })}
          </p>
        )}
        <div className="[&_button]:bg-red-700 [&_button:hover]:bg-red-800">
          <SubmitButton busy={busy} disabled={!target}>
            {t("mergeButton")}
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
