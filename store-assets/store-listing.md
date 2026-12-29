# 清页 · 广告与干扰过滤 —— 商店上架文案

**版本：** 0.3.2（本地验收草稿，尚未提交商店）  
**更新日期：** 2026-12-29  
**适用商店：** Microsoft Edge 加载项（Microsoft Edge Add-ons）

> **独立项目声明：** 清页是独立开发的通用网页净化工具，与任何网站或服务无关，不隶属于任何网站或服务，也未获得任何网站的授权、认可或赞助。本文案中不出现任何真实网站名称或商标，仅按“视频社区、社交动态、综合电商、模型社区”等通用类别描述适用场景；文案与配图中的 `www.xxx.com` 均为占位示例，不代表任何具体网站。

---

## 1. 基本信息

| 字段 | 中文（简体） | English |
| --- | --- | --- |
| 产品名称 | 清页 · 广告与干扰过滤 | CleanPage · Ad & Clutter Filter |
| 短名称 | 清页过滤 | CleanPage |
| 简介（不超过 132 字符） | 隐藏网页里的推广卡片、横幅、浮窗与视频播放页广告，拦截常见第三方广告请求。只做页面净化，配置保存在本机。 | Hides promo cards, banners, pop-ups and video-page ads, and blocks common third-party ad requests. Settings stay on this device. |
| 类别 | 效率（Productivity） | Productivity |
| 语言 | 中文（简体）、English | Chinese (Simplified), English |

## 2. 详细说明

### 中文

清页是一款通用网页净化扩展，只做一件事：把网页里的推广卡片、广告位、浮窗与视频播放页广告隐藏起来，并在本地拦截常见第三方广告请求。

**主要功能**

- 五类过滤项目可分别开关：信息流与搜索推广、页面广告位、浮窗与弹窗、视频播放页推广、广告请求拦截。
- 通用广告过滤：对所有网页生效，按 `ad` / `ads` 词边界识别常见广告位类名与 ID，不依赖某一家站点的写法，也不误伤页头、下载、地址等普通命名。
- 搜索结果推广过滤：隐藏搜索引擎结果页里的商业推广结果、推广卡片与侧栏推广区块，规则只限定在对应搜索站点，不影响其他网站或该站点的其他服务。
- 顶部总开关：一键停用全部过滤；再次开启后恢复。
- 当前站点控制：显示当前主机名、规则类型与本页已隐藏数量；可按主域名暂停或恢复过滤，子域名自动继承。
- 智能短标签识别：精确识别页面上的“广告 / 赞助 / Sponsored / Promoted”等短标记，并隐藏所在卡片；正文里恰好提到这些词不会被误伤。
- 元素拾取器：点击“选取页面元素”后在页面上直接点选要隐藏的内容，支持扩大 / 缩小选择范围，保存后立即生效。
- 自定义隐藏规则：一行一条，支持选择器、域名限定、例外与注释；保存前逐行校验，出错时禁用保存并给出原因。
- 工具栏角标：显示当前页面已隐藏的数量（最多 99+）；跳转到新页面或不可注入脚本的页面时自动清空旧角标。
- 中英双语界面：默认跟随浏览器界面语言，也可在弹窗底部用 `中文 / EN` 随时切换；弹窗文案、规则校验错误与页面拾取器提示会同步切换并保存到本机。
- 免费开源提示：弹窗底部固定显示“免费开源 · 禁止倒卖或付费出售 · v0.3.2”，帮助用户识别未经授权的付费转售并确认当前版本。
- 同类批量拾取：元素拾取器按 `S` 或 `Tab` 切换同类模式（或 `Shift + 点击` 单次批量），一次隐藏所有相同稳定类名的元素，虚线框预览不改动页面属性，并自动拦截不安全选择器。
- 已暂停站点管理：弹窗头部新增站点入口，集中查看已暂停站点，支持单个恢复或全部恢复；开关切换同步在页面上给出简短状态提示。
- 规则编辑便捷性：自定义规则弹窗支持一键插入当前站点域名前缀并实时显示字符数。

**适合的页面类型**

