# ADR-0005 基础设施与交付

- 日期：2026-12-20
- 决策人：SCCI 技术组

## 背景

组织有一定政治曝光度，网站可能成为骚扰和攻击的目标。数据涉及在爱尔兰居住的人，应留在欧盟境内。

## 决策

### 1. 本地开发的第三方依赖统一用 docker-compose 启动

状态：已接受

MySQL 等所有第三方依赖都通过 `docker-compose` 启动，保证开发环境一致、一条命令即可就绪。

本地邮件使用 Mailpit 捕获：开发环境的邮件经 SMTP 发往 Mailpit，可在浏览器中查看，不真实发出；本地不模拟 SES 与 SQS（§10）。

### 2. CI/CD 使用 GitHub Actions

状态：已接受

- **PR 阶段**：启动临时 MySQL 服务容器，执行 lint、类型检查、单元测试、语言文件检查（ADR-0003 §5）、构建、端到端测试（ADR-0002 §7），在空库上执行全部迁移验证其可运行，并扫描密钥。
- **合并到 main 后**：自动备份数据库 → 执行 `prisma migrate deploy` → 部署新版本。
- 可能丢失数据的迁移（删除列、修改类型等）在 CI 中标记，要求人工确认后才能合并。

### 3. 托管在 AWS 爱尔兰区域（eu-west-1）

状态：已接受

- 数据留在欧盟境内且就在爱尔兰，便于 GDPR 合规，也便于向议员和公众说明。
- 计算、网络接入、存储、传输加密与邮件服务的具体选择见 §6–§10。

### 4. 所有流量经过 Cloudflare

状态：已接受

- DNS 和代理使用 Cloudflare，免费版即提供 DDoS 防护、WAF 和 CDN。
- 公开表单（如邮件订阅）与后台登录页使用 **Cloudflare Turnstile** 防机器人，不使用 Google reCAPTCHA（Google 服务在部分地区无法访问，且隐私影响更大）。后端校验 Turnstile 令牌，并辅以限流。
- Cloudflare 对 `/api/*` 设置边缘限流规则，作为分层限流的第一层（ADR-0004 §8）；免费版可用的规则数量与统计周期在 SPEC 阶段查证。
- Cloudflare 可能出于安全目的写入 cookie，见 ADR-0002 §6 的已知风险。

### 5. 密钥不进入仓库

状态：已接受

所有密钥、数据库凭据、加密密钥通过 GitHub Actions Secrets 与部署环境的密钥管理服务注入；仓库只提交 `.env.example`。

### 6. 应用部署在单台 EC2 上，用 Docker Compose 运行，Nginx 按站点分流；数据库使用 RDS

状态：已接受

```
用户 → Cloudflare ⇠ cloudflared（EC2 内）→ Nginx ─┬→ Next.js 容器 ──（Docker 内网）──┐
                                                 └→ Fastify 容器（/api/*）←──────────┘
                                                        └→ RDS MySQL
```

- **EC2**：单台实例，在当前规模下最易理解和排错，成本低（如 t4g.small）。
- **Docker Compose**：Next.js、Fastify、Nginx、cloudflared 均以容器运行，与本地开发一致。镜像在 GitHub Actions 中构建并推送到镜像仓库，不在 EC2 上构建。
- **部署流程**：GitHub Actions 通过 AWS SSM 让 EC2 拉取新镜像，先以一次性容器执行 `prisma migrate deploy`，再重启应用容器。
- **Nginx**：按 `Host` 头区分站点（公开站点、后台等），新增自建子站点只需增加一个 `server` 块；同时承担请求大小限制、超时和缓冲。
- **API 同源**：不设 `api.` 子域名。每个站点下的 `/api/*` 由 Nginx 转发给 Fastify，其余路径转发给 Next.js。浏览器请求始终同源，无需 CORS，cookie 不跨站（ADR-0007 §4）。Next.js 服务端渲染时经 Docker 内网直接调用 Fastify，不绕行公网。
- **RDS MySQL**：数据库不装在 EC2 上。RDS 提供自动备份、时间点恢复和快照，§2 的「迁移前备份」直接用快照实现。
- **服务器维护**：开启操作系统自动安全更新；管理访问使用 SSM Session Manager，不开放 SSH 端口。

