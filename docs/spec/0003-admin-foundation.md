# SPEC-0003 后台地基：后端、认证、账号与操作日志

- 状态：草稿
- 日期：2026-12-26
- 相关 PRD：0004
- 相关 ADR：0002 §8、0003 §11、0004 §1、§3、§4、§6、§8、§9、0005 §1、§4–§7、§10、§11、0007

## 1. 范围

实现 PRD-0004：Fastify 后端、MySQL 与 Prisma、Better Auth 认证（邀请、登录、重置密码、用户设置）、角色权限、操作日志、`admin.scci.ie` 后台框架与页面、系统邮件，以及本地开发环境与部署的相应变化。

不包含：A0 仪表盘的统计内容、A3–A5、A7。

## 2. 目录

```
apps/
├── web/                        # Next.js：公开站点 + 后台（按主机名隔离）
│   └── src/app/
│       ├── [locale]/           # 公开页面
│       └── admin/              # 后台页面（只在后台主机可达，见 §9）
└── api/                        # 新增：Fastify 后端
    ├── prisma/
    │   ├── schema.prisma
    │   └── migrations/
    ├── src/
    │   ├── server.ts           # 入口
    │   ├── app.ts              # 组装插件与路由（测试中复用）
    │   ├── auth/               # Better Auth 配置、权限、密码检查
    │   ├── routes/admin/       # /api/admin/* 路由
    │   ├── audit/              # 操作日志写入
    │   ├── mail/               # SES 发信与邮件模板
    │   └── lib/                # 数据库、配置、限流等
    └── scripts/                # 维护脚本（§12）
packages/shared/src/
├── locales.ts                  # 已有；新增后台语言子集
├── permissions.ts              # 新增：权限点、角色、映射
└── schemas/                    # 新增：zod schema（前后端共用）
```

## 3. 技术选型与版本

| 项目 | 选择 |
|---|---|
| 后端框架 | Fastify 5 + `fastify-type-provider-zod` |
| 认证 | Better Auth 1.7（插件：`twoFactor`、`captcha`；不使用 `admin` 插件，见 §5.1） |
| ORM | Prisma 7（MySQL，经 MariaDB 驱动适配器连接），Better Auth 使用其 Prisma 适配器。不用 Prisma 8：发布不久，且 Better Auth 只支持到 Prisma 7 |
| 数据库 | MySQL 8.4 LTS |
| 主键 | UUID v7，`CHAR(36)`；Better Auth 通过 `advanced.database.generateId` 生成 |
| 构建 | esbuild 打包（`apps/api/build.mjs`）：`@scci/shared` 以 TypeScript 源码发布，Node 无法从 `node_modules` 直接加载，因此打包进产物；第三方依赖保持外部引用 |
| 邮件 | `@aws-sdk/client-sesv2`；本地发往 Mailpit（SMTP，`nodemailer`） |
| 限流 | Better Auth 内置限流（认证接口）+ `@fastify/rate-limit`（其余接口），计数存于内存 |
| 测试 | Vitest；API 测试连接真实 MySQL（本地 docker-compose，CI 用服务容器） |

具体版本在实现时锁定到当时的最新稳定版。

## 4. 数据模型

### 4.1 Better Auth 表

`user`、`session`、`account`、`verification`、`twoFactor` 由 Better Auth 定义，通过其 CLI 生成 Prisma schema 后纳入同一套迁移。`user` 表扩展字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `role` | `VARCHAR(20)` | `volunteer` / `admin` / `super_admin` |
| `banned`、`banReason`、`banExpires` | | `banned=true` 即「已停用」，不设过期时间 |
| `status` | `ENUM('pending','active')` | 待激活 / 已激活；停用状态由 `banned` 表示 |
| `locale` | `VARCHAR(10)` | `zh-Hans` / `zh-Hant` / `en`，界面语言与邮件语言；在应用层校验 |
| `twoFactorEnabled` | `BOOLEAN` | 激活时设为 `true`，所有账号强制启用 |
| `lastLoginAt` | `DATETIME(3)` | 登录成功时更新 |
| `anonymizedAt` | `DATETIME(3)` | 匿名化时间（§12） |

