# 架构决策记录（ADR）

本目录记录 SCCI 网站的架构决策。ADR 只记录**技术决策**；产品需求写在 `docs/prd/`，实现细节写在 `docs/spec/`。

## 约定

- 按领域划分，每份 ADR 包含若干决策小节，**每个小节有独立状态**。
- 状态取值：`已接受` / `待定` / `已废弃` / `已被取代（→ ADR-XXXX §N）`。
- 推翻某个决策时，不删除原文：把原小节标为「已被取代」并链接到新决策。
- 新增决策优先追加到所属领域的 ADR；出现新领域时新建 ADR，编号递增。
- 每次修改在文末「变更记录」追加一行。

## 索引

| 编号 | 标题 | 领域 |
|---|---|---|
| [0001](0001-engineering-governance.md) | 工程治理 | 流程、仓库、账号、许可证、monorepo、测试框架 |
| [0002](0002-frontend-architecture.md) | 前端架构 | Next.js、UI、内容、cookie、响应式、内部后台、主机名隔离、富文本、动态数据缓存、过往活动来源 |
| [0003](0003-internationalization.md) | 国际化 | 多语言、RTL、翻译流程、长篇内容、邮件语言、后台语言 |
| [0004](0004-backend-and-data.md) | 后端与数据 | Fastify、MySQL、迁移、敏感数据、操作日志、任务队列、限流、主键、订阅者邮箱加密 |
| [0005](0005-infrastructure-and-delivery.md) | 基础设施与交付 | 本地环境、CI/CD、AWS（EC2、RDS、S3）、Nginx、Cloudflare Tunnel、静态资源、R2、传输加密、邮件发送、预览站、临时数据库 |
| [0006](0006-observability.md) | 可观测性 | 访问统计、指标、日志、仪表盘浏览量 |
| [0007](0007-authentication-and-authorization.md) | 认证与授权 | Better Auth、邀请制、两步验证、会话、权限点、账号自助修改 |
| [0008](0008-feature-flags.md) | 功能开关 | 三态开关、服务端判断、预览链接、预览 cookie |
