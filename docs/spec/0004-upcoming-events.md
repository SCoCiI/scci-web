# SPEC-0004 未来活动

- 状态：草稿
- 日期：2026-12-26
- 相关 PRD：0005、0003
- 相关 ADR：0002 §2、§9–§11；0003 §9、§10；0004 §6；0005 §5、§8

## 1. 范围

实现 PRD-0005：后台未来活动管理（A3）、公开站点未来活动列表与详情（P5）、已结束活动并入过往活动（P4）、海报存储（Cloudflare R2）。

不包含：首页展示活动、邮件推送（A5）、功能开关（A7）。

## 2. 目录

```
apps/api/src/
├── events/                 # 新增
│   ├── slug.ts             # 路径生成与校验
│   ├── timing.ts           # 生效结束时间（爱尔兰时区）
│   ├── markdown.ts         # Markdown 白名单校验
│   ├── poster.ts           # 图片处理（sharp）
│   └── revalidate.ts       # 通知 Next.js 失效
├── media/store.ts          # 媒体存储：R2 / 本地目录
└── routes/
    ├── admin/events.ts     # /api/admin/events/*
    └── public/events.ts    # /api/public/events/*
apps/web/src/
├── app/[locale]/events/upcoming/          # 列表、详情、.ics
├── app/admin/(app)/events/                # 后台列表、新建、编辑
├── app/internal/revalidate/route.ts       # 内部失效接口
├── components/events/                     # 公开站点与后台预览共用的活动组件
├── components/admin/event-editor/         # 编辑器（Tiptap）
└── lib/events-db.ts                       # 读取后端的公开接口并转换为页面数据
packages/shared/src/
├── events.ts               # 城市、状态、长度上限等常量
├── schemas/events.ts       # zod schema
└── generated/reserved-event-slugs.ts      # 代码仓库中的活动路径（生成，§4.4）
```

## 3. 技术选型

| 项目 | 选择 |
|---|---|
| 编辑器 | Tiptap 3（`@tiptap/react`、`@tiptap/starter-kit` 按需关闭扩展、`@tiptap/extension-link`、`@tiptap/markdown`），只在后台客户端组件中加载 |
| Markdown 解析（后端校验） | `mdast-util-from-markdown`（不启用 GFM 扩展，因此表格、删除线等不会被解析） |
| Markdown 渲染（公开页面） | `react-markdown`，`allowedElements` 白名单、`skipHtml`、自定义 `urlTransform` |
| 图片处理 | `sharp`（Alpine arm64 有预编译版本） |
| 文件上传 | `@fastify/multipart` |
| 对象存储 | `@aws-sdk/client-s3`，连接 R2 的 S3 兼容接口 |
| 日历文件 | 自行生成 `.ics`（RFC 5545 的最小子集，无需依赖） |

具体版本在实现时锁定到当时的最新稳定版。

## 4. 数据模型

### 4.1 `event`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | UUID v7 |
| `slug` | `VARCHAR(60)`，唯一 | 网址路径（§4.4） |
| `status` | 枚举 `draft` / `pending` / `published` / `unpublished` | 「已结束」不存储，由时间推算（§4.3） |
| `startsAt` | `DATETIME(3)` | UTC |
| `endsAt` | `DATETIME(3)`，可空 | UTC |
| `effectiveEndsAt` | `DATETIME(3)`，索引 | 应用在保存时计算：`endsAt`，或开始当天 23:59:59（Europe/Dublin）对应的 UTC |
| `city` | `VARCHAR(20)` | 城市键（§4.5），应用层校验 |
| `address`、`mapUrl`、`registrationUrl` | `VARCHAR(200)`、`VARCHAR(500)`、`VARCHAR(500)`，可空 | |
| `posterKey` | `VARCHAR(80)`，可空 | R2 中的对象名，如 `events/posters/<uuid>.webp` |
| `posterWidth`、`posterHeight` | `INT`，可空 | 处理后的尺寸，供 `next/image` 使用 |
| `showInPast` | `BOOLEAN`，默认 `true` | 结束后是否在过往活动中展示 |
| `version` | `INT`，默认 1 | 乐观锁（§6.3） |
| `createdById`、`updatedById`、`publishedById` | `CHAR(36)` | 关联 `user`；`publishedById` 可空 |
| `publishedAt` | `DATETIME(3)`，可空 | 首次发布时间 |
| `createdAt`、`updatedAt` | `DATETIME(3)` | |

