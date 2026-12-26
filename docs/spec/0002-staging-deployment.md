# SPEC-0002 预览站部署

- 状态：草稿
- 日期：2026-12-25
- 相关 ADR：0005 §2、§4–§7、§9、§11；0002 §6

## 1. 目标与范围

把公开站点部署到 `staging.scci.ie`，供受邀志愿者预览（ADR-0005 §11）。合并到 `main` 且 CI 通过后自动部署。

不包含：Fastify 后端与 RDS（网站目前没有后端，做后台时再补）、正式公开（见 §9）。

## 2. 架构

```
受邀志愿者 → Cloudflare（Access 校验邮箱）══Tunnel══> EC2 t4g.small（eu-west-1，无入站端口）
                                                    └ /opt/scci（Docker Compose 项目 scci，网络 scci）
                                                       cloudflared → nginx:8080 → web:3000
```

| 资源 | 选择 |
|---|---|
| EC2 | t4g.small（2 vCPU / 2 GB，arm64），Amazon Linux 2023，gp3 30 GB |
| 镜像仓库 | GitHub Container Registry：`ghcr.io/scocii/scci-web`、`ghcr.io/scocii/scci-nginx`，公开，按完整 commit SHA 打标签 |
| 密钥 | SSM Parameter Store `/scci/tunnel-token`（SecureString） |
| 部署入口 | GitHub Actions → OIDC 临时凭证 → SSM Run Command |

## 3. Web 镜像（`deploy/web.Dockerfile`）

- Next.js 使用 `output: "standalone"`，`outputFileTracingRoot` 指向仓库根目录，镜像只包含运行所需的文件。
- 多阶段构建：第一阶段 `pnpm install --frozen-lockfile && pnpm build`；第二阶段只复制 `standalone`、`.next/static` 与 `public`，以 `node` 用户运行。
- 健康检查：请求 `http://127.0.0.1:3000/en`。
- 构建参数 `SCCI_SITE_ENV=staging` 使每个页面顶部显示「测试网站」横幅；页面在构建时预渲染，因此该值在构建时确定。正式公开时去掉该参数（§9）。
- `.dockerignore` 排除 `node_modules`、构建产物、`.git`、`.env*`、`docs`、`deploy`。

## 4. Nginx（`deploy/nginx/`，打包为 `scci-nginx` 镜像）

- 监听 8080，所有请求转发给 `web:3000`；`/api/*` 待后端上线后再加（ADR-0005 §6）。
- 只信任 Docker 内网来源的 `CF-Connecting-IP` 作为真实客户端 IP（ADR-0005 §7）。
- 访问日志只记录路径，不记录查询字符串；请求体上限 1 MB；连接、读取超时见配置文件。
- 预览期间所有响应加 `X-Robots-Tag: noindex, nofollow`。
- 缓存：`/_next/*` 保留 Next.js 自带的缓存头（构建产物为一年 `immutable`）；`public/` 中的图片与 PDF 统一改为 `Cache-Control: public, max-age=86400`，替换文件时须改用新文件名。Cloudflare 另设缓存规则，使无扩展名的 `/_next/image` 按源站缓存头缓存。HTML 暂不在边缘缓存。
- `/healthz` 供容器健康检查。
- CI 中用同版本 Nginx 镜像执行 `nginx -t`，配置错误时 PR 无法合并。

## 5. 主机上的服务（`deploy/docker-compose.yml`）

| 服务 | 镜像 | 内存上限 |
|---|---|---|
| web | `ghcr.io/scocii/scci-web:<SHA>` | 512 MB |
| nginx | `ghcr.io/scocii/scci-nginx:<SHA>` | 64 MB |
| cloudflared | `cloudflare/cloudflared:2026.12.2` | 128 MB |

- 启动顺序：web 健康 → nginx 健康 → cloudflared。
- 不映射任何主机端口；三个容器只在 `scci` 网络内互通。
- 主机上的 `.env` 由部署脚本生成（权限 600），只含 `IMAGE_TAG` 与 `TUNNEL_TOKEN`。

后台上线后新增 `api`、`mysql` 与一次性的 `migrate` 服务，见 SPEC-0003 §11。

## 6. 主机初始化（`deploy/ec2/user-data.sh`）

在启动实例时作为 User data 执行：
- 切换到 Amazon Linux 最新版本源并升级；安装 Docker 与 Docker Compose 插件（校验 SHA-256）。
- 容器日志轮转（单文件 10 MB × 3）。
- `dnf-automatic` 自动安装安全更新。内核更新需要重启才生效，由维护者定期在维护窗口内重启。
- 2 GB 交换文件。
- 创建 `/opt/scci`。

## 7. 部署流水线（`.github/workflows/deploy.yml`）

1. **触发**：`CI` 工作流在 `main` 上的 push 运行成功后；也可在 `main` 上手动触发。只改动文档（`docs/` 下的文件或 `.md` 文件）的提交在 `main` 上不运行 CI，因此也不触发部署；PR 上的 CI 不受影响，照常运行。
2. **构建**（`ubuntu-24.04-arm` 运行器，原生 arm64）：用 Docker CLI 构建两个镜像并推送到 GHCR，标签为 commit SHA。
3. **部署**（GitHub 环境 `staging`）：
   - 向 GitHub 申请 OIDC 令牌，由 AWS CLI 内置的 web identity 机制换取临时凭证，GitHub 中不保存任何 AWS 密钥。
   - 通过 SSM Run Command 在实例上下载该 SHA 对应的 `deploy/ec2/deploy.sh` 并执行。
   - 脚本下载同一 SHA 的 `docker-compose.yml`，从 Parameter Store 读取 Tunnel 令牌，拉取镜像，`docker compose up --wait` 等待全部健康，再清理旧镜像。
   - 命令失败或超时，工作流即失败，并输出主机上的日志。
