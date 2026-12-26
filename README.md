# CleanPage · Ad & Clutter Filter

**清页 · 广告与干扰过滤** — 一个面向 Microsoft Edge / Chromium 的通用网页净化扩展（Manifest V3），界面支持 English 与简体中文。

[English Introduction](#english-introduction) · [简体中文说明](#简体中文说明)

---

## English Introduction

**CleanPage · Ad & Clutter Filter** is a general-purpose page-cleaning extension for Microsoft Edge / Chromium (Manifest V3) with a Simplified Chinese and English interface.

It does one thing: hides promo cards, ad slots, floating overlays and video-page ads locally in your browser, and blocks common third-party ad requests. It never modifies remote accounts, never writes site blocklists or settings, and contains no site-specific tag or account blocking features.

> Settings stay on this device. CleanPage is an independent project and is not affiliated with, endorsed by, or connected to any website or service. Generic categories are used throughout the public docs; no real site names or trademarks are listed. `www.xxx.com` is a neutral placeholder.

**Version 0.3.0** · [Changelog](CHANGELOG.md) · [Privacy Policy](docs/privacy-policy.md) · [Release Checklist](docs/release-checklist.md)

### Highlights

- **Five filter categories, individually switchable**: feed & search promos, page ad slots, floating overlays, video-page promos, and ad request blocking (advanced).
- **Master switch**: pauses all filtering and disables the network ruleset at once.
- **Per-site control**: pause or resume filtering per base domain with subdomain inheritance; shared-hosting subdomains are isolated so pausing one page does not affect the whole platform.
- **Smart short-label detection**: hides cards marked with exact short labels such as “Sponsored” or “Promoted”; ordinary text mentioning those words is left alone.
- **Element picker**: click an element on the page to hide it; use `↑` / `↓` to widen or narrow the selection, and `Esc` or right-click to cancel.
- **Custom hiding rules**: selectors, domain restrictions, exceptions and comments, validated line by line before saving.
- **Bilingual UI**: follows the browser language by default (Chinese browsers show Chinese, English browsers show English), and can be switched anytime with the `中文 / EN` control in the popup footer. The page picker and rule validation messages follow the selected language too.
- **Accurate badge**: shows how many items were hidden on the current page (up to `99+`); stale badges are cleared on navigation.

### Install (unpacked)

1. Open `edge://extensions/` in Microsoft Edge (or the extension page in another Chromium browser).
2. Turn on Developer mode.
3. Click **Load unpacked** and select `dist/cleanpage-ad-filter-edge-v0.3.0/`.
4. Click the CleanPage toolbar icon on any web page.

For store upload use `dist/cleanpage-ad-filter-store-v0.3.0.zip` (its root contains `manifest.json`, plus `LICENSE` and `NOTICE.txt`).

### Permissions & privacy

- `storage`: saves switches, UI language, paused sites and custom rules locally.
- `activeTab` + `scripting`: reads the current host when you click the extension icon and injects the content script if the tab was opened before installation.
- `declarativeNetRequest`: toggles the bundled static ad-request ruleset (82 rules, never `main_frame`) and adds high-priority allow rules for paused sites.
- No `host_permissions`, no `tabs`, `webRequest`, `cookies`, `history` or `downloads`. No remote code, no analytics, no accounts, no data collection. All settings stay in `chrome.storage.local`. See [`docs/privacy-policy.md`](docs/privacy-policy.md).

### Custom rule syntax

One rule per line:

| Syntax | Meaning | Example |
| --- | --- | --- |
| `selector` / `##selector` | Hide matching elements on every site | `##.ad-banner` |
| `domain##selector` | Hide on a domain and its subdomains | `www.xxx.com##.sponsor-card` |
| `domain1,domain2##selector` | Share one rule across domains | `www.xxx.com,m.xxx.com##.promo` |
| `domain#@#selector` | Exception: cancel a hiding rule on a domain | `www.xxx.com#@#.ad-banner` |
| `~domain##selector` | Apply everywhere except the listed domain | `~www.xxx.com##.ad-banner` |
| `! comment` | Ignored comment | `! note` |

> All domains in the table are placeholders and do not refer to any real website.

Only CSS selectors that hide elements are accepted. Whole-page hiding (`html` / `body`), targeting the extension's own UI, scripts and network rules are rejected. `:has()` is supported and legacy `:-abp-has` is normalized. Up to 12,000 characters are stored; invalid lines disable saving with localized feedback.

### Development & tests

Requires Node.js 22+; E2E tests require Microsoft Edge on Windows.

```powershell
node tools/build.mjs
node --test tests/unit-core.test.mjs
node tests/e2e-cdp.mjs
```

### License

Licensed under the **PolyForm Noncommercial License 1.0.0** (© 2026 shilibushiyang). Free and open source; resale, paid distribution, or any commercial use is prohibited. Keep `LICENSE`, `NOTICE.txt` and copyright headers when redistributing. Official source: <https://github.com/shilibushiyang/cleanpage-ad-filter>. If you paid for this extension, request a refund and report the seller.

---

## 简体中文说明

**清页 · 广告与干扰过滤**是一个面向 Microsoft Edge / Chromium 的通用网页净化扩展（Manifest V3），界面支持简体中文与 English。

它只做一件事：在浏览器本地隐藏网页里的推广卡片、广告位、浮窗与视频播放页广告，并拦截常见第三方广告请求。不修改远端账号，不写入任何站点的黑名单或设置，也不包含标签屏蔽、账号屏蔽等站点专属功能。

> 配置仅保存在本机。本扩展是独立项目，与任何网站或服务无关，不隶属于任何网站或服务，也未获得任何网站的授权、认可或赞助。文中所称“站点”“平台”均为通用类别，不指向特定网站；描述与配图中的 `www.xxx.com` 均为占位示例，不代表任何具体网站。

**版本：0.3.0** · [更新记录](CHANGELOG.md) · [隐私说明](docs/privacy-policy.md) · [发布清单](docs/release-checklist.md)

---

## 功能

- **五类过滤项目，可分别开关**
  - 信息流与搜索推广：内容流、信息流广告位，以及搜索引擎结果页里的推广结果与推广区块。
  - 页面广告位：横幅、侧栏、联盟广告占位与常见广告容器；通用规则按 `ad` / `ads` 词边界识别类名与 ID，不依赖某一家站点的写法。
  - 浮窗与弹窗：悬浮广告、遮挡弹窗与浮层。
  - 视频播放页推广：播放页周边推广、活动条与播放器广告浮层。
  - 广告请求拦截（进阶）：用浏览器原生 `declarativeNetRequest` 静态规则拦截常见第三方广告请求（含常见海外与国内广告联盟）；不会拦截页面本身的主文档导航。
- **总开关**：一键停用全部过滤，并同步禁用网络规则集；再次开启后恢复。
- **当前站点控制**：按主域名暂停 / 恢复过滤，子域名自动继承；共享托管平台的子域名各自独立，不会因为暂停一个页面而影响同平台的其他站点。暂停期间不注入样式、不隐藏元素，网络请求也不会被本扩展拦截。
- **智能短标签识别**：只认页面上精确的“广告 / 赞助 / Sponsored / Promoted”等短标记，并向上寻找合理的卡片容器；正文里恰好提到“广告”不会被误伤。
- **元素拾取器**：点击“选取页面元素”后在页面上点击要隐藏的内容；支持 `↑` 扩大范围、`↓` 缩小范围、`Esc` 或右键取消。保存后立即生效；达到自定义规则字符上限时会明确提示而不会静默丢弃。
- **自定义隐藏规则**：支持选择器、限定域名、例外与注释；保存前逐行校验并给出错误提示。
- **本页统计**：弹窗显示本页已隐藏数量与生效规则数，工具栏图标角标同步显示（最多 `99+`）；跳转到新页面或不可注入脚本的页面时会自动清空旧角标。
- **中英双语界面**：默认跟随浏览器界面语言（中文浏览器显示中文，英文浏览器显示英文），也可以在弹窗底部随时切换 `中文 / EN`；切换立即生效并保存到本机，页面内拾取器提示与规则校验错误也会同步切换。

### 适用站点类型

内置两套规则：

1. **通用规则**：对所有 `http` / `https` 网页生效，覆盖常见广告位命名、`ad-*` / `ads-*` / `*-ad` 词边界类名与 ID、常见广告位属性和标准广告位结构；按词边界匹配，不命中 `head-banner`、`download-card`、`address-book` 等正常类名，也不会隐藏普通导航链接。
2. **站点专属规则**：按域名匹配，针对视频社区、短视频、社交动态、综合电商、移动购物、插画社区、模型分享与 AI 模型社区等常见页面结构补充选择器，并包含对搜索引擎结果页推广结果的结构化过滤（只限定在对应搜索站点域名，不影响其他网站与子服务）。域名清单与选择器只存在于扩展的规则源码中，不出现在面向用户的界面、说明或商店文案里。

> 分类隔离：通用 `ad-*` 规则会排除浮窗、播放页类名，因此单独关闭「浮窗与弹窗」或「视频播放页推广」时，对应元素仍会恢复显示。

---

## 安装（开发版）

1. 打开 Microsoft Edge，进入 `edge://extensions/`（其他 Chromium 浏览器进入对应扩展管理页）。
2. 打开“开发人员模式”。
3. 点击“加载解压缩的扩展”，选择本仓库的 `dist/cleanpage-ad-filter-edge-v0.3.0/` 文件夹。
4. 打开任意网页，点击工具栏的“清页”图标即可看到当前站点状态。

也可以直接解压 `dist/cleanpage-ad-filter-edge-v0.3.0.zip` 后加载解压出的文件夹；商店上传请使用 `dist/cleanpage-ad-filter-store-v0.3.0.zip`（根目录即 `manifest.json`，包内附 `LICENSE` 与 `NOTICE.txt`）。

> 说明：扩展不申请 `host_permissions`。页面内的隐藏由清单里声明的内容脚本完成；弹窗读取当前标签页主机名、发送统计与在必要时补注入内容脚本，依赖 `activeTab` + `scripting`（用户点击扩展图标即授权）。因此第一次安装后若某个已打开的标签页没有生效，请刷新该页面，或重新点击一次扩展图标。

---

## 使用方法

### 弹窗

从上到下依次为：

1. 顶部：品牌标识与右上角**总开关**。
2. **当前站点**卡片：主机名、规则类型徽标（通用规则 / 专属规则 / 已在此站点暂停）、站点开关、本页已隐藏数量与生效规则摘要。
3. **过滤项目**：四个外观分类 + 分隔线下的“广告请求拦截”。
4. **选取页面元素** 与 **自定义规则**（规则条数徽标）。
5. 底部：`配置仅保存在本机`、语言切换（`中文 / EN`）、版本号，以及 `免费开源 · 禁止倒卖或付费出售` 提示。

### 自定义规则语法

一行一条，支持：

| 写法 | 含义 | 示例 |
| --- | --- | --- |
| `选择器` / `##选择器` | 在所有站点隐藏匹配元素 | `##.ad-banner` |
| `域名##选择器` | 仅在指定域名及其子域名隐藏 | `www.xxx.com##.sponsor-card` |
| `域名1,域名2##选择器` | 多个域名共用一条规则 | `www.xxx.com,m.xxx.com##.promo` |
| `域名#@#选择器` | 在指定域名上取消某条隐藏 | `www.xxx.com#@#.ad-banner` |
| `~域名##选择器` | 除指定域名外生效 | `~www.xxx.com##.ad-banner` |
| `! 注释` | 忽略该行 | `! 说明文字` |

> 表中出现的域名均为占位示例，不代表任何具体网站。

限制与安全策略：

- 只支持**隐藏页面元素**的 CSS 选择器，不支持脚本、网络规则或元素替换。
- 拒绝隐藏整页（`html` / `body`）、隐藏扩展自身界面、注入脚本或访问浏览器扩展语法（如 `chrome-extension:`、`javascript:`）。
- 支持 `:has()`；兼容旧写法 `:-abp-has` 会自动转换为 `:has`。
- 最多保存 12000 个字符；保存前会逐行校验 CSS 语法并禁用有错误的保存按钮；被截断时会给出提示。

---

## 权限说明

| 权限 | 用途 |
| --- | --- |
| `storage` | 把配置（开关、界面语言、暂停站点、自定义规则）保存在本机 `chrome.storage.local`。 |
| `activeTab` | 用户点击扩展图标时，读取当前标签页的主机名并在需要时向该页面补注入内容脚本。 |
| `scripting` | 配合 `activeTab` 向当前标签页补注入内容脚本与样式。 |
| `declarativeNetRequest` | 启用 / 禁用内置静态广告请求规则集，并为暂停站点添加高优先级放行规则。 |

不申请 `host_permissions`，不申请 `tabs`、`webRequest`、`cookies`、`history`、`downloads` 等权限，不加载任何远程代码或远程配置。

---

## 隐私

- 不收集、不上传、不共享任何浏览记录、页面内容或个人信息。
- 没有分析统计、崩溃上报、广告 SDK、远程配置或账号系统。
- 所有规则都在本机运行，所有配置仅保存在本机。
- 详见 [`docs/privacy-policy.md`](docs/privacy-policy.md)。

---

## 项目结构与桌面软件化

```
extension/
  manifest.json              MV3 清单
  background.js              后台 Service Worker：网络规则集同步、暂停站点放行、角标
  core/                      与浏览器界面解耦的核心模块（纯 JavaScript）
    domains.js               域名规整、合法性校验、主域名提取、域名匹配
    i18n.js                  中英双语文案与语言解析（无 DOM / 无 chrome 依赖）
    adfilters.js             规则解析、编译、按域名筛选、CSS 生成、自定义规则校验
    builtin-rules.js         内置分类规则、站点专属规则、智能短标签词典
    network-rules.js         第三方广告域名与限定路径规则，生成 DNR 规则
    config.js                配置模型、默认值、纯函数规整、本机读写
  content/
    content.js               页面内容脚本：样式注入、智能短标签、拾取器、统计
    content.css              隐藏标记、拾取器与提示条样式
  popup/                     弹窗界面（HTML / CSS / JS）
  _locales/                  简体中文与英文清单文案
  icons/                     16 / 32 / 48 / 128 图标
  rules/network-rules.json   由构建脚本生成的静态 DNR 规则
  LICENSE / NOTICE.txt       随扩展分发的许可与版权声明
docs/
  privacy-policy.md          隐私说明（中英）
  architecture.md            架构与桌面化说明
  release-checklist.md       GitHub 与 Edge 商店发布清单
store-assets/                商店文案与宣传图
tools/
  build.mjs                  生成网络规则、复制 dist、打两个 zip
  make-icons.py              渲染扩展图标与商店 Logo
  make-store-images.mjs      渲染商店宣传图与截图
tests/
  unit-core.test.mjs         核心逻辑与公开文案单元测试
  e2e-cdp.mjs                离线无头 Edge 端到端测试
  fixtures/                  本地 HTTPS 夹具页面（仅测试用）
  artifacts/                 测试日志与截图
CHANGELOG.md                 版本更新记录
LICENSE                      PolyForm Noncommercial License 1.0.0
NOTICE.txt                   版权、官方来源与禁止转售声明
```

### 保留桌面软件化的可能

- `core/` 下的规则解析、域名匹配、配置规整、网络规则生成、双语词典全部是纯函数，不依赖 DOM 或扩展界面，可在 Electron / Tauri / WebView 等桌面壳中直接复用。
- 浏览器专属能力集中在少数适配点：`background.js`（规则集与会话放行）、`config.js` 中的 `loadConfig/saveConfig`、`content.js` 中的样式注入与消息接口。
- 迁移到桌面软件时，可保留 `core/` 与页面扫描逻辑，只替换“存储、网络拦截、弹窗入口”三个平台适配层。

更多说明见 [`docs/architecture.md`](docs/architecture.md)。

---

## 开发与测试

环境：Node.js 22+，Python 3（仅重新生成图标时需要 Pillow），Microsoft Edge 159+（端到端测试）。

```powershell
# 构建：生成 rules/network-rules.json、复制 dist、打 zip
node tools/build.mjs

# 核心逻辑与公开文案单元测试（25 项）
node --test tests/unit-core.test.mjs

# 离线端到端测试：无头 Edge + 本地 HTTPS 夹具 + 临时测试扩展副本（124 项）
node tests/e2e-cdp.mjs
```

说明：

- 端到端测试完全离线，通过 `--host-resolver-rules` 把夹具域名映射到 `127.0.0.1`，并使用 `tests/fixtures/tls/` 下的**自签名测试证书**配合 `--ignore-certificate-errors` 运行；该证书仅用于本地测试，不会进入 `extension/` 或任何发布包。
- 测试副本会临时补上 `host_permissions`，用来模拟用户点击扩展图标后 `activeTab` 授予的页面访问能力；生产 `manifest.json` 不含此权限。
- `tests/probe-sites.mjs` 是开发期只读调研脚本，不会随扩展发布。

---

## 许可与防范盗用 / 商用

本项目采用 **PolyForm Noncommercial License 1.0.0**，版权归 `shilibushiyang` 所有（© 2026）。

- 允许个人、非商业用途的使用、修改与分享。
- **禁止倒卖、付费出售、付费分发**或任何以商业获利为目的的使用。
- 分发时请保留 `LICENSE`、`NOTICE.txt` 与源码中的版权声明。
- 本扩展**免费开源**，官方来源仅为 GitHub 仓库与 Microsoft Edge 加载项商店页面；如果你通过付费渠道获得本扩展，说明遇到了未经授权的转售，请申请退款并向平台举报。
- 公开文案、界面与商店素材中不出现任何真实网站名称或商标；内置规则源码中的站点适配仅用于本地隐藏，不代表任何合作或授权关系。

完整条款见 [`LICENSE`](LICENSE)，官方来源与举报说明见 [`NOTICE.txt`](NOTICE.txt)。项目主页：<https://github.com/shilibushiyang/cleanpage-ad-filter>。发布步骤见 [`docs/release-checklist.md`](docs/release-checklist.md)。