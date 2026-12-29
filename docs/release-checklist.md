# 发布清单 / Release Checklist（v0.3.2）

本清单用于把「清页 · 广告与干扰过滤」发布到公开 GitHub 仓库与 Microsoft Edge 加载项商店。所有公开文案、截图与包内文件必须遵守：**不出现任何真实网站名称或商标**，只写通用站点类别。

官方仓库（计划/应保持一致）：`https://github.com/shilibushiyang/cleanpage-ad-filter`

---

## 1. 发布前本地验证

在项目根目录 `E:\AI\豆包工作\清页插件` 执行：

```powershell
# 1) 单元测试（27 项，必须全部通过）
node --test tests/unit-core.test.mjs

# 2) 构建：生成 network-rules.json、复制 dist、打两个 zip
node tools/build.mjs

# 3) 离线端到端测试（132 项，必须全部通过；会启动无头 Edge）
node tests/e2e-cdp.mjs

# 4) 检查 dist（注：v0.3.2 本地验收阶段保留 v0.3.1 目录/zip 供对照；正式批准发布前再清理旧版本）
Get-ChildItem dist
# 期望：cleanpage-ad-filter-edge-v0.3.2\（目录）
#       cleanpage-ad-filter-edge-v0.3.2.zip
#       cleanpage-ad-filter-store-v0.3.2.zip

# 5) 校验包结构：商店包根目录必须有 manifest.json
Add-Type -AssemblyName System.IO.Compression.FileSystem
$store = [IO.Compression.ZipFile]::OpenRead("E:\AI\豆包工作\清页插件\dist\cleanpage-ad-filter-store-v0.3.2.zip")
$store.Entries | Select-Object -ExpandProperty FullName
$store.Dispose()

# 6) 记录校验和
Get-FileHash dist\*.zip -Algorithm SHA256 | Format-Table Hash, Path -AutoSize
```

通过标准：

- [ ] 单元测试 27 项全部通过。
- [ ] E2E 132 项全部通过，`tests/artifacts/e2e-summary.json` 中 `failed` 为 0。
- [ ] `extension/manifest.json` 版本为 `0.3.2`，`default_locale` 为 `zh_CN`，含 `_locales/zh_CN` 与 `_locales/en`。
- [ ] 商店包内含 `manifest.json`、`_locales/`、`rules/network-rules.json`、`core/i18n.js`、`LICENSE`、`NOTICE.txt`，不含 `tests/`、`store-assets/`、`tools/`、`docs/`、`*.map`、测试证书或临时文件。
- [ ] 手动加载 `dist/cleanpage-ad-filter-edge-v0.3.2/` 到 Edge：中文环境默认中文；底部切 `EN` 后全部文案、规则校验错误与页面拾取器为英文；切回中文正常。
- [ ] 旧版 v0.2.2 的配置（`qp_config_v1`）升级后保留开关、暂停站点与自定义规则，并自动补 `language: "auto"`。
- [ ] 本次发布没有改动任何只读对照项目或本仓库之外的文件。

---

## 2. 公开仓库文件检查

- [ ] `README.md` + `README_EN.md`：顶部语言切换（`简体中文 | English` / `简体中文 | English`）、版本 0.3.2、安装方式、权限与隐私摘要、许可与防倒卖说明、测试命令。
- [ ] `LICENSE`：PolyForm Noncommercial License 1.0.0 原文，© 2026 shilibushiyang。
- [ ] `NOTICE.txt`：中英双语版权/许可声明、官方来源、禁止转售与举报说明；`extension/NOTICE.txt` 与根文件逐字节一致。
- [ ] `extension/LICENSE` 与根 `LICENSE` 逐字节一致。
- [ ] `docs/privacy-policy.md`：版本 0.3.2，含中文全文与 English Summary，声明语言偏好也仅存本机。
- [ ] `docs/architecture.md`：含 `i18n.js` 模块、双语流程与可靠性保护说明。
- [ ] `docs/release-checklist.md`：本文件。
- [ ] `CHANGELOG.md`：含 0.3.2 更新记录。
- [ ] `.github/workflows/unit-tests.yml`：公开仓库后 push / PR 自动跑单元测试。
- [ ] `.gitignore` 已忽略 `dist/`、`tests/artifacts/`、`node_modules/` 等本机产物。
- [ ] 全仓公开文案扫描无真实网站名或商标（由单元测试「公开文案」用例把关；商店素材另见第 4 节）。

> 注意：`manifest.json` 的 `homepage_url`、README、隐私说明中的 GitHub 地址必须与最终公开仓库地址一致；若改仓库名，三处同步并重新构建。当前环境访问 GitHub 时出现连接重置，仓库是否已创建、地址是否可用需先确认。

---

## 3. GitHub 发布

```powershell
cd "E:\AI\豆包工作\清页插件"
git init -b main
git add .
git commit -m "release: CleanPage v0.3.2 (startup speed, group picker, paused sites, UI polish)"
git remote add origin https://github.com/shilibushiyang/cleanpage-ad-filter.git
git push -u origin main
```

- [ ] 远端仓库为 Public，默认分支 `main`。
- [ ] 仓库 Description 使用中性描述（不包含真实网站名/商标），例如：  
  `CleanPage · Ad & Clutter Filter — a general-purpose ad & clutter hiding extension for Edge / Chromium, with a bilingual (Chinese/English) UI. Free & open source; not for resale.`
