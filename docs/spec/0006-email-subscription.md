# SPEC-0006 邮件订阅与推送

- 状态：草稿
- 日期：2026-12-26
- 相关 PRD：0007、0006
- 相关 ADR：0004 §5、§7、§8、§10；0005 §4、§5、§10；0008；0003 §10

## 1. 范围

实现 PRD-0007：订阅（双重确认）、退订（含一键退订）、后台推送（撰写、预览、测试、群发、统计）、SES 退信与投诉处理、未确认申请的清理。

## 2. 加密与令牌（ADR-0004 §10）

- 环境变量 `SUBSCRIBER_SECRET`：64 位十六进制（32 字节），SSM `/scci/subscriber-secret`。
- `apps/api/src/subscribers/crypto.ts`：
  - `deriveKeys(secret)`：HKDF-SHA256，`info` 分别为 `scci/email-encryption`、`scci/email-lookup`、`scci/unsubscribe`，各 32 字节。
  - `encryptEmail(email)` → `v1:` + base64(IV ‖ 密文 ‖ 认证标签)；`decryptEmail`。
  - `emailLookup(email)`：规范化（trim、小写）后 HMAC-SHA256，十六进制 64 位。
  - `unsubscribeToken(subscriberId, pushId | null)` / `verifyUnsubscribeToken`：`base64url(subscriberId + "." + pushId) + "." + base64url(HMAC)`，无到期时间。
- 确认令牌：32 字节随机数（base64url），数据库只存 SHA-256。

## 3. 数据模型

### 3.1 `subscriber`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | UUID v7 |
| `emailEncrypted` | `VARCHAR(400)` | §2 |
| `emailLookup` | `CHAR(64)`，唯一 | §2 |
| `locale` | `VARCHAR(10)` | `zh-Hans` 或 `en` |
| `status` | 枚举 `pending` / `confirmed` | |
| `confirmTokenHash` | `CHAR(64)`，唯一，可空 | 确认后清空 |
| `confirmExpiresAt` | `DATETIME(3)`，可空 | 7 天 |
| `confirmedAt` | `DATETIME(3)`，可空 | |
| `policyVersion` | `VARCHAR(20)`，可空 | 同意时的隐私政策版本（`packages/shared` 中的常量，隐私政策更新时递增） |
| `softBounces` | `INT`，默认 0 | §8 |
| `createdAt`、`updatedAt` | `DATETIME(3)` | |

退订、硬退信、投诉、超过 7 天未确认：**删除整行**（PRD-0007 §3、§4.6）。

### 3.2 `push` 与 `push_translation`

| `push` 字段 | 说明 |
|---|---|
| `id`、`status`（`draft` / `sending` / `sent`）、`version`（乐观锁） | |
| `createdById`、`updatedById`、`sentById`、`createdAt`、`updatedAt`、`sentAt` | |
| `recipientCount`、`unsubscribeCount` | 发送时写入人数；通过本推送退订时加一 |

`push_translation`：`pushId`、`locale`（`zh-Hans` / `en`）、`subject VARCHAR(120)`、`body TEXT`（Markdown 子集，与 SPEC-0004 §5 相同的校验）；唯一 `(pushId, locale)`。

### 3.3 `push_delivery`

| 字段 | 说明 |
|---|---|
| `id`、`pushId` | |
| `subscriberId` | 可空：订阅者删除后置空，统计仍保留 |
| `locale` | 发送语言 |
| `status` | `queued` / `sent` / `failed` / `bounced` / `complained` / `skipped`（发送前已退订） |
| `sesMessageId` | 唯一，可空 |
| `attempts`、`lastError`、`sentAt` | |

唯一 `(pushId, subscriberId)`：重试与重启不会重复发送（ADR-0004 §7）。不保存收件邮箱，发送时从订阅者解密。

### 3.4 `job`

| 字段 | 说明 |
|---|---|
| `id`、`type`、`payload JSON` | 本阶段只有 `push.send`（`{ pushId }`） |
| `status` | `queued` / `running` / `done` / `failed` |
| `attempts`、`runAt`、`lockedAt`、`lastError` | |

## 4. 后台任务（ADR-0004 §7）

`apps/api/src/jobs/worker.ts`，在 API 进程内启动（测试中可关闭）：

- 每 2 秒用 `SELECT … FOR UPDATE SKIP LOCKED` 领取一个 `runAt <= now` 的 `queued` 任务；`lockedAt` 超过 10 分钟的 `running` 任务视为中断，重新排队。
- `push.send`：逐条取 `queued` 的发送记录，解密邮箱、渲染邮件、调用 SES，按 `PUSH_SEND_RATE`（默认每秒 10 封）匀速发送；单封失败重试 3 次（退避 1、5、30 秒），仍失败标记 `failed`。全部处理完后 `push.status = sent`。进程重启后从剩余的 `queued` 记录继续。
- 定时任务（同一进程内的计时器，均幂等）：
  - 每小时删除 `confirmExpiresAt` 已过的 `pending` 订阅者。
  - 每分钟拉取 SES 反馈队列（§8），仅在配置了 `SES_FEEDBACK_QUEUE_URL` 时启用。

