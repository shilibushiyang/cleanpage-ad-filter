# 更新记录 / Changelog

本项目遵循语义化版本；当前版本 **0.3.2**。

## 0.3.2 — 2026-12-29

### 启动与运行性能
- 内置规则按分类惰性编译（关闭某分类或站点暂停时不编译对应规则），`selectorsForHost` 用 `WeakMap` 缓存规则数组的按主机筛选结果；自定义规则编译结果缓存复用。
- 选择器合法性检查增加 `CSS.supports('selector(...)')` 快路径与结果缓存，不再每次对上百条选择器逐个执行 DOM 片段查询。
- 首屏同步注入外观隐藏 CSS，`scheduleInitialMarkers` 异步执行首次短标签标记，降低页面冷启动阻塞。
- `MutationObserver` 过滤与短标签无关的普通 `characterData` 文本变更（如时钟、计数器每几十毫秒刷新），仅处理新增节点与相关变更并做突发合并；用 `markersDirty` 标记替代在 `getStats` 和每次扫描中的整页 `TreeWalker` 重扫。
- 仅切换界面语言等外观无关字段时跳过全页样式重算；统计请求不再重复读取 `chrome.storage.local`。
- 弹窗启动并行加载配置与当前标签页；语言未变时跳过静态文案重写；`render()` 仅在文本变化时写 DOM；后台角标文本缓存，仅在变化时调用 `setBadgeText` 与设置颜色。
- 离线基准（无头 Edge、同机同脚本对 `dist/cleanpage-ad-filter-edge-v0.3.1` 与 v0.3.2 各测 2 轮取均值）：页面 CSS 隐藏就绪平均 375 → 317 ms（-15.5%）；弹窗打开至统计就绪中位数平均 106 → 75 ms（-29.2%）；`getStats` 往返中位数平均 61 → 43 ms（-29.5%）；3 秒内每 50ms 刷新一次页面时钟期间，页面主线程 `TaskDuration` 增量平均 396 → 11 ms（-97.2%），`ScriptDuration` 增量 389 → 7 ms。

### 新增与功能优化
- **同类批量拾取**：拾取器按 `S` 或 `Tab` 切换同类模式（或 `Shift + 点击` 单次执行），一次隐藏所有匹配同一稳定类名选择器的元素；虚线框预览覆盖层（最多 80 个）不修改页面元素属性；对裸标签、`main`/导航/对话框或超过 400 个匹配等不安全范围自动拦截并提示。
- **已暂停站点管理**：弹窗头部新增站点按钮（带数量徽标）与“已暂停的站点”弹层，支持单个恢复与全部恢复，实时同步 `disabledSites`。
- **规则弹窗增强**：新增“插入当前域名前缀”按钮（在当前光标位置插入 `域名##`）与实时字符计数（`n / 12000`）。
- **页面操作轻提示**：切换总开关、过滤分类或当前站点暂停状态时，通过 `qp:toast` 在页面展示短暂状态提示，不计入隐藏数量也不触发扫描。
- **弹窗实时同步**：监听 `chrome.storage.onChanged`，页面拾取器新增规则或其他窗口修改配置时自动同步到已打开的弹窗。

### UI 美学
- 头部增加独立站点入口按钮与角标胶囊；开关关闭态改为虚线边框站点卡与局部降饱和样式，替代整片半透明导致的灰蒙感；优化主色对比度、阴影层次、主按钮渐变与底栏版本文字可读性。
- 保持弹窗宽度 392px、结构顺序、中英双语 `中文 / EN` 切换与底部“免费开源 · 禁止倒卖或付费出售 · v0.3.2”不变。

### 测试
- 单元测试 25 → 27 项（新增 `selectorsForHost` 缓存跨站隔离/例外/副本安全测试，以及新增 i18n 键中英文对称非空测试），全部通过。
- 离线无头 Edge E2E 124 → 132 项（新增同类模式预览与批量保存隐藏、已暂停站点弹层打开/单个恢复/全部恢复、规则弹窗插入前缀与字数统计及取消不保存、`qp:toast` 页面轻提示等 8 项），全部通过。
- 发布范围：GitHub 发布 `main`、标签 `v0.3.2` 与 Release（仅附手动安装包 `cleanpage-ad-filter-edge-v0.3.2.zip`，SHA256 见 Release 正文）。Edge 商店暂未提交更新；商店宣传图仍为 v0.3.1 画面，待后续单独批准后再提交商店并同步重绘。

## 0.3.1 — 2026-12-26

### 调整
- 弹窗底部提示语后固定显示版本号，居中显示为“免费开源 · 禁止倒卖或付费出售 · v0.3.1 / Free & open source · Not for resale · v0.3.1”；语言切换按钮保留在上一行右侧，不再与版本号挤在一起。

