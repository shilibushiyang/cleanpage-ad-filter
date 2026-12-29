/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter) —— 共享界面文案（纯 JS，零依赖）
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 中英双语词典与语言解析。
 * 不访问 DOM 或 chrome API，可在弹窗、内容脚本、Node 测试与未来桌面壳中复用。
 * 公开文案中的站点描述均为通用类别，不包含真实网站名称或商标。
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  const ZH = {
    docTitle: '清页 · 广告与干扰过滤',
    brandName: '清页',
    brandSub: '广告与干扰过滤',
    masterToggleAria: '总开关',
    masterTitleOn: '总开关已开启，点击暂停全部过滤',
    masterTitleOff: '总开关已关闭，点击恢复过滤',
    siteSectionAria: '当前站点',
    siteLabel: '当前站点',
    siteHostLoading: '读取中…',
    siteToggleAria: '在此站点启用过滤',
    siteToggleTitle: '在此站点启用 / 暂停过滤',
    hiddenLabel: '本页已隐藏',
    summaryLoading: '正在读取本页…',
    filterTitle: '过滤项目',
    catFeedName: '信息流与搜索推广',
    catFeedDesc: '内容流、搜索结果里的推广卡片',
    catDisplayName: '页面广告位',
    catDisplayDesc: '横幅、侧栏与联盟广告占位',
    catFloatName: '浮窗与弹窗',
    catFloatDesc: '悬浮广告、遮挡弹窗与浮层',
    catVideoName: '视频播放页推广',
    catVideoDesc: '播放页周边推广、活动条与广告浮层',
    advancedLabel: '进阶',
    catNetworkName: '广告请求拦截',
    catNetworkDesc: '拦截常见第三方广告请求，可能影响少数页面功能',
    pickBtn: '选取页面元素',
    rulesBtn: '自定义规则',
    rulesCountTitle: '自定义规则条数',
    footerPrivacy: '配置仅保存在本机',
    footerNotice: '免费开源 · 禁止倒卖或付费出售',
    langGroupAria: '界面语言',
    langZh: '中文',
    langEn: 'EN',
    modalTitle: '自定义隐藏规则',
    modalSub: '只隐藏页面元素，一行一条。',
    modalCloseAria: '关闭',
    rulesHint: '支持 <code>选择器</code>、<code>域名##选择器</code>、<code>域名#@#选择器</code> 和 <code>~域名</code> 排除；暂不支持脚本与网络规则。',
    rulesInputAria: '自定义隐藏规则',
    resetBtn: '恢复默认',
    resetBtnArmed: '再点一次确认恢复',
    modalCancel: '取消',
    saveRules: '保存并生效',

    siteUnavailable: '当前页面不可用',
    badgeUnsupported: '不支持此页面',
    badgePaused: '已在此站点暂停',
    badgeGeneric: '通用规则',
    badgeDedicated: '专属规则',
    summaryMasterOff: '总开关已关闭',
    summaryUnsupportedHint: '请在普通网页中使用',
    summaryPaused: '已在此站点暂停过滤',
    summaryNoConnection: '无法连接当前页面',
    summaryCounting: '正在统计本页…',
    summaryRules: '生效规则 {n} 条',
    summaryNetOn: '请求拦截开',
    summaryNetOff: '请求拦截关',
    categoryAllOn: '全部开启',
    categoryAllOff: '全部关闭',
    categoryOnCount: '已开启 {n}/{total}',
    toastFilterOn: '过滤已开启',
    toastFilterOff: '过滤已暂停',
    toastNetworkOn: '广告请求拦截已开启',
    toastNetworkOff: '广告请求拦截已关闭',
    toastSiteResumed: '已在此站点恢复过滤',
    toastSitePaused: '已在此站点暂停过滤',
    toastPickFail: '无法在当前页面启动元素选取',
    toastPickSitePaused: '当前站点已暂停过滤',
    toastPickMasterOff: '总开关已关闭',
    toastPickRetry: '无法启动元素选取，请刷新页面后重试',
    toastRulesSaved: '自定义规则已保存',
    toastRulesReset: '已恢复默认规则',
    errorInject: '当前页面无法注入过滤脚本，请刷新页面后重试。',
    feedbackErrorHead: '发现 {n} 处错误，修正后才能保存',
    feedbackErrorHeadMore: '（其余 {n} 条有效）',
    feedbackLine: '第 {n} 行：{msg}',
    feedbackMoreErrors: '另有 {n} 处错误…',
    feedbackOk: '共 {n} 条有效规则',
    feedbackActive: ' · 当前站点生效 {n} 条',
    feedbackTruncated: ' · 内容超过上限，超出部分不会保存',
    cssInvalid: 'CSS 选择器语法无效：{selector}',

    ruleErrDomainIncomplete: '域名写得不完整',
    ruleErrDomainWildcard: '域名不支持通配符',
    ruleErrDomainFormat: '域名格式不对：{domain}',
    ruleErrNoMarker: '只支持隐藏元素的规则，例如 ##.ad-box 或 example.com##.ad-box',
    ruleErrMissingSelector: '## 后面缺少选择器',
    ruleErrBadChars: '选择器里有不支持的字符',
    ruleErrUnsupported: '暂不支持这种扩展写法，只用普通 CSS 选择器或 :has(...)',
    ruleErrWholePage: '不能隐藏整页（html / body）',
    ruleErrOwnUi: '不能用于本扩展自己的界面元素',
    ruleErrInvalid: '规则无效',
    ruleErrLimit: '规则已达 12000 字符上限，未保存',

    pickerBarIdle: '移到要隐藏的广告或卡片上 · Esc 取消',
    pickerBar: '点击隐藏 · S 同类批量 · ↑ 扩大范围 · ↓ 缩小 · Esc 取消',
    pickerBarLift: '点击隐藏 · ↑ 扩大范围（+{n} 层） · S 同类批量 · Esc 取消',
    pickerBarGroup: '同类模式：点击一次隐藏全部匹配项 · S 切回单个 · Esc 取消',
    pickerBarGroupLift: '同类模式（+{n} 层）：点击隐藏匹配项 · S 切回单个 · Esc 取消',
    pickerGroupLabel: '将隐藏 {count} 个匹配元素 · {selector}',
    pickerGroupUnsafe: '范围过大已阻止隐藏，请移到更具体的卡片上',
    pickerGroupUnsafeToast: '范围过大，请选择一个更具体的卡片',
    toastGroupPickedSaved: '已隐藏 {count} 个相似元素，规则已保存',
    sitesBtnTitle: '已暂停的站点',
    sitesModalTitle: '已暂停的站点',
    sitesModalDesc: '以下站点已暂停过滤，点击「恢复」重新开启过滤。',
    sitesEmpty: '当前没有已暂停的站点',
    resumeSiteBtn: '恢复',
    resumeAllBtn: '全部恢复',
    closeBtn: '完成',
    insertDomainBtn: '插入当前域名前缀',
    insertDomainTitle: '在当前光标处插入“域名##”前缀',
    pageFbMasterOff: '清页：已暂停全部过滤',
    pageFbMasterOn: '清页：已恢复全部过滤',
    pageFbSiteOff: '清页：已在此站点暂停过滤',
    pageFbSiteOn: '清页：已在此站点恢复过滤',
    pageFbCatOn: '清页：{name} 已开启',
    pageFbCatOff: '清页：{name} 已关闭',
    pickerHideLabel: '隐藏：{selector}',
    toastPickedSaved: '已隐藏该元素，规则已保存',
    toastRuleExists: '这条规则已存在',
    toastSaveFailed: '保存失败：{msg}',
    retry: '请重试',
  };

  const EN = {
    docTitle: 'CleanPage · Ad & Clutter Filter',
    brandName: 'CleanPage',
    brandSub: 'Ad & Clutter Filter',
    masterToggleAria: 'Master switch',
    masterTitleOn: 'Master switch is on — click to pause all filtering',
    masterTitleOff: 'Master switch is off — click to resume filtering',
    siteSectionAria: 'Current site',
    siteLabel: 'Current site',
    siteHostLoading: 'Reading…',
    siteToggleAria: 'Enable filtering on this site',
    siteToggleTitle: 'Enable or pause filtering on this site',
    hiddenLabel: 'Hidden on this page',
    summaryLoading: 'Reading this page…',
    filterTitle: 'Filters',
    catFeedName: 'Feed & search promos',
    catFeedDesc: 'Promo cards in feeds and search results',
    catDisplayName: 'Page ad slots',
    catDisplayDesc: 'Banners, sidebars and ad-network slots',
    catFloatName: 'Floating overlays',
    catFloatDesc: 'Floating ads, blocking pop-ups and overlays',
    catVideoName: 'Video-page promos',
    catVideoDesc: 'Promos around the player, activity bars and ad overlays',
    advancedLabel: 'Advanced',
    catNetworkName: 'Ad request blocking',
    catNetworkDesc: 'Blocks common third-party ad requests; may affect a few page features',
    pickBtn: 'Pick page element',
    rulesBtn: 'Custom rules',
    rulesCountTitle: 'Number of custom rules',
    footerPrivacy: 'Settings stay on this device',
    footerNotice: 'Free & open source · Not for resale',
    langGroupAria: 'Interface language',
    langZh: '中文',
    langEn: 'EN',
    modalTitle: 'Custom hiding rules',
    modalSub: 'Hides page elements only; one rule per line.',
    modalCloseAria: 'Close',
    rulesHint: 'Supports <code>selector</code>, <code>domain##selector</code>, <code>domain#@#selector</code> and <code>~domain</code> exclusions. Scripts and network rules are not supported.',
    rulesInputAria: 'Custom hiding rules',
    resetBtn: 'Reset to defaults',
    resetBtnArmed: 'Click again to confirm reset',
    modalCancel: 'Cancel',
    saveRules: 'Save & apply',

    siteUnavailable: 'Page unavailable',
    badgeUnsupported: 'Unsupported page',
    badgePaused: 'Paused on this site',
    badgeGeneric: 'General rules',
    badgeDedicated: 'Site rules',
    summaryMasterOff: 'Master switch is off',
    summaryUnsupportedHint: 'Open a regular web page',
    summaryPaused: 'Filtering is paused on this site',
    summaryNoConnection: "Can't connect to this page",
    summaryCounting: 'Counting this page…',
    summaryRules: '{n} active rules',
    summaryNetOn: 'Request blocking on',
    summaryNetOff: 'Request blocking off',
    categoryAllOn: 'All on',
    categoryAllOff: 'All off',
    categoryOnCount: '{n}/{total} on',
    toastFilterOn: 'Filtering on',
    toastFilterOff: 'Filtering paused',
    toastNetworkOn: 'Ad request blocking on',
    toastNetworkOff: 'Ad request blocking off',
    toastSiteResumed: 'Filtering resumed on this site',
    toastSitePaused: 'Filtering paused on this site',
    toastPickFail: "Couldn't start element picking on this page",
    toastPickSitePaused: 'Filtering is paused on this site',
    toastPickMasterOff: 'Master switch is off',
    toastPickRetry: "Couldn't start element picking. Refresh the page and try again.",
    toastRulesSaved: 'Custom rules saved',
    toastRulesReset: 'Restored default rules',
    errorInject: "Can't inject the filter script into this page. Refresh the page and try again.",
    feedbackErrorHead: 'Found {n} error(s); fix them before saving',
    feedbackErrorHeadMore: ' ({n} other rule(s) valid)',
    feedbackLine: 'Line {n}: {msg}',
    feedbackMoreErrors: '{n} more error(s)…',
    feedbackOk: '{n} valid rule(s)',
    feedbackActive: ' · {n} active on this site',
    feedbackTruncated: " · Content exceeds the limit; overflow won't be saved",
    cssInvalid: 'Invalid CSS selector syntax: {selector}',

    ruleErrDomainIncomplete: 'Incomplete domain',
    ruleErrDomainWildcard: "Wildcards aren't supported in domains",
    ruleErrDomainFormat: 'Invalid domain format: {domain}',
    ruleErrNoMarker: 'Only element-hiding rules are supported, e.g. ##.ad-box or example.com##.ad-box',
    ruleErrMissingSelector: 'Missing selector after ##',
    ruleErrBadChars: 'Selector contains unsupported characters',
    ruleErrUnsupported: "This extended syntax isn't supported; use plain CSS selectors or :has(...)",
    ruleErrWholePage: "Hiding the whole page (html / body) isn't allowed",
    ruleErrOwnUi: "Can't target the extension's own UI elements",
    ruleErrInvalid: 'Invalid rule',
    ruleErrLimit: "Custom rules reached the 12,000-character limit; the rule wasn't saved",

    pickerBarIdle: 'Move over the ad or card to hide · Esc to cancel',
    pickerBar: 'Click to hide · S similar items · ↑ widen · ↓ narrow · Esc to cancel',
    pickerBarLift: 'Click to hide · ↑ widen (+{n} level(s)) · S similar items · Esc',
    pickerBarGroup: 'Group mode: click once to hide all matches · S single item · Esc',
    pickerBarGroupLift: 'Group mode (+{n} level(s)): click to hide matches · S single · Esc',
    pickerGroupLabel: 'Hides {count} matching items · {selector}',
    pickerGroupUnsafe: 'Too broad to hide safely — hover a smaller card',
    pickerGroupUnsafeToast: 'Too broad — pick a more specific card',
    toastGroupPickedSaved: 'Hidden {count} similar items — rule saved',
    sitesBtnTitle: 'Paused sites',
    sitesModalTitle: 'Paused sites',
    sitesModalDesc: 'Filtering is paused on these sites. Click Restore to turn it back on.',
    sitesEmpty: 'No paused sites right now',
    resumeSiteBtn: 'Restore',
    resumeAllBtn: 'Restore all',
    closeBtn: 'Done',
    insertDomainBtn: 'Insert current domain prefix',
    insertDomainTitle: 'Insert "domain##" at the cursor position',
    pageFbMasterOff: 'CleanPage: filtering paused',
    pageFbMasterOn: 'CleanPage: filtering resumed',
    pageFbSiteOff: 'CleanPage: paused on this site',
    pageFbSiteOn: 'CleanPage: resumed on this site',
    pageFbCatOn: 'CleanPage: {name} turned on',
    pageFbCatOff: 'CleanPage: {name} turned off',
    pickerHideLabel: 'Hide: {selector}',
    toastPickedSaved: 'Element hidden; rule saved',
    toastRuleExists: 'This rule already exists',
    toastSaveFailed: "Couldn't save: {msg}",
    retry: 'please try again',
  };

  const DICTS = { zh: ZH, en: EN };

  /** 把 zh-CN / en-US 等语言标记归一成 zh / en；无法识别时返回空字符串。 */
  function normalizeLangTag(value) {
    const raw = String(value == null ? '' : value).trim().toLowerCase().replace(/_/g, '-');
    if (!raw) return '';
    if (raw === 'zh' || raw.startsWith('zh-')) return 'zh';
    if (raw === 'en' || raw.startsWith('en-')) return 'en';
    return '';
  }

  /** 把配置中的语言偏好归一为 auto / zh / en。 */
  function normalizePreference(value) {
    const explicit = normalizeLangTag(value);
    return explicit || 'auto';
  }

  /**
   * 解析实际界面语言：
   *   - 明确选择 zh / en 时直接使用；
   *   - auto 时跟随浏览器界面语言，仅中文或英文；
   *   - 其它语言回落到清单默认语言中文。
   */
  function resolveLang(preference, runtimeLocale) {
    const explicit = normalizeLangTag(preference);
    if (explicit === 'zh' || explicit === 'en') return explicit;
    return normalizeLangTag(runtimeLocale) === 'en' ? 'en' : 'zh';
  }

  function t(lang, key, vars) {
    const code = normalizeLangTag(lang) === 'en' ? 'en' : 'zh';
    const dict = DICTS[code];
    let text = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : ZH[key];
    if (typeof text !== 'string') return '';
    if (vars && typeof vars === 'object') {
      text = text.replace(/\{(\w+)\}/g, (match, name) => (
        Object.prototype.hasOwnProperty.call(vars, name) && vars[name] !== undefined && vars[name] !== null
          ? String(vars[name])
          : match
      ));
    }
    return text;
  }

  const i18n = {
    LANGS: ['zh', 'en'],
    DICTS,
    normalizeLangTag,
    normalizePreference,
    resolveLang,
    t,
    keys() {
      const set = new Set([...Object.keys(ZH), ...Object.keys(EN)]);
      return Array.from(set).sort();
    },
  };

  QP.i18n = i18n;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);