### 4.2 `invitation`

| 字段 | 说明 |
|---|---|
| `id` | UUID v7 |
| `userId` | 被邀请的（待激活）用户 |
| `tokenHash` | 激活令牌的 SHA-256；令牌本身只出现在邮件链接中 |
| `expiresAt` | 创建后 72 小时 |
| `usedAt`、`revokedAt` | 已使用 / 已撤回时间 |
| `invitedById` | 邀请人 |

重发邀请时把旧记录标记为 `revokedAt`，再新建一条。

### 4.3 `audit_log`

| 字段 | 说明 |
|---|---|
| `id` | UUID v7 |
| `createdAt` | `DATETIME(3)` |
| `actorId` | 操作人；未登录的事件（如登录失败）为空 |
| `actorLabel` | 操作人用户名快照；维护脚本记为 `maintenance-script:<执行人>` |
| `action` | 如 `auth.login.succeeded`、`user.invited`、`user.disabled`（完整列表见代码常量） |
| `targetType`、`targetId` | 操作对象 |
| `changedFields` | JSON 字符串数组，只含字段名，不含值 |
| `ip` | `CF-Connecting-IP`（ADR-0005 §7） |
| `userAgent` | 截断至 200 字符 |

索引：`(createdAt)`、`(actorId, createdAt)`、`(action, createdAt)`、`(targetType, targetId)`。

**只追加**：应用的数据库账号对 `audit_log` 只有 `INSERT`、`SELECT` 权限（§11.2）。清理过期记录（3 年）由维护脚本使用迁移账号执行。

## 5. 认证配置

### 5.1 Better Auth

- **注册关闭**：`emailAndPassword.disableSignUp: true`；账号只由邀请流程（§6.1）创建。
- **密码**：最少 12、最多 128 字符；不能与邮箱相同；scrypt 哈希（默认）。
- **两步验证**：`twoFactor` 插件，只启用 OTP（邮箱验证码），不启用 TOTP 与备用码。
  - `otpOptions.period`：10 分钟；`digits`：6；`allowedAttempts`：5。
  - **多个验证码同时有效：不支持。** 经查 Better Auth 1.7.32 源码，OTP 以 `2fa-otp-<key>` 为标识存于 `verification` 表，校验时只取一条记录，重发即以新码为准。按 PRD-0004 §6 的退回方案，**只有最新发出的验证码有效**，不自行实现。
  - 重发间隔 60 秒、每次登录最多发送 5 次：由路由层限流实现（§5.3）。
- **会话**：`expiresIn` 7 天，`updateAge` 1 天（滑动续期）。Better Auth 没有会话最长寿命设置，**30 天上限**由后端鉴权中间件检查 `session.createdAt`，超过即吊销并要求重新登录。
- **cookie**：只作用于后台主机（不设 `Domain`），`HttpOnly`、`Secure`、`SameSite=Lax`，使用 `__Secure-` 前缀；本地开发（HTTP）关闭 `Secure`。
- **不使用 admin 插件**：它自带的接口（创建用户、设置任意角色、模拟登录等）与本项目的规则不符，例如 Admin 可借其把他人设为 Super Admin。角色、停用状态作为 `user` 表字段由我们自己的接口维护（§7），权限校验见 §5.2。
- **只开放白名单接口**：`/api/auth/*` 中只有登录、登出、发送与校验验证码、申请与完成重置密码、修改密码、查看与退出登录设备这几个接口可以访问，其余（注册、TOTP、受信任设备、绕过操作日志的资料修改等）一律返回 404。
- **captcha 插件**：Cloudflare Turnstile，作用于 `/sign-in/email`、`/request-password-reset` 与激活接口。
- **主键**：`generateId` 返回 UUID v7。
- **可信来源**：`trustedOrigins` 只含后台主机（如 `https://admin.scci.ie`）。

### 5.2 权限

`packages/shared/src/permissions.ts` 定义权限点与角色映射（PRD 总览 §2），后端据此校验，前端用于显示或隐藏菜单与按钮。后端每个 `/api/admin/*` 路由声明所需权限点，由统一的 `preHandler` 校验：

