"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, UserPlus } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ADMIN_LOCALES, type AdminLocale, type Permission, type Role } from "@scci/shared";
import { errorKey, getJson, postJson } from "@/lib/admin/api";
import { ADMIN_LOCALE_LABELS } from "@/lib/admin/locale";
import { Select } from "@/components/ui/select";
import { Alert, Field } from "./form";
import { Badge, Card, ConfirmDialog, Modal, PageHeader, primaryButton, secondaryButton } from "./ui";
import { SubmitButton } from "./form";

/** A2 user management (PRD-0004 §9). The API enforces every rule; the UI only hides what can't be done. */

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: "pending" | "active" | "disabled";
  activated: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  invitationExpiresAt: string | null;
}

interface Me {
  id: string;
  role: Role;
  permissions: Permission[];
}

type Action = "resend" | "revoke" | "disable" | "enable" | "revokeSessions" | "makeAdmin" | "removeAdmin";

const ACTION_REQUEST: Record<Action, (id: string) => [string, unknown?]> = {
  resend: (id) => [`/api/admin/users/${id}/invitation/resend`],
  revoke: (id) => [`/api/admin/users/${id}/invitation/revoke`],
  disable: (id) => [`/api/admin/users/${id}/disable`],
  enable: (id) => [`/api/admin/users/${id}/enable`],
  revokeSessions: (id) => [`/api/admin/users/${id}/revoke-sessions`],
  makeAdmin: (id) => [`/api/admin/users/${id}/role`, { role: "admin" }],
  removeAdmin: (id) => [`/api/admin/users/${id}/role`, { role: "volunteer" }],
};

const CONFIRM_KEY: Record<Action, string> = {
  resend: "confirmResend",
  revoke: "confirmRevoke",
  disable: "confirmDisable",
  enable: "confirmEnable",
  revokeSessions: "confirmRevokeSessions",
  makeAdmin: "confirmMakeAdmin",
  removeAdmin: "confirmRemoveAdmin",
};

/** Mirrors the API's rules (PRD-0004 §3) to decide which actions to offer. */
function actionsFor(me: Me, u: UserRow): (Action | "changeEmail")[] {
  if (u.id === me.id || u.role === "super_admin") return [];
  const can = (p: Permission) => me.permissions.includes(p);
  const canManage = u.role === "admin" ? me.role === "super_admin" : can("user:disable");
  const out: (Action | "changeEmail")[] = [];
  if (u.status === "pending" && can("user:invite")) out.push("resend", "revoke");
  if (u.status === "active" && canManage) out.push("revokeSessions", "changeEmail", "disable");
  // A disabled account that was activated can be restored; a withdrawn invitation can be resent.
  if (u.status === "disabled" && u.activated && canManage) out.push("enable");
  if (u.status === "disabled" && !u.activated && can("user:invite")) out.push("resend");
  if (u.status === "active" && can("admin:appoint"))
    out.push(u.role === "admin" ? "removeAdmin" : "makeAdmin");
  return out;
}