索引：`(status, effectiveEndsAt)`、`(status, startsAt)`。

### 4.2 `event_translation`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | |
| `eventId` | `CHAR(36)` | 关联 `event`，级联删除 |
| `locale` | `VARCHAR(10)` | 20 种公开语言之一（`PUBLIC_LOCALES`） |
| `title` | `VARCHAR(80)` | |
| `place` | `VARCHAR(80)` | |
| `summary` | `VARCHAR(200)` | |
| `body` | `TEXT` | Markdown 子集（§5），最多 10,000 字符 |
| `posterAlt` | `VARCHAR(200)`，可空 | 有海报时发布前必填 |

唯一约束：`(eventId, locale)`。草稿阶段各字段允许为空字符串；提交审核与发布时校验必填项（§6.1）。

长度按 Unicode 字符计（JavaScript 的 `[...str].length`），与数据库 `utf8mb4` 的字符长度一致。

### 4.3 「已结束」

- 已结束 = `status = published` 且 `effectiveEndsAt <= now`。
- 未来活动列表：`status = published AND effectiveEndsAt > now`。
- 过往活动（数据库部分）：`status = published AND effectiveEndsAt <= now AND showInPast = true`。
- 结束不产生任何写操作，因此不写操作日志。
- `timing.ts` 计算当天 23:59:59 时使用 `Intl` 的 Europe/Dublin 时区，覆盖夏令时切换日的单元测试。

### 4.4 路径

- 格式：`^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$`，总长 ≤ 60；日期部分必须等于 `startsAt` 在 Europe/Dublin 的日期。
- **生成**：第一次保存且英文标题非空时，由英文标题生成：转小写，去掉变音符号（NFKD 后删除组合字符），非 `[a-z0-9]` 的连续字符替换为一个连字符，截断到总长 60 且不截断在连字符上。英文标题为空时暂用 `<日期>-event-<6 位随机字母数字>`，英文标题填写后仍可由撰写者修改。
- **修改**：`published` 之前可改。修改 `startsAt` 时后端自动替换日期部分。
- **发布后锁定**：`publishedAt` 非空后，任何请求都不能改 `slug`，开始日期也不再改变路径的日期部分（路径与日期可以不一致，网址稳定优先）。
- **唯一**：
  - 数据库唯一约束；插入或更新时捕获唯一冲突（Prisma `P2002`），返回 `409 slug_taken`。
  - 保留路径：`packages/shared/src/generated/reserved-event-slugs.ts` 列出 `apps/web/content/events/` 下的所有目录名，由 `pnpm gen:event-slugs` 生成并提交。后端保存时若路径在该清单中，同样返回 `409 slug_taken`。
  - CI 执行 `pnpm gen:event-slugs` 后检查 `git diff --exit-code`，清单过期则失败。
  - 已发布的活动之后被编写定制页面时，其路径会进入清单；该活动本身不受影响（路径已锁定，不再校验）。

### 4.5 城市

`packages/shared/src/events.ts` 定义城市键与顺序：

`dublin`、`cork`、`limerick`、`galway`、`waterford`、`kilkenny`、`drogheda`、`dundalk`、`athlone`、`sligo`、`swords`、`bray`、`maynooth`、`other`、`online`

- 显示名称在公开站点的语言文件 `places.<键>` 中（20 种语言，已有 `places.dublin`），后台语言文件同样提供三种语言。
- 过往活动的「按地点筛选」沿用 `place` 键（PRD-0003 §4）；代码仓库中的活动 `place` 也须使用上述键。

