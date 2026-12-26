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
  };
  const toggles = Array.from(document.querySelectorAll('.js-toggle'));
  const rows = Array.from(document.querySelectorAll('.row[data-key]'));
  const langButtons = Array.from(document.querySelectorAll('.lang-btn[data-lang]'));

  let config = null;
  let activeTab = null;
  let tabHost = '';
  let tabUsable = false;
  let contentReady = false;
  let pageStats = null;
  let rulesModalOpen = false;
  let resetArmed = false;
  let resetTimer = 0;
  let toastTimer = 0;
  let uiLang = 'zh';
  let statusState = null;
  let writeChain = Promise.resolve();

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

  /** 按当前配置语言刷新静态文案、标题、无障碍标签与语言按钮状态。 */
  function refreshLang() {
    uiLang = QP.i18n.resolveLang(config ? config.language : 'auto', runtimeLocale());
    document.documentElement.lang = uiLang === 'en' ? 'en' : 'zh-CN';
    document.title = t('docTitle');
    for (const node of document.querySelectorAll('[data-i18n]')) {
      const key = node.getAttribute('data-i18n');
      const text = t(key);
      if (text) node.textContent = text;
    }
    for (const node of document.querySelectorAll('[data-i18n-html]')) {
      const key = node.getAttribute('data-i18n-html');
      const html = t(key);
      if (html) node.innerHTML = html;
    }
    for (const node of document.querySelectorAll('[data-i18n-aria-label]')) {
      const label = t(node.getAttribute('data-i18n-aria-label'));
      if (label) node.setAttribute('aria-label', label);
    }
    for (const node of document.querySelectorAll('[data-i18n-title]')) {
      const title = t(node.getAttribute('data-i18n-title'));
      if (title) node.setAttribute('title', title);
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
      el.siteBadge.textContent = '';
      return;
    }
    el.siteBadge.hidden = false;
    el.siteBadge.textContent = text;
    el.siteBadge.className = 'badge' + (kind ? ' badge--' + kind : '');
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
      el.siteHost.textContent = tabHost || t('siteUnavailable');
      el.siteHost.title = '';
      setBadge(t('badgeUnsupported'), 'off');
      el.siteDot.classList.add('is-off');
      el.siteToggle.disabled = true;
      setSwitch(el.siteToggle, false);
      el.pickBtn.disabled = true;
    } else {
      el.siteHost.textContent = tabHost;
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
      el.hiddenCount.textContent = '0';
      el.activeSummary.textContent = t('summaryMasterOff');
    } else if (!usable) {
      el.hiddenCount.textContent = '0';
      el.activeSummary.textContent = t('summaryUnsupportedHint');
    } else if (pausedBySite) {
      el.hiddenCount.textContent = '0';
      el.activeSummary.textContent = t('summaryPaused');
    } else if (!contentReady) {
      el.hiddenCount.textContent = '—';
      el.activeSummary.textContent = t('summaryNoConnection');
    } else if (!pageStats) {
      el.hiddenCount.textContent = '—';
      el.activeSummary.textContent = t('summaryCounting');
    } else {
      el.hiddenCount.textContent = String(typeof pageStats.hidden === 'number' ? pageStats.hidden : 0);
      const parts = [t('summaryRules', { n: typeof pageStats.activeSelectors === 'number' ? pageStats.activeSelectors : 0 })];
      parts.push(t(config.network ? 'summaryNetOn' : 'summaryNetOff'));
      el.activeSummary.textContent = parts.join(' · ');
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
    if (!masterOn) el.categorySummary.textContent = t('summaryMasterOff');
    else if (onCount === CATEGORY_KEYS.length) el.categorySummary.textContent = t('categoryAllOn');
    else if (onCount === 0) el.categorySummary.textContent = t('categoryAllOff');
    else el.categorySummary.textContent = t('categoryOnCount', { n: onCount, total: CATEGORY_KEYS.length });

    for (const row of rows) {
      if (!masterOn) row.title = t('summaryMasterOff');
      else row.removeAttribute('title');
    }

    const ruleCount = QP.countCustomRuleLines(config.customRules || '');
    el.rulesCount.textContent = String(ruleCount);
    renderStatusNote();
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
    const run = async () => {
      const current = config || QP.normalizeConfig(null);
      const next = mutator(current);
      if (!next) return config;
      return saveAndRender(next);
    };
    const result = writeChain.then(run, run);
    writeChain = result.catch(() => {});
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
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rulesModalOpen) {
      e.preventDefault();
      closeRulesModal();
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

  async function boot() {
    try {
      el.appVersion.textContent = 'v' + chrome.runtime.getManifest().version;
    } catch (err) {
      el.appVersion.textContent = '';
    }
    if (el.versionSep) el.versionSep.hidden = !el.appVersion.textContent;
    try {
      config = await QP.loadConfig();
    } catch (err) {
      config = QP.normalizeConfig(null);
    }
    refreshLang();
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tabs && tabs[0] ? tabs[0] : null;
    } catch (err) {
      activeTab = null;
    }
    tabHost = activeTab && activeTab.url ? hostOfUrl(activeTab.url) : '';
    tabUsable = !!(activeTab && typeof activeTab.id === 'number' && tabHost && isHttpUrl(activeTab.url));
    render();
    if (tabUsable && config && config.enabled) await connectContent();
    render();
  }

  boot();
})();