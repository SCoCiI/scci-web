# Project conventions for AI assistants

Website of the Safety Committee of Chinese in Ireland (SCCI). Read `README.md` first.

## Process

- Product requirements live in `docs/prd/`, architecture decisions in `docs/adr/`, technical specs in `docs/spec/`. Read the relevant documents before changing code.
- Every feature starts with a PRD. Technical decisions go into an ADR (technical choices only — product behaviour belongs in the PRD). Features involving data models, APIs, security/privacy or cross-module work need a SPEC before code (ADR-0001 §1).
- ADR changes after publication: never delete text; mark superseded sections and append to the change log (`docs/adr/README.md`).
- Docs are written in Chinese.

## Internationalisation (ADR-0003)

- Every user-facing UI string must be added to **all** locale files in `apps/web/messages/` in the same change (20 public locales; the back office only needs zh-Hans, zh-Hant, en). Translate them; do not leave English placeholders. Traditional Chinese uses Taiwan wording.
- Privacy policy and terms of use are English only.
- Missing keys fall back to English per key, but `pnpm check:i18n` must still pass.
- RTL: use logical Tailwind classes only (`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`/`text-start`). ESLint rejects physical ones.

## Privacy rules (ADR-0002 §6, ADR-0004 §5)

- Public pages must not write cookies or browser storage. No third-party embeds or trackers.
- Never commit secrets, credentials, real data or raw conversation material. `chat_history/` is local only.
- Incident records contain no names or contact details; logs must not contain personal data or free text.

## Commands

Requires Node 24 (`.nvmrc`) and pnpm.

| Command | Purpose |
|---|---|
| `pnpm db:up` / `pnpm db:migrate` | Start local MySQL and Mailpit (Docker); create accounts and apply migrations |
| `pnpm dev` | Start the web app (3000) and the API (4000); `/api/*` is proxied to the API |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |
| `pnpm typecheck` | TypeScript |
| `pnpm check:i18n` | Locale file consistency |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:api` | API tests against the local MySQL |
| `pnpm build && pnpm e2e` | End-to-end tests (Playwright, phone/tablet/desktop) |
| `pnpm build && pnpm e2e:admin` | Back-office end-to-end tests (needs `pnpm db:up` and `pnpm db:migrate`) |

## Commits

Conventional Commits (`feat:`, `fix:`, `docs:` …). Commit and push only when asked.