## 5. 正文：Markdown 子集

允许的语法与对应的 mdast 节点：

| 格式 | 节点 |
|---|---|
| 段落、换行 | `paragraph`、`break`、`text` |
| 小标题 | `heading`，`depth` 只允许 2、3 |
| 加粗、斜体 | `strong`、`emphasis` |
| 链接 | `link`，`url` 只允许 `https:`、`mailto:` |
| 项目列表、编号列表 | `list`、`listItem` |
| 引用 | `blockquote` |

- **后端**（`markdown.ts`）：`fromMarkdown(body)` 后遍历语法树，出现上表以外的节点（`html`、`image`、`code`、`thematicBreak`、`definition`、`linkReference` 等）或不允许的链接协议即返回 `400 invalid_body`，并指出第一个问题所在的行。草稿保存时同样校验。
- **编辑器**：Tiptap 关闭 StarterKit 中的代码块、行内代码、分割线、删除线、下划线等扩展，`Heading` 只开启 2、3 级；`Link` 扩展 `protocols` 限定为 `https`、`mailto`，`autolink` 开启。粘贴时 ProseMirror 按启用的扩展丢弃其余格式。编辑器以 Markdown 读写（`@tiptap/markdown`）。
- **公开渲染**：`react-markdown` 只允许 `p br h2 h3 strong em a ul ol li blockquote`，`skipHtml`；`urlTransform` 对非 `https:`、`mailto:` 的链接返回空；`a` 渲染为 `target="_blank" rel="noopener noreferrer nofollow"`。后台预览使用同一组件。

## 6. 状态与权限

### 6.1 状态转换

| 操作 | 从 → 到 | 权限 | 校验 |
|---|---|---|---|
| 新建 | — → `draft` | `event:manage` | 只校验格式与长度 |
| 保存 | `draft` → `draft` | `event:manage` | 同上 |
| 保存 | `pending` → `pending` | `event:publish` | 完整性 |
| 保存 | `published` / `unpublished` → 不变 | `event:publish` | 完整性 |
| 提交审核 | `draft` → `pending` | `event:manage` | 完整性 |
| 撤回 | `pending` → `draft` | 创建者，或 `event:publish` | |
| 退回 | `pending` → `draft` | `event:publish` | |
| 发布 | `draft` / `pending` → `published` | `event:publish` | 完整性 |
| 下线 | `published` → `unpublished` | `event:publish` | |
| 重新发布 | `unpublished` → `published` | `event:publish` | 完整性 |
| 切换过往展示 | `published` 且已结束 | `event:publish` | |
| 删除 | `draft` → 删除 | `event:manage` | 从未发布（`publishedAt` 为空） |

**完整性**：`startsAt`、`city`、`slug` 有效；英文与简体中文的 `title`、`place`、`summary` 非空；其他已添加语言同样三项非空；有海报时每种已添加语言的 `posterAlt` 非空；`endsAt` 晚于 `startsAt`。失败返回 `400 incomplete`，附缺失字段列表（如 `["title.en", "posterAlt.ja"]`），前端据此在语言标签上标红。

- `packages/shared/src/permissions.ts` 新增 `event:publish`，加入 Admin（Super Admin 继承）。
- 所有状态转换与保存在同一事务中写入操作日志（ADR-0004 §6）。
- 开始时间早于当前时间的活动也允许发布（用于补录刚结束的活动），发布后直接进入过往活动。

### 6.2 操作日志

| 操作 | `action` | `changedFields` |
|---|---|---|
| 新建 | `event.created` | — |
| 保存 | `event.updated` | 实际变化的字段，如 `["startsAt", "title.en", "body.zh-Hans"]`；无变化不写日志 |
| 提交、撤回、退回、发布、下线、重新发布 | `event.submitted`、`event.withdrawn`、`event.rejected`、`event.published`、`event.unpublished`、`event.republished` | — |
| 删除 | `event.deleted` | — |
| 上传、删除海报 | `event.poster_changed`、`event.poster_removed` | — |
| 切换过往展示 | `event.visibility_changed` | `["showInPast"]` |