视频社区、短视频、社交动态、综合电商、移动购物、插画社区、模型分享与 AI 模型社区、搜索引擎结果页等常见网页。通用规则对所有网页生效；站点专属规则会在命中对应域名时自动启用。

**隐私与权限**

- 配置仅保存在本机，不收集、不上传任何浏览数据或页面内容。
- 无账号、无统计、无广告、无远程配置、无远程代码。
- 权限仅 `storage`、`activeTab`、`scripting`、`declarativeNetRequest`；不申请 `host_permissions`，不读取标签页列表、历史记录、Cookie 或表单内容。

**使用提示**

- 如果某个页面在首次安装前就已经打开，请刷新页面或重新点击一次扩展图标。
- 如果个别页面功能受网络拦截影响，可在弹窗的“进阶”区域单独关闭“广告请求拦截”，外观过滤仍会保留。
- 自定义规则只支持隐藏页面元素的 CSS 选择器，不支持脚本或网络规则。

> 本扩展是独立项目，与任何网站或服务无关，不隶属于任何网站或服务。隐藏与拦截只发生在你的浏览器本地，不会修改任何网站的远端账号或设置。

### English

CleanPage is a general-purpose page cleaner for Microsoft Edge. It does one thing: hides promo cards, ad slots, pop-ups and video-page ads, and blocks common third-party ad requests locally.

**Highlights**

- Five filter categories you can toggle separately: feed & search promos, page ad slots, floating overlays & pop-ups, video-page promos, and ad request blocking.
- General ad filtering for every website: matches common ad-slot class names and IDs on `ad` / `ads` token boundaries, without relying on one site's naming or hiding ordinary header, download or address elements.
- Search-result promo filtering: hides commercial promo results, promo cards and sidebar promo blocks on search-engine result pages, scoped to the relevant search site only.
- Master switch in the header to pause everything at once.
- Per-site control: see the current host, rule type and hidden count; pause or resume filtering for the whole domain, with subdomains inherited.
- Smart short-label detection: hides cards marked with exact short labels such as “Sponsored”, “Promoted” or their localized equivalents, without touching ordinary text that happens to mention those words.
- Element picker: click an element on the page to hide it; widen or narrow the selection before saving.
- Custom hiding rules: one per line, with selector, domain restriction, exceptions and comments; validated line by line before saving.
- Toolbar badge showing how many items were hidden on the current page (up to 99+); stale badges are cleared when navigating to a new or unsupported page.
- Bilingual interface (Simplified Chinese & English): follows the browser language by default and can be switched anytime with the `中文 / EN` control in the popup footer. Popup copy, rule validation errors and the page picker follow the selected language and the preference is saved locally.
- Clear open-source notice in the popup footer (“Free & open source · Not for resale · v0.3.2”) to help users spot unauthorized paid resale and confirm the current version.

**Privacy & permissions**

- Settings stay on this device. No browsing data or page content is collected or uploaded.
- No account, no analytics, no ads, no remote configuration and no remote code.
- Permissions: `storage`, `activeTab`, `scripting` and `declarativeNetRequest` only. No `host_permissions`, no tab list, history, cookies or form access.

> CleanPage is an independent project and is not affiliated with, endorsed by, or connected to any website or service. Hiding and blocking happen only in your local browser; no remote account or site setting is modified.

## 3. 权限用途说明（供审核）

| 权限 | 用途说明 |
| --- | --- |
| `storage` | 在本机保存开关、界面语言偏好、暂停站点与自定义规则 |
| `activeTab` | 点击扩展图标时识别当前主机名，并允许向当前标签页补注入内容脚本 |
| `scripting` | 向当前标签页补注入内容脚本与样式，用于显示统计与启动元素拾取器 |
| `declarativeNetRequest` | 启用内置静态广告请求规则集；为暂停站点添加高优先级的放行规则；关闭网络拦截时禁用规则集 |

补充说明：

