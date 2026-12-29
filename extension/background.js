/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter) —— 后台 Service Worker
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/* global QP, chrome */
importScripts('core/domains.js', 'core/config.js');

const RULESET_ID = 'network';
const RULE_ID_BASE = 1000; // 站点放行会话规则的 id 起点，避免与静态规则冲突（静态规则 id 从 1 起）
const ALLOW_RULE_PRIORITY = 1000;

const ignore = () => {};

function isNetworkAvailable() {
  return !!(chrome.declarativeNetRequest &&
    chrome.declarativeNetRequest.updateEnabledRulesets &&
    chrome.declarativeNetRequest.getEnabledRulesets &&
    chrome.declarativeNetRequest.getSessionRules &&
    chrome.declarativeNetRequest.updateSessionRules);
}

async function ensureDefaults() {
  try {
    const result = await chrome.storage.local.get(QP.CONFIG_KEY);
    if (!result || !result[QP.CONFIG_KEY]) {
      await chrome.storage.local.set({ [QP.CONFIG_KEY]: QP.normalizeConfig(null) });
    }
  } catch (err) {
    console.warn('[清页] 初始化默认配置失败：', err && err.message ? err.message : err);
  }
}

function allowRulesForSites(sites) {
  // requestDomains 只接受普通域名 / 常见主机名；IPv6 字面量会让整批会话规则更新失败，直接跳过。
  return (Array.isArray(sites) ? sites : [])
    .filter((site) => typeof site === 'string' && site && !site.includes(':'))
    .slice(0, QP.CONFIG_MAX_DISABLED_SITES)
    .map((site, index) => ({
      id: RULE_ID_BASE + index,
      priority: ALLOW_RULE_PRIORITY,
      action: { type: 'allowAllRequests' },
      condition: {
        requestDomains: [site],
        resourceTypes: ['main_frame', 'sub_frame'],
      },
    }));
}

function sessionSignature(rules) {
  return JSON.stringify((Array.isArray(rules) ? rules : [])
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((r) => ({
      id: r.id,
      priority: r.priority,
      action: r.action && r.action.type,
      domains: r.condition && r.condition.requestDomains,
      types: r.condition && r.condition.resourceTypes,
    })));
}

/**
 * 让 declarativeNetRequest 的启用状态与配置保持一致：
 *   - 总开关 / 广告请求拦截都开启时启用 static ruleset「network」；
 *   - 对 disabledSites 里的每个主域名加一条高优先级 allowAllRequests 会话规则，
 *     让该站点及其子域名的所有请求都绕过本扩展的广告请求拦截。
 */
async function syncNetworkRules(reason) {
  if (!isNetworkAvailable()) return;
  let config;
  try {
    const result = await chrome.storage.local.get(QP.CONFIG_KEY);
    config = QP.normalizeConfig(result ? result[QP.CONFIG_KEY] : null);
  } catch (err) {
    console.warn('[清页] 读取配置失败：', err && err.message ? err.message : err);
    return;
  }

  const shouldEnable = !!(config.enabled && config.network);

  try {
    const enabled = await chrome.declarativeNetRequest.getEnabledRulesets();
    const isEnabled = Array.isArray(enabled) && enabled.includes(RULESET_ID);
    if (shouldEnable && !isEnabled) {
      await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: [RULESET_ID], disableRulesetIds: [] });
    } else if (!shouldEnable && isEnabled) {
      await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: [], disableRulesetIds: [RULESET_ID] });
    }
  } catch (err) {
    console.warn('[清页] 更新静态规则集状态失败：', err && err.message ? err.message : err);
  }

  try {
    const existing = await chrome.declarativeNetRequest.getSessionRules();
    const desired = allowRulesForSites(config.disabledSites);
    if (sessionSignature(existing) !== sessionSignature(desired)) {
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: (Array.isArray(existing) ? existing : []).map((r) => r.id),
        addRules: desired,
      });
    }
  } catch (err) {
    console.warn('[清页] 更新站点放行规则失败：', err && err.message ? err.message : err);
  }
}

let syncChain = Promise.resolve();
function queueSync(reason) {
  syncChain = syncChain
    .then(() => syncNetworkRules(reason))
    .catch((err) => console.warn('[清页] 同步网络规则失败：', err && err.message ? err.message : err));
  return syncChain;
}

chrome.runtime.onInstalled.addListener(() => {
  ensureDefaults().then(() => queueSync('installed'));
});

chrome.runtime.onStartup.addListener(() => {
  queueSync('startup');
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes || !changes[QP.CONFIG_KEY]) return;
  queueSync('storage');
});

// 图标角标：显示当前标签页已隐藏的广告 / 推广元素数量（最多 99+）。
// 缓存每个标签页当前角标文字，相同数字不重复下发 IPC；颜色只设置一次。
const badgeTextCache = new Map();
const badgeStyledTabs = new Set();

function setTabBadge(tabId, count) {
  if (typeof tabId !== 'number') return;
  const safe = Math.max(0, Number(count) || 0);
  const text = safe > 99 ? '99+' : safe > 0 ? String(safe) : '';
  if (badgeTextCache.get(tabId) === text && (text || badgeStyledTabs.has(tabId))) return;
  try {
    if (badgeTextCache.get(tabId) !== text) {
      badgeTextCache.set(tabId, text);
      const pText = chrome.action.setBadgeText({ tabId, text });
      if (pText && typeof pText.catch === 'function') pText.catch(ignore);
    }
    if (!badgeStyledTabs.has(tabId)) {
      badgeStyledTabs.add(tabId);
      const pBg = chrome.action.setBadgeBackgroundColor({ tabId, color: '#0f766e' });
      if (pBg && typeof pBg.catch === 'function') pBg.catch(ignore);
      if (chrome.action.setBadgeTextColor) {
        const pFg = chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
        if (pFg && typeof pFg.catch === 'function') pFg.catch(ignore);
      }
    }
  } catch (err) {
    /* 标签页可能在调用前已关闭，忽略 */
  }
}

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    badgeTextCache.delete(tabId);
    badgeStyledTabs.delete(tabId);
  });
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== 'qp:pageStats') return;
  const tabId = sender && sender.tab && sender.tab.id;
  if (typeof tabId !== 'number') return;
  setTabBadge(tabId, msg.hidden);
});

// 页面开始新导航时清掉旧角标，避免从有广告计数的页面跳转后残留在不支持脚本的页面上。
if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo && changeInfo.status === 'loading') {
      // 导航强制清一次，并同步缓存，避免 SW 缓存与浏览器实际角标不一致。
      badgeTextCache.set(tabId, '');
      try {
        const p = chrome.action.setBadgeText({ tabId, text: '' });
        if (p && typeof p.catch === 'function') p.catch(ignore);
      } catch (err) { /* ignore */ }
    }
  });
}

// Service Worker 每次唤醒时都核对一次状态（函数内部先比较再更新，重复调用开销很小）。
queueSync('boot');