`targetType = "event"`，`targetId` 为活动 ID。后台操作日志页面的操作类型筛选与文案随之增加。

草稿每 30 秒自动保存（§8.3），只在内容有变化时请求，因此日志量与实际编辑量相当；按 PRD-0004 §11 的容量估算可以接受。

### 6.3 乐观锁

- 每次保存与状态转换的请求体都带 `version`；后端执行 `UPDATE … WHERE id = ? AND version = ?` 并把 `version` 加 1。影响行数为 0 时返回 `409 event_conflict`。
- 前端收到 `event_conflict` 后停止自动保存，提示「该活动已被他人修改」，提供「重新加载」；本地未保存的内容保留在页面上，便于复制。

## 7. 接口

### 7.1 后台（`/api/admin/events`，需登录）

| 方法与路径 | 说明 |
|---|---|
| `GET /api/admin/events?tab=upcoming\|pending\|draft\|unpublished\|ended` | 列表（游标分页，每页 50） |
| `GET /api/admin/events/pending-count` | 待审核数量（`event:publish`），用于菜单角标 |
| `POST /api/admin/events` | 新建草稿 |
| `GET /api/admin/events/:id` | 详情（含全部语言） |
| `PUT /api/admin/events/:id` | 保存（全量：共用字段 + 全部语言；未出现的语言视为移除，英文与简体中文不能移除） |
| `POST /api/admin/events/:id/{submit,withdraw,reject,publish,unpublish,republish}` | 状态转换（§6.1），请求体 `{ version }` |
| `PATCH /api/admin/events/:id/visibility` | `{ showInPast, version }` |
| `DELETE /api/admin/events/:id` | 删除草稿（同时删除海报文件） |
| `PUT /api/admin/events/:id/poster` | 上传海报（`multipart/form-data`，字段 `file`），返回新尺寸与地址 |
| `DELETE /api/admin/events/:id/poster` | 删除海报 |

海报接口的权限与「保存」相同（取决于活动状态）。

### 7.2 公开（`/api/public/events`，无需登录，只读）

| 方法与路径 | 说明 |
|---|---|
| `GET /api/public/events/upcoming` | 已发布、未结束的活动，按 `startsAt` 升序 |
| `GET /api/public/events/past` | 已结束、`showInPast` 的活动，按 `startsAt` 降序 |
| `GET /api/public/events/:slug` | 单个已发布活动（含是否已结束、是否在过往展示） |

- 响应包含全部已有语言的文字，由 Next.js 按页面语言选择与回退；不含创建人等内部字段。
- 按 IP 限流每分钟 120 次（ADR-0004 §8）；正常情况下只有 Next.js 重新生成页面时调用。

## 8. 后台前端

### 8.1 菜单与列表

- `ADMIN_NAV` 新增「未来活动」（`/events`，`CalendarDays` 图标，`event:manage`），位于仪表盘之后；持有 `event:publish` 时显示待审核数量角标（布局中请求 `pending-count`）。
- `/events`：标签页用 URL 参数 `?tab=`，默认 `upcoming`；表格列见 PRD-0005 §5.1；手机端改为卡片。

### 8.2 编辑页 `/events/new`、`/events/[id]`