## 5. 接口

### 5.1 公开（`/api/public/subscription`）

| 方法与路径 | 说明 | 开关 |
|---|---|---|
| `POST /subscribe` | `{ email, locale, consent: true, captchaToken }` | `requireFlag("subscription")` |
| `POST /confirm` | `{ token }` | 同上 |
| `POST /unsubscribe` | `{ token }`（退订页按钮） | 不受开关控制 |
| `POST /unsubscribe/one-click?t=…` | RFC 8058：邮件客户端 POST，表单体 `List-Unsubscribe=One-Click` | 不受开关控制 |

**`/subscribe` 流程**：校验 Turnstile → 规范化邮箱 → 查 `emailLookup`：
- 已确认：不发邮件。
- 不存在或 `pending`：生成新令牌（旧令牌作废），写入或更新 `pending` 记录（`locale`、`policyVersion`），发送确认邮件。
- 无论哪种情况都返回同样的 `202 { ok: true }`。

**限流**（ADR-0004 §8，进程内计数）：

| 维度 | 限额 |
|---|---|
| `/subscribe` 按 IP | 每小时 10 次 |
| 确认邮件按邮箱 | 24 小时内 3 封（超出后不发，返回仍为 202） |
| `/confirm`、`/unsubscribe` 按 IP | 每 15 分钟 30 次 |
| 系统邮件全局上限 | 沿用每小时 200 封（SPEC-0003 §5.3） |

**`/confirm`**：令牌有效且未过期 → `confirmed`、记录 `confirmedAt`、清空令牌；无效 → `400 INVALID_TOKEN`。

**`/unsubscribe`**：验证签名 → 删除订阅者（已不存在也返回成功）；令牌带推送 ID 时该推送 `unsubscribeCount + 1`（只在确实删除了记录时加一）。

### 5.2 后台（`/api/admin/pushes`，`email:send`）

| 方法与路径 | 说明 |
|---|---|
| `GET /api/admin/pushes` | 列表 |
| `GET /api/admin/pushes/stats` | 已确认订阅者总数与各语言人数 |
| `POST /api/admin/pushes` | 新建草稿 |
| `GET /api/admin/pushes/:id` | 详情（含统计） |
| `PUT /api/admin/pushes/:id` | 保存草稿（乐观锁） |
| `DELETE /api/admin/pushes/:id` | 删除草稿 |
| `POST /api/admin/pushes/:id/test` | `{ locale }`，发到当前用户的邮箱，标题前加「[测试]」 |
| `POST /api/admin/pushes/:id/send` | `{ version }`：两种语言的标题与正文都已填写才可发送；在一个事务中为每位已确认订阅者生成发送记录、写 `recipientCount`、状态改为 `sending`、加入 `push.send` 任务 |

操作日志：`push.created`、`push.updated`（字段名）、`push.deleted`、`push.test_sent`、`push.sent`。

## 6. 邮件

`apps/api/src/mail/templates.ts` 新增：

