# 清页 —— 架构与桌面化说明

本文记录“清页”扩展的分层方式，以及未来把它做成桌面软件时可以保留与需要替换的部分。

## 1. 分层

```
┌──────────────────────────────────────────────┐
│ 入口层：popup（弹窗）、content（页面脚本）      │
├──────────────────────────────────────────────┤
│ 平台适配层：background（规则集/会话放行/角标）  │
│             config 中的 loadConfig/saveConfig  │
├──────────────────────────────────────────────┤
│ 核心层（纯 JS，无 DOM / 无 chrome API）：        │
│   domains · adfilters · builtin-rules ·        │
│   network-rules · config 纯函数                │
└──────────────────────────────────────────────┘
```

### core/ 模块

| 模块 | 职责 | 依赖 |
| --- | --- | --- |
| `domains.js` | 主机名规整、合法性校验、主域名提取（含多级公共后缀与共享托管平台后缀）、域名匹配 | 无 |
| `i18n.js` | 中英双语文案词典、语言偏好归一、界面语言解析与插值；供弹窗、内容脚本与测试复用 | 无 |
| `adfilters.js` | 规则行解析、域名限定、例外与 `~` 排除、`:has()` 兼容、CSS 生成、自定义规则校验；错误带 `errorCode` 与中英文文案 | `domains.js` 的少量函数（通过全局 `QP` 命名空间）；可选使用 `i18n.js` |
| `builtin-rules.js` | 四类内置规则（通用词边界规则、搜索推广规则、站点专属规则）、智能短标签词典、专属规则域名列表 | 无 |
| `network-rules.js` | 第三方广告主机清单（海外与国内广告联盟）、限定域名/路径规则、生成 DNR 静态规则 | 无 |
| `config.js` | 配置默认值（含 `language: auto`）、布尔开关、站点归一化、自定义规则规整、本机读写 | 纯函数部分无依赖；读写部分使用 `chrome.storage.local` |

所有模块都以 IIFE 挂到 `globalThis.QP`，既能在扩展的 content / popup / service worker 中加载，也能在 Node 测试里直接 `import` 并读取 `globalThis.QP`。

## 2. 运行时数据流

1. **配置变更**：弹窗写入 `chrome.storage.local` 的 `qp_config_v1`；`background.js` 监听变更并同步 DNR 静态规则集与暂停站点会话规则；各页面内容脚本监听变更并重新计算生效选择器。弹窗内对配置的写入通过串行队列执行，快速连续点击不会互相覆盖或丢弃。
2. **外观过滤**：`content.js` 根据 `config`（总开关、当前站点是否暂停、四个外观分类、自定义规则、界面语言）从 `builtin-rules.js` 与 `adfilters.js` 计算出针对当前主机的选择器列表，生成一段 CSS 注入页面；短标签识别额外给匹配到的卡片加 `data-qp-hidden="1"` 标记。
3. **网络拦截**：`rules/network-rules.json` 由 `tools/build.mjs` 从 `network-rules.js` 生成；用户关闭“广告请求拦截”或总开关时，`background.js` 禁用该静态规则集。
4. **统计**：内容脚本统计本页隐藏数量（CSS 命中 + 标记元素，按最外层去重），通过 `qp:pageStats` 发给后台更新角标；弹窗读取同一统计。页面开始新导航时后台会先清空该标签页的旧角标，避免残留。
5. **界面语言**：`i18n.js` 提供中英词典；`config.language` 保存 `auto / zh / en`，`auto` 跟随 `chrome.i18n.getUILanguage()`，其它语言回落中文。弹窗通过 `data-i18n*` 属性刷新静态文案，动态文案、规则校验错误、拾取器提示条和 toast 都按当前语言实时生成。
6. **可靠性保护**：内容脚本用全局加载标记避免重复注入；MutationObserver 忽略扩展自身界面与样式的 DOM 变化；拾取器保存规则时检查 12000 字符上限；`background.js` 为暂停站点生成会话放行规则时跳过会让 `requestDomains` 整批失败的 IPv6 字面量；`getBaseDomain` 识别常见共享托管后缀，避免暂停一个页面连带整个平台。
7. **性能与增量更新（v0.3.2）**：内置规则按分类惰性编译（关闭某分类时不编译该分类规则），`selectorsForHost` 以规则数组为键用 `WeakMap` 缓存按主机的筛选结果；自定义规则编译结果同样缓存。`filterValidSelectors` 用 `CSS.supports('selector(...)')` 与结果缓存避免逐条 DOM 查询探测。首屏同步注入 CSS，`scheduleInitialMarkers` 异步执行首次短标签标记；`MutationObserver` 忽略与短标签无关的普通 `characterData` 文本变化（如时钟/计数器），仅处理新增节点与相关变更并做突发合并；`markersDirty` 标志保证仅在标记可能失效时才重扫短标签，`getStats` 命中干净状态时不遍历 DOM。`visualSignature` 让仅改界面语言等非外观配置跳过全页样式重算；弹窗在语言未变时跳过静态文案重写，并行请求配置与当前标签页，并监听 `chrome.storage.onChanged` 同步外部变更（如页面拾取器写入规则）。后台角标记录每标签页上次文本，仅在变化时调用 `setBadgeText`。同类批量拾取预览通过 `#qp-picker` 内的绝对定位覆盖层绘制（最多 80 个框），不给被匹配元素添加任何属性或 class，避免触发宿主页面自身的 MutationObserver / 框架重渲染。