| 路由组 | 权限点 |
|---|---|
| 用户列表 | `user:invite` 或 `user:disable` |
| 邀请、重发、撤回 | `user:invite` |
| 停用、恢复、吊销会话、修改邮箱 | `user:disable`，且目标为 Volunteer；目标为 Admin 时须为 Super Admin |
| 任命、撤销 Admin | `admin:appoint` |
| 操作日志 | `audit:read` |

额外规则：不能操作自己；不能操作 Super Admin；不能把任何人设为 Super Admin（只有维护脚本可以）。

### 5.3 限流

| 接口 | 限额 | 计数维度 |
|---|---|---|
| 登录（密码） | 每 15 分钟 30 次（成功也计入） | IP |
| 登录失败 | 每 15 分钟 5 次（只计失败） | 邮箱 |
| 发送验证码 | 60 秒 1 次；每次登录最多 5 次 | 登录会话 |
| 校验验证码 | 由 Better Auth `allowedAttempts` 限制 | 验证码 |
| 申请重置密码 | 每小时 5 次 | IP；以及同一邮箱每小时 3 次 |
| 激活提交 | 总上限每 15 分钟 100 次；可疑失败（链接无效、人机验证失败、请求格式错误）每 15 分钟 10 次。密码不符合规则或已泄露**不计入** | IP |
| 重置提交 | 总上限每 15 分钟 100 次（密码被拒不计入单独限额） | IP |
| 打开激活链接（校验令牌） | 每 15 分钟 60 次 | IP |
| 其他 `/api/admin/*` | 每分钟 120 次 | 用户 |
| 系统邮件全局上限 | 每小时 200 封 | 全局 |

超限返回 `429` 与 `Retry-After`。限流与人机验证拦下的请求只记入系统日志，不写入操作日志（PRD-0004 §11）。

**计数方式**：后端只有一个进程，计数存于进程内存（ADR-0004 §8）：认证接口使用 Better Auth 内置限流器（内存存储），其余接口使用 `@fastify/rate-limit`，按邮箱、按登录会话等业务维度的计数同样存于内存。计数表最多保留 10,000 条，超出时淘汰最久未使用的条目，防止攻击者用大量不同的 IP 或邮箱耗尽内存。进程重启后计数清零。客户端 IP 一律取 `CF-Connecting-IP`（经 Nginx 的 `X-Real-IP` 传入，Fastify 只信任来自 Nginx 的该头）。

**Cloudflare 边缘限流**（ADR-0005 §4，第一层）：在 Cloudflare 后台为 `scci.ie` 添加一条限流规则：同一 IP 对 `/api/*` 每 10 秒超过 50 次请求时拦截 10 秒。在请求到达源站前挡住洪水式请求；后端的分接口限流作为第二层。

### 5.4 已泄露密码检查

Better Auth 自带的 `haveIBeenPwned` 插件在查询服务不可用时会拒绝设置密码，与 PRD-0004 §8「不可用时不阻止」不符，因此自行实现（约 30 行）：

- 计算密码的 SHA-1，向 `https://api.pwnedpasswords.com/range/<前 5 位>` 发起请求，附 `Add-Padding: true`，超时 3 秒。
- 返回结果中包含其余 35 位时，拒绝并提示更换。
- 请求失败或超时：放行，并记一条系统日志警告。
- 作用于激活、重置密码、修改密码三个入口。

## 6. 主要流程

### 6.1 邀请与激活

1. `POST /api/admin/users/invitations`：校验权限与邮箱唯一性 → 在一个事务中创建 `user`（`status=pending`，`role=volunteer`，无密码）、`invitation`、`audit_log` → 事务提交后发送邀请邮件。
2. 邮件链接：`https://admin.scci.ie/activate?token=<令牌>`。令牌为 32 字节随机数（base64url）。
3. `POST /api/auth/activate`（自定义接口，挂在 Better Auth 之外）：校验 Turnstile、令牌哈希、有效期、未使用未撤回 → 检查密码规则与泄露 → 在一个事务中写入 `account`（密码哈希，使用 Better Auth 的哈希函数）、把 `user` 更新为 `active` 与 `twoFactorEnabled=true`、标记 `invitation.usedAt`、写 `audit_log` → 服务端以刚设置的密码调用 Better Auth 的密码登录（服务端内部调用，不再校验 Turnstile），取得「待两步验证」状态并把相应 cookie 返回给浏览器，随即发送验证码 → 前端直接进入验证码页（§6.2 第 3 步）。不在激活后直接建立会话：激活链接泄露时，验证码仍能挡住抢先设置密码的人。

