# SPEC-0009 数据页：官方统计（CSO）

- 状态：草稿
- 日期：2026-12-30
- 相关 PRD：0012、0010
- 相关 SPEC：0008（数据页、地图、着色、边界文件）
- 相关 ADR：0002 §5（不嵌入第三方内容）、0004 §7（后台任务）

## 1. 范围

实现 PRD-0012：后端定期从 CSO 获取数据并整理成页面所需的形式、公开接口、Garda 警区边界文件、「官方统计」标签页与其中的图表和地图。

## 2. 数据源

接口：`https://ws.cso.ie/public/api.restful/PxStat.Data.Cube_API.ReadDataset/<表号>/JSON-stat/2.0/en`，无需密钥，返回 JSON-stat 2.0。2026-12-30 实测：

| 用途（PRD-0012） | 表 | 维度 | 大小 |
|---|---|---|---|
| §3.3 各族裔的歧视比例 | EQA04 | 年份 × 是否遭受歧视 × 族裔（%） | 4 KB |
| §3.3 按场景（10 张） | EQA10、22、31、40、49、59、68、77、86、95 | 年份 × 该场景是否遭受歧视 × 族裔（%） | 各 4 KB |
| §3.3 遭受歧视后的行动 | EQA105 | 年份 × 行动类型 × 族裔（%） | 4 KB |
| §3.4 全国趋势 | CJQ01 | 季度 × 罪名 | 60 KB |
| §3.5 按警区 | CJQ10 | 季度 × 21 个警区（新警务模式）× 罪名 | 0.8 MB |
| §3.6 亚裔人口 | SAP2022T2T2CTY | 族裔 × 31 个地方政府 | 10 KB |
| §3.6 华裔总人数 | F5007 | 族裔（含「Asian or Asian Irish - Chinese」）× 国籍 | 10 KB |

要点：

- **按类别名称取值，不按位置。** 同一维度在不同表中的顺序不同（例如 EQA95 的族裔顺序与 EQA04 不同）。维度用标签（如 `Ethnicity`）找，类别用 CSO 的英文标签找。
- **全国数字与警区之和不同**：CJQ01 的全国数比 CJQ10 各警区之和多约 3.5%（2025 年 25,357 对 24,508），因为部分事件没有归入警区。趋势用 CJQ01，地图用 CJQ10，页面在地图下注明。
- **歧视比例的分母是全部受访者**（含「不适用」，例如没有工作的人不会在工作场所遭受歧视）；行动类型的分母是遭受过歧视的人。图表下方照此说明，用日常说法（「比例按所有受访者计算」「只在遭受过歧视的人当中计算」），不用「分母」等统计术语。
- CSO 的百分比为整数，直接显示。

罪名类别（ICCS 第 03 类，CJQ01 与 CJQ10 的罪名维度相同）：

| 键 | CSO 标签 |
|---|---|
| `all` | Attempts/threats to murder, assaults, harassments and related offences (03) |
| `assault-harm` | Assault causing harm, poisoning (034) |
| `assault-other` | Other assault (035) |
| `harassment` | Harassment and related offences (033) |
| `threats` | Threat to kill or cause serious harm (0313) |

谋杀未遂（0311）数量很少，只计入 `all`，不单列。

## 3. 共享定义（`packages/shared/src/cso.ts`）

- `CSO_VIEWS = ["discrimination", "crime-trend", "crime-divisions", "asian-population"]`：页面的四个部分，每部分一份整理好的数据。
- `ETHNICITIES`：键 → CSO 标签，键为 `all`、`white-irish`、`traveller-roma`、`other-white`、`asian`、`black`、`other`（不显示「未说明」）。
- `DISCRIMINATION_SETTINGS`：键 → 表号，键为 `workplace`、`job-seeking`、`social`、`financial`、`education`、`housing`、`health`、`transport`、`public-services`、`garda`。
- `DISCRIMINATION_ACTIONS`：`verbal`、`written`、`complaint`、`garda`、`legal`、`none`。
- `CRIME_CATEGORIES`：§2 的表。
- `GARDA_DIVISIONS`：21 个警区，`{ key, cso, counties }`；`key` 由 CSO 标签去掉「Garda Division」后转成小写连字符（如 `louth-cavan-monaghan`、`dmr-north-central`）；CJQ10 中写成「Laois Offaly」的一项也对应 `laois-offaly`。`counties` 用于显示名称（§8.4）。
- 各部分数据的类型（`CsoDiscrimination`、`CsoCrimeTrend`、`CsoCrimeDivisions`、`CsoAsianPopulation`）与公开接口的 zod schema。