- `/events/new` 只显示开始时间与英文、简体中文标题，保存后创建草稿并跳转到 `/events/[id]`。
- 共用信息：开始与结束（后台语言的日期时间选择器，按 Europe/Dublin 解释，页面注明「爱尔兰时间」）、城市（原生下拉）、地址、地图链接、报名链接、网址路径（显示完整网址预览，已发布后只读）、海报（§10.5）。
- 语言标签：英文、简体中文固定；「添加语言」弹出其余 18 种语言的选择框；标签上显示 ✓ 或缺失项数量。
- 正文使用 Tiptap 编辑器，工具栏按钮：小标题（H2/H3）、加粗、斜体、链接、项目列表、编号列表、引用、撤销、重做；手机端工具栏横向滚动，按钮 44 px。
- 对照视图：桌面宽度（≥ 1024 px）下可在右侧打开另一种语言的只读内容，默认简体中文。
- 每个文本框显示「已用 / 上限」字数。
- 按钮按 PRD-0005 §5.2 显示；危险操作使用已有的 `ConfirmDialog`。

### 8.3 保存

- 草稿（`draft`）：内容变化后 30 秒自动保存；页面显示「已保存 · 时间」或「保存中…」。
- 其他状态不自动保存，必须点「保存」。
- 有未保存修改时，`beforeunload` 与站内跳转均提示。

### 8.4 预览

- 「预览」打开模态框，用公开站点的 `EventDetailView` 组件（§9.3）渲染当前表单内容（未保存的也可以），可切换语言与「手机 / 桌面」宽度（容器宽 390 px / 全宽）。
- 预览完全在后台内渲染，不经过公开站点，不使用 Draft Mode。

## 9. 公开站点

### 9.1 数据读取与缓存（ADR-0002 §10）

- `lib/events-db.ts` 通过 `API_INTERNAL_URL` 调用 §7.2 的接口，使用 Next.js 数据缓存：标签 `events`，`revalidate: 3600`。
- 未来活动列表与详情、过往活动列表与详情页面在请求时渲染，只读缓存的数据，构建时不访问后端。实施时如 Next.js 16 的 `"use cache"` + `cacheTag` + `cacheLife` 更合适则改用之，原则不变：构建不访问后端、按标签失效、每小时兜底、后端失败时沿用旧数据。
- 后端不可用且没有任何缓存时，未来活动列表显示「暂时无法加载活动，请稍后再试」，过往活动列表只显示代码仓库中的活动。

### 9.2 失效接口

- `app/internal/revalidate/route.ts`：`POST`，请求头 `x-revalidate-secret` 与环境变量 `REVALIDATE_SECRET` 比较（常量时间），通过后 `revalidateTag("events")`。
- 只在 Docker 内网使用：Nginx 对 `/internal/` 返回 404；`proxy.ts` 不改写该路径。
- 后端 `revalidate.ts` 在事务提交后调用 `${WEB_INTERNAL_URL}/internal/revalidate`（超时 3 秒），失败只记录日志，由每小时兜底。触发时机：发布、重新发布、下线、已发布活动的保存与海报变更、切换过往展示。

### 9.3 页面

| 路由 | 说明 |
|---|---|
| `/[locale]/events/upcoming` | 列表（PRD-0005 §6.1） |
| `/[locale]/events/upcoming/[slug]` | 详情；已结束且 `showInPast` 时 `permanentRedirect` 到 `/[locale]/events/past/[slug]`，否则 404；未发布 404 |
| `/[locale]/events/upcoming/[slug]/calendar.ics` | 日历文件（Route Handler），按页面语言的标题与地点；已结束返回 404 |
| `/[locale]/events/past`、`/[locale]/events/past/[slug]` | 合并两个来源（§9.4） |

- 共用组件放在 `components/events/`：`EventCard`（日期块 + 头图 + 文字）、`EventDetailView`（头图、标题、时间、地点、地址、地图、正文、报名按钮、加入日历）、`EventBody`（Markdown 渲染，§5）。
- 时间按页面语言格式化，时区固定 Europe/Dublin，详情页注明「爱尔兰时间」。
- 语言回退：页面语言没有对应版本时使用英文，并显示「本活动暂无该语言版本」提示（复用长篇内容的提示组件）。
- Open Graph：标题、简介、海报（无海报时使用站点默认分享图）。
- `.ics`：`UID` 为 `<活动 ID>@scci.ie`，`DTSTART`/`DTEND` 使用 UTC；没有结束时间时 `DTEND` 为开始后 2 小时；包含 `SUMMARY`、`LOCATION`（地点 + 地址）、`URL`（详情页）、`DESCRIPTION`（简介）；按 RFC 5545 转义并折行。

