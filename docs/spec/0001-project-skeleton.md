# SPEC-0001 工程骨架

- 状态：已确认（部分实施）
- 日期：2026-12-21
- 相关 ADR：0001 §5–§6、0002、0003、0004、0005、0007、0008

## 1. 目标与范围

规定代码仓库的目录结构、工具链、跨端共享方式、API 约定、国际化脚手架、本地开发环境与 CI 流水线，使后续每个功能都有固定的落脚点。

不包含：具体功能的页面与数据模型（见各功能的 PRD / SPEC）、生产部署的最后一步（待 AWS 资源就绪后补充）。

## 2. 目录结构

```
scci-web/
├── apps/
│   ├── web/                    # Next.js：公开站点 + 内部后台
│   │   ├── src/app/
│   │   │   ├── [locale]/       # 公开页面（URL 带语言前缀）
│   │   │   └── admin/          # 内部后台（无语言前缀，见 ADR-0003 §11）
│   │   ├── src/components/     # 组件（含 shadcn/ui 复制进来的源码）
│   │   ├── src/lib/            # API 客户端、功能开关判断等
│   │   ├── content/            # 长篇 MDX 内容，按语言分目录（ADR-0003 §9）
│   │   ├── messages/           # 界面文案，每种语言一个 JSON（ADR-0003 §4）
│   │   └── e2e/                # Playwright 端到端测试
│   └── api/                    # Fastify 后端
│       ├── src/
│       │   ├── modules/        # 按业务模块划分（auth、events、incidents……）
│       │   ├── jobs/           # 任务队列与各类任务（ADR-0004 §7）
│       │   └── lib/            # 加密、操作日志、限流、邮件等通用能力
│       ├── prisma/             # schema.prisma 与迁移文件
│       ├── messages/           # 系统邮件文案，每种语言一个 JSON（ADR-0003 §10）
│       └── scripts/            # 维护脚本（如授予 Super Admin，ADR-0007 §5）
├── packages/
│   └── shared/                 # 前后端共享：zod schema、类型、权限点、语言配置、功能开关键名
├── deploy/                     # 生产用 Dockerfile、docker-compose、Nginx 配置
├── scripts/                    # 仓库级脚本（如语言文件检查）
├── docs/                       # PRD / ADR / SPEC
├── docker-compose.yml          # 本地开发依赖
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.base.json
```

**后台与公开站点在同一个 Next.js 应用中**（ADR-0002 §8）：

- 公开站点主机：`scci.ie`；后台主机：`admin.scci.ie`。
- Next.js 中间件按 `Host` 头限制路由：后台路由只在后台主机可访问，公开页面只在公开主机可访问；不匹配时返回 404。后台主机的根路径内部映射到 `admin/` 路由，后台 URL 不带 `/admin` 前缀。
- 后台会话 cookie 只作用于后台主机（ADR-0007 §4）。

## 3. 工具链

| 项目 | 选择 |
|---|---|
| Node.js | Node 24 LTS，用 `.nvmrc` 固定；`engines` 要求 `>=22.12`（Tailwind CSS 4 的依赖需要） |
| 包管理 | pnpm workspaces（ADR-0001 §5）；`packageManager` 字段固定版本 |
| 语言 | TypeScript，`strict` 模式，全部使用 ESM |
| 代码检查 | ESLint（flat config）+ typescript-eslint |
| 格式化 | Prettier |
| 单元测试 | Vitest（ADR-0001 §6） |
| 端到端测试 | Playwright，手机、平板、桌面三种视口（ADR-0002 §7） |
| 样式 | Tailwind CSS + shadcn/ui（ADR-0002 §3） |

**自定义检查规则**

- 禁止物理方向的 Tailwind 类名（`ml-`、`mr-`、`pl-`、`pr-`、`left-`、`right-`、`text-left`、`text-right` 等），只允许逻辑方向写法（ADR-0003 §7）。
- 禁止在公开页面代码中调用 `document.cookie`、`localStorage`、`sessionStorage`（ADR-0002 §6）。

## 4. 前后端共享（packages/shared）

| 内容 | 说明 |
|---|---|
| zod schema | 请求与响应的校验规则。前端表单（react-hook-form）与后端路由共用（ADR-0004 §4） |
| 权限点 | 权限点常量与角色映射（ADR-0007 §5） |
| 语言配置 | 公开站点语言列表、后台语言子集、默认语言、RTL 语言标记（ADR-0003 §2） |
| 功能开关键名 | 开关名称常量及默认值（ADR-0008 §2） |
| 枚举代码 | 分类、选项等枚举值（ADR-0003 §8） |