## 4. 数据模型

```prisma
/// One section of the public data tab, built from CSO tables (SPEC-0009 §5).
model CsoView {
  /// One of CSO_VIEWS
  key           String    @id @db.VarChar(40)
  /// Section data in the shape of packages/shared/src/cso.ts
  data          Json
  /// Latest `updated` among the source tables, as CSO reports it
  sourceUpdated DateTime  @db.DateTime(3)
  /// Last successful refresh
  fetchedAt     DateTime  @db.DateTime(3)
  /// Last failed attempt and why (code only: "network", "http_5xx", "parse:<detail>")
  failedAt      DateTime? @db.DateTime(3)
  error         String?   @db.VarChar(200)
  /// Last alert e-mail about a parse failure (§5.3)
  alertedAt     DateTime? @db.DateTime(3)

  @@map("cso_view")
}
```

只保存整理后的数据（每部分几 KB 到几十 KB），不保存 CSO 的原始表。

## 5. 获取与整理（`apps/api/src/cso/`）

### 5.1 文件

| 文件 | 作用 |
|---|---|
| `client.ts` | 获取一张表：超时 60 秒，响应上限 10 MB，`User-Agent: scci-web (+https://scci.ie)`；非 2xx 或超时抛 `CsoFetchError` |
| `jsonstat.ts` | 解析 JSON-stat 2.0：按维度标签与类别标签取值；找不到维度或类别时抛 `CsoParseError`（带上找不到的名字） |
| `views.ts` | 四个部分各一个纯函数，输入若干张表，输出 §3 的类型；有单元测试 |
| `refresh.ts` | 定时刷新（§5.2） |

### 5.2 刷新

- **每月获取一次。** CSO 的更新很少：犯罪统计每季度发布一次，歧视调查目前只有 2024 年一期，人口普查每 5 年一次。每天获取没有必要。
- API 启动 1 分钟后检查一次，之后每天检查一次：`fetchedAt` 早于 30 天（或没有记录）的部分重新获取。因此 CSO 发布新的季度数据后，最晚约一个月出现在页面上。同一时间只刷新一个部分，各部分之间间隔几秒。
- **替换，不是增量。** 每次都获取完整的表，重新整理出整个部分，然后整体替换该部分原有的数据。CSO 会修订以前的数字（随警方调查进展），增量更新会漏掉这些修订；表也不大（最大的 CJQ10 约 0.8 MB），整体替换更简单可靠。
- 一个部分需要的表全部获取并整理成功后，才在一个事务中写入 `data`、`sourceUpdated`、`fetchedAt`，并清空 `failedAt`、`error`；任何一步失败都不改动已有的 `data`。
- 失败时写入 `failedAt` 与 `error`，第二天检查时再试。
- 只有一个 API 进程，不需要分布式锁；刷新期间进程退出也没关系，下次启动后会重试。
- 环境变量 `CSO_REFRESH=off` 关闭定时刷新（测试、端到端测试与本地开发默认关闭，本地需要时手动打开）。

### 5.3 解析失败的通知

网络错误、CSO 5xx 属于暂时故障，只记录日志（warn）。**解析失败**（CSO 改了表结构或类别名称）需要开发人员处理：

