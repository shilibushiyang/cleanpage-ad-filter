# 更新记录 / Changelog

本项目遵循语义化版本；当前版本 **0.3.1**。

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