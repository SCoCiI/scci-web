# SPEC-0005 功能开关

- 状态：草稿
- 日期：2026-12-26
- 相关 PRD：0006
- 相关 ADR：0008、0002 §6、§10、0004 §6

## 1. 范围

实现 PRD-0006：开关的登记与存储、后台功能开关页（A7）、公开站点与后端的开关判断、预览链接与预览模式、操作日志。首批登记「邮件订阅」开关；订阅功能本身不在本阶段。

## 2. 开关登记

`packages/shared/src/flags.ts`：

```ts
export const FEATURE_FLAGS = ["subscription"] as const;
export type FeatureFlag = (typeof FEATURE_FLAGS)[number];
export const FLAG_STATES = ["off", "limited", "on"] as const;
```

- 名称与说明在后台语言文件 `flags.<键>.name`、`flags.<键>.description` 中（三种语言）。
- 新功能登记开关时只需在数组中加一项并补上文案；数据库中没有记录的开关视为 `off`。
- 删除开关：从数组中移除，代码中的判断一并删除；数据库中残留的记录被忽略。

## 3. 数据模型

### 3.1 `feature_flag`

| 字段 | 类型 | 说明 |
|---|---|---|
| `key` | `VARCHAR(40)`，主键 | 开关键，如 `subscription` |
| `state` | 枚举 `off` / `limited` / `on` | |
| `updatedById` | `CHAR(36)`，可空 | 关联 `user` |
| `updatedAt` | `DATETIME(3)` | |

第一次切换某个开关时插入记录（upsert）。

### 3.2 `preview_state`

只有一行（`id = 1`），保存「预览代数」`generation INT`（初始 1）与 `updatedAt`。迁移时插入初始行。

## 4. 预览令牌

前后端共享密钥 `PREVIEW_SECRET`（≥ 32 字节）。令牌格式：

```
base64url(JSON) + "." + base64url(HMAC-SHA256(secret, base64url(JSON)))
JSON = { "k": "link" | "session", "g": <预览代数>, "e": <到期时间，Unix 秒> }
```

- **预览链接**（`k = "link"`）：`e` = 生成时间 + 7 天。
- **预览 cookie**（`k = "session"`）：`e` = 打开链接时间 + 30 天。
- 有效 = 签名正确（常量时间比较）且未到期且 `g` 等于当前预览代数，且 `k` 符合用途。
- 令牌的生成与校验放在 `packages/shared/src/preview-token.ts`，前后端共用，只使用 Web Crypto（Node 与 Next.js proxy 都可用）。

## 5. 后端

### 5.1 后台接口（`flag:manage`）

| 方法与路径 | 说明 |
|---|---|
| `GET /api/admin/flags` | 全部已登记开关：键、状态、最后修改人与时间；当前预览代数 |
| `PUT /api/admin/flags/:key` | `{ state }`；键必须已登记 |
| `POST /api/admin/flags/preview-links` | 生成预览链接，返回 `{ url, expiresAt }`；`url` 为 `https://<公开站点>/preview?token=…` |
| `POST /api/admin/flags/preview/revoke` | 预览代数加一，使全部预览失效 |

- 每个写操作在同一事务中写操作日志：`flag.changed`（`changedFields: ["state"]`，另在 `targetId` 记开关键）、`flag.preview_link_created`、`flag.preview_revoked`。操作日志只记字段名的规则不变；开关的新旧状态不属于个人或敏感数据，作为例外记入 `changedFields`，形如 `["state:off→limited"]`。
- 切换与作废后调用 Next.js 失效接口，范围为整站（§6.4）。
- 公开站点地址来自环境变量 `PUBLIC_ORIGIN`（生产 `https://staging.scci.ie`，正式公开后改为 `https://scci.ie`）。

### 5.2 公开接口

`GET /api/public/flags` → `{ flags: { subscription: "off" | "limited" | "on" }, previewGeneration: number }`。不需要登录；只返回已登记的开关。

### 5.3 受开关控制的后端接口

`requireFlag(key)` preHandler：

- `on`：放行。
- `limited`：请求带有效的 `scci_preview`（§4，`k = "session"`）才放行。
- `off`、读取失败：返回 404。

本阶段没有受控的接口；邮件订阅上线时使用。

## 6. 公开站点

### 6.1 读取开关

`lib/flags.ts`（仅服务端）：

- `getFlags()`：调用 `/api/public/flags`，Next.js 数据缓存（标签 `flags`，`revalidate: 3600`）。失败时返回全部 `off`（fail-closed）。
- `isFeatureVisible(key)`：
  - `on` → 是；`off` → 否；
  - `limited` → 仅当 Draft Mode 已开启**且** `scci_preview` 有效（代数与 `getFlags()` 返回的一致）时为是。
  - 只有在 Draft Mode 已开启时才读取 cookie，因此普通访客的页面仍可静态生成。