- 日志写 error，内容为部分、表号与找不到的名字。
- 给所有 Super Admin 发一封邮件「CSO 数据无法更新」，说明是哪一部分、哪张表、找不到什么；同一部分 7 天内只发一次（`alertedAt`）。
  - 收件人：查询 `user` 表中 `role = "super_admin"`、`status = active`、未停用（`banned = false`）、未匿名化的账号，取其邮箱与界面语言。不另设配置项，任命或撤销 Super Admin 后自动生效。
  - 发送：用现有的系统邮件发送器（与邀请、验证码邮件相同，经 SES），按收件人的界面语言（简体中文、繁体中文、英文）。邮件模板加在 `apps/api/src/mail/templates.ts`，与其他系统邮件一样。
  - 一个可用的 Super Admin 都没有时，只记录日志。
- 页面继续显示旧数据与其更新日期（PRD-0012 §4）。

### 5.4 各部分的整理

- **discrimination**：`latestYear`；`overall[ethnicity] = %`（EQA04，「Yes」）；`settings[setting] = { asian, all }`（10 张表，「Yes」）；`actions[action] = { asian, all }`（EQA105）。年份取各表共同的最新一年；CSO 以后发布新一期时，各表保留每年的数据，页面按 PRD 切换年份（结构为 `years: { [year]: … }`）。
- **crime-trend**：`series[category] = [{ year, value, quarters }]`，按年汇总 CJQ01 的季度数；`quarters` 小于 4 表示该年不完整。
- **crime-divisions**：`years[year][category][division] = value`，按年汇总 CJQ10；只保留四个季度都有的年份，以及最新的不完整年份（标记 `partial: true`）。
- **asian-population**：`counties[county] = { asian, total }`（SAP2022T2T2CTY，都柏林 4 个、科克 2 个、戈尔韦 2 个地方政府合并为一个郡；Limerick、Waterford 本来就是「City & County」；CSO 标签中的多余空格（如「Mayo  County Council」）在比较前合并），`chinese`（F5007，「Asian or Asian Irish - Chinese」×「All citizenships」），`asianTotal`（「Ireland」行），`year`（2022）。

## 6. 公开接口

`GET /api/public/cso/:view`

- `view` 不在 `CSO_VIEWS` 中返回 404；还没有成功获取过的返回 404 `{ code: "NOT_READY" }`。
- 返回 `{ view, data, sourceUpdated, fetchedAt, tables: string[] }`，`tables` 为来源表号（页面据此生成 data.cso.ie 的链接 `https://data.cso.ie/table/<表号>`）。
- `Cache-Control: public, max-age=3600`；不受功能开关控制；与其他公开接口共用限流。

## 7. Garda 警区边界

### 7.1 生成（`scripts/gen-garda-divisions.sh`）

需要本机安装 GDAL（`ogr2ogr`，带 SpatiaLite），手动运行，输出提交到仓库：

1. 下载 CSO 2011 年人口普查边界文件 `Garda_Divisions.zip`（28 个旧警区，Irish Grid，CC BY 4.0）。
2. 用 `ogr2ogr -dialect sqlite` 的 `ST_Union` 按下表把旧警区合并为 21 个新警区，并转换为 WGS 84：

| 新警区 | 旧警区 |
|---|---|
| Louth/Cavan/Monaghan | Louth、Cavan/Monaghan |
| Mayo/Roscommon/Longford | Mayo、Roscommon/Longford |
| Cork County | Cork North、Cork West |
| Clare/Tipperary | Clare、Tipperary |
| Meath/Westmeath | Meath、Westmeath |
| Wexford/Wicklow | Wexford、Wicklow |
| Kildare/Carlow | Kildare、Kilkenny/Carlow 中属于 Carlow 郡的部分 |
| Waterford/Kilkenny | Waterford、Kilkenny/Carlow 中属于 Kilkenny 郡的部分 |
| 其余 13 个 | 名称不变（都柏林 6 个警区：Northern → North、Southern → South，其余同名） |

3. Kilkenny/Carlow 按郡界拆分：与 `counties-2019.json` 中 Carlow、Kilkenny 两郡的边界分别求交集（`ST_Intersection`）。
4. 简化（`-simplify 50`，米）、坐标保留 4 位小数，只保留 `key` 属性，输出 `apps/web/public/geo/garda-divisions.json`（约 0.7 MB）。