- [ ] 仓库 Topics：`edge-extension`、`chromium-extension`、`adblock`、`privacy`、`bilingual`、`manifest-v3`。
- [ ] 确认 GitHub 自动识别根目录 `LICENSE` 为 PolyForm Noncommercial License 1.0.0（若未被识别，在仓库 About 中手动标注并保留 `NOTICE.txt`）。
- [ ] 创建标签与 Release：标签 `v0.3.2`，标题 `CleanPage v0.3.2`。
- [ ] Release 附件只上传 **1 个**文件：`dist/cleanpage-ad-filter-edge-v0.3.2.zip`（手动安装包）。`store-v*.zip` 商店提交包仅供 Partner Center 后台上传，不挂到 GitHub Release；`SHA256SUMS` 也不单独作为附件，直接把安装包的 SHA256 写进 Release 正文。
- [ ] Release 正文贴 `CHANGELOG.md` 的 0.3.2 段落与安装包 SHA256，并写明：免费开源、官方唯一来源、禁止倒卖/付费出售、遇到付费转售请退款举报。
- [ ] 仓库 Settings → Pages（如启用）仅展示项目介绍/隐私说明，不上传任何含测试夹具的页面。
- [ ] 检查仓库内没有 `dist/` 旧版本、临时日志、个人路径截图或测试证书私钥以外的隐私内容（自签名测试证书仅用于本地 E2E，可公开）。

---

## 4. Edge 加载项商店提交

在 Microsoft Partner Center（Edge 加载项）中：

- [ ] 新建或更新加载项，上传 `dist/cleanpage-ad-filter-store-v0.3.2.zip`。
- [ ] 版本号确认为 `0.3.2`。
- [ ] 商店文案取自 `store-assets/store-listing.md`：名称、简短描述、详细描述（中英）、权限说明、隐私说明、更新记录。
- [ ] 分类：Productivity / 工具与效率（按商店可选项选择最接近者）。
- [ ] 隐私政策 URL：使用公开可访问的地址（GitHub 仓库中的 `docs/privacy-policy.md` 页面，或 GitHub Pages 地址）；确认打开无需登录。
- [ ] 支持与反馈 URL：GitHub Issues 地址（`https://github.com/shilibushiyang/cleanpage-ad-filter/issues`）。
- [ ] 主页 URL：`https://github.com/shilibushiyang/cleanpage-ad-filter`。
- [ ] 商店素材（全部在 `store-assets/`，已按 0.3.2 重新生成）：
  - [ ] `logo-300.png`（300×300）
  - [ ] `promo-440x280.png`（440×280）
  - [ ] `marquee-1400x560.png`（1400×560）
  - [ ] `screenshot-01-overview.png` ~ `screenshot-04-privacy.png`（1280×800，4 张）
- [ ] 人工检查所有商店图：不得出现真实网站名、真实页面、真实商标；界面示意统一使用占位主机名 `www.xxx.com`（不代表任何具体网站）；截图为当前 0.3.2 底栏（含语言切换与居中的“免费开源 · 禁止倒卖或付费出售 · v0.3.2”）。
- [ ] 审核备注（Review notes）可填写：扩展完全离线、无远程代码、无数据收集；仅申请 `storage` + `activeTab` + `scripting` + `declarativeNetRequest`；不申请 `host_permissions`；UI 支持中英双语并默认跟随浏览器语言；发布包内含 `LICENSE` 与 `NOTICE.txt`；测试统计 27 单元 + 132 E2E。
- [ ] 提交前确认旧版本（0.2.2）的在线商店文案、截图与隐私说明已同步更新到 0.3.2，避免商店页仍展示旧版。
- [ ] 提交后记录：提交日期、审核状态、商店详情页 URL、CRX/Product ID，并回填到 README、`NOTICE.txt`、商店文案与发布记录。

---

## 5. 防盗用 / 防商用措施核对

已采用（不影响功能与审核）：

- [x] PolyForm Noncommercial License 1.0.0（根目录 + 扩展包内 `LICENSE`）。
- [x] `NOTICE.txt` 随仓库与扩展包分发，列明官方来源、禁止倒卖商用、付费购买请退款举报。
- [x] 弹窗底部常驻“免费开源 · 禁止倒卖或付费出售 / Free & open source · Not for resale”。
- [x] README、隐私说明、商店文案的中英文版本均写明许可与官方来源。
- [x] 源码与界面使用 `QP` / `qp-` 命名空间，防止被直接换皮冒充；不引入第三方追踪或远程配置。
- [x] Release 附件提供 SHA256，商店包与 GitHub 源码一一对应，便于证明正版来源。
- [x] 公开文档与商店素材中不出现真实网站名/商标，避免被误认为官方合作或蹭品牌。

边界说明：

- 扩展必须保持开源与可读源码，**不做代码混淆、壳加密或 DRM**，避免违反开源许可、影响 Edge 商店审核或给用户带来安全风险。
- 许可证与标识能构成清晰的维权依据并劝退普通转售，但无法在技术上绝对阻止他人违反许可商用；发现付费转售时通过 GitHub Issue / 商店举报入口提交链接与截图，并保留版本发布记录与哈希作为证据。