### 9.4 过往活动合并（ADR-0002 §11）

- `lib/events.ts` 的 `PastEventListItem` 不变；新增把数据库活动转换为 `PastEventListItem` 的函数：`date` 取 Europe/Dublin 的开始日期，`place` 取城市键，`venue` 取 `place` 字段，`cover` 取海报或默认图案（`public/images/event-default.webp`，统一尺寸）。
- 列表 = 代码仓库中的活动 ∪ 数据库中的过往活动，路径相同时丢弃数据库中的一条。
- 详情页：路径在代码仓库中 → 现有的定制详情页；否则查询数据库 → 用 `EventDetailView` 的过往版本渲染（不显示报名按钮与加入日历）；都没有则 404。
- 过往活动列表页原来完全静态生成，改为与 §9.1 相同的缓存方式；排序、筛选、分页逻辑（`applyListQuery`）不变。

## 10. 海报

### 10.1 处理（`events/poster.ts`）

1. `@fastify/multipart` 限制单文件 10 MB；只接受 `image/jpeg`、`image/png`、`image/webp`，并以 `sharp().metadata()` 再次确认实际格式。
2. `sharp(input, { limitInputPixels: 50_000_000 })` → `.rotate()`（按 EXIF 方向摆正）→ `.resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })` → `.webp({ quality: 82 })`。sharp 默认不保留 EXIF、ICC 以外的元数据，输出不含拍摄位置；测试用带 GPS 信息的样本验证。
3. `sharp.concurrency(1)`，同一时间只处理一张，控制内存。
4. 生成新对象名 `events/posters/<UUID v7>.webp` 写入存储，事务中更新 `posterKey` 与尺寸，提交后删除旧对象；删除失败只记录日志。

### 10.2 存储（`media/store.ts`）

```ts
interface MediaStore {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}
```

- `MEDIA_DRIVER=r2`：`S3Client`，`endpoint` 为 `https://<R2_ACCOUNT_ID>.eu.r2.cloudflarestorage.com`，`region: "auto"`；写入时设置 `Cache-Control: public, max-age=31536000, immutable`。
- `MEDIA_DRIVER=local`（本地开发、测试、CI）：写入 `apps/api/.media/`（已忽略提交），由 API 在 `/api/dev-media/*` 提供，只在该驱动下注册此路由。
- 公开地址 = `MEDIA_PUBLIC_BASE_URL` + `/` + `posterKey`；生产为 `https://media.scci.ie`。

### 10.3 R2 的分区规划

Cloudflare 账号下的 R2 将来还会存放其他网站的文件，因此按以下原则分区：

- **每个网站一个存储桶，互不共用**。本站只用 `scci-media`；其他网站各自建桶，命名为 `<网站>-<用途>`（如 `example-assets`）。不采用「一个大桶 + 按网站分目录」，原因：
  - R2 的 API 令牌只能限定到存储桶，不能限定到目录；共用一个桶时，任何一个网站的令牌泄露都能改动所有网站的文件。
  - 自定义域名绑定的是整个存储桶；共用时，`media.scci.ie` 也能访问到其他网站的文件。
  - 数据辖区、生命周期规则、删除与清空都以存储桶为单位，分开后互不影响。
- **每个存储桶一个令牌**：本站令牌命名为 `scci-media-api`，权限 Object Read & Write，只适用于 `scci-media`；其他网站的令牌不授予本桶权限。
- **桶内按用途分目录**：
  - `events/posters/`：未来活动海报（本步）。
  - `past-events/<路径>/`：预留，代码仓库中的过往活动照片日后迁移到 R2 时使用（ADR-0005 §8）。