对应关系依据 CSO 表 CJA07（旧）与 CJA11（新）中 560 个警局的归属（PRD-0012 §8）；个别警局的调整不反映在边界上，因此页面注明「近似边界」。

### 7.2 测试

`boundaries.test.ts` 增加：文件中的 `key` 与 `GARDA_DIVISIONS` 完全一致（21 个）。

## 8. 页面

### 8.1 页面与路由

| 路由 | 说明 |
|---|---|
| `/[locale]/data` | 跳转：「社区报告」可见时到 `/data/reports`，否则到 `/data/statistics` |
| `/[locale]/data/reports` | 社区报告（SPEC-0008 §8），开关关闭时 404 |
| `/[locale]/data/statistics` | 跳转到 `/data/statistics/discrimination` |
| `/[locale]/data/statistics/[tab]` | `discrimination`、`crime`、`population`，其他值 404；每个标签页有自己的标题与分享描述 |

- 标签栏 `components/data/data-tabs.tsx`：每个标签是链接（当前标签 `aria-current="page"`），`flex-wrap` 换行。
- 统计页在请求时渲染（`connection()`），只读取该标签页需要的部分：歧视 1 个、犯罪 2 个、人口 1 个。
- 导航：`MAIN_NAV` 中「数据」为分组（社区报告、官方统计）；`lib/nav-visibility.ts` 在开关关闭时隐藏 `/data/reports`，`visibleNav` 把只剩一项的分组变成直接链接。
- 网址参数（PRD-0012 §6）：`crime`（罪名类别，犯罪标签页的两部分共用）、`year`（警区地图的年份）。无效值回到默认值。

### 8.2 数据获取

- 「官方统计」是服务器组件：`lib/data/cso.ts` 从 API 读取四个部分（`fetch`，`next: { revalidate: 3600 }`），然后把数据作为属性交给客户端图表组件。访客的浏览器只连接本站。
- 某一部分读取失败或返回 `NOT_READY` 时，该部分显示「暂时无法获取数据」，其他部分照常显示。

### 8.3 图表

不引入图表库，用 React + SVG 手写三种图表（`components/data/charts/`），遵循以下规格：

| 部分 | 形式 | 颜色 |
|---|---|---|
| 各族裔的歧视比例 | 横向柱状图：「所有人」作为参照放在最上方，其余族裔按比例从高到低 | 亚裔 `brand-500`（#249087），其他族裔与「所有人」`neutral-400`（#a3a3a3）：突出一项、其余为灰（emphasis） |
| 按场景、行动类型 | 每个场景两根横向柱：亚裔与所有人；按亚裔比例从高到低 | 同上；有图例（两项） |
| 全国趋势 | 折线图（单条），x 轴为年份，y 轴从 0 开始；不完整的最近一年用空心点、以虚线与前一年相连，提示与图下说明中注明「截至第 N 季度」 | `brand-500` |
| 警区、亚裔人口 | 地图（§8.4） | SPEC-0008 §8.7 的五种颜色，按分位数分级（§8.4） |

共同规格：

- 柱宽不超过 24 px，数据端 4 px 圆角，从同一基线开始；折线 2 px，数据点直径 8 px 以上并带 2 px 白色描边；网格线 1 px 实线、浅灰。
- 每根柱子末端标出数值（灰色柱对比度不足 3:1，必须有可见标签）；折线只标出最新一年的数值。
- 文字一律用文本颜色，不用数据颜色。
- **悬停与焦点**：柱子本身是热区（高度不小于 24 px），显示类别与数值；折线图用竖线跟随指针，吸附到最近的年份。键盘可以逐项聚焦，显示同样的内容。
- **表格视图**：每个图表下方有「查看数据表」按钮，展开显示同样的数值；同时作为读屏软件的替代内容。
- 配色已用数据可视化指南的配色检查脚本验证：两色在正常视觉与色觉障碍下都能区分；灰色对比度低于 3:1，由数值标签与表格弥补。

### 8.4 地图