备选方案：
- Lightsail：更便宜、更简单，但与 RDS、SSM 等 AWS 服务集成较弱。
- App Runner / ECS Fargate：免维护服务器，但概念和配置更多，按子域名托管多个站点不如 Nginx 直观。
- 独立的 `api.` 子域名：结构直观，但公开站点与后台调用 API 均为跨域请求，需要配置 CORS，后台会话 cookie 也须跨子域共享。
- Caddy 替代 Nginx：自动 TLS，但经 Tunnel 接入后源站无需证书，该优势不再存在；Nginx 资料和 AI 熟悉度更高。

### 7. 源站通过 Cloudflare Tunnel 接入，不开放任何入站端口

状态：已接受

- EC2 上运行 `cloudflared`，由它主动向 Cloudflare 建立出站连接，Cloudflare 把请求经该连接送到 Nginx。
- 安全组**不开放任何入站端口**（含 80、443、22）。攻击者即使知道服务器 IP，也无法绕过 Cloudflare 直接访问源站。
- 流量在 Tunnel 内加密，源站无需配置 TLS 证书。
- Tunnel 令牌属于密钥，按 §5 注入。
- 源站看到的连接来源都是 `cloudflared`，真实客户端 IP 须从 `CF-Connecting-IP` 头读取；§4 的按 IP 限流和日志必须使用该头，且只信任来自 Tunnel 的请求。

备选方案：源站开放 443，安全组只放行 Cloudflare IP 段，并配置 Cloudflare Origin Certificate。可行，但 Cloudflare IP 段会变化，需要同步维护，且服务器仍暴露端口。

### 8. EC2 无状态；静态资源与文件按类型分开存放

状态：已接受

**原则**：EC2 上不保存任何需要持久化的数据，实例可随时销毁重建。持久数据只存在于 RDS、S3 和代码仓库中，备份只需覆盖这三处。

| 类型 | 例子 | 存放位置 |
|---|---|---|
| 站点自身资源 | JS/CSS、logo、图标、字体 | 打包进 Next.js 镜像，由 Cloudflare CDN 缓存 |
| 公开内容媒体 | 活动照片 | 代码仓库，后续迁移到 Cloudflare R2 |
| 用户上传文件 | 当前不实施（见下） | S3 私有桶（eu-west-1） |

**公开内容媒体**
- 与 MDX 正文放在一起提交，便于在 PR 预览中检查。
- 只提交筛选并压缩后的成品（单张控制在数百 KB），原图不进仓库；视频不进仓库。
- 当仓库中的媒体总量明显增大（参考值 200MB）或需要发布视频时，迁移到 Cloudflare R2：可直接绑定子域名（如 `media.<域名>`），无出站流量费，并可指定欧盟数据辖区。

**用户上传文件**
- 存放在 eu-west-1 的 S3 私有桶，开启 KMS 加密，阻止一切公共访问。
- 上传和读取均通过后端签发的短时效预签名 URL 完成，文件直接在浏览器与 S3 之间传输，不经过 EC2。
- 当前 PRD 不允许上传附件，本部分暂不实施，S3 私有桶暂不创建；本节只规定将来若允许上传，文件必须存放于此。

备选方案：
- 存放在 EC2 本地磁盘：需要自行备份、监控磁盘，且实例无法随意替换。
- 公开媒体直接用 S3：经 Cloudflare 代理 S3 公开访问的配置较别扭，且有出站流量费。
- 公开媒体使用 Git LFS：额度有限，增加协作者的配置成本。

### 9. 传输加密：全链路由托管服务负责，不自行管理需要续期的证书

状态：已接受

```
浏览器 ──TLS──> Cloudflare 边缘 ══Tunnel 加密══> cloudflared ──HTTP──> Nginx ──> 容器
       ① Universal SSL               ② Tunnel 自带            ③ 同一台机器内部
```