- **测试数据**：正式公开前只有测试数据；公开时清空数据库的同时删除 `events/posters/` 下的全部对象。
- **免费额度**：R2 的免费额度（存储、读写次数）按整个账号计算，与其他网站共享；本站海报每张约数百 KB，用量很小。

### 10.4 Next.js 图片

- 海报在上传时已缩放并转为 WebP，且由 Cloudflare 缓存，因此 `next/image` 对海报使用 `unoptimized`，不再经过 Next.js 二次处理，也无需配置 `remotePatterns`（避免让网站服务器去抓取外部图片）。

### 10.5 后台上传

- 选择文件后立即上传，显示进度与缩略图；替换、删除需确认。
- 新建尚未保存的活动不能上传（须先有活动 ID）。

## 11. 部署变化

### 11.1 Nginx

- `location ~ ^/api/admin/events/[^/]+/poster$`：`client_max_body_size 12m`，其余沿用 `/api/` 的配置。
- `location ^~ /internal/ { return 404; }`。

### 11.2 容器与环境变量

- `api` 内存上限从 256 MB 提高到 384 MB（sharp 解码大图）。
- `api` 新增：`MEDIA_DRIVER=r2`、`R2_ACCOUNT_ID`、`R2_BUCKET=scci-media`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`MEDIA_PUBLIC_BASE_URL=https://media.scci.ie`、`WEB_INTERNAL_URL=http://web:3000`、`REVALIDATE_SECRET`。
- `web` 新增：`REVALIDATE_SECRET`。
- `R2_ACCOUNT_ID` 不算密钥，但仓库公开，仍存于 SSM，不写进仓库。

### 11.3 密钥（SSM Parameter Store）

| 参数 | 用途 |
|---|---|
| `/scci/r2-account-id` | Cloudflare 账号 ID（String） |
| `/scci/r2-access-key-id`、`/scci/r2-secret-access-key` | 只能读写 `scci-media` 存储桶的 R2 API 令牌 |
| `/scci/revalidate-secret` | 后端调用 Next.js 失效接口 |

`deploy.sh` 读取后写入 `/opt/scci/.env`。

## 12. 维护脚本

### 12.1 `export-event`（服务器上）

| 脚本 | 作用 |
|---|---|
| `export-event <路径>` | 把活动的共用信息与各语言文字输出为 JSON（标准输出），供定制页面使用 |

```sh
docker compose --profile tools run --rm -T migrate \
  node dist/scripts/export-event.js --operator <执行人> <路径> > event.json
```

- 只导出发布过的活动（已发布或已下线）；草稿与待审核的活动拒绝导出。
- 只输出访客本来就能看到的内容：`format`（固定为 `scci-event/1`）、路径、开始与结束时间、城市、地址、地图与报名链接、海报（对象名与尺寸）、各语言的标题、地点、简介、正文与海报替代文字。不含 ID、状态、版本号与账号信息。
- 写入操作日志 `event.exported`（后台显示「导出用于定制页面」）。
- 实现：`apps/api/src/events/export.ts`（`exportEvent`，有 API 测试），脚本只负责参数、日志与输出。

### 12.2 `event:scaffold`（本地）

```sh
pnpm --filter @scci/web event:scaffold event.json [--media-base <地址>] [--force]
pnpm gen:event-slugs && pnpm format
```

- 以 Node 24 直接运行 TypeScript（`apps/web/scripts/event-scaffold.ts`）；生成代码的纯函数在 `apps/web/src/lib/event-scaffold.ts`，有单元测试。
- 在 `apps/web/content/events/<路径>/` 生成：
  - `event.ts`：列表信息。日期取爱尔兰时间的开始日期；20 种语言都要填（PRD-0003 §2），活动没有的语言先复制英文并标注 `TODO`。
  - `detail.ts`：详情页骨架，媒体报道、社交媒体、致谢、照片均为空，只为活动已有的语言生成。
  - `body/<语言>.mdx`：正文 Markdown 原样写入；MDX 中有特殊含义的 `{`、`}`、`<` 加反斜杠转义（正文是 §5 的子集，没有 HTML 与代码）。