- 把 `records-map.tsx` 中与数据无关的部分提取为 `area-map.tsx`：边界文件地址、地区行、着色、标签由调用方传入；「社区报告」改用它，行为不变。
- 警区地图：`/geo/garda-divisions.json`，地图下方注明「警区边界为近似」与「全国总数比各警区之和略多，因为部分事件没有归入警区」。
- 亚裔人口地图：`/geo/counties-2019.json`，表格加一列「占当地人口」。
- 警区名称：由 `counties` 的郡名译名组合（如「劳斯 / 卡文 / 莫纳亨」）；Cork City、Cork County 与都柏林的 6 个警区另有译名（`garda.*`）。
- 都柏林、爱尔兰按钮、缩放方式与「社区报告」相同；底图同样用自托管的 PMTiles。
- **分级**：SPEC-0008 §8.7 的分级是为几起到几十起的小数字设计的；警区的数量在几百到两千之间，按那种分级几乎全部落在最高一级。CSO 的两张地图改用 `quantileClasses`：按分位数把地区分成数量大致相等的五组，分界取两位有效数字（2025 年警区为 890、970、1,100、1,500）。图例只在确有数量为 0 的地区时才显示「暂无数据」。
- **底图配色**：爱尔兰共和国以外的陆地（北爱尔兰、苏格兰等）原来是底图的草地、农田、森林等绿色，容易与品牌绿色的分级混淆；所有地图的陆地、植被与土地覆盖颜色统一改为浅灰 `#ececec`（`basemap.ts` 的 `LAND`），比「暂无数据」的 `#d4d4d4` 更淡。
- **底图共用**：一页上有两张地图时，各自读取 PMTiles 文件会相互干扰，部分瓦片请求失败；改为整页共用一个底图来源（`basemap.ts` 的 `sharedArchive`），同一段字节也只下载一次。

### 8.5 来源说明

每个部分下方：「来源：CSO 表 EQA04（2025-06-16 更新）」，表号链接到 data.cso.ie；标签页底部：「数据来自爱尔兰中央统计局（CSO），以 CC BY 4.0 许可发布。」不显示本网站获取数据的频率与时间，也不使用 CSO 标志。

## 9. 多语言

- 页面文字、族裔、场景、行动类型、罪名类别、警区专名翻译为 20 种语言（`data.public.*`、`garda.*`）。
- CSO 表号、日期按页面语言格式化，不翻译。
- Super Admin 的通知邮件按收件人的界面语言（简体中文、繁体中文、英文）。

## 10. 测试

- **单元测试**：
  - `jsonstat.ts`：按标签取值、维度顺序不同的表、找不到类别时的错误。
  - `views.ts`：用 `apps/api/test/fixtures/cso/` 中裁剪过的样本表（每张几 KB，由 `scripts/trim-cso-fixture.mjs` 从真实表裁剪生成）验证四个部分的结果，包括不完整年份、地方政府合并为郡、全国与警区来源不同。
  - 网页：网址参数解析、警区名称组合、图表的排序与刻度计算。
- **API 测试**：注入假的获取函数，验证首次刷新写入、失败不覆盖旧数据、解析失败写入错误并只发一次邮件、接口返回与缓存头、未就绪返回 404。
- **端到端测试**：写入样本数据后打开 `/data?tab=public`，检查四个部分都显示、切换场景与罪名后网址更新、表格视图的数值与接口一致；「社区报告」关闭时默认打开「官方统计」且不显示标签栏。

## 11. 部署

- 新增迁移（`cso_view` 表）。
- 生产环境 `CSO_REFRESH` 默认开启；EC2 安全组出站本来就全部允许，不需要改动。
- 无需人工配置。

## 12. 实施顺序

1. **后端**：共享定义、数据模型与迁移、获取与整理、刷新与通知、公开接口、测试。
2. **警区边界与地图组件**：`gen-garda-divisions.sh` 与边界文件、`area-map.tsx` 提取（「社区报告」行为不变）。
3. **页面**：标签页、四个部分的图表与地图、来源说明、多语言、端到端测试。