4. 不使用任何第三方 Action，无需调整仓库的 Action 允许名单。

**回滚**：在 GitHub 上 revert 有问题的提交，或在实例上把 `.env` 中的 `IMAGE_TAG` 改为上一个 SHA 后执行 `docker compose up -d`。

## 8. 人工配置清单

以下由维护者在各平台后台完成，`<ACCOUNT_ID>`、`<INSTANCE_ID>` 替换为实际值。

### 8.1 Cloudflare

1. **SSL/TLS**：模式设为 Full (strict)；开启 Always Use HTTPS；最低 TLS 版本 1.2；开启 TLS 1.3（ADR-0005 §9）。
2. **Tunnel**：Zero Trust → Networks → Tunnels → 创建 Tunnel（类型 Cloudflared，命名 `scci`），复制安装命令中的令牌（`eyJ` 开头的长字符串），**不要**在服务器上执行安装命令。
3. **Public hostname**：在该 Tunnel 中添加 `staging.scci.ie` → Service 类型 HTTP，URL `nginx:8080`。DNS 记录会自动创建。
4. **Access**：
   - Zero Trust → Settings → Authentication：确认已启用 One-time PIN。
   - Access → Applications → 添加 Self-hosted 应用，域名 `staging.scci.ie`，会话时长 1 个月。
   - 策略：Action 为 Allow，Include → Emails，填入受邀志愿者的邮箱（免费版上限 50 人）。邮箱只填在 Cloudflare 后台，不写入仓库。

### 8.2 AWS（eu-west-1）

1. **Parameter Store**：Systems Manager → Parameter Store → 创建 `/scci/tunnel-token`，类型 SecureString（默认 KMS 密钥），值为 8.1 第 2 步的令牌。
2. **实例角色**：IAM → 角色 → 创建，可信实体 EC2，命名 `scci-ec2`：
   - 附加托管策略 `AmazonSSMManagedInstanceCore`；
   - 添加内联策略 `deploy/aws/ec2-instance-policy.json`。
3. **安全组**：创建 `scci-host`，**入站规则为空**，出站保留默认（全部允许）。
4. **启动实例**：
   - AMI：Amazon Linux 2023（arm64）；类型 t4g.small；
   - 密钥对：不使用（管理通过 Session Manager）；
   - 网络：默认 VPC 的公有子网，自动分配公网 IPv4，安全组 `scci-host`；
   - 存储：gp3 30 GB，启用加密；
   - 高级详情：IAM 实例配置文件 `scci-ec2`；元数据版本「仅 V2」；User data 粘贴 `deploy/ec2/user-data.sh` 全文。
5. **验证初始化**：实例运行几分钟后，在 Systems Manager → Session Manager 中连接实例，执行 `docker compose version` 与 `swapon --show`。
6. **GitHub OIDC 身份提供商**：IAM → 身份提供商 → 添加 OpenID Connect，URL `https://token.actions.githubusercontent.com`，受众 `sts.amazonaws.com`。
7. **部署角色**：IAM → 角色 → 创建 `scci-github-deploy`：
   - 信任策略：`deploy/aws/github-oidc-trust.json`。仓库启用了 GitHub 的不可变 OIDC 主体（`use_immutable_subject`），`sub` 形如 `repo:SCoCiI@<组织 ID>/scci-web@<仓库 ID>:environment:staging`，可用 `gh api repos/SCoCiI/scci-web/actions/oidc/customization/sub` 查看前缀；
   - 内联策略：`deploy/aws/github-deploy-policy.json`（只允许对这台实例执行 `AWS-RunShellScript`）。

### 8.3 GitHub

1. Settings → Environments → 新建 `staging`：
   - Deployment branches 限定为 `main`；
   - Environment secrets：`AWS_ROLE_ARN`（`scci-github-deploy` 的 ARN）、`EC2_INSTANCE_ID`。二者不是密钥，但仓库公开、工作流日志任何人可见，存为 secret 可在日志中自动遮蔽。
2. 第一次部署后，在组织的 Packages 中把 `scci-web`、`scci-nginx` 的可见性设为 Public，实例才能免登录拉取镜像；之后重新运行一次 Deploy 工作流。

### 8.4 验证

1. 浏览器打开 `https://staging.scci.ie`：应先看到 Cloudflare Access 的邮箱验证页，验证后看到网站。
2. 未受邀的邮箱收不到验证码。
3. 响应头含 `X-Robots-Tag: noindex, nofollow`。

## 9. 正式公开时（CLG 注册后）

1. Tunnel 的 Public hostname 改为 `scci.ie`（保留 `staging.scci.ie` 跳转到正式域名），删除 Access 应用。
2. 删除 Nginx 中的 `X-Robots-Tag`，部署工作流去掉 `SCCI_SITE_ENV=staging` 构建参数（移除测试网站横幅）。
3. 清空测试数据。