export function UsersPage({ me }: { me: Me }) {
  const t = useTranslations();
  const format = useFormatter();
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<UserRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [pending, setPending] = useState<{ action: Action; user: UserRow } | null>(null);
  const [emailFor, setEmailFor] = useState<UserRow | null>(null);

  const load = useCallback(
    async (after?: string) => {
      setLoading(true);
      const params = new URLSearchParams();
      if (role) params.set("role", role);
      if (status) params.set("status", status);
      if (after) params.set("cursor", after);
      const res = await getJson<{ items: UserRow[]; nextCursor: string | null }>(
        `/api/admin/users?${params}`,
      );
      setLoading(false);
      if (!res.ok) return setNotice({ tone: "error", text: t(`errors.${errorKey(res.code)}`) });
      setRows((prev) => (after ? [...prev, ...res.data.items] : res.data.items));
      setCursor(res.data.nextCursor);
    },
    [role, status, t],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetching on filter change
    void load();
  }, [load]);

  const run = async (action: Action, user: UserRow) => {
    const [path, body] = ACTION_REQUEST[action](user.id);
    const res = await postJson(path, body ?? {});
    setNotice(
      res.ok
        ? { tone: "success", text: t("users.done") }
        : { tone: "error", text: t(`errors.${errorKey(res.code)}`) },
    );
    await load();
  };

  const formatDate = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : t("common.never");
  const statusTone = { pending: "amber", active: "green", disabled: "red" } as const;

  return (
    <div>
      <PageHeader title={t("users.title")}>
        {me.permissions.includes("user:invite") && (
          <button type="button" className={primaryButton} onClick={() => setInviteOpen(true)}>
            <UserPlus className="size-4" aria-hidden />
            {t("users.invite")}
          </button>
        )}
      </PageHeader>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <Select
          fullWidth
          label={t("users.role")}
          value={role}
          onValueChange={setRole}
          options={[
            { value: "", label: t("common.all") },
            ...(["volunteer", "admin", "super_admin"] as const).map((r) => ({
              value: r,
              label: t(`roles.${r}`),
            })),
          ]}
        />
        <Select
          fullWidth
          label={t("users.status")}
          value={status}
          onValueChange={setStatus}
          options={[
            { value: "", label: t("common.all") },
            ...(["pending", "active", "disabled"] as const).map((s) => ({
              value: s,
              label: t(`status.${s}`),
            })),
          ]}
        />
      </div>

      {notice && (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      )}

      <Card className="p-0 sm:p-0">
        {rows.length === 0 && !loading ? (
          <p className="p-6 text-sm text-neutral-500">{t("users.empty")}</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {rows.map((u) => {
              const actions = actionsFor(me, u);
              return (
                <li
                  key={u.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-neutral-900">
                      <span className="truncate">{u.name}</span>
                      {u.id === me.id && <Badge tone="brand">{t("users.you")}</Badge>}
                    </p>
                    <p className="truncate text-sm text-neutral-500">{u.email}</p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {u.status === "pending" && u.invitationExpiresAt
                        ? t("users.invitationExpires", { date: formatDate(u.invitationExpiresAt) })
                        : `${t("users.lastLogin")}: ${formatDate(u.lastLoginAt)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={u.role === "volunteer" ? "neutral" : "brand"}>{t(`roles.${u.role}`)}</Badge>
                    <Badge tone={statusTone[u.status]}>{t(`status.${u.status}`)}</Badge>
                    {actions.length > 0 && (
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger className={`${secondaryButton} min-h-9 px-3`}>
                          {t("common.actions")}
                          <ChevronDown className="size-4" aria-hidden />
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.Content
                            align="end"
                            sideOffset={6}
                            className="z-50 min-w-48 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg"
                          >
                            {actions.map((a) => (
                              <DropdownMenu.Item
                                key={a}
                                onSelect={() =>
                                  a === "changeEmail" ? setEmailFor(u) : setPending({ action: a, user: u })
                                }
                                className="flex min-h-10 cursor-pointer items-center rounded-lg px-3 text-sm text-neutral-700 outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-brand-700"
                              >
                                {t(`users.${a}`)}
                              </DropdownMenu.Item>
                            ))}
                          </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {cursor && (
        <div className="mt-4 text-center">
          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={() => void load(cursor)}
          >
            {t("common.loadMore")}
          </button>
        </div>
      )}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onInvited={async (email) => {
          setNotice({ tone: "success", text: t("users.invited", { email }) });
          await load();
        }}
      />

      {pending && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setPending(null)}
          message={t(`users.${CONFIRM_KEY[pending.action]}`, { name: pending.user.name })}
          danger={pending.action === "disable" || pending.action === "revoke"}
          onConfirm={() => run(pending.action, pending.user)}
        />
      )}

      {emailFor && (
        <ChangeEmailDialog
          user={emailFor}
          onClose={() => setEmailFor(null)}
          onSent={(email) => setNotice({ tone: "success", text: t("users.emailChangeSent", { email }) })}
        />
      )}
    </div>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  onInvited,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited: (email: string) => Promise<void>;
}) {
  const t = useTranslations();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [locale, setLocale] = useState<AdminLocale>("zh-Hans");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await postJson("/api/admin/users/invitations", {
      email: email.trim(),
      name: name.trim(),
      locale,
    });
    setBusy(false);
    if (!res.ok) return setError(t(`errors.${errorKey(res.code)}`));
    onOpenChange(false);
    setEmail("");
    setName("");
    await onInvited(email.trim());
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t("users.inviteTitle")}
      description={t("users.inviteHint")}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert>{error}</Alert>}
        <Field
          label={t("users.email")}
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label={t("users.name")}
          required
          maxLength={50}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Select
          fullWidth
          label={t("users.language")}
          value={locale}
          onValueChange={(v) => setLocale(v as AdminLocale)}
          options={ADMIN_LOCALES.map((l) => ({ value: l, label: ADMIN_LOCALE_LABELS[l] }))}
        />
        <SubmitButton busy={busy} disabled={!email || !name}>
          {t("users.send")}
        </SubmitButton>
      </form>
    </Modal>
  );
}

function ChangeEmailDialog({
  user,
  onClose,
  onSent,
}: {
  user: UserRow;
  onClose: () => void;
  onSent: (email: string) => void;
}) {
  const t = useTranslations();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("users.changeEmailTitle", { name: user.name })}
      description={t("users.changeEmailHint")}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          const res = await postJson(`/api/admin/users/${user.id}/email`, { newEmail: email.trim() });
          setBusy(false);
          if (!res.ok) return setError(t(`errors.${errorKey(res.code)}`));
          onSent(email.trim());
          onClose();
        }}
      >
        {error && <Alert>{error}</Alert>}
        <Field
          label={t("users.newEmail")}
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <SubmitButton busy={busy} disabled={!email}>
          {t("users.sendConfirmation")}
        </SubmitButton>
      </form>
    </Modal>
  );
}
