# 清页 · 广告与干扰过滤 —— 隐私说明

**生效日期：** 2026-12-26  
**适用版本：** 0.3.1  
**扩展名称：** 清页 · 广告与干扰过滤（CleanPage · Ad & Clutter Filter）

本说明用来说明“清页”扩展如何处理你的信息。简要结论：**本扩展不收集、不存储、不传输任何个人数据，所有配置仅保存在本机。**

> 本扩展是独立项目，与任何网站或服务无关，不隶属于任何网站或服务，也未获得任何网站的授权、认可或赞助。

---

## 1. 我们不收集什么

本扩展**不会收集、读取、上传或与任何第三方共享**以下信息：

- 浏览历史、访问过的网址或标签页列表；
- 网页正文、表单内容、输入框内容、账号信息或 Cookie；
- 个人身份信息（姓名、邮箱、电话、设备标识等）；
- 位置信息、剪贴板内容、下载记录、书签或密码；
- 崩溃日志、使用统计、遥测或诊断数据。

扩展没有账号系统，没有分析统计 SDK，没有广告组件，没有远程配置，也不会向开发者或任何第三方服务器发送数据。

## 2. 仅保存在本机的数据

扩展使用浏览器提供的 `chrome.storage.local` 在本机保存以下配置：

| 数据 | 用途 |
| --- | --- |
| 总开关与五个过滤项目开关 | 记住你开启或关闭了哪些过滤类别 |
| 界面语言偏好 | 记住你选择的弹窗与页面提示语言（跟随浏览器 / 中文 / English） |
| 暂停过滤的站点主域名列表 | 让你在某些站点临时停用过滤 |
| 自定义隐藏规则文本 | 保存你用拾取器或手写方式添加的 CSS 隐藏规则 |

这些数据**只保存在你当前使用的浏览器配置文件中**，不会同步到云端，不会发送给开发者，也不会用于识别你的身份。卸载扩展时，浏览器会一并清除这些本地数据；你也可以在弹窗中随时恢复默认规则。

以下运行状态只存在于当前页面或浏览器会话内存中，刷新页面或关闭浏览器后即消失，不写入磁盘，也不外传：

- 当前页面已隐藏元素的数量与角标数字；
- 元素拾取器的高亮框、提示条与操作状态。

## 3. 扩展在本地做了什么

扩展的所有处理都在你的浏览器内完成：

1. **页面外观处理**：内容脚本在网页内匹配内置选择器与你的自定义规则，通过本地注入的 CSS 把匹配的广告或推广元素隐藏。
2. **智能短标签识别**：内容脚本只扫描页面文本节点中精确匹配的“广告 / 赞助 / Sponsored / Promoted”等短标记，并在本地判断所在卡片容器，不把页面内容发送到任何地方。
3. **广告请求拦截**：通过浏览器原生的 `declarativeNetRequest` 静态规则集拦截内置清单里的第三方广告请求；规则文件随扩展一起安装在本地，不访问远程规则列表。不会拦截页面本身的主文档导航。
4. **站点暂停**：对暂停的站点，扩展在页面内移除隐藏样式与标记，并用浏览器本地会话规则让该站点及其子域名的请求绕过广告拦截。

扩展**不会**修改网页的远端数据，也不会向任何网站提交表单、写入黑名单、点赞、关注或执行其他账号操作；隐藏效果只发生在你的浏览器本地。

## 4. 权限说明

| 权限 | 为什么需要 | 是否涉及数据传输 |
| --- | --- | --- |
| `storage` | 在本机保存开关、暂停站点、界面语言与自定义规则 | 否 |
| `activeTab` | 点击扩展图标时识别当前站点并允许向当前标签页补注入脚本 | 否 |
| `scripting` | 向当前标签页补注入内容脚本与样式，以显示统计、启动拾取器 | 否 |
| `declarativeNetRequest` | 启用 / 停用内置静态广告请求规则集，为暂停站点添加放行规则 | 否 |

扩展**不申请** `host_permissions`，也不申请 `tabs`、`webRequest`、`cookies`、`history`、`downloads`、`clipboardRead` 等权限。内容脚本会匹配 `http://*/*` 与 `https://*/*`，目的是让通用过滤规则在任意网页本地生效；脚本只在本机页面运行，不向外部发送页面内容。

## 5. 第三方与外部资源

- 扩展不包含第三方统计分析、广告、埋点或崩溃上报组件。
- 扩展不加载任何远程代码、远程样式、远程字体或远程规则列表。
- 扩展不会把网站内容发送给开发者、服务器或第三方。
- 你访问的网站自身发起的网络请求、Cookie 与数据处理由该网站负责，与本扩展无关。

## 6. 你的选择与控制

- **总开关**：关闭后全部过滤与广告请求拦截立即停止。
- **站点开关**：可针对当前站点暂停过滤，子域名自动继承。
- **分类开关**：可分别关闭任意过滤类别。
- **自定义规则**：可随时编辑或删除；弹层中的“恢复默认”需要连续点击两次确认，清空后立即生效。
- **界面语言**：可在弹窗底部切换 `中文 / EN`，默认跟随浏览器界面语言。
- **卸载**：在浏览器扩展管理页移除扩展即可，本机保存的配置会随卸载清除。

## 7. 未成年人

本扩展不面向未成年人收集任何信息，也不收集任何人的个人信息。

## 8. 政策更新

如果未来版本调整数据处理方式，我们会更新本说明并修订生效日期；若涉及收集或传输数据等重大变化，会在扩展更新说明中明确提示。当前版本（0.3.1）不收集、不传输任何数据。

## 9. 联系方式

如对本说明有疑问，请通过项目主页中的仓库地址提交反馈：`https://github.com/shilibushiyang/cleanpage-ad-filter`。

---

## English Summary

**CleanPage · Ad & Clutter Filter — Privacy Policy**  
**Effective:** 2026-12-26 · **Applies to:** version 0.3.1

**Short version: CleanPage does not collect, store remotely, or transmit any personal data. All settings stay on this device.**

### What we do not collect

We do not collect, read, upload or share browsing history, visited URLs, tab lists, page content, form data, account information, cookies, location, clipboard, downloads, bookmarks, passwords, crash logs, analytics or telemetry. There is no account system, analytics SDK, ad component, remote configuration or remote code.

### Data stored locally

Using `chrome.storage.local`, the extension stores only: master and category switches, interface language preference (`auto` / Chinese / English), paused base domains, and custom CSS hiding rule text. This remains in your browser profile, is not synced to the cloud and is not sent to the developer; uninstalling the extension clears it.

### What the extension does locally

It hides matching page elements via locally injected CSS, detects exact short promo labels in page text locally, blocks bundled third-party ad requests via the native `declarativeNetRequest` static ruleset (never `main_frame`), and resolves paused-site HTTP requests via local session rules. It never modifies remote accounts, forms or site settings. Hidden counts and picker UI state exist only in memory for the current page/session.

### Permissions

`storage` saves settings locally; `activeTab` and `scripting` read the current host when you click the extension icon and inject content scripts when needed; `declarativeNetRequest` toggles the local static ruleset and paused-site allow rules. No `host_permissions`, `tabs`, `webRequest`, `cookies`, `history` or `downloads`. No data is transmitted by any permission.

### Your controls

Use the master switch, per-site pause, category switches, custom rules / reset, language switch, or uninstall the extension to remove all local settings.

### Contact

Questions about this policy: open an issue at `https://github.com/shilibushiyang/cleanpage-ad-filter`.