### 6.2 登录

1. `POST /api/auth/sign-in/email`（附 Turnstile 令牌）→ 密码正确时 Better Auth 返回「需要两步验证」，并设置临时的两步验证 cookie。
2. 前端调用 `/api/auth/two-factor/send-otp`，后端发出验证码邮件。
3. `POST /api/auth/two-factor/verify-otp` → 成功则建立会话，更新 `lastLoginAt`。
4. 停用（`banned`）或待激活的账号在第 1 步即被拒绝，返回与密码错误相同的错误。

### 6.3 重置密码、修改密码与邮箱

使用 Better Auth 自带接口：`request-password-reset`、`reset-password`（令牌 1 小时）、`change-password`（`revokeOtherSessions: true`）、`change-email`（确认链接 24 小时，发给新邮箱；确认后再向旧邮箱发通知）。重置成功后吊销该用户全部会话。

### 6.4 操作日志的写入

- **业务操作**（邀请、停用、任命等，由我们的路由实现）：日志与业务修改在同一个 Prisma 事务中写入（ADR-0004 §6）。
- **认证事件**（登录、登出、重置、修改密码等，由 Better Auth 实现）：通过 Better Auth 的 `hooks.after` 与 `databaseHooks` 写入。这类修改由 Better Auth 内部完成，无法与我们的日志放进同一事务；hook 写入失败时记系统日志错误。这是对 ADR-0004 §6 的有限偏离，只涉及认证事件。

## 7. 接口

认证接口沿用 Better Auth 的路径，挂载在 `/api/auth/*`。其余接口：

| 方法与路径 | 说明 |
|---|---|
| `GET /api/admin/me` | 当前用户、角色、权限点、界面语言 |
| `PATCH /api/admin/me` | 修改用户名、界面语言 |
| `GET /api/admin/me/sessions`、`DELETE /api/admin/me/sessions/:id` | 本人的登录设备 |
| `POST /api/admin/me/email` | 本人改绑邮箱（须当前密码；向新邮箱发确认链接） |
| `POST /api/auth/confirm-email` | 打开确认链接后生效：改邮箱、退出所有设备、通知旧邮箱（无需登录） |
| `GET /api/admin/users` | 用户列表（筛选：角色、状态；游标分页） |
| `POST /api/admin/users/invitations` | 邀请 |
| `POST /api/admin/users/:id/invitation/resend`、`…/revoke` | 重发、撤回邀请 |
| `POST /api/admin/users/:id/disable`、`…/enable` | 停用、恢复 |
| `POST /api/admin/users/:id/revoke-sessions` | 吊销全部会话 |
| `POST /api/admin/users/:id/email` | 修改邮箱（发确认链接到新邮箱） |

用户管理的规则：任何人不能操作自己或 Super Admin；邀请相关操作需要 `user:invite` 且对象为待激活账号；停用、恢复、吊销会话、改邮箱对 Volunteer 需要 `user:disable`，对 Admin 需要 Super Admin；角色只能在 Volunteer 与 Admin 之间切换，需要 `admin:appoint`，对象须为正常状态。撤回邀请即停用该待激活账号，之后可重发邀请；改角色、停用后对方的会话全部失效。改绑邮箱的确认令牌存于 `verification` 表（只存 SHA-256），24 小时有效，同一账号只保留最新一次申请。
| `POST /api/admin/users/:id/role` | 任命或撤销 Admin |
| `GET /api/admin/audit-logs` | 操作日志（筛选：操作人、操作类型、对象、时间范围；游标分页） |
| `POST /api/auth/activate`、`GET /api/auth/activate/:token` | 激活，及激活前校验令牌是否有效 |
| `GET /api/health` | 健康检查（检查数据库连接） |