- 内容脚本匹配 `http://*/*` 与 `https://*/*`，原因是通用过滤需要在任意网页本地运行；脚本只在本机隐藏元素并统计数量，不向任何服务器发送页面内容。
- 静态规则文件 `rules/network-rules.json` 随扩展一起安装，共 82 条（76 条第三方广告联盟/广告投放域名 + 6 条限定域名/路径规则）；仅作用于子资源与子框架等类型，不包含 `main_frame`，不会拦截页面本身的主文档导航。
- 扩展没有远程代码、没有 `eval`、没有动态加载的脚本，也没有任何远程配置或分析统计。
- 站内没有账号体系，不需要登录；所有功能离线可用。

## 4. 搜索关键词

**中文（7 个）：** `广告过滤`、`去广告`、`广告拦截`、`弹窗拦截`、`页面净化`、`隐藏广告`、`网页清洁`

**English (7):** `ad blocker`, `ad filter`, `popup blocker`, `clean page`, `clutter filter`, `hide ads`, `privacy`

> 关键词均为通用功能词，不包含任何真实网站名称、品牌名或商标。

## 5. 商店素材清单

所有素材均为原创设计，不含真实网站页面、真实网站名称或商标；界面截图使用占位示例主机名 `www.xxx.com`（不代表任何具体网站），仅用于演示功能。`store-assets/` 下的 `logo-300.png`、`promo-440x280.png`、`marquee-1400x560.png` 与 4 张 `screenshot-*.png` 均已同步为 0.3.1 版本；宣传图中的界面示意以中文版为准，英文版实机界面可通过弹窗底部 `EN` 按钮查看。

| 文件 | 尺寸 | 用途 |
| --- | --- | --- |
| `logo-300.png` | 300 × 300，透明底 | 商店 Logo（深青绿圆角底 + 白色文档 + 黄色四角星） |
| `promo-440x280.png` | 440 × 280 | 小型宣传图 |
| `marquee-1400x560.png` | 1400 × 560 | 大型宣传图（Hero） |
| `screenshot-01-overview.png` | 1280 × 800 | 截图 1：功能总览与弹窗主界面 |
| `screenshot-02-categories.png` | 1280 × 800 | 截图 2：五类过滤项目与开关 |
| `screenshot-03-picker.png` | 1280 × 800 | 截图 3：元素拾取器示意 |
| `screenshot-04-privacy.png` | 1280 × 800 | 截图 4：本地配置与隐私说明 |

## 6. 审核备注（Notes for certification）

- The extension is fully functional offline and has no account or login requirement.
- No personal data is collected, stored remotely, or transmitted. All settings are stored locally via `chrome.storage.local`, key `qp_config_v1`.
- `activeTab` + `scripting` are used to read the current host and inject the content script when the user clicks the extension icon. The production manifest intentionally has no `host_permissions`.
- `declarativeNetRequest` is used with a bundled static ruleset `network` (82 rules: 76 third-party ad-network hosts plus 6 domain/path-scoped rules, never `main_frame`). It is disabled when the master switch or the ad-request category is off; paused sites get high-priority `allowAllRequests` session rules.
- Custom rules are only CSS selectors that hide page elements; scripts, network rules, whole-page hiding and extension-scheme access are rejected.
- All screenshots and promotional images are original UI illustrations; the host shown is `www.xxx.com`, a neutral placeholder that does not refer to any real website.
- The extension UI is fully bilingual (Simplified Chinese and English); it follows the browser language by default and includes an in-popup language switch. All copy is local and no site names or trademarks are used.
- The package includes `LICENSE` (PolyForm Noncommercial License 1.0.0) and `NOTICE.txt`; the extension is free and open source, and resale or commercial use is prohibited.
- Automated checks: 25 core/marketing-copy unit tests and 124 offline headless-Edge E2E checks pass.
- This is an independent project and is not affiliated with, endorsed by, or connected to any website or service.

## 7. 更新记录

### 0.3.2 — 2026-12-29（本地验收版，尚未提交商店）

> 注意：以下为 v0.3.2 文案草稿，v0.3.2 已发布到 GitHub，但尚未提交 Edge 商店（须等商店旧版审核完成且用户单独批准后再提交）。`store-assets/` 下商店宣传图与截图目前仍为 v0.3.1 画面（图中含 v0.3.1 字样），需在批准提交商店前统一重绘替换后再上传。

