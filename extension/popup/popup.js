/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter) —— 弹窗逻辑
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/* global QP, chrome */
(function () {
  'use strict';

  const CATEGORY_KEYS = ['feed', 'display', 'float', 'video', 'network'];
  // 顺序必须与 manifest.json 的 content_scripts.js 一致；paths 相对扩展根目录。
  const CONTENT_JS = [
    'core/domains.js',
    'core/i18n.js',
    'core/adfilters.js',
    'core/builtin-rules.js',
    'core/config.js',
    'content/content.js',
  ];
  const CONTENT_CSS = 'content/content.css';

  const $ = (id) => document.getElementById(id);
  const el = {
    app: $('app'),
    masterToggle: $('masterToggle'),
    siteDot: $('siteDot'),
    siteHost: $('siteHost'),
    siteBadge: $('siteBadge'),
    siteToggle: $('siteToggle'),
    hiddenCount: $('hiddenCount'),
    activeSummary: $('activeSummary'),
    categorySummary: $('categorySummary'),
    rulesCount: $('rulesCount'),
    rulesBtn: $('rulesBtn'),
    pickBtn: $('pickBtn'),
    statusNote: $('statusNote'),
    versionSep: $('versionSep'),
    appVersion: $('appVersion'),
    modal: $('modal'),
    modalClose: $('modalClose'),
    rulesInput: $('rulesInput'),
    rulesFeedback: $('rulesFeedback'),
    resetBtn: $('resetBtn'),
    modalCancel: $('modalCancel'),
    saveRules: $('saveRules'),
    toast: $('toast'),
    sitesBtn: $('sitesBtn'),
    pausedCount: $('pausedCount'),
    sitesModal: $('sitesModal'),
    sitesModalClose: $('sitesModalClose'),
    sitesDoneBtn: $('sitesDoneBtn'),
    pausedList: $('pausedList'),
    pausedEmpty: $('pausedEmpty'),
    resumeAllBtn: $('resumeAllBtn'),
    insertDomainBtn: $('insertDomainBtn'),
    rulesCharCount: $('rulesCharCount'),
  };
  const toggles = Array.from(document.querySelectorAll('.js-toggle'));
  const rows = Array.from(document.querySelectorAll('.row[data-key]'));
  const langButtons = Array.from(document.querySelectorAll('.lang-btn[data-lang]'));
  const i18nNodes = Array.from(document.querySelectorAll('[data-i18n]'));
  const i18nHtmlNodes = Array.from(document.querySelectorAll('[data-i18n-html]'));
  const i18nAriaNodes = Array.from(document.querySelectorAll('[data-i18n-aria-label]'));
  const i18nTitleNodes = Array.from(document.querySelectorAll('[data-i18n-title]'));

  let config = null;
  let activeTab = null;
  let tabHost = '';
  let tabUsable = false;
  let contentReady = false;
  let pageStats = null;
  let rulesModalOpen = false;
  let sitesModalOpen = false;
  let resetArmed = false;
  let resetTimer = 0;
  let toastTimer = 0;
  let uiLang = 'zh';
  let lastRenderedLang = '';
  let statusState = null;
  let writeChain = Promise.resolve();
  let pendingWrites = 0;
  let extStatsTimer = 0;

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function runtimeLocale() {
    try {
      if (chrome && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {
        const locale = chrome.i18n.getUILanguage();
        if (locale) return locale;
      }
    } catch (err) {
      /* ignore */
    }
    try {
      return (typeof navigator !== 'undefined' && navigator.language) || '';
    } catch (err) {
      return '';
    }
  }

  function t(key, vars) {
    return QP.i18n.t(uiLang, key, vars);
  }

  function setText(node, value) {
    const s = String(value);
    if (node && node.textContent !== s) node.textContent = s;
  }

  /** 按当前配置语言刷新静态文案、标题、无障碍标签与语言按钮状态（语言未变时跳过重复写入）。 */
  function refreshLang(force) {
    uiLang = QP.i18n.resolveLang(config ? config.language : 'auto', runtimeLocale());
    if (!force && uiLang === lastRenderedLang) return;
    lastRenderedLang = uiLang;
    document.documentElement.lang = uiLang === 'en' ? 'en' : 'zh-CN';
    if (document.title !== t('docTitle')) document.title = t('docTitle');
    for (const node of i18nNodes) {
      const text = t(node.getAttribute('data-i18n'));
      if (text) setText(node, text);
    }
    for (const node of i18nHtmlNodes) {
      const html = t(node.getAttribute('data-i18n-html'));
      if (html && node.innerHTML !== html) node.innerHTML = html;
    }
    for (const node of i18nAriaNodes) {
      const label = t(node.getAttribute('data-i18n-aria-label'));
      if (label && node.getAttribute('aria-label') !== label) node.setAttribute('aria-label', label);
    }
    for (const node of i18nTitleNodes) {
      const title = t(node.getAttribute('data-i18n-title'));
      if (title && node.getAttribute('title') !== title) node.setAttribute('title', title);
    }
    for (const button of langButtons) {
      const active = button.getAttribute('data-lang') === uiLang;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.classList.toggle('is-active', active);
    }
  }

  function isHttpUrl(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }

  function hostOfUrl(url) {
    try {
      if (QP.hostFromUrl) return QP.hostFromUrl(url);
      const u = new URL(url);
      return /^https?:$/.test(u.protocol) ? String(u.hostname || '').toLowerCase() : '';
    } catch (err) {
      return '';
    }
  }

  function isSitePaused(cfg, host) {
    return !!(cfg && host && QP.isHostDisabled(cfg, host));
  }

  function setSwitch(button, checked) {
    if (button) button.setAttribute('aria-checked', checked ? 'true' : 'false');
  }

  function setBadge(text, kind) {
    if (!text) {
      el.siteBadge.hidden = true;
      if (el.siteBadge.textContent) el.siteBadge.textContent = '';
      return;
    }
    el.siteBadge.hidden = false;
    setText(el.siteBadge, text);
    const cls = 'badge' + (kind ? ' badge--' + kind : '');
    if (el.siteBadge.className !== cls) el.siteBadge.className = cls;
  }

  function renderStatusNote() {
    if (!statusState || !statusState.key) {
      el.statusNote.hidden = true;
      el.statusNote.textContent = '';
      el.statusNote.className = 'status-note';
      return;
    }
    el.statusNote.hidden = false;
    el.statusNote.textContent = t(statusState.key, statusState.vars);
    el.statusNote.className = 'status-note' + (statusState.isError ? ' is-error' : '');
  }

  function setStatusNoteState(state) {
    statusState = state && state.key ? state : null;
    renderStatusNote();
  }

  function showToast(text) {
    clearTimeout(toastTimer);
    el.toast.textContent = text;
    el.toast.hidden = false;
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 2000);
  }

  // ---------------------------------------------------------------------------
  // 与当前标签页的内容脚本通信
  // ---------------------------------------------------------------------------
  function sendToTab(message, timeoutMs) {
    return new Promise((resolve) => {
      if (!activeTab || typeof activeTab.id !== 'number') {
        resolve(null);
        return;
      }
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => finish(null), typeof timeoutMs === 'number' ? timeoutMs : 800);
      try {
        chrome.tabs.sendMessage(activeTab.id, message, (res) => {
          const err = chrome.runtime.lastError; // 读取一次，避免未处理错误
          if (err) finish(null);
          else finish(res || null);
        });
      } catch (err) {
        finish(null);
      }
    });
  }

  async function pingTab(timeoutMs) {
    const res = await sendToTab({ type: 'qp:ping' }, timeoutMs || 450);
    return !!(res && res.ok);
  }

  async function ensureContent() {
    if (!tabUsable || !activeTab || typeof activeTab.id !== 'number') return false;
    if (await pingTab(450)) {
      contentReady = true;
      return true;
    }
    if (!chrome.scripting || typeof chrome.scripting.executeScript !== 'function') return false;
    try {
      if (chrome.scripting.insertCSS) {
        await chrome.scripting.insertCSS({ target: { tabId: activeTab.id }, files: [CONTENT_CSS] });
      }
      await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: CONTENT_JS });
    } catch (err) {
      return false;
    }
    const started = Date.now();
    while (Date.now() - started < 1500) {
      await delay(110);
      if (await pingTab(350)) {
        contentReady = true;
        return true;
      }
    }
    return false;
  }

  async function requestStats(timeoutMs) {
    if (!contentReady) return null;
    const res = await sendToTab({ type: 'qp:getStats' }, timeoutMs || 900);
    return res && res.ok ? res : null;
  }

  async function connectContent() {
    if (!tabUsable) {
      contentReady = false;
      pageStats = null;
      return;
    }
    if (!config || !config.enabled) {
      contentReady = false;
      pageStats = null;
      return;
    }
    const ok = await ensureContent();
    if (!ok) {
      contentReady = false;
      pageStats = null;
      setStatusNoteState({ key: 'errorInject', isError: true });
      return;
    }
    setStatusNoteState(null);
    const stats = await requestStats(900);
    pageStats = stats || null;
  }

  // ---------------------------------------------------------------------------
  // 渲染
  // ---------------------------------------------------------------------------
  function render() {
    if (!config) return;
    const masterOn = !!config.enabled;
    el.app.classList.toggle('is-off', !masterOn);
    setSwitch(el.masterToggle, masterOn);
    el.masterToggle.title = t(masterOn ? 'masterTitleOn' : 'masterTitleOff');

    const usable = tabUsable;
    const pausedBySite = usable && isSitePaused(config, tabHost);

    // 当前站点卡片
    if (!usable) {
      setText(el.siteHost, tabHost || t('siteUnavailable'));
      el.siteHost.title = '';
      setBadge(t('badgeUnsupported'), 'off');
      el.siteDot.classList.add('is-off');
      el.siteToggle.disabled = true;
      setSwitch(el.siteToggle, false);
      el.pickBtn.disabled = true;
    } else {
      setText(el.siteHost, tabHost);
      el.siteHost.title = tabHost;
      el.siteToggle.disabled = !masterOn;
      setSwitch(el.siteToggle, !pausedBySite);
      if (pausedBySite) {
        setBadge(t('badgePaused'), 'off');
        el.siteDot.classList.add('is-off');
      } else if (!QP.hostHasDedicatedRules(tabHost)) {
        setBadge(t('badgeGeneric'), 'generic');
        el.siteDot.classList.remove('is-off');
      } else {
        setBadge(t('badgeDedicated'), '');
        el.siteDot.classList.remove('is-off');
      }
      el.pickBtn.disabled = !masterOn || pausedBySite || !contentReady;
    }

    // 本页已隐藏数量与摘要
    if (!masterOn) {
      setText(el.hiddenCount, '0');
      setText(el.activeSummary, t('summaryMasterOff'));
    } else if (!usable) {
      setText(el.hiddenCount, '0');
      setText(el.activeSummary, t('summaryUnsupportedHint'));
    } else if (pausedBySite) {
      setText(el.hiddenCount, '0');
      setText(el.activeSummary, t('summaryPaused'));
    } else if (!contentReady) {
      setText(el.hiddenCount, '—');
      setText(el.activeSummary, t('summaryNoConnection'));
    } else if (!pageStats) {
      setText(el.hiddenCount, '—');
      setText(el.activeSummary, t('summaryCounting'));
    } else {
      setText(el.hiddenCount, String(typeof pageStats.hidden === 'number' ? pageStats.hidden : 0));
      const parts = [t('summaryRules', { n: typeof pageStats.activeSelectors === 'number' ? pageStats.activeSelectors : 0 })];
      parts.push(t(config.network ? 'summaryNetOn' : 'summaryNetOff'));
      setText(el.activeSummary, parts.join(' · '));
    }

    // 过滤项目开关
    let onCount = 0;
    for (const button of toggles) {
      const key = button.getAttribute('data-key');
      const checked = !!config[key];
      if (checked) onCount += 1;
      setSwitch(button, checked);
      button.disabled = !masterOn;
    }
    if (!masterOn) setText(el.categorySummary, t('summaryMasterOff'));
    else if (onCount === CATEGORY_KEYS.length) setText(el.categorySummary, t('categoryAllOn'));
    else if (onCount === 0) setText(el.categorySummary, t('categoryAllOff'));
    else setText(el.categorySummary, t('categoryOnCount', { n: onCount, total: CATEGORY_KEYS.length }));

    for (const row of rows) {
      if (!masterOn) row.title = t('summaryMasterOff');
      else row.removeAttribute('title');
    }

    const ruleCount = QP.countCustomRuleLines(config.customRules || '');
    setText(el.rulesCount, String(ruleCount));
    const pausedCount = Array.isArray(config.disabledSites) ? config.disabledSites.length : 0;
    el.pausedCount.hidden = pausedCount === 0;
    setText(el.pausedCount, pausedCount > 99 ? '99+' : String(pausedCount));
    if (sitesModalOpen) renderPausedList();
    renderStatusNote();
  }

  function sendPageToast(text) {
    if (!text || !tabUsable || !activeTab || typeof activeTab.id !== 'number') return;
    sendToTab({ type: 'qp:toast', text }, 600);
  }

  // ---------------------------------------------------------------------------
  // 配置操作
  // ---------------------------------------------------------------------------
  async function saveAndRender(nextConfig) {
    config = await QP.saveConfig(QP.normalizeConfig(nextConfig));
    refreshLang();
    render();
    return config;
  }

  /**
   * 串行化配置写入：快速连续点击时，每次修改都基于上一次保存后的最新配置计算，
   * 既不会互相覆盖，也不会因为正在刷新统计而丢弃用户操作。
   */
  function updateConfig(mutator) {
    pendingWrites += 1;
    const run = async () => {
      const current = config || QP.normalizeConfig(null);
      const next = mutator(current);
      if (!next) return config;
      return saveAndRender(next);
    };
    const result = writeChain.then(run, run);
    writeChain = result.catch(() => {}).then(() => {
      pendingWrites -= 1;
    });
    return result;
  }

  async function refreshStats() {
    if (!config || !config.enabled || !tabUsable) {
      pageStats = null;
      render();
      return;
    }
    if (!contentReady) {
      await connectContent();
    } else {
      let stats = await requestStats(900);
      if (!stats) {
        // 旧统计可能已经过期：清空后尝试重连/补注入，避免继续展示上一次的数字。
        contentReady = false;
        pageStats = null;
        const ok = await ensureContent();
        if (ok) {
          setStatusNoteState(null);
          stats = await requestStats(900);
        } else {
          setStatusNoteState({ key: 'errorInject', isError: true });
        }
      }
      pageStats = stats || null;
    }
    render();
  }

  async function onMasterToggle() {
    if (!config) return;
    pageStats = null;
    setStatusNoteState(null);
    let enabledAfter = false;
    await updateConfig((cfg) => {
      enabledAfter = !cfg.enabled;
      return { ...cfg, enabled: enabledAfter };
    });
    if (enabledAfter) await connectContent();
    else contentReady = false;
    render();
    showToast(t(enabledAfter ? 'toastFilterOn' : 'toastFilterOff'));
    sendPageToast(t(enabledAfter ? 'pageFbMasterOn' : 'pageFbMasterOff'));
  }

  async function onCategoryToggle(key) {
    if (!config || !CATEGORY_KEYS.includes(key)) return;
    let nextState = null;
    await updateConfig((cfg) => {
      if (!cfg.enabled) return null;
      nextState = !cfg[key];
      return { ...cfg, [key]: nextState };
    });
    if (nextState === null) return;
    if (key === 'network') showToast(t(nextState ? 'toastNetworkOn' : 'toastNetworkOff'));
    await refreshStats();
    const nameKey = 'cat' + key.charAt(0).toUpperCase() + key.slice(1) + 'Name';
    sendPageToast(t(nextState ? 'pageFbCatOn' : 'pageFbCatOff', { name: t(nameKey) }));
  }

  async function onSiteToggle() {
    if (!config || !tabUsable || !tabHost) return;
    pageStats = null;
    let pausedBefore = false;
    let changed = false;
    await updateConfig((cfg) => {
      if (!cfg.enabled) return null;
      pausedBefore = isSitePaused(cfg, tabHost);
      changed = true;
      return QP.setHostDisabled(cfg, tabHost, !pausedBefore);
    });
    if (!changed) return;
    if (config.enabled) await refreshStats();
    else render();
    showToast(t(pausedBefore ? 'toastSiteResumed' : 'toastSitePaused'));
    sendPageToast(t(pausedBefore ? 'pageFbSiteOn' : 'pageFbSiteOff'));
  }

  async function onPickClick() {
    if (!config || !config.enabled || !tabUsable) return;
    const ok = await ensureContent();
    render();
    if (!ok) {
      showToast(t('toastPickFail'));
      return;
    }
    const res = await sendToTab({ type: 'qp:pickerStart' }, 900);
    if (res && res.ok) {
      window.close();
      return;
    }
    if (res && res.reason === 'site-disabled') showToast(t('toastPickSitePaused'));
    else if (res && res.reason === 'disabled') showToast(t('toastPickMasterOff'));
    else showToast(t('toastPickRetry'));
  }

  async function onLanguageClick(lang) {
    if (!config || (lang !== 'zh' && lang !== 'en')) return;
    if (config.language === lang) return;
    if (resetArmed) disengageReset();
    await updateConfig((cfg) => (cfg.language === lang ? null : { ...cfg, language: lang }));
    if (rulesModalOpen) updateRulesFeedback();
  }

  // ---------------------------------------------------------------------------
  // 自定义规则弹层
  // ---------------------------------------------------------------------------
  function disengageReset() {
    resetArmed = false;
    clearTimeout(resetTimer);
    el.resetBtn.textContent = t('resetBtn');
    el.resetBtn.classList.remove('is-armed');
  }

  function updateRulesFeedback() {
    const text = el.rulesInput.value || '';
    if (el.rulesCharCount) el.rulesCharCount.textContent = text.length + ' / ' + QP.AD_RULE_CUSTOM_MAX;
    const lines = QP.splitRuleText(text);
    const errors = [];
    const probe = document.createDocumentFragment();
    let ruleCount = 0;
    let activeCount = 0;
    for (let i = 0; i < lines.length; i += 1) {
      const parsed = QP.parseAdRuleLine(lines[i], uiLang);
      if (parsed.kind === 'error') {
        errors.push({ line: i + 1, error: parsed.error });
        continue;
      }
      if (parsed.kind !== 'hide' && parsed.kind !== 'allow') continue;
      try {
        probe.querySelector(parsed.selector);
      } catch (err) {
        errors.push({ line: i + 1, error: t('cssInvalid', { selector: parsed.selector.slice(0, 40) }) });
        continue;
      }
      ruleCount += 1;
      if (tabHost && QP.ruleAppliesToHost(parsed, tabHost)) activeCount += 1;
    }

    // 超出长度上限导致被截断时给出提示
    const stripped = lines.map((line) => line.trim()).filter((line) => line && !line.startsWith('!'));
    const unique = Array.from(new Set(stripped));
    const wanted = unique.join('\n');
    const normalized = QP.normalizeCustomRules(text);
    const truncated = normalized.length < wanted.length;

    el.rulesFeedback.textContent = '';
    if (errors.length) {
      el.rulesFeedback.className = 'feedback is-error';
      const head = document.createElement('div');
      head.textContent = t('feedbackErrorHead', { n: errors.length }) + (ruleCount ? t('feedbackErrorHeadMore', { n: ruleCount }) : '');
      el.rulesFeedback.appendChild(head);
      const list = document.createElement('ul');
      for (const item of errors.slice(0, 3)) {
        const li = document.createElement('li');
        li.textContent = t('feedbackLine', { n: item.line, msg: item.error });
        list.appendChild(li);
      }
      if (errors.length > 3) {
        const li = document.createElement('li');
        li.textContent = t('feedbackMoreErrors', { n: errors.length - 3 });
        list.appendChild(li);
      }
      el.rulesFeedback.appendChild(list);
      el.saveRules.disabled = true;
      return;
    }

    el.rulesFeedback.className = 'feedback is-ok';
    let summary = t('feedbackOk', { n: ruleCount });
    if (tabHost) summary += t('feedbackActive', { n: activeCount });
    if (truncated) summary += t('feedbackTruncated');
    el.rulesFeedback.textContent = summary;
    el.saveRules.disabled = false;
  }

  function openRulesModal() {
    if (!config) return;
    rulesModalOpen = true;
    disengageReset();
    el.rulesInput.value = config.customRules || '';
    updateRulesFeedback();
    el.modal.hidden = false;
    setTimeout(() => {
      try {
        el.rulesInput.focus();
        el.rulesInput.setSelectionRange(el.rulesInput.value.length, el.rulesInput.value.length);
      } catch (err) {
        /* ignore */
      }
    }, 0);
  }

  function closeRulesModal() {
    rulesModalOpen = false;
    disengageReset();
    el.modal.hidden = true;
    try {
      el.rulesBtn.focus();
    } catch (err) {
      /* ignore */
    }
  }

  async function onSaveRules() {
    if (!config || el.saveRules.disabled) return;
    const text = el.rulesInput.value || '';
    const compiled = QP.compileAdRules(QP.splitRuleText(text), uiLang);
    if (compiled.errors.length) {
      updateRulesFeedback();
      return;
    }
    const normalized = QP.normalizeCustomRules(text);
    await saveAndRender({ ...config, customRules: normalized });
    closeRulesModal();
    showToast(t('toastRulesSaved'));
    await refreshStats();
  }

  async function onResetClick() {
    if (!config) return;
    if (!resetArmed) {
      resetArmed = true;
      el.resetBtn.textContent = t('resetBtnArmed');
      el.resetBtn.classList.add('is-armed');
      clearTimeout(resetTimer);
      resetTimer = setTimeout(disengageReset, 3000);
      return;
    }
    disengageReset();
    await saveAndRender({ ...config, customRules: '' });
    closeRulesModal();
    showToast(t('toastRulesReset'));
    await refreshStats();
  }

  // ---------------------------------------------------------------------------
  // 已暂停站点管理弹层
  // ---------------------------------------------------------------------------
  function renderPausedList() {
    if (!config || !el.pausedList) return;
    const list = (Array.isArray(config.disabledSites) ? config.disabledSites : []).slice().sort();
    el.pausedList.textContent = '';
    for (const domain of list) {
      const li = document.createElement('li');
      li.className = 'paused-item';
      const span = document.createElement('span');
      span.className = 'paused-domain';
      span.textContent = domain;
      span.title = domain;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paused-restore';
      btn.setAttribute('data-domain', domain);
      btn.textContent = t('resumeSiteBtn');
      li.appendChild(span);
      li.appendChild(btn);
      el.pausedList.appendChild(li);
    }
    el.pausedEmpty.hidden = list.length > 0;
    el.resumeAllBtn.disabled = list.length === 0;
  }

  function openSitesModal() {
    if (!config) return;
    if (rulesModalOpen) closeRulesModal();
    sitesModalOpen = true;
    renderPausedList();
    el.sitesModal.hidden = false;
  }

  function closeSitesModal() {
    sitesModalOpen = false;
    el.sitesModal.hidden = true;
    try {
      el.sitesBtn.focus();
    } catch (err) {
      /* ignore */
    }
  }

  async function onPausedListClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('.paused-restore') : null;
    if (!btn || !config) return;
    const domain = btn.getAttribute('data-domain');
    await updateConfig((cfg) => ({
      ...cfg,
      disabledSites: (cfg.disabledSites || []).filter((d) => d !== domain),
    }));
    render();
    if (domain && domain === tabHost) await refreshStats();
  }

  async function onResumeAll() {
    if (!config) return;
    await updateConfig((cfg) => ({ ...cfg, disabledSites: [] }));
    render();
    if (tabUsable) await refreshStats();
  }

  function onInsertDomain() {
    if (!config || !el.rulesInput) return;
    const prefix = (tabHost ? (QP.getBaseDomain(tabHost) || tabHost) : '') + '##';
    const text = el.rulesInput.value || '';
    const start = typeof el.rulesInput.selectionStart === 'number' ? el.rulesInput.selectionStart : text.length;
    const end = typeof el.rulesInput.selectionEnd === 'number' ? el.rulesInput.selectionEnd : text.length;
    // 若光标不在行首，补一个换行，避免拼进上一条规则
    const needsBreak = start > 0 && text[start - 1] !== '\n';
    const insert = (needsBreak ? '\n' : '') + prefix;
    el.rulesInput.value = text.slice(0, start) + insert + text.slice(end);
    const caret = start + insert.length;
    el.rulesInput.focus();
    el.rulesInput.setSelectionRange(caret, caret);
    disengageReset();
    updateRulesFeedback();
  }

  // ---------------------------------------------------------------------------
  // 事件绑定与启动
  // ---------------------------------------------------------------------------
  el.masterToggle.addEventListener('click', onMasterToggle);
  el.siteToggle.addEventListener('click', onSiteToggle);
  el.pickBtn.addEventListener('click', onPickClick);
  el.rulesBtn.addEventListener('click', openRulesModal);
  el.modalClose.addEventListener('click', closeRulesModal);
  el.modalCancel.addEventListener('click', closeRulesModal);
  el.modal.addEventListener('click', (e) => {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-close') === '1') closeRulesModal();
  });
  el.rulesInput.addEventListener('input', () => {
    disengageReset();
    updateRulesFeedback();
  });
  el.saveRules.addEventListener('click', onSaveRules);
  el.resetBtn.addEventListener('click', onResetClick);
  el.sitesBtn.addEventListener('click', openSitesModal);
  el.sitesModalClose.addEventListener('click', closeSitesModal);
  el.sitesDoneBtn.addEventListener('click', closeSitesModal);
  el.resumeAllBtn.addEventListener('click', onResumeAll);
  el.pausedList.addEventListener('click', onPausedListClick);
  el.sitesModal.addEventListener('click', (e) => {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-close-sites') === '1') closeSitesModal();
  });
  el.insertDomainBtn.addEventListener('click', onInsertDomain);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rulesModalOpen) {
      e.preventDefault();
      closeRulesModal();
    } else if (e.key === 'Escape' && sitesModalOpen) {
      e.preventDefault();
      closeSitesModal();
    }
  });

  for (const button of toggles) {
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      onCategoryToggle(button.getAttribute('data-key'));
    });
  }
  for (const row of rows) {
    row.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.switch')) return;
      onCategoryToggle(row.getAttribute('data-key'));
    });
  }
  for (const button of langButtons) {
    button.addEventListener('click', () => {
      onLanguageClick(button.getAttribute('data-lang'));
    });
  }

  // 外部变更（如页面拾取器新增规则、其他窗口改语言/开关）实时同步到弹窗
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes || !changes[QP.CONFIG_KEY] || pendingWrites > 0) return;
    const next = QP.normalizeConfig(changes[QP.CONFIG_KEY].newValue);
    if (config && JSON.stringify(next) === JSON.stringify(config)) return;
    const prevRules = config ? config.customRules : null;
    const prevEnabled = config ? config.enabled : null;
    config = next;
    refreshLang();
    render();
    if (rulesModalOpen && prevRules !== next.customRules) {
      el.rulesInput.value = next.customRules || '';
      updateRulesFeedback();
    }
    if (prevEnabled !== next.enabled && !next.enabled) {
      contentReady = false;
      pageStats = null;
      render();
      return;
    }
    clearTimeout(extStatsTimer);
    extStatsTimer = setTimeout(() => {
      if (tabUsable && config && config.enabled) refreshStats();
    }, 180);
  });

  async function boot() {
    try {
      el.appVersion.textContent = 'v' + chrome.runtime.getManifest().version;
    } catch (err) {
      el.appVersion.textContent = '';
    }
    if (el.versionSep) el.versionSep.hidden = !el.appVersion.textContent;
    // 配置与当前标签页并行读取，缩短弹窗首屏就绪时间
    const [loadedCfg, tabsRes] = await Promise.all([
      QP.loadConfig().catch(() => QP.normalizeConfig(null)),
      new Promise((resolve) => {
        try {
          chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            void chrome.runtime.lastError;
            resolve(tabs || []);
          });
        } catch (err) {
          resolve([]);
        }
      }),
    ]);
    config = loadedCfg || QP.normalizeConfig(null);
    activeTab = tabsRes[0] || null;
    tabHost = activeTab && activeTab.url ? hostOfUrl(activeTab.url) : '';
    tabUsable = !!(activeTab && typeof activeTab.id === 'number' && tabHost && isHttpUrl(activeTab.url));
    refreshLang(true);
    render();
    if (tabUsable && config && config.enabled) await connectContent();
    render();
  }

  boot();
})();