请求与响应遵循 SPEC-0001 §5 的约定；请求体用 `packages/shared/src/schemas` 中的 zod schema 校验。

## 8. 系统邮件

- 发件人：`SCCI <no-reply@scci.ie>`；自定义 MAIL FROM 域 `mail.scci.ie`（ADR-0005 §10）。
- 模板集中在 `apps/api/src/mail/templates.ts`，每封邮件同时提供纯文字与 HTML 两个版本；无图片、无追踪像素、不改写链接；每封邮件含「如果这不是你本人的操作，请立即联系管理员」。
- HTML 版本：表格布局、内联样式（兼容主流邮件客户端），最大宽度 560 px；顶部为 SCCI 与组织全称，白色卡片内依次为标题、正文、验证码大字框或操作按钮（按钮下附可复制的链接）、补充说明；页脚为组织名称与「请勿直接回复」。颜色取自网站品牌色。
- 邮件中称呼系统为「SCCI 内部系统」，邀请邮件称「加入 SCCI 志愿者团队」（繁体为「志工團隊」）。
- 开发与测试环境通过 SMTP 发往 Mailpit；生产使用 SES（仅能发信的 IAM 用户，访问密钥存于 Parameter Store）。
- 发送在请求内同步完成（单封事务邮件，耗时可接受）。失败时接口返回错误，由用户重试；群发与重试队列属于 A5，不在本阶段。

## 9. 后台前端

### 9.1 主机名隔离（ADR-0002 §8）

- `apps/web/src/proxy.ts` 读取 `Host` 头：
  - 后台主机（环境变量 `ADMIN_HOST`，如 `admin.scci.ie`）：把 `/xxx` 内部改写到 `/admin/xxx`；不经过语言前缀处理；访问公开页面路径返回 404。
  - 其他主机：访问 `/admin/*` 一律返回 404。
  - 后台主机上不存在的路径由 `app/admin/[...rest]` 交给后台自己的 404 页面，使用后台的语言与样式。
- 后台页面按请求动态渲染（ADR-0002 §1），所有响应带 `X-Robots-Tag: noindex, nofollow` 与 `Cache-Control: no-store`。

### 9.2 页面

| 路径（后台主机上） | 页面 | 登录 |
|---|---|---|
| `/login` | 登录（两步） | 否 |
| `/forgot-password`、`/reset-password` | 忘记、重置密码 | 否 |
| `/activate` | 激活（设置密码） | 否 |
| `/` | 仪表盘占位页 | 是 |
| `/users` | 用户管理 | 是，需权限 |
| `/audit-logs` | 操作日志 | 是，需权限 |
| `/settings` | 用户设置 | 是 |
| `/confirm-email` | 确认新邮箱的落地页 | 否 |

- 服务端渲染时，Next.js 携带浏览器的 cookie 经 Docker 内网调用 `GET /api/admin/me`；未登录则跳转 `/login`，无权限则显示 403 页。
- 表单使用 react-hook-form 与共享的 zod schema；按钮在请求期间禁用，防止重复提交。
- 后台使用与公开站点相同的 Tailwind 主题与组件（Radix），布局见 PRD-0004 §12。

### 9.3 语言

- 新增 `apps/web/messages/admin/{zh-Hans,zh-Hant,en}.json`，语言文件检查脚本同时检查这三种语言的键是否一致。
- 登录后按 `user.locale` 渲染。登录前按 `Accept-Language` 在三种语言中选择，页面上的语言切换通过 URL 参数 `?lang=` 实现，不写 cookie。

## 10. 本地开发

