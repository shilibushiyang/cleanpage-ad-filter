/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter) —— 页面内容脚本
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/* global QP, chrome */
(function () {
  'use strict';

  if (globalThis.__QP_CONTENT_LOADED__) return;
  if (!globalThis.QP || !globalThis.QP.i18n) return;
  globalThis.__QP_CONTENT_LOADED__ = true;
  const QP = globalThis.QP;
  const HOST = String(location.hostname || '').toLowerCase();
  const IS_X = QP.hostMatchesDomain(HOST, 'x.com') || QP.hostMatchesDomain(HOST, 'twitter.com');
  const IS_FACEBOOK = QP.hostMatchesDomain(HOST, 'facebook.com');
  const IS_TAOBAO = QP.hostMatchesDomain(HOST, 'taobao.com') || QP.hostMatchesDomain(HOST, 'tmall.com');

  const STYLE_ID = 'qp-adblock-style';
  const PICKER_ID = 'qp-picker';
  const TOAST_ID = 'qp-toast';
  const HIDDEN_ATTR = 'data-qp-hidden';
  const SCAN_DELAY = 420;
  const LABEL_MAX_LEN = 32;
  const CATEGORY_KEYS = ['feed', 'display', 'float', 'video'];

  const EXCLUDED_ANCESTOR = 'nav, footer, [role="navigation"], [role="banner"], [role="contentinfo"], [role="dialog"], [contenteditable="true"], #' + PICKER_ID + ', #' + TOAST_ID + ', #' + STYLE_ID;
  const MAIN_ANCESTOR = 'main, [role="main"]';
  const POSITIVE_MARK_RE = /(card|post|item|result|goods|product|feed|list)/i;
  const NEGATIVE_MARK_RE = /(header|headline|title|meta|label|badge|tag|footer|toolbar|action|button|body|text|desc|content|image|img|pic|cover|avatar|price|name|author|user|info|summary|excerpt)/i;

  function normalizeLabel(text) {
    return String(text == null ? '' : text)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^[·•|:：\-–—]+|[·•|:：\-–—]+$/g, '')
      .trim()
      .toLowerCase();
  }

  function makeLabelSet(list) {
    return new Set((Array.isArray(list) ? list : []).map(normalizeLabel).filter(Boolean));
  }

  const GENERIC_LABEL_SET = makeLabelSet(QP.SMART_LABELS && QP.SMART_LABELS.generic);
  const SOCIAL_LABEL_SET = makeLabelSet(QP.SMART_LABELS && QP.SMART_LABELS.social);

  // 内置规则按分类惰性编译：暂停站点、总开关关闭或某类关闭时不编译对应规则，减少页面冷启动开销。
  const builtinByCat = {};
  function getBuiltinCompiled(cat) {
    if (!Object.prototype.hasOwnProperty.call(builtinByCat, cat)) {
      const lines = (QP.BUILTIN_RULES && QP.BUILTIN_RULES[cat]) || [];
      builtinByCat[cat] = QP.compileAdRules(lines).rules;
    }
    return builtinByCat[cat];
  }

  // ---------------------------------------------------------------------------
  // 状态
  // ---------------------------------------------------------------------------
  let config = QP.normalizeConfig(null);
  let active = false;
  let siteDisabled = false;
  let validSelectors = [];
  let combinedSelector = '';
  let cssText = '';
  let styleEl = null;
  let customStats = { total: 0, active: 0, errors: [] };
  let markerOwned = new Set();
  let lastReported = -1;
  let initialized = false;
  let configApplied = false;
  let lastVisualSig = '';
  let markersDirty = true;
  let markersScheduled = 0;
  let lastScanAt = 0;
  let lastCustomText = null;
  let lastCustomCompiled = null;
  const selectorValidCache = new Map();
  let scanTimer = 0;
  let observer = null;
  let domReadyBound = false;
  let storageBound = false;
  let visibilityBound = false;
  let initPromise = null;

  function extensionAlive() {
    try {
      return !!(chrome && chrome.runtime && chrome.runtime.id);
    } catch (err) {
      return false;
    }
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

  function currentLang() {
    return QP.i18n.resolveLang(config ? config.language : 'auto', runtimeLocale());
  }

  function tr(key, vars) {
    return QP.i18n.t(currentLang(), key, vars);
  }

  function queryAllSafe(selector, root) {
    try {
      return Array.from((root || document).querySelectorAll(selector));
    } catch (err) {
      return [];
    }
  }

  function isOwnUiElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === STYLE_ID || el.id === PICKER_ID || el.id === TOAST_ID) return true;
    try {
      return !!(el.closest && el.closest('#' + STYLE_ID + ', #' + PICKER_ID + ', #' + TOAST_ID));
    } catch (err) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // 外观过滤：规则计算 → 注入 <style>
  // ---------------------------------------------------------------------------
  function computeState(nextConfig) {
    const disabled = QP.isHostDisabled(nextConfig, HOST);
    const isActive = !!nextConfig.enabled && !disabled;
    if (!isActive) {
      return { active: false, siteDisabled: disabled, selectors: [], customStats: { total: 0, active: 0, errors: [] } };
    }

    const selectors = [];
    const seen = new Set();
    const push = (selector) => {
      if (!selector || seen.has(selector)) return;
      seen.add(selector);
      selectors.push(selector);
    };

    for (const cat of CATEGORY_KEYS) {
      if (!nextConfig[cat]) continue;
      for (const selector of QP.selectorsForHost(getBuiltinCompiled(cat), HOST)) push(selector);
    }

    const customText = nextConfig.customRules || '';
    if (lastCustomCompiled === null || customText !== lastCustomText) {
      lastCustomText = customText;
      lastCustomCompiled = QP.compileAdRules(QP.splitRuleText(customText));
    }
    const custom = lastCustomCompiled;
    const activeCustom = QP.selectorsForHost(custom.rules, HOST);
    for (const selector of activeCustom) push(selector);

    return {
      active: true,
      siteDisabled: disabled,
      selectors,
      customStats: {
        total: custom.rules.length,
        active: activeCustom.length,
        errors: custom.errors.map((e) => ({ line: e.line, error: e.error, text: e.text })),
      },
    };
  }

  function isSelectorValidFast(selector, fragment) {
    if (selectorValidCache.has(selector)) return selectorValidCache.get(selector);
    let ok = false;
    // CSS.supports 走原生解析器且不触碰 DOM，比逐条 querySelector 快得多；未通过时再用 Fragment 复核。
    if (globalThis.CSS && typeof globalThis.CSS.supports === 'function') {
      try { if (globalThis.CSS.supports('selector(' + selector + ')')) ok = true; } catch (err) { ok = false; }
    }
    if (!ok) {
      try {
        fragment.querySelector(selector);
        ok = true;
      } catch (err) {
        ok = false;
      }
    }
    if (selectorValidCache.size >= 2000) selectorValidCache.clear();
    selectorValidCache.set(selector, ok);
    return ok;
  }

  /** 验证 CSS 选择器语法；写错的自定义规则只会被跳过，不影响其余规则，结果带缓存。 */
  function filterValidSelectors(list) {
    const fragment = document.createDocumentFragment();
    const out = [];
    for (const selector of list) {
      if (isSelectorValidFast(selector, fragment)) out.push(selector);
    }
    return out;
  }

  function ensureStyle() {
    const parent = document.documentElement || document.head;
    if (!parent) return null;
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      parent.appendChild(el);
    }
    styleEl = el;
    return el;
  }

  function removeStyle() {
    const el = document.getElementById(STYLE_ID);
    if (el && el.parentNode) el.parentNode.removeChild(el);
    styleEl = null;
  }

  function applySelectors(selectors) {
    validSelectors = filterValidSelectors(selectors);
    if (!validSelectors.length) {
      combinedSelector = '';
      cssText = '';
      removeStyle();
      return;
    }
    combinedSelector = validSelectors.join(', ');
    cssText = QP.buildAdCss(validSelectors);
    const el = ensureStyle();
    if (el && el.textContent !== cssText) el.textContent = cssText;
  }

  // ---------------------------------------------------------------------------
  // 智能短标签识别（只认精确的「广告 / 赞助 / Sponsored / Promoted」等短标记）
  // ---------------------------------------------------------------------------
  function isVisible(el) {
    try {
      return !!el && typeof el.getBoundingClientRect === 'function' && el.getClientRects().length > 0;
    } catch (err) {
      return false;
    }
  }

  function getMarks(el) {
    let marks = '';
    try {
      marks = (el.getAttribute('data-testid') || '') + ' ' + Array.from(el.classList || []).join(' ');
    } catch (err) {
      marks = '';
    }
    return marks;
  }

  function isReasonableCard(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node === document.body || node === document.documentElement) return false;
    try {
      if (node.matches('main, [role="main"], nav, footer, [role="navigation"], [role="banner"], [role="contentinfo"], [role="dialog"]')) return false;
    } catch (err) {
      return false;
    }
    const rect = node.getBoundingClientRect();
    if (rect.width < 90 || rect.height < 30) return false;
    if (rect.width > 1100 && rect.height > 820) return false;
    const text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 4500) return false;
    if (!node.querySelector('a[href], img, video, picture, canvas')) return false;
    if (node.querySelectorAll('article').length >= 3) return false;
    let directCards = 0;
    for (const child of Array.from(node.children || [])) {
      try {
        if (child.matches('article, li, [role="article"]')) directCards += 1;
      } catch (err) {
        /* ignore */
      }
    }
    if (directCards > 1) return false;
    return true;
  }

  /** 从短标签往上找“卡片 / 帖子 / 列表项”容器；找不到合理容器就不隐藏。 */
  function resolveCardTarget(labelEl) {
    let node = labelEl.parentElement;
    for (let depth = 0; node && node !== document.body && node !== document.documentElement && depth < 9; depth += 1, node = node.parentElement) {
      try {
        if (node.matches(EXCLUDED_ANCESTOR)) return null;
        if (node.matches(MAIN_ANCESTOR)) return null; // 不要把整页主内容区当成卡片
      } catch (err) {
        /* ignore */
      }
      let isSemantic = false;
      try {
        isSemantic = node.matches('article, [role="article"], li');
      } catch (err) {
        isSemantic = false;
      }
      let markOk = false;
      if (!isSemantic) {
        const marks = getMarks(node);
        if (marks && POSITIVE_MARK_RE.test(marks) && !NEGATIVE_MARK_RE.test(marks)) markOk = true;
      }
      if ((isSemantic || markOk) && isReasonableCard(node)) return node;
    }
    return null;
  }

  function resolveXTarget(labelEl) {
    const trend = labelEl.closest('[data-testid="trend"]');
    if (trend) return isVisible(trend) ? trend : null;
    const article = labelEl.closest('article[data-testid="tweet"], article');
    if (!article) return null;
    const userName = labelEl.closest('[data-testid="User-Name"]');
    if (!userName) return null; // 只认用户名旁边的推广标记，正文里恰好写了 Ad / 广告 不算
    const cell = article.closest('[data-testid="cellInnerDiv"]');
    return cell || article;
  }

  function resolveFacebookTarget(labelEl) {
    const article = labelEl.closest('[role="article"]');
    if (!article) return null;
    if (labelEl.closest('[role="comment"]')) return null;
    return article;
  }

  function collectLabelTargets() {
    const targets = new Set();
    if (!active || !config.feed || !document.body) return targets;
    const labelSet = IS_X || IS_FACEBOOK ? SOCIAL_LABEL_SET : GENERIC_LABEL_SET;
    if (!labelSet.size) return targets;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const raw = node.nodeValue;
        if (!raw) return NodeFilter.FILTER_SKIP;
        const trimmed = raw.trim();
        if (!trimmed || trimmed.length > LABEL_MAX_LEN) return NodeFilter.FILTER_SKIP;
        const norm = normalizeLabel(trimmed);
        if (!norm || !labelSet.has(norm)) return NodeFilter.FILTER_SKIP;
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_SKIP;
        try {
          if (parent.closest('script, style, noscript, textarea, option, #' + PICKER_ID + ', #' + TOAST_ID)) return NodeFilter.FILTER_SKIP;
        } catch (err) {
          return NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let textNode;
    while ((textNode = walker.nextNode())) {
      const labelEl = textNode.parentElement;
      if (!labelEl || !isVisible(labelEl)) continue;
      const rect = labelEl.getBoundingClientRect();
      if (rect.width > 260 || rect.height > 64) continue;
      try {
        if (labelEl.closest(EXCLUDED_ANCESTOR)) continue;
      } catch (err) {
        continue;
      }

      let target = null;
      if (IS_X) target = resolveXTarget(labelEl);
      else if (IS_FACEBOOK) target = resolveFacebookTarget(labelEl);
      else target = resolveCardTarget(labelEl);

      if (target && target !== document.body && target !== document.documentElement && isVisible(target)) {
        targets.add(target);
      }
    }
    return targets;
  }

  /** 搜索结果里指向广告点击域名的链接：找到它所在的商品卡片整卡隐藏。 */
  function collectTaobaoLinkTargets() {
    const targets = new Set();
    if (!active || !IS_TAOBAO) return targets;
    const links = queryAllSafe('a[href*="click.simba.taobao.com"], a[href*="simba.taobao.com"]');
    for (const link of links) {
      // 不要求链接自身可见：它可能已被内置 CSS 规则隐藏，所在卡片仍需整卡处理
      if (!link || !link.isConnected) continue;
      let found = null;
      let node = link;
      for (let depth = 0; node && node !== document.body && node !== document.documentElement && depth < 8; depth += 1, node = node.parentElement) {
        try {
          if (node.matches(EXCLUDED_ANCESTOR)) break;
          if (node.matches(MAIN_ANCESTOR)) break;
        } catch (err) {
          break;
        }
        if (node === link) continue;
        const marks = getMarks(node);
        if (marks && POSITIVE_MARK_RE.test(marks) && !NEGATIVE_MARK_RE.test(marks) && isReasonableCard(node)) {
          found = node;
          break;
        }
      }
      targets.add(found || link);
    }
    return targets;
  }

  function hideMarker(el) {
    if (!el || el.nodeType !== 1) return;
    if (el.getAttribute(HIDDEN_ATTR) !== '1') el.setAttribute(HIDDEN_ATTR, '1');
  }

  function restoreMarker(el) {
    if (el && el.nodeType === 1 && el.hasAttribute(HIDDEN_ATTR)) el.removeAttribute(HIDDEN_ATTR);
  }

  function restoreAllMarkers() {
    for (const el of markerOwned) restoreMarker(el);
    markerOwned = new Set();
    for (const el of queryAllSafe('[' + HIDDEN_ATTR + '="1"]')) restoreMarker(el);
  }

  function setMarkerOwned(desired) {
    for (const el of Array.from(markerOwned)) {
      if (!desired.has(el) || !el.isConnected) restoreMarker(el);
    }
    for (const el of desired) hideMarker(el);
    markerOwned = desired;
  }

  function evaluateMarkers() {
    if (!active || !config.feed || !document.body) {
      restoreAllMarkers();
      return;
    }
    // 先临时还原自己加的隐藏标记，避免已隐藏的卡片在复扫时因不可见被漏判
    for (const el of markerOwned) restoreMarker(el);
    const desired = collectLabelTargets();
    for (const el of collectTaobaoLinkTargets()) desired.add(el);
    const cleaned = new Set();
    for (const el of desired) {
      if (!el || el.nodeType !== 1 || !el.isConnected) continue;
      if (el === document.body || el === document.documentElement) continue;
      if (isOwnUiElement(el)) continue;
      cleaned.add(el);
    }
    setMarkerOwned(cleaned);
  }

  // ---------------------------------------------------------------------------
  // 计数与角标
  // ---------------------------------------------------------------------------
  function countOutermost(elements) {
    let count = 0;
    for (const el of elements) {
      if (!el || el.nodeType !== 1 || !el.isConnected || isOwnUiElement(el)) continue;
      let nested = false;
      let parent = el.parentElement;
      while (parent) {
        if (elements.has(parent)) {
          nested = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (!nested) count += 1;
    }
    return count;
  }

  function computeHiddenCount() {
    if (!active) return 0;
    const matched = new Set();
    if (combinedSelector) {
      try {
        for (const el of document.querySelectorAll(combinedSelector)) {
          if (el.nodeType === 1) matched.add(el);
        }
      } catch (err) {
        for (const selector of validSelectors) {
          for (const el of queryAllSafe(selector)) matched.add(el);
        }
      }
    }
    for (const el of markerOwned) {
      if (el.isConnected) matched.add(el);
    }
    return countOutermost(matched);
  }

  function reportStats(force) {
    const count = computeHiddenCount();
    if (!force && count === lastReported) return count;
    lastReported = count;
    try {
      const maybe = chrome.runtime.sendMessage({ type: 'qp:pageStats', hidden: count });
      if (maybe && typeof maybe.catch === 'function') maybe.catch(() => {});
    } catch (err) {
      /* 扩展上下文失效时忽略 */
    }
    return count;
  }

  // ---------------------------------------------------------------------------
  // 元素拾取器：点击隐藏 · ↑ 扩大范围 · ↓ 缩小 · Esc / 右键取消
  // ---------------------------------------------------------------------------
  let picker = null;
  let toastTimer = 0;

  function cssEscape(value) {
    if (globalThis.CSS && typeof globalThis.CSS.escape === 'function') return globalThis.CSS.escape(String(value));
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (ch) => '\\' + ch);
  }

  function isUniqueSelector(selector) {
    try {
      return !!selector && document.querySelectorAll(selector).length === 1;
    } catch (err) {
      return false;
    }
  }

  function isStableClass(name) {
    if (!name || name.length > 60) return false;
    if (/^qp-/.test(name)) return false;
    if (/^(is-|has-|active$|hover$|focus$|selected$|open$|show$|hidden$|disabled$|on$)/i.test(name)) return false;
    return true;
  }

  function chainSelector(el, useNth) {
    const parts = [];
    let node = el;
    for (let depth = 0; node && node.nodeType === 1 && node !== document.documentElement && depth < 7; depth += 1) {
      if (node !== el && node.id && !/^qp-/.test(node.id)) {
        parts.unshift('#' + cssEscape(node.id));
        break;
      }
      let part = node.tagName.toLowerCase();
      const classes = Array.from(node.classList || []).filter(isStableClass).slice(0, 2);
      for (const c of classes) part += '.' + cssEscape(c);
      if (useNth) {
        const parent = node.parentElement;
        if (parent) {
          const sameTag = Array.from(parent.children).filter((sib) => sib.tagName === node.tagName);
          if (sameTag.length > 1) part += ':nth-of-type(' + (sameTag.indexOf(node) + 1) + ')';
        }
      }
      parts.unshift(part);
      const selector = parts.join(' > ');
      if (isUniqueSelector(selector)) return selector;
      node = node.parentElement;
    }
    return parts.join(' > ');
  }

  function buildElementSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el === document.body || el === document.documentElement) return '';
    if (el.id && !/^qp-/.test(el.id)) {
      const byId = '#' + cssEscape(el.id);
      if (isUniqueSelector(byId)) return byId;
    }
    const simple = chainSelector(el, false);
    if (simple && isUniqueSelector(simple)) return simple;
    const withNth = chainSelector(el, true);
    return withNth && isUniqueSelector(withNth) ? withNth : simple;
  }

  // 同类批量模式：优先使用稳定的结构类名，不依赖 :nth-of-type 或随机哈希类。
  function isGroupStableClass(name) {
    if (!isStableClass(name) || name.length > 42) return false;
    if (/^\d+$/.test(name) || /[0-9a-f]{8,}/i.test(name) || /\d{5,}/.test(name)) return false;
    if (/^(css|sc|style|emotion|tw)-[a-z0-9]{4,}$/i.test(name)) return false;
    return true;
  }

  function simpleClassSelector(el) {
    const tag = el.tagName.toLowerCase();
    const classes = Array.from(el.classList || []).filter(isGroupStableClass).slice(0, 3);
    return tag + classes.map((c) => '.' + cssEscape(c)).join('');
  }

  function buildGroupSelector(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return '';
    if (/^(main|nav|header|footer)$/i.test(el.tagName)) return '';
    const own = simpleClassSelector(el);
    // 只接受带类名的选择器，避免裸标签（如 div / p）一次匹配全站普通内容。
    if (own.includes('.') && !/^(div|span)$/i.test(el.tagName)) {
      try {
        const n = document.querySelectorAll(own).length;
        if (n > 0 && n <= 400) return own;
      } catch (err) { /* try parent below */ }
    } else if (own.includes('.')) {
      try {
        const n = document.querySelectorAll(own).length;
        if (n > 0 && n <= 400) return own;
      } catch (err) { /* fall through */ }
    }
    // 自身无稳定类名时向上找 1～3 层有稳定类名的父容器
    let p = el.parentElement;
    for (let d = 0; p && d < 3 && p !== document.body && p !== document.documentElement; d += 1, p = p.parentElement) {
      if (/^(main|nav|header|footer)$/i.test(p.tagName)) break;
      const cand = simpleClassSelector(p);
      if (!cand.includes('.')) continue;
      try {
        const n = document.querySelectorAll(cand).length;
        if (n > 0 && n <= 400) return cand;
      } catch (err) { /* ignore */ }
    }
    return '';
  }

  function getSafeGroupMatches(selector) {
    if (!selector || selector.length > 500 || selector.indexOf('.') < 0) return null;
    let matches = [];
    try {
      const list = document.querySelectorAll(selector);
      if (!list.length || list.length > 400) return null;
      for (const el of list) {
        if (!el || el.nodeType !== 1) return null;
        if (el === document.documentElement || el === document.body || isOwnUiElement(el)) return null;
        if (el.matches('main, [role="main"], nav, [role="navigation"], [role="dialog"]')) return null;
        matches.push(el);
      }
    } catch (err) {
      return null;
    }
    return matches;
  }

  function showToast(text) {
    const old = document.getElementById(TOAST_ID);
    if (old) old.remove();
    const el = document.createElement('div');
    el.id = TOAST_ID;
    el.setAttribute('role', 'status');
    el.textContent = text;
    (document.documentElement || document.body).appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      const node = document.getElementById(TOAST_ID);
      if (node) node.remove();
    }, 3200);
  }

  async function savePickedRule(selector) {
    const line = QP.getBaseDomain(HOST) + '##' + selector;
    const lang = currentLang();
    try {
      const parsed = QP.parseAdRuleLine(line, lang);
      if (parsed.kind !== 'hide') {
        return { added: false, line, error: true, message: parsed.error || QP.i18n.t(lang, 'ruleErrInvalid') };
      }
      const cfg = await QP.loadConfig();
      const exists = QP.splitRuleText(cfg.customRules).some((item) => item.trim() === line);
      if (exists) return { added: false, line };
      const current = cfg.customRules || '';
      const nextText = current ? current + '\n' + line : line;
      if (nextText.length > QP.AD_RULE_CUSTOM_MAX) {
        return { added: false, line, error: true, code: 'ruleErrLimit' };
      }
      cfg.customRules = nextText;
      const saved = await QP.saveConfig(cfg);
      const kept = QP.splitRuleText(saved.customRules).some((item) => item.trim() === line);
      if (!kept) return { added: false, line, error: true, code: 'ruleErrLimit' };
      applyConfig(saved);
      return { added: true, line };
    } catch (err) {
      return { added: false, line, error: true };
    }
  }

  function stopPicker() {
    if (!picker) return;
    const p = picker;
    picker = null;
    window.removeEventListener('mousemove', p.onMove, true);
    window.removeEventListener('click', p.onClick, true);
    window.removeEventListener('keydown', p.onKey, true);
    window.removeEventListener('contextmenu', p.onContext, true);
    if (p.root && p.root.parentNode) p.root.remove();
  }

  function startPicker() {
    if (picker || !document.documentElement) return;
    // 清理旧上下文（扩展重载）可能遗留的选取层
    for (const old of queryAllSafe('#' + PICKER_ID)) old.remove();

    const root = document.createElement('div');
    root.id = PICKER_ID;
    const bar = document.createElement('div');
    bar.className = 'qp-pk-bar';
    bar.textContent = tr('pickerBar');
    const box = document.createElement('div');
    box.className = 'qp-pk-box';
    box.style.display = 'none';
    const groupLayer = document.createElement('div');
    groupLayer.className = 'qp-pk-group-layer';
    const tip = document.createElement('div');
    tip.className = 'qp-pk-tip';
    tip.style.display = 'none';
    root.appendChild(groupLayer);
    root.appendChild(bar);
    root.appendChild(box);
    root.appendChild(tip);
    document.documentElement.appendChild(root);

    let base = null;
    let chain = [];
    let lift = 0;
    let target = null;
    let selector = '';
    let groupMode = false;
    let groupSafe = false;
    let groupCount = 0;
    const groupBoxes = [];

    const clearGroupBoxes = () => {
      while (groupBoxes.length) groupBoxes.pop().remove();
    };

    const renderGroupBoxes = (items) => {
      clearGroupBoxes();
      const max = Math.min(items.length, 80);
      for (let i = 0; i < max; i += 1) {
        const r = items[i].getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        const b = document.createElement('div');
        b.className = 'qp-pk-group-box';
        b.style.left = Math.max(0, r.left) + 'px';
        b.style.top = Math.max(0, r.top) + 'px';
        b.style.width = Math.max(2, r.width) + 'px';
        b.style.height = Math.max(2, r.height) + 'px';
        groupLayer.appendChild(b);
        groupBoxes.push(b);
      }
    };

    const update = () => {
      if (!chain.length) {
        target = null;
        selector = '';
        groupSafe = false;
        groupCount = 0;
        clearGroupBoxes();
        box.style.display = 'none';
        tip.style.display = 'none';
        bar.textContent = tr('pickerBarIdle');
        return;
      }
      const idx = Math.max(0, Math.min(lift, chain.length - 1));
      target = chain[idx];
      const rect = target.getBoundingClientRect();

      if (groupMode) {
        selector = buildGroupSelector(target);
        const matches = selector ? getSafeGroupMatches(selector) : null;
        groupSafe = !!matches;
        groupCount = matches ? matches.length : 0;
        box.style.display = 'block';
        box.style.left = Math.max(0, rect.left) + 'px';
        box.style.top = Math.max(0, rect.top) + 'px';
        box.style.width = Math.max(2, rect.width) + 'px';
        box.style.height = Math.max(2, rect.height) + 'px';
        if (matches) renderGroupBoxes(matches);
        else clearGroupBoxes();

        tip.style.display = 'block';
        tip.classList.toggle('is-warn', !groupSafe);
        const label = groupSafe
          ? tr('pickerGroupLabel', { count: groupCount, selector })
          : tr('pickerGroupUnsafe');
        const clipped = label.length > 110 ? label.slice(0, 108) + '…' : label;
        if (tip.textContent !== clipped) tip.textContent = clipped;
        const tipTop = rect.top > 44 ? rect.top - 30 : Math.min(window.innerHeight - 34, rect.bottom + 8);
        tip.style.left = Math.max(6, Math.min(window.innerWidth - 300, rect.left)) + 'px';
        tip.style.top = Math.max(6, tipTop) + 'px';
        bar.textContent = lift > 0 ? tr('pickerBarGroupLift', { n: lift }) : tr('pickerBarGroup');
        return;
      }

      clearGroupBoxes();
      tip.classList.remove('is-warn');
      selector = buildElementSelector(target);
      box.style.display = 'block';
      box.style.left = Math.max(0, rect.left) + 'px';
      box.style.top = Math.max(0, rect.top) + 'px';
      box.style.width = Math.max(2, rect.width) + 'px';
      box.style.height = Math.max(2, rect.height) + 'px';
      tip.style.display = 'block';
      const label = tr('pickerHideLabel', { selector: selector || target.tagName.toLowerCase() });
      const clipped = label.length > 96 ? label.slice(0, 94) + '…' : label;
      if (tip.textContent !== clipped) tip.textContent = clipped;
      const tipTop = rect.top > 44 ? rect.top - 28 : Math.min(window.innerHeight - 32, rect.bottom + 8);
      tip.style.left = Math.max(6, Math.min(window.innerWidth - 260, rect.left)) + 'px';
      tip.style.top = Math.max(6, tipTop) + 'px';
      bar.textContent = lift > 0 ? tr('pickerBarLift', { n: lift }) : tr('pickerBar');
    };

    const onMove = (e) => {
      if (!extensionAlive()) {
        stopPicker();
        return;
      }
      let el = null;
      try {
        el = document.elementFromPoint(e.clientX, e.clientY);
      } catch (err) {
        el = null;
      }
      if (el && el.closest && el.closest('#' + PICKER_ID)) return;
      if (!el || el === document.body || el === document.documentElement) {
        base = null;
        chain = [];
        lift = 0;
        update();
        return;
      }
      if (el === base) return;
      base = el;
      chain = [];
      for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) chain.push(n);
      if (lift > chain.length - 1) lift = Math.max(0, chain.length - 1);
      update();
    };

    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        stopPicker();
        return;
      }
      if (e.key === 'Tab' || (e.key && (e.key === 's' || e.key === 'S'))) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        groupMode = !groupMode;
        update();
        return;
      }
      if (!chain.length) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        lift = Math.min(chain.length - 1, lift + 1);
        update();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        lift = Math.max(0, lift - 1);
        update();
      }
    };

    const onClick = (e) => {
      if (!extensionAlive()) {
        stopPicker();
        return;
      }
      const useGroup = groupMode || e.shiftKey;
      const chosen = useGroup ? buildGroupSelector(target || base) : selector;
      if (!chosen) {
        if (!useGroup) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        showToast(tr('pickerGroupUnsafeToast'));
        return;
      }
      if (useGroup && !getSafeGroupMatches(chosen)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        showToast(tr('pickerGroupUnsafeToast'));
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      const matchedBefore = useGroup ? getSafeGroupMatches(chosen) : null;
      const countBefore = matchedBefore ? matchedBefore.length : 1;
      stopPicker();
      savePickedRule(chosen).then((res) => {
        if (res.error) {
          const lang = currentLang();
          const msg = res.code === 'ruleErrLimit'
            ? QP.i18n.t(lang, 'ruleErrLimit')
            : (res.message || QP.i18n.t(lang, 'retry'));
          showToast(tr('toastSaveFailed', { msg }));
        } else if (res.added) {
          if (useGroup) showToast(tr('toastGroupPickedSaved', { count: countBefore }));
          else showToast(tr('toastPickedSaved'));
        } else showToast(tr('toastRuleExists'));
      });
    };

    const onContext = (e) => {
      if (!picker) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      stopPicker();
    };

    picker = { root, onMove, onClick, onKey, onContext, refresh: update };
    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('contextmenu', onContext, true);
  }

  // ---------------------------------------------------------------------------
  // 配置应用与定时扫描
  // ---------------------------------------------------------------------------
  function refreshCurrentMarkers() {
    if (active && config.feed) evaluateMarkers();
    else restoreAllMarkers();
    markersDirty = false;
    lastScanAt = Date.now();
  }

  function ensureMarkersFresh() {
    if (!active || !config.feed) {
      if (markerOwned.size) restoreAllMarkers();
      markersDirty = false;
      return;
    }
    if (markersDirty) refreshCurrentMarkers();
  }

  function scheduleInitialMarkers() {
    if (markersScheduled || !active) return;
    const run = () => {
      markersScheduled = 0;
      if (!extensionAlive() || !active) return;
      ensureMarkersFresh();
      reportStats(false);
    };
    markersScheduled = setTimeout(run, document.readyState === 'loading' ? 80 : 24);
  }

  function visualSignature(c) {
    return [c.enabled, c.feed, c.display, c.float, c.video, c.customRules, QP.isHostDisabled(c, HOST) ? 1 : 0].join('\u0001');
  }

  function applyConfig(nextConfig) {
    const next = QP.normalizeConfig(nextConfig);
    const vsig = visualSignature(next);
    const unchangedVisual = configApplied && vsig === lastVisualSig;
    config = next;
    if (unchangedVisual) {
      // 仅界面语言等外观无关字段变化：无需重算选择器或扫描页面。
      if (picker && typeof picker.refresh === 'function') picker.refresh();
      return;
    }
    lastVisualSig = vsig;
    configApplied = true;
    const state = computeState(config);
    active = state.active;
    siteDisabled = state.siteDisabled;
    customStats = state.customStats;
    markersDirty = true;

    if (active) {
      // 首屏先同步注入 CSS（第一时间挡住广告，避免闪烁），标签遍历按场景立即或稍后执行。
      applySelectors(state.selectors);
      if (initialized) {
        refreshCurrentMarkers();
        reportStats(false);
      } else {
        scheduleInitialMarkers();
      }
      if (picker && typeof picker.refresh === 'function') picker.refresh();
    } else {
      validSelectors = [];
      combinedSelector = '';
      cssText = '';
      removeStyle();
      restoreAllMarkers();
      markersDirty = false;
      if (picker) stopPicker();
      reportStats(false);
    }
  }

  function scheduleScan(delay) {
    if (scanTimer || !initialized) return;
    // 突发 DOM 变化合并：距上次扫描太近时适当顺延，避免与首屏/操作扫描叠加。
    const elapsed = Date.now() - lastScanAt;
    const base = typeof delay === 'number' ? delay : SCAN_DELAY;
    const wait = lastScanAt && elapsed < 180 ? Math.max(base, 180 - elapsed + 60) : base;
    scanTimer = setTimeout(runScheduledScan, wait);
  }

  function runScheduledScan() {
    scanTimer = 0;
    if (!extensionAlive()) {
      if (observer) {
        try { observer.disconnect(); } catch (err) { /* ignore */ }
        observer = null;
      }
      return;
    }
    if (!active) return;
    ensureMarkersFresh();
    reportStats(false);
  }

  function isPossibleLabelText(value) {
    const raw = String(value || '');
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > LABEL_MAX_LEN) return false;
    const set = IS_X || IS_FACEBOOK ? SOCIAL_LABEL_SET : GENERIC_LABEL_SET;
    return set.has(normalizeLabel(trimmed));
  }

  function isRelevantMutation(m) {
    const target = m && m.target;
    if (!target || isOwnUiElement(target)) return false;
    if (target.parentElement && isOwnUiElement(target.parentElement)) return false;
    if (m.type === 'characterData') {
      // 时钟、计数器、进度文字每秒多次变动，但只有短文本且像广告标签时才需要重扫标签。
      return isPossibleLabelText(target.nodeValue);
    }
    if (m.type === 'childList') {
      const nodes = [];
      if (m.addedNodes) for (let i = 0; i < m.addedNodes.length; i += 1) nodes.push(m.addedNodes[i]);
      if (m.removedNodes) for (let i = 0; i < m.removedNodes.length; i += 1) nodes.push(m.removedNodes[i]);
      for (const n of nodes) {
        if (!n) continue;
        if (n.nodeType === 1) {
          if (isOwnUiElement(n)) continue;
          if (/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE)$/.test(n.tagName)) continue;
          return true;
        }
        if (n.nodeType === 3 && isPossibleLabelText(n.nodeValue)) return true;
      }
      return false;
    }
    return true;
  }

  function ensureObserver() {
    if (observer || !document.documentElement || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver((mutations) => {
      if (!active) return;
      for (const m of mutations) {
        if (isRelevantMutation(m)) {
          markersDirty = true;
          scheduleScan();
          return;
        }
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  function onDomReady() {
    if (!extensionAlive() || !active) return;
    if (validSelectors.length) {
      const el = ensureStyle();
      if (el && el.textContent !== cssText) el.textContent = cssText;
    }
    // 若解析期新增节点已把 markersDirty 置真，则在这里补齐一次；否则不重复扫整页。
    ensureMarkersFresh();
    reportStats(false);
  }

  function bindDomReady() {
    if (domReadyBound) return;
    domReadyBound = true;
    if (document.readyState === 'loading') {
      window.addEventListener('DOMContentLoaded', onDomReady, { once: true });
    }
    window.addEventListener('load', () => {
      if (active) scheduleScan(120);
    }, { once: true });
  }

  function bindStorage() {
    if (storageBound || !chrome.storage || !chrome.storage.onChanged) return;
    storageBound = true;
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes || !changes[QP.CONFIG_KEY]) return;
      if (!extensionAlive()) return;
      applyConfig(changes[QP.CONFIG_KEY].newValue);
    });
  }

  async function init() {
    bindDomReady();
    try {
      config = await QP.loadConfig();
    } catch (err) {
      config = QP.normalizeConfig(null);
    }
    applyConfig(config);
    initialized = true;
    bindStorage();
    ensureObserver();
    if (active && document.body) scheduleInitialMarkers();
    return true;
  }

  /** 消息兜底：只有 storage 推送不可用时才同步读取存储。 */
  async function syncConfigFromStorage() {
    if (storageBound) return;
    try {
      const fresh = await QP.loadConfig();
      if (JSON.stringify(fresh) !== JSON.stringify(config)) applyConfig(fresh);
    } catch (err) {
      /* ignore */
    }
  }

  // ---------------------------------------------------------------------------
  // 消息接口（弹窗 / 后台）
  // ---------------------------------------------------------------------------
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string' || msg.type.indexOf('qp:') !== 0) return;
    if (msg.type === 'qp:ping') {
      sendResponse({ ok: true, ready: initialized, host: HOST });
      return;
    }
    if (msg.type === 'qp:getStats') {
      initPromise.then(() => {
        if (!extensionAlive()) {
          sendResponse({ ok: false });
          return;
        }
        // CSS 与标记已由 applyConfig / MutationObserver 保持最新；这里只同步未推送的变更并统计数量。
        ensureMarkersFresh();
        const hidden = reportStats(false);
        sendResponse({
          ok: true,
          ready: initialized,
          hidden,
          host: HOST,
          active,
          siteDisabled,
          activeSelectors: validSelectors.length,
          markerCount: markerOwned.size,
          custom: customStats,
        });
      }).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (msg.type === 'qp:pickerStart') {
      initPromise.then(() => {
        if (!extensionAlive()) {
          sendResponse({ ok: false, reason: 'context' });
          return;
        }
        if (!active) {
          sendResponse({ ok: false, reason: siteDisabled ? 'site-disabled' : 'disabled' });
          return;
        }
        startPicker();
        sendResponse({ ok: !!picker });
      }).catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (msg.type === 'qp:toast') {
      const text = String(msg.text || '').trim().slice(0, 90);
      if (text) showToast(text);
      sendResponse({ ok: !!text });
      return false;
    }
  });

  initPromise = init().catch(() => {
    // 初始化异常时也标记就绪，避免弹窗一直停在“正在统计本页…”。
    try {
      initialized = true;
      bindStorage();
      ensureObserver();
      if (document.body) {
        refreshCurrentMarkers();
        reportStats(false);
      }
    } catch (err) {
      /* ignore */
    }
    return false;
  });
})();