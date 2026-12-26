# scci-web

The website of the **Safety Committee of Chinese in Ireland** (SCCI) · 爱尔兰华人安全委员会 · Coiste Sábháilteachta na Síneach in Éirinn.

Website: [scci.ie](https://scci.ie) (not yet live)

[中文说明](#中文说明)

## About

SCCI is a grassroots, volunteer-run organisation founded in Dublin in December 2026 by people of Chinese heritage living in Ireland. Its aims are set out in its Founding Declaration: support and referral for people affected by discrimination, harassment, hate and violence; recording incidents; partnership with public bodies; and civic participation.

This repository contains the organisation's website:

- **Public site** – organisation information, the Founding Declaration, past and upcoming events, help guidance, and aggregated, anonymised incident statistics. Available in 20 languages.
- **Internal back office** – for invited volunteers only: recording incidents, publishing upcoming events, sending email updates, and user management.

## Project status

Early development. Architecture decisions, the product requirements overview and the public site shell (header, footer, language switcher, 404 page) are in place; feature pages are next.

## Principles

- **Public code, private data.** The code is open so that the methods behind any published statistics can be inspected. No real data, credentials or secrets ever enter this repository.
- **No tracking.** The public site sets no tracking or analytics cookies and embeds no third-party content. Visitor statistics are cookieless.
- **Minimal personal data.** Incident records contain no names or contact details. Published statistics are aggregated and anonymised.
- **Data stays in Ireland.** Hosting and email run in the AWS Ireland region (eu-west-1).

## Documentation

All documentation is in Chinese and lives in [`docs/`](docs/):

| Folder | Contents |
|---|---|
| [`docs/prd/`](docs/prd/) | Product requirements: what we build and for whom |
| [`docs/adr/`](docs/adr/) | Architecture decision records: which technology and why |
| [`docs/spec/`](docs/spec/) | Technical specifications: how complex features are implemented |

Every feature starts with a PRD; technical decisions are recorded as ADRs, and features involving data models, APIs, security or privacy also get a SPEC before any code is written.

## Tech stack

| Area | Choice |
|---|---|
| Frontend | Next.js (App Router), shadcn/ui, Tailwind CSS, next-intl |
| Backend | Fastify, TypeScript, Prisma, Better Auth |
| Database | MySQL 8 (Amazon RDS) |
| Infrastructure | AWS EC2 (eu-west-1), Docker Compose, Nginx, Cloudflare (DNS, CDN, WAF, Tunnel, Turnstile) |
| Email | Amazon SES |
| CI/CD | GitHub Actions |
| Observability | Cloudflare Web Analytics, OpenTelemetry, Grafana Cloud |

See [`docs/adr/`](docs/adr/) for the reasoning behind each choice.

## Development

Requires Node.js 24 (see `.nvmrc`) and pnpm.

```sh
pnpm install
cp .env.example .env
pnpm db:up        # local MySQL (port 3307) and Mailpit (http://localhost:8025), needs Docker
pnpm db:migrate   # create database accounts and apply migrations
pnpm dev          # web http://localhost:3000, API http://localhost:4000
pnpm lint && pnpm typecheck && pnpm check:i18n && pnpm test
pnpm test:api     # API tests against the local MySQL
pnpm build && pnpm e2e
pnpm e2e:admin    # back office: http://admin.localhost:3000 in development
```

Every pull request runs the same checks, plus a secret scan, in GitHub Actions.

## Contact

- Email: chinesesafetyie@zohomail.eu
- Instagram: [@safetycommitteeofchineseie](https://www.instagram.com/safetycommitteeofchineseie)

To report a security vulnerability, please email the address above rather than opening a public issue.

In an emergency, call **999** or **112**. SCCI does not replace An Garda Síochána or emergency services.

## License

Copyright (C) 2026 Safety Committee of Chinese in Ireland.

Licensed under the [GNU Affero General Public License v3.0](LICENSE). If you run a modified version of this software as a network service, you must make your modified source code available to its users.

---

## 中文说明

爱尔兰华人安全委员会（SCCI）是由在爱华人于 2026 年 12 月在都柏林发起的民间志愿者组织，使命见《共同宣言》：安全支持与转介、记录歧视与暴力事件、与各方合作、促进公共参与。

本仓库是组织的网站，包括：

- **公开站点**：组织介绍、《共同宣言》、过往与未来活动、求助指引，以及经匿名化汇总的袭击事件统计。支持 20 种语言。
- **内部后台**：仅限受邀志愿者使用，用于记录袭击事件、发布未来活动、发送邮件推送和管理用户。

**项目状态**：开发初期。已完成架构决策、产品需求总览与公开站点框架（页头、页脚、语言切换、404 页面），接下来开发各功能页面。

**原则**：代码公开、数据私有；公开站点不追踪访客、不嵌入第三方内容；袭击事件不记录姓名与联系方式；数据存放在爱尔兰境内。

**文档**：见 [`docs/`](docs/)。开发流程为「PRD →（按需）SPEC → 代码」，技术决策记录在 ADR 中。

**联系**：chinesesafetyie@zohomail.eu · Instagram [@safetycommitteeofchineseie](https://www.instagram.com/safetycommitteeofchineseie)

紧急情况请拨打 **999** 或 **112**。

**许可证**：[GNU AGPL-3.0](LICENSE)。修改本软件并以网络服务形式对外提供时，须向用户公开修改后的源代码。