- 新增 `docker-compose.dev.yml`：MySQL 8.4（本机端口 3307，避免与本机其他 MySQL 冲突；数据存于命名卷）、Mailpit（SMTP 1025，网页 8025）。
- `.env.example` 列出所需变量：`DATABASE_URL`、`DATABASE_MIGRATE_URL`、`BETTER_AUTH_SECRET`、`ADMIN_HOST`（本地为 `admin.localhost:3000`）、`TURNSTILE_SECRET_KEY`、`NEXT_PUBLIC_TURNSTILE_SITE_KEY`、`SMTP_URL` 等。本地使用 Cloudflare 提供的 Turnstile 测试密钥（总是通过）。
- 本地后台地址为 `http://admin.localhost:3000`（现代浏览器会把 `*.localhost` 解析到本机）。设置了 `API_PROXY_TARGET` 时，Next.js 的 proxy 在运行时把 `/api/*` 转发到 Fastify（端口 4000），保持同源；生产环境不设置该变量，`/api/*` 在到达 Next.js 之前已由 Nginx 转发。
- 本地与端到端测试不设置 `NEXT_PUBLIC_TURNSTILE_SITE_KEY` 时不加载 Turnstile；生产镜像通过构建参数写入站点密钥（公开值，写在部署工作流中）。
- `pnpm dev` 同时启动 web 与 api；`pnpm db:migrate` 执行迁移；`pnpm --filter @scci/api seed` 创建本地测试账号。

## 11. 部署变化

### 11.1 容器

`deploy/docker-compose.yml` 新增：

| 服务 | 说明 | 内存上限 |
|---|---|---|
| `mysql` | MySQL 8.4；数据存于命名卷 `scci-mysql`；关闭 `performance_schema`，`innodb_buffer_pool_size=128M`；不映射主机端口。实测空闲约 210 MB | 512 MB |
| `api` | `ghcr.io/scocii/scci-api:<SHA>`；健康检查 `/api/health` | 256 MB |
| `migrate` | 与 api 同一镜像，执行 `prisma migrate deploy` 后退出；使用迁移账号 | — |

部署脚本顺序：拉取镜像 → 启动 `mysql` 并等待健康 → 运行 `migrate` → 重启 `api`、`web`、`nginx`。

**临时方案**：公开前数据库使用 EC2 上的 MySQL 容器，只存测试数据，不做备份；数据只在终止实例时丢失。正式公开前迁到 RDS（ADR-0005 §6），届时 `mysql` 服务与命名卷一并删除。

### 11.2 数据库账号

每次部署由 `migrate` 容器以 root 身份执行（`scripts/db-setup.ts` 与 `scripts/db-grant.ts`，幂等），创建账号并同步密码：
- `scci_migrate`：对 `scci` 库拥有全部权限，用于执行迁移与维护脚本。
- `scci_app`：对 `scci` 库拥有 `SELECT, INSERT, UPDATE, DELETE`，但对 `audit_log` 只有 `SELECT, INSERT`。MySQL 无法从库级授权中扣除单张表的权限，因此按表逐一授权；迁移可能新增表，授权脚本在每次迁移后重新执行。Prisma 自身的 `_prisma_migrations` 表不授权。

### 11.3 Nginx

- `admin.scci.ie` 与公开站点共用同一个 `server` 块（按主机名区分由 Next.js 完成，§9.1）；所有主机下的 `/api/*` 均转发到 `api:4000`，其余转发到 `web:3000`。
- `/api/*` 请求体上限 1 MB，读取超时 30 秒；后台主机全部响应加 `X-Robots-Tag: noindex, nofollow`。

### 11.4 密钥（SSM Parameter Store）

| 参数 | 用途 |
|---|---|
| `/scci/db-root-password` | MySQL root（只在初始化时使用） |
| `/scci/db-app-password`、`/scci/db-migrate-password` | 两个数据库账号 |
| `/scci/better-auth-secret` | 会话与令牌签名 |
| `/scci/turnstile-secret-key` | Turnstile 服务端校验 |
| `/scci/ses-access-key-id`、`/scci/ses-secret-access-key` | 只能发信的 IAM 用户（§11.5） |

部署脚本读取后写入 `/opt/scci/.env`（权限 600）。Turnstile 站点密钥不是密钥，作为构建参数传入 web 镜像。

### 11.5 SES