### 6.2 接入点

- 页头的「订阅」按钮：`isFeatureVisible("subscription")` 为否时不渲染（PRD-0001 §3）。
- 订阅页（后续阶段）：为否时 `notFound()`。

### 6.3 预览路由（不在语言前缀下，proxy 不做语言跳转）

| 路由 | 说明 |
|---|---|
| `GET /preview?token=…` | 校验预览链接 → 写入 `scci_preview` 与构建编号 cookie `scci_preview_build` → `draftMode().enable()` → 跳转到首页。无效或过期时显示「链接已失效」页面 |
| `GET /preview/renew?next=…` | 由 proxy 跳转而来：`scci_preview` 有效则重新开启 Draft Mode、更新构建编号后跳回 `next`（只允许站内路径）；无效则清除预览 cookie 后跳回 |
| `POST /preview/exit` | 清除 `scci_preview`、`scci_preview_build`，`draftMode().disable()`，跳转到当前页面 |

- 构建编号：`next.config.ts` 在构建时写入 `SCCI_BUILD_ID`（部署工作流传入 commit SHA，本地为 `dev`）。
- **proxy**：公开主机上的页面请求，如果带有 `scci_preview` 且 `scci_preview_build` 不等于当前构建编号（或没有 Draft Mode cookie），跳转到 `/preview/renew?next=<当前路径>`。只检查 cookie 是否存在，不做签名校验（校验在 `/preview/renew` 中完成）。
- **预览提示条**：`[locale]` 布局在 Draft Mode 下渲染「预览模式：你可以看到尚未公开的功能」与「退出预览」按钮（20 种语言）。令牌已失效（例如被全部作废）时提示条改为「预览已失效」并提供退出按钮。

### 6.4 失效

- `/internal/revalidate` 接受 `{ scope: "events" | "all" }`：`events` → `revalidateTag("events")`；`all` → `revalidateTag("flags")` 并 `revalidatePath("/", "layout")`（整站页面重新生成）。
- 构建时没有后端，`getFlags()` 返回全部 `off`，页面以「关闭」状态生成。为此**部署脚本在容器启动后调用一次 `scope: "all"`**，使页面按真实的开关状态重新生成。

## 7. 后台页面

- `ADMIN_NAV` 新增「功能开关」（`/flags`，`ToggleRight` 图标，`flag:manage`）。
- 每个开关一张卡片：名称、说明、三段式选择（关闭 / 有限开启 / 开启）、最后修改人与时间。切到「开启」或从「开启」切走时弹出确认框；成功后显示提示（toast）。
- 「预览链接」区域：「生成预览链接」→ 显示链接与到期时间，提供「复制」按钮；「让所有预览失效」（确认后执行）。
- 操作日志页增加 `flag.*` 的文案与筛选项。

## 8. 部署

- SSM 新增 `/scci/preview-secret`（SecureString，64 位随机十六进制）；`deploy.sh` 读取，传给 `web` 与 `api`。
- `api` 新增 `PUBLIC_ORIGIN=https://staging.scci.ie`。
- 部署工作流构建 web 镜像时传入 `SCCI_BUILD_ID=<commit SHA>`。
- `deploy.sh` 在 `docker compose up --wait` 之后执行：`docker compose exec -T web` 内以 `wget` 向 `http://127.0.0.1:3000/internal/revalidate` 发送 `{"scope":"all"}`（带共享密钥）。失败只打印警告。

## 9. 测试

- **单元测试**：预览令牌（签名、到期、代数、类型、篡改）；`isFeatureVisible` 的各状态组合。
- **API 测试**：权限（Volunteer 403）、未登记的键 404、切换写日志、生成链接、作废后代数加一、`requireFlag` 三种状态（用测试路由）。
- **端到端测试**：管理员把「邮件订阅」设为有限开启 → 普通访客页头没有「订阅」→ 生成预览链接并打开 → 页头出现「订阅」与预览提示条 → 「让所有预览失效」→ 刷新后提示「预览已失效」、「订阅」消失 → 设为开启 → 普通访客可见。

## 10. 人工配置

合并第 1 步之前：在 Parameter Store 创建 `/scci/preview-secret`（命令在 PR 中提供）。

## 11. 实施顺序

1. **后端与后台**：开关登记、数据表、后台接口与页面、预览令牌、公开接口、`requireFlag`、操作日志、部署配置。
2. **公开站点**：`getFlags` / `isFeatureVisible`、页头「订阅」按钮接入、预览路由与 proxy、提示条、整站失效与部署后刷新、端到端测试。
