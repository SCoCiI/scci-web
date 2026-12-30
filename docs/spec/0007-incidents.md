# SPEC-0007 袭击事件记录

- 状态：草稿
- 日期：2026-12-30
- 相关 PRD：0009、总览 §2、§4
- 相关 ADR：0004 §5（字段级加密）、§6（操作日志）、§9（UUID v7）；0007 §5（权限点）

## 1. 范围

实现 PRD-0009：袭击事件的数据模型、加密、后台接口、后台页面（列表、录入、详情、删除、导出）、事件分类管理、操作日志。公开「数据」页（P14）不在本 SPEC 中，但本 SPEC 的郡、选区数据为它准备。

## 2. 权限

`packages/shared/src/permissions.ts` 新增两个权限点，加入 `ADMIN`（Super Admin 随之拥有）：

| 权限点 | 用途 |
|---|---|
| `incident:export` | 导出 CSV |
| `incident:categories` | 维护事件类型、场所类型、信息来源 |

已有：`incident:read`、`incident:write`（Volunteer 及以上）、`incident:delete`（Admin 及以上）。

## 3. 加密（ADR-0004 §5）

- 新环境变量 `INCIDENT_SECRET`：64 位十六进制（32 字节），SSM `/scci/incident-secret`。与 `SUBSCRIBER_SECRET` 分开，任一泄露不影响另一方。生产环境必填。
- 用 HKDF-SHA256 派生「事件经过」加密密钥（`info = scci/incident-narrative`）。
- AES-256-GCM，每条随机 12 字节 IV，存储格式 `v1:` + base64(IV ‖ 密文 ‖ 认证标签)，与订阅者邮箱相同。
- 把 `subscribers/crypto.ts` 中的 AES-GCM 加解密提取到 `apps/api/src/lib/aes-gcm.ts`，两处共用；订阅者的密钥派生与盲索引不变。
- 只加密「事件经过」。城镇/区域需要筛选与输入提示，来源链接只填公开网址，均不加密（PRD-0009 §4.1、§4.4 已禁止在其中填个人信息）。
- 与订阅密钥一样，**`INCIDENT_SECRET` 必须永久保存**：丢失后已有记录的「事件经过」无法解密。

## 4. 地理数据：郡与国会选区

`packages/shared/src/geo.ts`：

- `COUNTIES`：爱尔兰共和国 26 个郡的键（`carlow`、`cavan`、`clare`、`cork`、`donegal`、`dublin`、`galway`、`kerry`、`kildare`、`kilkenny`、`laois`、`leitrim`、`limerick`、`longford`、`louth`、`mayo`、`meath`、`monaghan`、`offaly`、`roscommon`、`sligo`、`tipperary`、`waterford`、`westmeath`、`wexford`、`wicklow`）。显示名称在后台语言文件 `counties.<键>` 中（三种语言）。
- `CONSTITUENCY_VERSION = "2023"`。
- `CONSTITUENCIES_2023`：43 个 Dáil 选区，每项 `{ key, name, counties }`。`key` 为小写连字符（如 `dublin-bay-north`），`name` 为官方英文名（如 `Dublin Bay North`），所有语言都显示英文名（专有名称，与议员使用的一致）；`counties` 为与该选区有重叠的郡键。
- `constituenciesOf(county)`：返回与该郡有重叠的选区，按名称排序。

**郡与选区的重叠关系由脚本生成，不手工填写**：

- `scripts/gen-constituency-counties.mjs`（开发时手动运行，不进入运行时）从 Tailte Éireann 的公开地图服务读取两份边界数据（均为 CC BY 4.0）：
  - 「Constituency Boundaries Ungeneralised – National Electoral Boundaries – 2023」：43 个选区。（同一机构 2026 年重新发布的版本缺少 6 个选区，不采用。）
  - 「Counties – National Statutory Boundaries – 2019 – Generalised 20m」：26 个郡。
- 在每个选区内均匀取约 6000 个点，统计各点落在哪个郡；占选区不到 1% 的郡视为两份边界精度不同造成的误差，忽略。（实测真实的跨郡重叠最小为 4.1%，误差最大为 0.02%。）
- 输出写入 `packages/shared/src/geo-constituencies-2023.ts`（含选区名、议席数、重叠的郡），随代码提交；脚本注释中记下数据来源。
- 边界文件本身不提交（「数据」页的地图在 P14 的 SPEC 中另行处理）。
- 单元测试校验：43 个选区、议席合计 174，每个选区至少属于一个郡，每个郡至少有一个选区。