- 启动与运行性能优化：内置规则惰性编译与按域名筛选缓存，首屏 CSS 优先注入、短标签异步补齐，普通文字变动不再触发全页重扫，弹窗并行启动并跳过不必要的文案重绘与角标 IPC。
- 元素拾取器新增同类批量模式（`S` / `Tab` 切换或 `Shift + 点击`），带安全范围拦截与无侵入虚线预览。
- 弹窗头部新增“已暂停的站点”管理弹层（单个恢复 / 全部恢复）；规则弹窗新增插入当前域名前缀与实时字数统计；开关切换在页面上显示简短轻提示；弹窗支持跨窗口配置实时同步。

### 0.3.1 — 2026-12-26

- 弹窗底栏提示语后固定显示版本号，如“免费开源 · 禁止倒卖或付费出售 · v0.3.1”；语言切换按钮保留在上一行，不再与版本号挤在一起。

### 0.3.0 — 2026-12-26

- **中英双语界面**：新增共享 `core/i18n.js` 词典；默认跟随浏览器语言，弹窗底部新增 `中文 / EN` 切换并记住选择；弹窗、自定义规则校验错误、页面拾取器提示与 toast 全部双语化。
- **bug 与可靠性修复**：弹窗配置写入串行化，快速连续点击不再丢操作或互相覆盖；统计刷新失败时清理过期数字并尝试重连；内容脚本防止重复注入；后台在页面导航开始时清空旧角标；拾取规则达到 12000 字符上限时明确提示；暂停站点放行规则跳过 IPv6 字面量，避免整批会话规则失败；共享托管子域名按独立站点暂停；MutationObserver 忽略扩展自身 UI 变更。
- **上架与防盗用**：发布包内附 `LICENSE` 与 `NOTICE.txt`；弹窗底部固定显示“免费开源 · 禁止倒卖或付费出售”；README、隐私说明补充英文版与官方来源说明；新增 GitHub / Edge 商店发布清单。
- 测试：单元测试 24 → 25 项；E2E 116 → 124 项（新增双语切换、英文校验提示、英文拾取器、角标导航清理等检查）。

### 0.2.2 — 2026-12-26

- 补强搜索结果页的站点专属过滤：隐藏结果流里的软件下载、小游戏、攻略等商业推广卡、货源与导购卡及推荐图文列表；不隐藏被 AI 回答、文库等正常模块复用的通用卡片布局类。
- 第三方广告请求拦截清单新增一个广告投放与画像 SDK 域名（网络规则 81 → 82 条，仍不含 `main_frame`）。

### 0.2.1 — 2026-12-26

- 补充视频播放页下方成对资源推广卡的隐藏规则，并同步隐藏推广链接外层，避免残留可点击空白区域。
- 补充搜索结果页右侧栏推广区块的隐藏规则。

### 0.2.0 — 2026-12-26

- 新增面向任意网站的通用广告过滤：按 `ad` / `ads` 词边界匹配常见广告容器类名与 ID、常见广告位数据属性与中文拼音广告位命名；不使用容易误伤正常元素的宽泛子串，并排除导航链接与浮窗 / 播放页分类。
- 新增搜索引擎结果页推广过滤：隐藏推广结果、推广卡片与侧栏 / 底部 / 右侧商业推广容器，规则仅限定在对应搜索站点域名。
- 扩充第三方广告请求拦截清单：新增常见国内广告联盟与海外广告网络 / 弹窗 / 原生广告域名（网络规则 52 → 81 条，仍不含 `main_frame`）。
- 补强模型分享、AI 模型社区与插画社区的站点专属广告位规则，并加入分类隔离保护（关闭浮窗或播放页分类时对应元素可恢复）。

### 0.1.0 — 2026-12-26

- 首个公开版本：五类过滤、总开关、站点暂停、智能短标签、元素拾取器、自定义隐藏规则、本页统计与角标、离线规则与隐私说明。