- **确认订阅**（`no-reply@scci.ie`，所选语言）：标题、说明、「确认订阅」按钮（7 天内有效）、「如果你没有申请订阅，忽略这封邮件即可，你不会收到任何推送」。
- **推送**（`news@scci.ie`）：同一套 HTML 外壳；正文为 Markdown 转换的 HTML（只允许 SPEC-0004 §5 的元素，链接加 `rel="noopener"`）；页脚包括订阅原因、「自动邮件请勿回复，有问题请通过网站的联系我们页面联系」（链接 `/{语言}/contact`）、退订链接。
- 推送邮件头：
  - `List-Unsubscribe: <https://<公开站点>/api/public/subscription/unsubscribe/one-click?t=…>`
  - `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
- 页脚的退订链接指向退订页 `/{语言}/unsubscribe?t=…`。
- 邮件中的公开站点地址取 `PUBLIC_ORIGIN`（SPEC-0005 §5.1）。

## 7. 公开站点

| 路由 | 说明 |
|---|---|
| `/[locale]/subscribe` | 订阅表单（`isFeatureVisible("subscription")` 为否时 404）；提交后在原页面显示 PRD-0007 §2.1 的说明 |
| `/[locale]/subscribe/confirm?token=…` | 显示「确认订阅」按钮，点击后调用 `/confirm`；成功后显示退订方法（PRD-0007 §2.2）。不在打开链接时自动确认，原因同退订（§3）：邮箱的安全扫描程序会自动访问链接 |
| `/[locale]/unsubscribe?t=…` | 「确认退订」按钮；成功后显示「已退订」与（开关开启时）重新订阅的链接 |

- 订阅页与确认页按请求渲染（受开关控制）；退订页不受开关影响。
- 表单使用 Turnstile（站点密钥已在 web 镜像中）；须在 Cloudflare Turnstile 中把 `staging.scci.ie`（及正式域名）加入该组件的域名列表。
- 接收语言下拉框：页面为 `zh-Hans`、`zh-Hant` 时默认 `zh-Hans`，否则 `en`（PRD-0007 §2.1）。
- 20 种语言的页面文案；确认邮件只有简体中文与英文。

## 8. SES 反馈（ADR-0005 §10）

- 环境变量 `SES_FEEDBACK_QUEUE_URL`；未配置时不拉取（本地与测试）。
- 每分钟 `ReceiveMessage`（长轮询 20 秒，每次最多 10 条，循环至队列为空）；解析 SNS 信封中的 SES 通知：
  - `Bounce` 且 `bounceType = Permanent`、或 `Complaint`：按 `mail.messageId` 找到发送记录，标记 `bounced` / `complained`；按收件邮箱的盲索引删除订阅者（确认邮件的退信同样删除 `pending` 申请）。
  - `Bounce` 且为临时性：订阅者 `softBounces + 1`，累计达到 3 次时删除。（PRD-0007 §4.6 写的是「连续 3 封」；SES 默认不发送成功投递通知，无法判断是否连续，改为累计 3 次。）
  - 处理成功后 `DeleteMessage`；解析失败的消息记录系统日志后删除，避免反复处理。
  - 写入数据库失败时不删除消息，等可见性超时后重新接收；处理是幂等的，重复接收无害。
  - 系统日志只记录反馈类型，不记录邮箱。
- 推送统计中的退信、投诉人数来自发送记录的状态。

## 9. 后台页面

- `ADMIN_NAV` 新增「邮件推送」（`/pushes`，`Mail` 图标，`email:send`）。
- 列表页：顶部显示订阅者人数（总数、简体中文、English），下方为推送列表。
- 编辑页：简体中文、English 两个标签，各有标题（字数统计）与正文（复用 Tiptap 编辑器）；「保存」「预览」「发送测试邮件」「发送」。
- 预览：模态框内以 `<iframe srcdoc>` 显示实际邮件 HTML，可切换语言。
- 发送确认框：收件人总数与各语言人数。发送中每 3 秒刷新进度（已发送 / 总数）；完成后显示统计（PRD-0007 §4.5），只读。

## 10. 部署

- SSM 新增 `/scci/subscriber-secret`（64 位十六进制）。
- SSM 新增 `/scci/ses-feedback-queue-url`（String，SQS 队列地址），`deploy.sh` 读取后作为 `SES_FEEDBACK_QUEUE_URL` 传给 `api`；生产环境必须配置。
- SNS 主题 `scci-ses-feedback` 的访问策略见 `deploy/aws/ses-feedback-topic-policy.json`（只允许 `scci.ie` 身份的 SES 发布）。
- `api` 新增 `SUBSCRIBER_SECRET`、`PUSH_FROM=SCCI <news@scci.ie>`、`SES_FEEDBACK_QUEUE_URL`（第 3 步）。
- IAM：`deploy/aws/ses-sender-policy.json` 允许 `news@scci.ie` 发信，并允许对 `scci-ses-feedback` 队列执行 `sqs:ReceiveMessage`、`sqs:DeleteMessage`、`sqs:GetQueueAttributes`。

## 11. 测试

- **单元测试**：加密往返与篡改检测、盲索引规范化、退订令牌、推送邮件 HTML（白名单、退订头）、SES 通知解析。
- **API 测试**：订阅三种情况（新邮箱、`pending` 重发、已确认不发邮件）且响应一致；按邮箱限流；确认令牌过期与复用；退订（带与不带推送 ID、重复退订）；开关关闭时订阅 404、退订仍可用；推送权限、乐观锁、发送生成记录且不重复、`skipped`；任务中断后续发；SES 反馈处理（硬退信、投诉、累计软退信）。
- **端到端测试**：有限开启下测试者订阅 → Mailpit 收到确认邮件 → 确认 → 管理员撰写并发送推送 → Mailpit 收到推送（含退订头）→ 打开退订链接并确认 → 再次推送时不再收到。

## 12. 人工配置

- **第 1 步之前**：SSM `/scci/subscriber-secret`；Cloudflare Turnstile 组件加入 `staging.scci.ie`。
- **第 2 步之前**：更新 IAM 用户 `scci-ses-sender` 的内联策略（允许 `news@scci.ie`）。
- **第 3 步之前**：SNS 主题与 SQS 队列 `scci-ses-feedback`、SES 身份的通知设置、IAM 策略的 SQS 权限、SSM 或部署配置中的队列地址（步骤在 PR 中提供）。

## 13. 实施顺序

1. **订阅与退订**：数据表、加密、公开接口、确认邮件、公开页面（订阅、确认、退订）、限流、清理任务。
2. **推送**：任务队列与工作进程、后台撰写 / 预览 / 测试 / 群发 / 统计、推送邮件与退订头。
3. **SES 反馈**：SNS → SQS 配置与拉取处理。