1. **浏览器 → Cloudflare**：使用 Cloudflare Universal SSL，免费、自动签发和续期，覆盖根域名及一级子域名（`*.<域名>`）。
   - 子域名规划保持一级（如 `media.<域名>`）。多级子域名（如 `a.b.<域名>`）不在 Universal SSL 覆盖范围内，需付费证书。
2. **Cloudflare → 源站**：由 Tunnel 加密（§7），源站不配置证书。
3. **源站内部**：cloudflared → Nginx → 容器在同一台机器的 Docker 网络内使用明文 HTTP。

**Cloudflare 设置**
- SSL/TLS 模式设为 Full (strict)。Tunnel 流量不受该设置影响，但可保证将来不经 Tunnel 的源站（如第三方托管服务）也必须持有有效证书。
- 开启 Always Use HTTPS，HTTP 请求一律跳转到 HTTPS。
- 最低 TLS 版本 1.2，开启 TLS 1.3。
- HSTS 在网站稳定运行后再开启。开启后浏览器会在有效期内拒绝 HTTP 访问，误配置难以撤回；`includeSubDomains` 要求所有子域名都支持 HTTPS。

**后端对外连接**
- **RDS**：强制 TLS 连接。RDS 参数组设置 `require_secure_transport=ON`，应用端校验 AWS RDS 根证书。
- **S3**：SDK 默认使用 HTTPS；桶策略额外拒绝所有非 HTTPS 请求（`aws:SecureTransport` 为 false 时拒绝）。

备选方案：源站使用 Let's Encrypt 或 Cloudflare Origin Certificate。经 Tunnel 接入后不再需要；Let's Encrypt 还存在续期失败导致网站中断的风险。

### 10. 邮件发送使用 AWS SES（eu-west-1）

状态：已接受

- 邮件推送、订阅确认、后台账号相关邮件（邀请、登录验证码、密码重置）统一通过 Amazon SES 发送。
- 与现有 AWS 账号和区域一致，数据留在欧盟境内；按量计费，当前规模下费用可忽略。
- 在 Cloudflare DNS 中为 `scci.ie` 配置 SPF、DKIM（SES Easy DKIM）和 DMARC，保证送达率并防止域名被冒用。
- 推送邮件携带 `List-Unsubscribe` 与一键退订（RFC 8058）邮件头。
- 退信（bounce）与投诉（complaint）通知经 **SNS → SQS** 投递，由后端定时拉取 SQS 队列处理：硬退信与投诉立即停止向对应地址发送，以维持 SES 账号信誉（退信率须低于 5%，投诉率须低于 0.1%）。采用拉取而非 SNS 直接推送到后端接口，无需对外暴露接收通知的接口；后端停机期间的通知保留在队列中（最长 14 天），恢复后继续处理。
- 配置自定义 MAIL FROM 子域名（如 `mail.<域名>`），使退信域与发件域对齐。
- **不做打开率与点击率追踪**：不在邮件中嵌入追踪像素，不改写链接。邮件中的追踪像素同样受 ePrivacy 第 5(3) 条约束，需要收件人同意，与本项目不追踪的原则冲突。推送统计只使用自有数据（发送数、退信数、投诉数、退订数）。
- 订阅者名单存于自有数据库，不交给第三方邮件营销平台。

备选方案：
- Mailchimp、Brevo 等邮件营销平台：自带订阅管理和编辑器，但订阅者数据存于第三方（Mailchimp 位于美国），超出免费额度后按联系人数收费。
- 组织现有的 Zoho Mail：面向人工收发，不适合批量推送。
- SNS 直接以 HTTPS 推送到后端：实现更直接，但需公开一个接收接口并校验 SNS 签名，后端停机期间的通知会在重试耗尽后丢失。
- SES 自带的联系人列表（List Management）：可由 SES 托管退订，但订阅状态分散在 SES 与自有数据库两处，难以保证一致。

### 11. 正式公开前，整站以访问受限的预览站运行

状态：已接受