- **采用只能发信的 IAM 用户**（`deploy/aws/ses-sender-policy.json`：只允许以 `no-reply@scci.ie` 从 `scci.ie` 身份发信），访问密钥存于 SSM（`/scci/ses-access-key-id`、`/scci/ses-secret-access-key`），以环境变量传给 `api` 与 `migrate` 容器。
- 不使用实例角色：容器要取得实例角色凭证，须把元数据跳数改为 2，届时网站等所有容器都能取得该角色，进而读取 `/scci/*` 下的全部密钥；按容器屏蔽元数据访问又过于复杂。只能发信的密钥即使泄露，影响也限于以 `scci.ie` 发信，且受 SES 发送配额与告警约束。

## 12. 维护脚本

在 EC2 上通过 Session Manager 执行：`docker compose --profile tools run --rm migrate node dist/scripts/<名称>.js …`

| 脚本 | 作用 |
|---|---|
| `bootstrap-super-admin <邮箱> <名称>` | 系统中没有任何 Super Admin 时，创建第一个并发送邀请 |
| `invite-user <邮箱> <名称>` | 邀请志愿者（端到端测试使用；后台无人可用时的应急手段） |
| `grant-super-admin <邮箱>`、`revoke-super-admin <邮箱>` | 授予、撤销 Super Admin |
| `anonymize-user <邮箱>` | 匿名化账号：姓名、邮箱替换为占位值，吊销会话，保留 ID 供日志追溯 |
| `purge-audit-logs` | 删除 3 年前的操作日志 |

每个脚本要求以 `--operator <执行人>` 注明执行人，并写入操作日志。

## 13. 测试

- **单元测试**（Vitest）：权限映射、密码规则、泄露检查（模拟查询失败时放行）、邮件模板渲染。
- **API 测试**（Vitest + 真实 MySQL）：邀请与激活全流程、令牌过期与重复使用、登录两步、错误信息不泄露账号是否存在、停用后会话失效、30 天会话上限、权限矩阵（每个角色对每个路由）、操作日志随业务回滚、`scci_app` 无法修改或删除 `audit_log`。
- **端到端测试**（Playwright，`pnpm e2e:admin`，配置 `apps/web/playwright.admin.config.ts`）：同时启动 API 与网站，连接本地 MySQL 与 Mailpit。覆盖后台主机隔离（公开主机访问后台路径返回 404，反之亦然）、未登录跳转、`noindex`、语言切换、邀请（`scripts/invite-user.ts`）→ 激活 → 验证码（从 Mailpit 接口读取）→ 仪表盘 → 退出 → 再次登录、错误提示。
- **CI**：新增 MySQL 服务容器与 Mailpit；执行迁移验证；构建 api 镜像。

## 14. 人工配置清单

1. **SES**：在 eu-west-1 为 `scci.ie` 创建域名身份，开启 Easy DKIM，把生成的 3 条 CNAME 加到 Cloudflare DNS（代理关闭）；配置 MAIL FROM 域 `mail.scci.ie`（MX 与 SPF 记录）；添加 DMARC 记录。
2. **Turnstile**：在 Cloudflare 创建站点组件，域名 `admin.scci.ie`；站点密钥告诉我，私钥存入 SSM。
3. **Tunnel**：为 `scci` Tunnel 添加路由 `admin.scci.ie` → `http://nginx:8080`。
4. **SSM**：创建 §11.4 的参数（数值由脚本生成随机值）。
5. **IAM**：创建只能发信的 IAM 用户 `scci-ses-sender`，附加内联策略 `deploy/aws/ses-sender-policy.json`，为其创建访问密钥并存入 SSM（§11.4）。部署角色与实例角色无需变化。
6. **Cloudflare 限流规则**：见 §5.3「Cloudflare 边缘限流」。

## 15. 实施顺序

每一步一个 PR，合并后即部署到测试站：

1. 后端骨架：`apps/api`、Prisma、MySQL（本地与部署）、健康检查、CI。
2. 认证：Better Auth、邀请与激活、登录、重置密码、维护脚本、系统邮件。
3. 后台框架：主机名隔离、登录页、布局、语言。
4. 用户管理、用户设置、操作日志页面。