### 测试
- 单元测试 25 项、离线无头 Edge E2E 124 项；E2E 增加底栏版本号拼接检查。

## 0.3.0 — 2026-12-26

### 新增
- **中英双语界面**：新增纯 JS 共享模块 `extension/core/i18n.js`；默认跟随浏览器界面语言（`auto`），弹窗底部提供 `中文 / EN` 切换并保存到本机；弹窗静态与动态文案、自定义规则语法错误、页面拾取器提示条与 toast 全部双语化。
- **防盗用 / 防商用措施**：扩展包内附 `LICENSE`（PolyForm Noncommercial License 1.0.0）与 `NOTICE.txt`；弹窗底部固定展示“免费开源 · 禁止倒卖或付费出售 / Free & open source · Not for resale”；README、隐私说明、商店文案补充英文版、官方来源与举报说明；新增发布清单 `docs/release-checklist.md` 与 GitHub Actions 单元测试工作流。
- 新增 `CHANGELOG.md`、根目录 `NOTICE.txt` 与共享托管后缀识别（如 `github.io`、`pages.dev` 等）。

### 修复与可靠性
- 弹窗配置写入改为串行队列，快速连续点击不会丢弃操作或互相覆盖。
- `refreshStats` 在统计请求失败时清空旧数据并尝试重连/补注入，避免继续显示过期数字。
- 内容脚本加入全局加载标记，防止重复注入导致重复监听与重复拾取层。
- 后台监听 `tabs.onUpdated`，页面开始新导航时清空旧角标；跳转到不可注入脚本的页面不再残留计数。
- 拾取规则保存前检查 12000 字符上限，超限时给出明确提示而不是静默丢弃。
- 暂停站点放行会话规则跳过 IPv6 字面量，避免单条无效规则导致整批 `allowAllRequests` 更新失败。
- 共享托管平台的子域名按独立站点暂停，避免暂停一个页面连带整个平台。
- MutationObserver 忽略扩展自身样式/拾取器/提示条引起的变更，减少无效扫描。
- 拾取器初始化异常时也标记就绪，弹窗不再永久停留在“正在统计本页…”。
- `getBaseDomain` 增加常见共享托管后缀；`adfilters.js` 错误对象增加 `errorCode` 并可返回英文错误信息。

### 测试
- 单元测试 24 → 25 项。
- 离线无头 Edge E2E 116 → 124 项：新增默认语言与英文界面、英文规则校验反馈、英文拾取器提示、语言切换持久化、导航后角标清理等检查。

## 0.2.2 — 2026-12-26

- 补强搜索结果页站点专属过滤：隐藏结果流里的商业推广卡、货源与导购卡及推荐图文列表；不隐藏被 AI 回答、文库等正常模块复用的通用卡片布局类。
- 第三方广告请求拦截清单新增一个广告投放与画像 SDK 域名（网络规则 81 → 82 条，仍不含 `main_frame`）。

## 0.2.1 — 2026-12-26

- 补充视频播放页下方成对资源推广卡的隐藏规则及外层推广链接。
- 补充搜索结果页右侧栏推广区块的隐藏规则。

## 0.2.0 — 2026-12-26

- 新增面向任意网站的通用广告过滤（`ad` / `ads` 词边界、常见广告位属性与命名）。
- 新增搜索引擎结果页推广过滤（仅限定在对应搜索站点域名）。
- 扩充第三方广告请求拦截清单（52 → 81 条，不含 `main_frame`）。
- 补强模型分享、AI 模型社区与插画社区的站点专属规则，并加入分类隔离保护。

## 0.1.0 — 2026-12-26

- 首个公开版本：五类过滤、总开关、站点暂停、智能短标签、元素拾取器、自定义隐藏规则、本页统计与角标、离线规则与隐私说明。

---

## English (0.3.1 summary)

- **Popup footer version**: the version number now follows the resale notice in the centered footer line, e.g. “Free & open source · Not for resale · v0.3.1”; the language switch stays on the row above.
- **Bilingual UI**: shared pure-JS `core/i18n.js`; follows the browser language by default (`auto`), with a persistent `中文 / EN` switch in the popup footer. Popup copy, rule validation errors, picker hints and toasts all switch together.
- **Anti-misuse**: `LICENSE` and `NOTICE.txt` are bundled in the extension package; the popup footer always shows “Free & open source · Not for resale”; README, privacy policy and store listing include English copy and official-source notes.
- **Bug fixes & reliability**: serialized popup config writes; stale stats cleared with reconnect on failure; duplicate content-script injection guard; stale badge cleared on navigation; picked-rule 12,000-character limit handled with a clear message; IPv6 sites no longer break the whole DNR session-rule batch; shared-hosting subdomains paused independently; observer ignores the extension's own UI; robust init fallback.
- **Tests**: 25 unit tests and 124 offline E2E checks.