## 5. 数据模型

### 5.1 `incident_category`

三种分类共用一张表。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | UUID v7 |
| `kind` | 枚举 `incident_type` / `place_type` / `source` | |
| `nameZhHans`、`nameZhHant`、`nameEn` | `VARCHAR(60)` | 三种语言的名称，均必填 |
| `sortOrder` | `INT` | 排列顺序 |
| `active` | `BOOLEAN`，默认 true | 停用后录入表单中不出现 |
| `systemKey` | `VARCHAR(20)`，可空 | 「其他」为 `other`，不能删除、停用、合并；唯一 `(kind, systemKey)` |
| `createdAt`、`updatedAt` | `DATETIME(3)` | |

- 唯一 `(kind, nameZhHans)`、`(kind, nameZhHant)`、`(kind, nameEn)`：同一种分类中不能重名。
- 初始数据由迁移写入（§5.5）。

### 5.2 `incident`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | UUID v7 |
| `occurredOn` | `DATE` | 发生日期；不晚于爱尔兰时间的今天 |
| `timeOfDay` | 枚举 `morning` / `afternoon` / `evening` / `night` / `unknown`，默认 `unknown` | 时段 |
| `county` | `VARCHAR(20)` | §4 的郡键 |
| `constituency` | `VARCHAR(40)` | §4 的选区键，必须与 `county` 有重叠 |
| `constituencyVersion` | `VARCHAR(8)` | 目前固定为 `2023` |
| `area` | `VARCHAR(60)`，可空 | 城镇 / 区域，去除首尾空格，空字符串存为 NULL |
| `placeTypeId` | `CHAR(36)` | → `incident_category`（`place_type`），`ON DELETE RESTRICT` |
| `sourceId` | `CHAR(36)` | → `incident_category`（`source`），`ON DELETE RESTRICT` |
| `racistConduct` | 枚举 `yes` / `no` / `unknown` | 种族歧视言行 |
| `injury` | 枚举 `none` / `minor` / `medical` / `unknown` | 受伤情况 |
| `reportedToGarda` | 枚举 `yes` / `no` / `unknown` | 是否报警 |
| `perpetratorCount` | 枚举 `one` / `two_three` / `four_plus` / `unknown` | |
| `perpetratorAge` | 枚举 `adult` / `minor` / `both` / `unknown` | |
| `sourceLinks` | `JSON` | 网址数组，最多 5 个，每个最多 500 字符，只允许 `http`、`https` |
| `narrativeEncrypted` | `TEXT` | 「事件经过」密文（§3） |
| `version` | `INT`，默认 1 | 乐观锁 |
| `createdById`、`updatedById` | `CHAR(36)` | → `user` |
| `createdAt`、`updatedAt` | `DATETIME(3)` | |

索引：`(occurredOn)`、`(county, occurredOn)`、`(constituency, occurredOn)`。

### 5.3 `incident_type_link`

事件与事件类型的多对多关系：`incidentId`（→ `incident`，`ON DELETE CASCADE`）、`categoryId`（→ `incident_category`，`ON DELETE RESTRICT`），主键为两者组合，另建 `(categoryId)` 索引。

### 5.4 `incident_victim`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `CHAR(36)` | |
| `incidentId` | `CHAR(36)` | → `incident`，`ON DELETE CASCADE` |
| `position` | `INT` | 录入顺序 |
| `ageBand` | 枚举 `0_12` / `13_17` / `18_25` / `26_35` / `36_50` / `51_67` / `68_plus` / `unknown` | Prisma 中用 `a0_12` 等合法标识符，`@map` 为左列的值 |
| `gender` | 枚举 `female` / `male` / `other` / `unknown` | |

每条事件 1–20 行。

### 5.5 初始分类

迁移按下列顺序写入（`sortOrder` 依次为 10、20、30……，留出插入空间），「其他」带 `systemKey = other`：

**事件类型（`incident_type`）**