- 在 CLG 注册完成之前，网站部署在 `staging.scci.ie`，由 **Cloudflare Access** 限制访问：只有被邀请的志愿者输入邮箱、填写收到的一次性验证码后才能进入；其他人与搜索引擎均无法访问。Nginx 另加 `X-Robots-Tag: noindex`。
- 所有 PRD 中的功能都先在预览站开发和验收，预览站**只存放测试数据**，不收集任何真实的个人数据。
- **正式公开时**不新建环境：同一套部署改用 `scci.ie`，撤除 Access 限制，清空测试数据，移除 `noindex`。此后不再维护单独的测试环境，新功能的预览改用功能开关的「有限开启」（ADR-0008 §4）。
- 与 ADR-0008 §4 的关系：该节否决的是与正式站长期并存的测试环境；本节的预览站在公开前即是唯一的站点，公开后即转为正式站，二者不冲突。
- Cloudflare Access 会在受邀者的浏览器中写入 `CF_Authorization` cookie。它只出现在预览站，只发给主动登录的受邀者，用于其请求的访问控制，属于严格必要的存储（ADR-0002 §6）。

### 12. 公开前与维护者的其他项目共用一台 EC2 与一个 RDS；公开前迁入独立的 AWS 账号

状态：已接受

- **背景**：网站费用目前由维护者个人承担。
- **现阶段**：SCCI 与维护者的其他小流量项目共用同一个 AWS 账号中的一台 EC2（t4g.small），日后共用一个 RDS 实例。
- **隔离约束**：
  1. 每个项目使用独立的 Docker Compose 项目与 Docker 网络，容器之间互不可达。
  2. 每个项目使用自己的 Cloudflare Tunnel 与 cloudflared 容器，不共用 Nginx，配置互不影响。
  3. 每个项目在 RDS 中使用独立的数据库与只对该库授权的数据库账号。
  4. 密钥按项目分路径存放于 SSM Parameter Store（SCCI 为 `/scci/*`）。
  5. 每个容器设置内存上限，一个项目的异常不会耗尽整台机器的内存。
- **已知局限**：取得主机 root 权限或实例角色即可读取所有项目的密钥与数据；以上约束只防误操作与容器间的横向访问，不防主机被攻破。现阶段只有测试数据，可以接受。
- **必须迁移的时间点**：在正式公开或收集任何真实个人数据之前，SCCI 必须迁入独立的 AWS 账号（通过 AWS Organizations 创建，便于日后整体移交给 CLG）。此项列入上线检查清单。

备选方案：
- 现在就用 AWS Organizations 为 SCCI 单独开账号：隔离最彻底，但需另开一台 EC2，在没有真实数据的阶段增加个人开支。
- 多个项目共用一个 Nginx 与一条 Tunnel：省约 100 MB 内存，但一个项目的配置错误会影响所有项目，且 Nginx 配置不再属于任何一个仓库。

## 后果

- 工程师只需合并 PR，测试、迁移和部署都由 GitHub Actions 自动完成。
- 引入 Cloudflare 后，DNS 和 TLS 由 Cloudflare 管理，排错时多一层需要考虑。
- 单台 EC2 是单点：实例故障时网站不可用，部署时有数秒中断。当前规模可接受。
- 网站可用性完全依赖 Cloudflare：Cloudflare 故障或 Tunnel 断开时，源站无法被访问，且没有绕过的入口。
- EC2 需要出站网络访问（拉取镜像、连接 Cloudflare），因此保留公网 IP 但不开放入站端口，以避免 NAT 网关的费用。
- 本地开发不连接 SES 与 SQS：邮件发往 Mailpit（§1），退信与投诉处理在本地关闭。
- 公开媒体迁移到 R2 后，存储分布在 AWS 与 Cloudflare 两家；届时需要一次性迁移图片并替换 MDX 中的引用路径。

## 变更记录

- 2026-12-20：初版。
- 2026-12-21：§1 补充本地使用 Mailpit 捕获邮件；后果中的本地邮件模拟方式随之确定。
- 2026-12-25：新增 §11 公开前的访问受限预览站、§12 公开前与其他项目共用服务器。
