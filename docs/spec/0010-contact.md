# SPEC-0010 联系我们

- 状态：草稿
- 日期：2026-12-30
- 相关 PRD：0008（联系我们）、0001 §4（页脚）
- 相关 ADR：0002 §5（不嵌入社交媒体内容）、0008 §1（无 cookie 横幅）

## 1. 范围

实现 PRD-0008：联系我们页（P3，`/contact`）与页脚调整。只用一个 PR。

## 2. 联系方式

写在站点配置 `apps/web/src/lib/site.ts` 的 `ORG` 中（PRD-0008 §4），修改需要提交代码：

| 渠道 | 配置 | 值 |
|---|---|---|
| 邮箱 | `ORG.email` | 已有，与《共同宣言》一致 |
| Instagram | `ORG.instagram` | 已有：`@safetycommitteeofchineseie` |
| WhatsApp 社区 | `ORG.whatsapp.url` | 新增：社区邀请链接（`https://chat.whatsapp.com/…`） |

- WhatsApp 邀请链接取自社区管理员提供的二维码（2026-12-30，社区名称「爱尔兰亚裔华文互助社群」）。仓库公开，链接随之公开；社区已开启「批准新成员」，链接被转发也无妨（PRD-0008 §4）。
- 管理员在 WhatsApp 中重置链接后，只需修改这一处并部署，二维码随之更新。
- 链接一律不带分享或追踪参数。例如从 Instagram 手机应用复制的分享链接会带上 `?jplx=…`、`?igsh=…` 等参数，这些参数与分享者的账号关联；写入配置时去掉参数，只保留 `https://www.instagram.com/<账号>`。

## 3. 页面

### 3.1 路由与渲染

- `app/[locale]/contact/page.tsx`：服务器组件，20 种语言静态生成（`generateStaticParams` 沿用布局的语言列表），不读取任何请求数据。
- 页面不写入 cookie 或浏览器存储，不加载任何第三方资源。

### 3.2 结构

按 PRD-0008 §3：

1. 标题「联系我们」与一句说明（`contact.intro`）。
2. 三张卡片，手机上上下排列，宽屏上三列并排：

| 卡片 | 链接 | 操作按钮 |
|---|---|---|
| 邮箱 | 邮箱地址，`mailto:` | 「复制」 |
| Instagram | 账号名，新标签页打开（`rel="noopener"`） | 「二维码」 |
| WhatsApp 社区 | 「加入 WhatsApp 社区」，新标签页打开 | 「二维码」 |


- 邮箱地址、Instagram 账号与弹窗中的链接标为从左往右（`dir="ltr"`），否则在乌尔都语页面上「@」会跑到末尾；链接本身仍靠卡片的起始边（`self-start`）。
- 简体、繁体中文写作「WhatsApp 社群」，与 WhatsApp 中文界面的用词一致（PRD 中的「社区」指同一事物）。

图标：邮箱用 lucide 的 `Mail`；Instagram 沿用 `components/icons/instagram-icon.tsx`；WhatsApp 新增同样写法的 `whatsapp-icon.tsx`（单色内联 SVG，`aria-hidden`）。

### 3.3 复制邮箱（`components/contact/copy-button.tsx`，客户端组件）

- `navigator.clipboard.writeText(ORG.email)`；成功后按钮旁显示「复制成功」（`aria-live="polite"`），2 秒后消失。
- 失败（浏览器不支持或拒绝）时显示「复制失败，请手动复制」，并用 `Selection` 选中页面上的邮箱文字，方便手动复制。

### 3.4 二维码

- **生成**：依赖 `qrcode`（node-qrcode，MIT），在服务器组件中用 `QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 2 })` 生成 SVG 字符串，构建时完成；浏览器不加载二维码库。
- 黑色模块、白色底，不加品牌色或中心图标，保证各种相机都能识别。
- 单元测试（`lib/qr.test.ts`）：生成的 SVG 包含 `<svg` 与 `viewBox`，同一链接结果稳定；链接为空时报错。
- **弹窗**（`components/contact/qr-dialog.tsx`，客户端组件，`@radix-ui/react-dialog`）：
  - 内容：渠道名称（标题）、二维码（约 240 px，`role="img"`，`aria-label` 为「{渠道} 的二维码」）、链接文字、提示「用手机相机扫描二维码」。
  - 关闭按钮、Esc、点击弹窗外部都可以关闭；打开时焦点移到弹窗，关闭后回到「二维码」按钮（Radix 默认行为）。
  - 生成的 `<svg>` 带 `aria-hidden`，读屏软件只读外层的「{渠道} 的二维码」，不会把同一个二维码读成两张图片。
  - SVG 字符串由服务器组件作为属性传入，用 `dangerouslySetInnerHTML` 插入：内容只来自站点配置中的链接，经 `qrcode` 生成，不含用户输入。

### 3.5 分享与搜索

- `generateMetadata`：标题「联系我们」，描述用 `contact.intro`，`canonical` 与各语言 `alternates` 与其他页面相同。
- 正式公开前整站 `noindex`（ADR-0005 §11），不需另外处理。

## 4. 页脚（PRD-0008 §5、PRD-0001 §4）

- `components/site-footer.tsx` 去掉「联系」一栏（组织邮箱、Instagram）及其消息键 `footer.contactHeading`。
- 「链接」一栏已有「联系我们」，保留。
- 页脚列数随之减少，宽屏上的栅格相应调整。

## 5. 多语言

- 新增 `contact.*`：`title`、`intro`、`email`、`copy`、`copied`、`copyFailed`、`instagram`、`whatsapp`、`joinWhatsapp`、`qr`、`qrTitle`、`qrHint`、`close`，20 种语言。
- 「我们可以用中文或英文回复」在所有语言中保留（PRD-0008 §6）。
- 邮箱地址、Instagram 账号名不翻译。

## 6. 测试

- **单元测试**：二维码生成（§3.4）。
- **端到端测试**（公开站点，`e2e/contact.spec.ts`，在 CI 上运行）：
  - 页面显示三种联系方式，邮箱链接为 `mailto:`，Instagram 与 WhatsApp 链接在新标签页打开。
  - 点「复制」后剪贴板内容等于邮箱（授予 `clipboard-read`/`clipboard-write` 权限），并出现「复制成功」。
  - 点 WhatsApp 的「二维码」打开弹窗，其中有二维码 SVG 与链接文字；按 Esc 关闭，焦点回到按钮。
  - 页脚不再有「联系」一栏，「链接」栏有「联系我们」。
- `e2e/site-shell.spec.ts` 中涉及页脚联系栏的断言相应修改。

## 7. 部署

无新增配置或密钥。`qrcode` 只在构建时运行。