| 简体中文 | 繁体中文 | English |
|---|---|---|
| 身体攻击 | 身體攻擊 | Physical assault |
| 言语辱骂或骚扰 | 言語辱罵或騷擾 | Verbal abuse or harassment |
| 威胁或恐吓 | 威脅或恐嚇 | Threats or intimidation |
| 抢劫或盗窃 | 搶劫或竊盜 | Robbery or theft |
| 财物损坏 | 財物損壞 | Damage to property |
| 涂鸦或张贴仇恨材料 | 塗鴉或張貼仇恨材料 | Graffiti or hate material |
| 网络骚扰 | 網路騷擾 | Online harassment |
| 歧视（就业、住房、服务等） | 歧視（就業、住房、服務等） | Discrimination (employment, housing, services, etc.) |
| 其他 | 其他 | Other |

**场所类型（`place_type`）**

| 简体中文 | 繁体中文 | English |
|---|---|---|
| 街道 | 街道 | Street |
| 公共交通（车上或车站） | 大眾運輸（車上或車站） | Public transport (on board or at a stop) |
| 商店或餐馆 | 商店或餐廳 | Shop or restaurant |
| 工作场所 | 工作場所 | Workplace |
| 住所及周边 | 住所及周邊 | Home or nearby |
| 学校或校园 | 學校或校園 | School or campus |
| 网络 | 網路 | Online |
| 其他 | 其他 | Other |

**信息来源（`source`）**

| 简体中文 | 繁体中文 | English |
|---|---|---|
| 当事人直接告知 | 當事人直接告知 | Directly from the person affected |
| 亲友告知 | 親友告知 | From family or friends |
| 目击者 | 目擊者 | Witness |
| 社区群聊（WhatsApp、微信群等） | 社群群聊（WhatsApp、微信群等） | Community group chat (WhatsApp, WeChat, etc.) |
| 社交媒体（公开内容） | 社群媒體（公開內容） | Social media (public posts) |
| 新闻报道 | 新聞報導 | News report |
| 合作机构转介 | 合作機構轉介 | Referral from a partner organisation |
| 警方或官方通报 | 警方或官方通報 | Garda or official statement |
| 其他 | 其他 | Other |

## 6. 校验（`packages/shared/src/incidents.ts`）

前后端共用 zod：

- `incidentInputSchema`：§5.2 的全部字段（不含审计字段），另加 `typeIds`（1–20 个，不重复）与 `victims`（1–20 个 `{ ageBand, gender }`）、`narrative`（去除首尾空格后 1–2000 字符）。
- 跨字段规则：`constituency` 必须属于 `constituenciesOf(county)`；`occurredOn` 不晚于爱尔兰时间的今天（`Europe/Dublin`）。
- 后端另查：`typeIds`、`placeTypeId`、`sourceId` 存在且属于对应的 `kind`；**新建**时必须是启用中的分类，**编辑**时允许保留该记录原本已选的停用分类（不强迫改掉旧值）。
- `saveIncidentSchema` = 输入 + `version`。
- `listIncidentsQuery`：`from`、`to`（日期）、`county`、`constituency`、`typeId`、`placeTypeId`、`reportedToGarda`、`injury`、`racistConduct`，加上分页字段（`page`、`pageSize`，与其他后台列表相同）。

## 7. 接口

### 7.1 事件（`/api/admin/incidents`，需登录）

| 方法与路径 | 权限 | 说明 |
|---|---|---|
| `GET /` | `incident:read` | 列表：按 `occurredOn` 倒序、`id` 倒序；返回 `{ items, total, page, pageSize }`。列表项不含「事件经过」 |
| `POST /` | `incident:write` | 新建，返回 201 与详情 |
| `GET /:id` | `incident:read` | 详情，含解密后的「事件经过」、录入人与最后修改人 |
| `PUT /:id` | `incident:write` | 保存；`version` 不一致返回 409 `INCIDENT_CONFLICT` |
| `DELETE /:id` | `incident:delete` | 彻底删除（关联行级联删除） |
| `GET /areas?county=` | `incident:write` | 该郡以前填过的城镇/区域，按使用次数排序，最多 50 个，用于输入提示 |
| `GET /export?<筛选条件>` | `incident:export` | 导出 CSV（§7.3） |

### 7.2 分类（`/api/admin/incident-categories`）

