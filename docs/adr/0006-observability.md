# ADR-0006 可观测性

- 日期：2026-12-20
- 决策人：SCCI 技术组

## 背景

需要了解网站的访问情况，并在未来具备类似 Datadog 的指标、追踪和告警能力。约束如下：
- 公开站点不能使用非严格必要的 cookie 或浏览器存储（ADR-0002 §6）。
- 只有一名工程师，不希望自行运维 Prometheus、Grafana 等监控组件。
- 预算有限，优先使用免费额度。

## 决策

### 1. 访问统计使用 Cloudflare Web Analytics

状态：已接受

不使用 cookie、无需自行部署，且所有流量本来就经过 Cloudflare（ADR-0005 §4）。

备选方案：Plausible、Umami（自托管有运维成本，托管版收费）；Google Analytics（使用 cookie，需要同意横幅）。

### 2. 应用使用 OpenTelemetry 埋点

状态：已接受

- 后端通过 OpenTelemetry 采集 metrics 和 traces，Fastify 使用现成的自动埋点插件，请求量、延迟、错误率等基础指标无需手写。
- OpenTelemetry 是厂商中立的标准，后端存储可以随时更换，业务代码不变。
- **只在后端埋点**。前端不接入监控 SDK：此类 SDK 通常会在 sessionStorage 中生成会话 ID，不属于严格必要的存储。

### 3. 指标与日志发送到 Grafana Cloud 免费版

状态：已接受

- 免费额度（约 1 万条指标序列、50GB 日志、14 天保留期）足以覆盖当前规模，并提供看板和告警，无需自行运维。
- 将来若迁移到 Datadog、AWS CloudWatch 或自建 Prometheus，只需修改 OpenTelemetry 的导出配置。

### 4. 使用 pino 输出结构化日志

状态：已接受

- Fastify 内置 pino，输出 JSON 格式日志，便于检索和聚合。
- 日志中不得记录个人身份信息、事件自由文本或密钥；需配置字段脱敏（redact）。

### 5. 业务统计直接查询数据库

状态：已接受

订阅数、各区域事件数等业务数据从 MySQL 查询得到，不放入监控系统；监控系统只负责系统健康状况。

### 6. 后台仪表盘的浏览量数据每日从 Cloudflare GraphQL API 拉取，汇总后存入 MySQL

状态：已接受

- 后端每天通过任务队列（ADR-0004 §7）调用 Cloudflare GraphQL Analytics API，拉取前一天的访问数据（浏览量、访问次数、热门页面、来源、国家、设备类型等），按天汇总后存入 MySQL；仪表盘只读取 MySQL。
- 不新增任何访客追踪：数据来自 Cloudflare Web Analytics 已收集的匿名统计（§1）。
- 自行保存每日汇总，不受 Cloudflare 数据保留期限制，可查看长期趋势。
- 使用只读分析权限的 Cloudflare API Token，按 ADR-0005 §5 注入。
- 若 Cloudflare 免费版无法通过 API 获取 Web Analytics 数据，改用域名级 HTTP 请求统计，并排除爬虫与静态资源请求；在 SPEC 阶段查证后确定。

备选方案：
- 服务器端计数（如分析 Nginx 日志）：静态页面多由 Cloudflare 缓存直接返回，请求到不了源站，统计严重偏低。
- 自建上报脚本：需自行过滤爬虫，每次浏览都写数据库；统计独立访客需对 IP 做哈希，属于个人数据处理。
- 自建 Umami、Plausible：增加运维对象。

## 后果

- 访问统计和系统监控分属 Cloudflare 和 Grafana Cloud 两个平台。
- 没有前端性能监控和前端错误上报；需要时须先论证不违反 ADR-0002 §6。
- 遥测数据发往 Grafana Cloud，属于第三方数据处理者，需在隐私声明中说明；由于日志已做脱敏，其中不应包含个人数据。

## 变更记录

- 2026-12-20：初版。