## 3. 桌面化时可直接复用的部分

- `core/domains.js`、`core/i18n.js`、`core/adfilters.js`、`core/builtin-rules.js`、`core/network-rules.js`、`core/config.js` 的纯函数部分：可直接放入 Electron / Tauri 前端或 WebView 预加载脚本。它们不访问 `window`、`document` 或 `chrome`。
- 双语词典可直接复用于桌面软件设置界面；弹窗的静态文案通过 `data-i18n` 属性与词典键关联，替换宿主 API 即可沿用。
- `content/content.js` 中的 DOM 扫描与拾取器逻辑：如果桌面壳使用 WebView 加载网页，可在注入脚本中复用；注意通过消息通道与宿主进程通信，而不是 `chrome.runtime`。
- 规则数据（内置规则、站点专属规则、网络主机清单）：与平台无关，可直接作为桌面软件的默认规则库。

## 4. 桌面化时需要替换的平台适配点

| 扩展能力 | 桌面软件中的对应实现 |
| --- | --- |
| `chrome.storage.local` 保存配置 | 本地 JSON / SQLite 配置文件（主进程或用户数据目录） |
| `declarativeNetRequest` 静态规则拦截 | 本地代理、WebRequest 拦截、hosts/防火墙规则，或 WebView 请求拦截钩子 |
| `chrome.runtime` 消息与角标 | 主进程 IPC / 事件总线与托盘图标或菜单栏计数 |
| 弹窗界面（popup HTML/CSS/JS） | 复用同一套 HTML/CSS 作为独立窗口或侧边栏面板，只需把 `chrome.*` 调用换为宿主 API |
| `activeTab` + `scripting` 补注入 | WebView 的页面加载完成钩子统一注入，不再需要点击授权 |

## 5. 设计约束

- **只做页面净化**：不读不写远端账号，不修改站点设置，不提交表单，不执行页面脚本。
- **本地优先**：无远程配置、无遥测、无远程代码。
- **精确克制**：短标签识别只认精确短词并向上寻找合理卡片，避免因正文提及而误伤；通用广告规则按 `ad` / `ads` 词边界匹配并排除导航链接，不依赖宽泛子串（如 `[class*="ad-banner"]` 会误伤 `head-banner`）；搜索推广规则只限定在对应搜索站点域名；自定义规则只允许隐藏元素的 CSS 选择器。
- **分类隔离**：通用 `ad-*` 规则显式排除属于浮窗与播放页分类的类名，保证用户可以单独关闭某一分类并恢复对应元素。
- **可测试**：核心逻辑为纯函数，配合 Node 单元测试；页面行为通过离线夹具做无头浏览器端到端测试。