| 方法与路径 | 权限 | 说明 |
|---|---|---|
| `GET /` | `incident:read` | 三种分类的全部选项（含停用的，带 `active`），按 `kind`、`sortOrder`；有 `incident:categories` 时每项另带使用次数 |
| `POST /` | `incident:categories` | 新增 `{ kind, nameZhHans, nameZhHant, nameEn }`，排在该分类最后（「其他」之前） |
| `PUT /:id` | `incident:categories` | 改名 |
| `PUT /order` | `incident:categories` | `{ kind, ids }`：按给定顺序重写 `sortOrder`；`ids` 须恰好是该分类的全部选项 |
| `POST /:id/deactivate`、`POST /:id/activate` | `incident:categories` | 停用、启用；「其他」不能停用 |
| `POST /:id/merge` | `incident:categories` | `{ intoId }`：同一 `kind`、目标不是自己；在一个事务中把引用改到目标（多对多关系中两者都选了的只保留一条），然后删除原分类；返回受影响的记录数。「其他」不能被合并 |
| `DELETE /:id` | `incident:categories` | 只能删除没有被引用的分类，否则 409 `CATEGORY_IN_USE`；「其他」不能删除 |

### 7.3 导出

- `Content-Type: text/csv; charset=utf-8`，文件开头写 UTF-8 BOM（Excel 打开中文不乱码），行尾 CRLF。
- 文件名 `scci-incidents-<YYYY-MM-DD>.csv`（`Content-Disposition: attachment`），`Cache-Control: no-store`。
- 每行一条事件，按列表的排序。表头与分类名称、枚举值都用导出者的后台界面语言。
- 列：编号、发生日期、时段、郡、国会选区、城镇/区域、场所类型、事件类型（多个用「; 」分隔）、种族歧视言行、受伤情况、是否报警、受害者（如「26–35 女; 不详 男」）、加害者人数、加害者年龄、信息来源、来源链接（「; 」分隔）、事件经过、录入人、录入时间、最后修改时间。
- **防公式注入**：以 `=`、`+`、`-`、`@`、制表符、回车开头的单元格前加单引号，避免 Excel 把「事件经过」等文字当作公式执行。
- 一次最多导出 10,000 条，超过时返回 400 `EXPORT_TOO_LARGE`，提示缩小筛选范围。

## 8. 操作日志

`audit.ts` 新增动作与对象类型（`targetType` 为 `incident` 或 `incident_category`）：

| 动作 | `changedFields` |
|---|---|
| `incident.created` | — |
| `incident.updated` | 被修改的字段名，如 `["county", "narrative", "victims"]`；只记字段名 |
| `incident.deleted` | — |
| `incident.exported` | 筛选条件与条数，如 `["county:dublin", "from:2026-01-01", "rows:12"]`（不含个人数据，作为例外记值，与功能开关相同） |
| `incident_category.created`、`.renamed`、`.reordered`、`.deactivated`、`.activated`、`.deleted` | — |
| `incident_category.merged` | `["into:<目标 ID>", "rows:<条数>"]` |

操作日志页增加这些动作的文案与「袭击事件」筛选项；`incident` 对象链接到事件详情（已删除的不链接）。

## 9. 后台页面

### 9.1 菜单

`ADMIN_NAV` 在「未来活动」之后新增「袭击事件」（`/incidents`，`ShieldAlert` 图标，`incident:read`）。

### 9.2 列表 `/incidents`

- 顶部按钮：「新建记录」（`incident:write`）、「导出」（`incident:export`）、「管理分类」（`incident:categories`）。
- 筛选：发生日期范围（`DateField`）、郡、国会选区（选了郡后只列该郡的选区）、事件类型、场所类型、是否报警、受伤情况、种族歧视言行。筛选条件写在网址中，从详情返回时保留；改变筛选回到第 1 页。
- 显示「共 N 条」；页码式分页，每页 20 条。
- 每行：发生日期、郡 · 城镇/区域、事件类型（标签）、受伤情况、是否报警、录入人、最后修改时间；手机上改为卡片。

### 9.3 录入与编辑 `/incidents/new`、`/incidents/[id]/edit`