后端使用 `fastify-type-provider-zod` 将 zod schema 转为 Fastify 路由的 JSON Schema，并获得类型推断。

## 5. API 约定

- **路径**：公开接口 `/api/public/*`，后台接口 `/api/admin/*`，认证接口 `/api/auth/*`（Better Auth）。由 Nginx 在各站点下转发（ADR-0005 §6）。
- **格式**：JSON；时间使用 ISO 8601 UTC 字符串；主键使用 UUID v7（ADR-0004 §9）。
- **错误响应**：

  ```json
  { "error": { "code": "RATE_LIMITED", "message": "…", "details": {} } }
  ```

  `code` 为稳定的英文常量，前端据此显示翻译后的提示；`message` 仅用于调试。
- **分页**：游标分页（`?cursor=…&limit=…`），响应附带 `nextCursor`。
- **校验**：所有请求体、查询参数在路由层用 zod 校验，失败返回 `400` 与字段级错误。
- **服务端渲染调用**：Next.js 服务端经 Docker 内网直接访问 Fastify，地址由环境变量配置。

## 6. 国际化脚手架

- 语言列表从 `packages/shared` 读取，next-intl 与后端共用。
- `apps/web/messages/{locale}.json`：公开站点与后台的界面文案。后台只需提供后台语言子集的文案。
- `apps/api/messages/{locale}.json`：系统邮件的固定文案。
- `scripts/check-i18n.ts` 在 CI 中检查：各语言 key 是否齐全、ICU 语法是否正确、占位符是否一致（ADR-0003 §5）。

## 7. 配置与环境变量

- 每个应用提供 `.env.example`，列出全部变量及说明；真实值不进仓库（ADR-0005 §5）。
- 应用启动时用 zod 校验环境变量，缺失或格式错误立即退出，不带着错误配置运行。

## 8. 本地开发环境

`docker-compose.yml` 启动以下依赖（ADR-0005 §1）：

| 服务 | 用途 |
|---|---|
| MySQL 8 | 数据库 |
| Mailpit | 本地邮件捕获：开发环境的所有邮件发往 Mailpit，可在浏览器中查看，不会真实发出 |

- 本地不连接 SES 与 SQS：邮件发送通过接口抽象，开发环境使用 SMTP 发往 Mailpit；退信与投诉处理在本地关闭（ADR-0005 §10 后果）。
- Cloudflare Turnstile 在本地使用官方测试密钥。
- 常用命令：

  | 命令 | 作用 |
  |---|---|
  | `pnpm dev` | 同时启动 web 与 api |
  | `pnpm test` | 运行全部单元测试 |
  | `pnpm e2e` | 运行端到端测试 |
  | `pnpm lint` / `pnpm typecheck` | 代码检查 / 类型检查 |
  | `pnpm db:migrate` | 本地执行 Prisma 迁移 |

## 9. CI 流水线（Pull Request）

GitHub Actions，按以下顺序执行，任一步失败即不能合并（ADR-0005 §2）：

1. 安装依赖（pnpm，带缓存）
2. 密钥扫描（gitleaks）
3. ESLint 与 Prettier 检查
4. TypeScript 类型检查
5. 语言文件检查
6. 单元测试（Vitest）
7. 在临时 MySQL 服务容器的空库上执行全部迁移
8. 构建 web 与 api
9. 端到端测试（Playwright，三种视口）

第 7 步（空库迁移）待后端与 Prisma 引入后加入流水线。合并到 main 后的部署流程（备份 → 迁移 → 部署）待 AWS 资源就绪后补充到本 SPEC。

流水线定义见 `.github/workflows/ci.yml`。

## 10. 容器化

- `deploy/` 下为 web、api 各提供一个多阶段 Dockerfile，生产镜像只包含运行所需文件。
- 生产 `docker-compose` 包含 web、api、nginx、cloudflared 四个服务（ADR-0005 §6）。
- Nginx 配置按主机名区分站点，`/api/*` 转发到 api，其余转发到 web，并设置请求体大小上限（ADR-0004 §8）。

## 11. 仓库约定

- 根目录 `CLAUDE.md` 记录给 AI 助手的项目约定：开发流程、国际化规则（改动界面文案时同步更新所有语言文件）、RTL 写法、不写 cookie、不提交敏感信息等。
- 提交信息使用 Conventional Commits 格式（如 `feat:`、`fix:`、`docs:`）。

## 12. 待决问题

暂无。