- 海报从 `--media-base`（默认 `https://media.scci.ie`；本地开发用 `http://localhost:4000/api/dev-media`）下载到 `apps/web/public/events/<路径>/cover.webp`，作为封面与头图；没有海报时留下占位路径并标注 `TODO`。
- 在 `content/events/index.ts` 与 `details.ts` 中登记该活动（已登记则不重复）。
- 目录已存在时拒绝覆盖，除非加 `--force`。
- 之后运行 `pnpm gen:event-slugs` 更新保留路径清单（§4.4），再按需补充照片、媒体报道等，通过 PR 发布（PRD-0005 §7.3）。

## 13. 测试

- **单元测试**：路径生成（变音符号、截断、日期替换）、生效结束时间（含夏令时切换日）、Markdown 白名单（每种不允许的节点、链接协议）、`.ics` 生成与转义、过往活动合并（同路径以代码仓库为准）、语言回退。
- **API 测试**：
  - 权限矩阵：每个角色 × 每个操作 × 每个状态（如 Volunteer 不能保存已发布的活动、不能发布）。
  - 状态转换与完整性校验（缺失字段列表）。
  - 乐观锁冲突返回 409。
  - 路径唯一：重复、保留清单中的路径、发布后不能修改。
  - 海报：非图片被拒、超过 10 MB 被拒、输出为 WebP 且不含 EXIF/GPS、替换后旧文件被删除（本地驱动）。
  - 公开接口只返回应公开的活动，不含内部字段。
  - 操作日志：每种操作写入正确的 `action` 与 `changedFields`。
  - 失效通知：发布等操作触发调用（模拟 web 端）。
- **端到端测试**：Volunteer 新建草稿 → 填写两种语言 → 提交审核；Admin 发布 → 公开列表与详情可见；Admin 下线 → 详情 404；发布一个开始时间在过去的活动 → 出现在过往活动；编辑器工具栏（加粗、链接）保存后在公开页面正确渲染。
- **CI**：新增 `pnpm gen:event-slugs` 后的 `git diff --exit-code` 检查。

## 14. 人工配置清单

**第 3 步合并之前**：在 Parameter Store 创建 `/scci/revalidate-secret`（SecureString，64 位随机十六进制），部署脚本会读取它；缺少时部署失败。

**第 4 步之前**：

1. **R2**：Cloudflare 后台 → R2 → 创建存储桶 `scci-media`，位置选 **Jurisdiction: European Union**。
2. **自定义域名**：存储桶 → Settings → Custom Domains → 添加 `media.scci.ie`（自动创建 DNS 记录与证书）；保持 `r2.dev` 公开地址关闭。
3. **API 令牌**：R2 → Manage API tokens → 创建令牌 `scci-media-api`，权限 **Object Read & Write**，只适用于 `scci-media`（§10.3）。生成的 Access Key ID 与 Secret Access Key 只在 CloudShell 中写入 SSM（§11.3），不要粘贴到聊天中。
4. **账号 ID**：同样在 CloudShell 中写入 `/scci/r2-account-id`。

## 15. 实施顺序

每一步一个 PR，合并后即部署到测试站：

1. **数据与后台接口**：数据模型与迁移、`event:publish`、路径与保留清单、Markdown 校验、状态转换、乐观锁、操作日志、公开只读接口；API 测试。
2. **后台页面**：列表、编辑器（Tiptap）、多语言标签、对照、自动保存、预览、审核流程；操作日志文案；端到端测试。
3. **公开页面**：未来活动列表与详情、`.ics`、失效接口与缓存、城市名称 20 种语言、过往活动合并；端到端测试。
4. **海报**：媒体存储（本地 / R2）、上传与处理、后台上传组件、公开页面头图、Nginx 与部署配置。
5. **定制页面工具**：`export-event`、`event:scaffold`。