- 分组卡片：时间与地点、事件、当事人、来源与经过；手机上单栏。
- 郡改变时清空选区；该郡只有一个选区时自动选中。选区旁链接「查询选区」（选举委员会地图，新标签页打开）。
- 城镇/区域：输入框下方列出 `GET /areas` 中与输入匹配的值，点击填入。
- 事件类型：可多选的标签按钮；旁边提示「没有合适的类型？请联系管理员添加。」
- 受害者：每行两个下拉框（年龄段、性别）与删除按钮，「添加受害者」按钮；至少保留一行。
- 「事件经过」：多行文本框，字数统计（/2000），上方常驻黄色提示（PRD-0009 §4.4）。
- 保存时前端先用 zod 校验，错误显示在字段旁并滚动到第一个错误；后端错误同样映射到字段。
- 409 时提示「这条记录已被其他人修改，请刷新后重新编辑」。
- 有未保存的修改时，离开页面（关闭标签页、点后台内的链接）弹出确认。
- 保存成功后进入详情页并显示提示（toast）。

### 9.4 详情 `/incidents/[id]`

- 按录入时的分组显示全部字段；停用的分类照常显示名称。
- 录入人、录入时间、最后修改人、最后修改时间。
- 「编辑」（`incident:write`）、「删除」（`incident:delete`，确认框：「删除后无法恢复」）。

### 9.5 导出

列表页「导出」→ 确认框（PRD-0009 §5.3 的提醒，显示当前筛选条件下的条数）→ 浏览器下载 CSV。

### 9.6 事件分类 `/incidents/categories`

- 顶部「← 返回袭击事件」；三个标签：事件类型、场所类型、信息来源。
- 每个选项一行：当前界面语言的名称、使用次数、状态（停用的显示「已停用」）、上移 / 下移按钮、操作菜单（改名、停用或启用、合并到…、删除）。「其他」固定在最后，只能改名。
- 新增、改名：模态框，三种语言的名称都必填；改名框显示 PRD-0009 §5.5 的提示。
- 合并：选择目标选项，确认框显示「将把 N 条记录改归到『B』，然后删除『A』」。
- 删除：只对使用次数为 0 的选项显示。

## 10. 部署

- SSM 新增 `/scci/incident-secret`（SecureString，64 位随机十六进制）。
- `deploy.sh` 读取后写入 `.env` 的 `INCIDENT_SECRET`；`docker-compose.yml` 传给 `api`。
- `.env.example` 增加 `INCIDENT_SECRET`（64 个 0，仅限本地）。

## 11. 测试

- **单元测试**：选区数据（43 个、郡与选区互相覆盖）、`constituenciesOf`；`incidentInputSchema`（必填项、选区与郡不符、未来日期、受害者人数上下限、链接协议）；CSV 转义与防公式注入；AES-GCM 加解密与篡改检测。
- **API 测试**：
  - 权限：Volunteer 可新建、编辑他人记录，不能删除、导出、管理分类。
  - 新建与详情往返；数据库中「事件经过」是密文。
  - 乐观锁 409；新建不能用停用的分类，编辑可以保留原有的停用分类。
  - 列表筛选与分页；城镇/区域提示。
  - 删除后关联行一并删除。
  - 分类：新增、重名 409、改名、排序、停用后录入表单不再出现、删除被引用的 409、合并后引用转移且不重复、「其他」受保护。
  - 导出：BOM、表头语言、公式注入防护、操作日志中的筛选条件与条数。
  - 操作日志只记字段名，不含「事件经过」的内容。
- **端到端测试**：志愿者用手机尺寸录入一条记录（选郡后选区自动筛选、添加两名受害者）→ 列表按郡筛选可见 → 编辑 → 管理员新增一个事件类型并停用另一个 → 录入表单中相应变化 → 管理员导出 CSV（检查下载）→ 删除记录。

## 12. 人工配置

- **第 1 步合并之前**：在 Parameter Store 创建 `/scci/incident-secret`（命令在 PR 中提供），并另行妥善备份。

## 13. 实施顺序

1. **后端**：权限点、地理数据与生成脚本、加密、数据表与初始分类迁移、事件接口、分类接口、导出、操作日志、部署配置。
2. **后台页面（事件）**：菜单、列表与筛选、录入与编辑、详情、删除、导出按钮、操作日志页文案。
3. **后台页面（分类）**：事件分类管理页、端到端测试。
