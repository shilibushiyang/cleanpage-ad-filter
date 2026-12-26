/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter)
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 配置模型与 storage 读写。
 * normalizeConfig / isHostDisabled / setHostDisabled 为纯函数；
 * loadConfig / saveConfig 只在浏览器扩展环境中调用 chrome.storage.local。
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  const CONFIG_KEY = 'qp_config_v1';
  const VERSION = 1;
  const MAX_DISABLED_SITES = 500;
  const BOOL_KEYS = ['enabled', 'feed', 'display', 'float', 'video', 'network'];
  const LANGUAGES = ['auto', 'zh', 'en'];

  const DEFAULT_CONFIG = Object.freeze({
    version: VERSION,
    enabled: true, // 总开关
    feed: true, // 信息流与搜索推广
    display: true, // 页面广告位
    float: true, // 浮窗与弹窗
    video: true, // 视频播放页推广
    network: true, // 广告请求拦截
    language: 'auto', // 界面语言：auto 跟随浏览器 / zh / en
    disabledSites: [], // 暂停过滤的站点（主域名）
    customRules: '', // 自定义隐藏规则，一行一条
  });

  function normalizeLanguage(value) {
    const raw = String(value == null ? '' : value).trim().toLowerCase().replace(/_/g, '-');
    if (raw === 'zh' || raw.startsWith('zh-')) return 'zh';
    if (raw === 'en' || raw.startsWith('en-')) return 'en';
    return 'auto';
  }

  function pickBool(value, fallback) {
    return value === undefined || value === null ? fallback : !!value;
  }

  /** 把用户 / 导入数据里的站点条目规整成主域名；非法条目返回空字符串。 */
  function normalizeSiteInput(value) {
    if (typeof value !== 'string') return '';
    let raw = value.trim().toLowerCase();
    if (!raw) return '';
    if (raw.includes('://')) {
      try {
        raw = new URL(raw).hostname;
      } catch (err) {
        return '';
      }
    } else {
      raw = raw.split('/')[0].split('?')[0].split('#')[0];
      raw = raw.replace(/^\*\./, '').replace(/^\.+/, '');
      const bracket = raw.match(/^\[([^\]]+)\](?::\d+)?$/);
      if (bracket) raw = bracket[1];
      else raw = raw.replace(/:\d+$/, '');
    }
    raw = QP.normalizeHost ? QP.normalizeHost(raw) : raw;
    if (!raw) return '';
    if (QP.isValidDomain && !QP.isValidDomain(raw)) return '';
    return raw;
  }

  function fallbackNormalizeCustomRules(text) {
    const seen = new Set();
    const out = [];
    for (const line of String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('!') || seen.has(t)) continue;
      seen.add(t);
      out.push(t);
    }
    return out.join('\n').slice(0, 12000);
  }

  /** 把任意输入规整成完整、干净的配置对象（不修改原对象）。 */
  function normalizeConfig(input) {
    const cfg = input && typeof input === 'object' ? input : {};
    const result = { version: VERSION };

    for (const key of BOOL_KEYS) {
      result[key] = pickBool(cfg[key], DEFAULT_CONFIG[key]);
    }
    result.language = normalizeLanguage(cfg.language);

    const sites = [];
    const seenSites = new Set();
    for (const item of Array.isArray(cfg.disabledSites) ? cfg.disabledSites : []) {
      const site = normalizeSiteInput(item);
      if (!site || seenSites.has(site)) continue;
      seenSites.add(site);
      sites.push(site);
      if (sites.length >= MAX_DISABLED_SITES) break;
    }
    result.disabledSites = sites;

    if (typeof cfg.customRules === 'string') {
      result.customRules = typeof QP.normalizeCustomRules === 'function'
        ? QP.normalizeCustomRules(cfg.customRules)
        : fallbackNormalizeCustomRules(cfg.customRules);
    } else {
      result.customRules = '';
    }

    return result;
  }

  /** 当前 host 是否被站点暂停列表覆盖（命中主域名或子域名）。 */
  function isHostDisabled(config, hostname) {
    const site = QP.normalizeHost ? QP.normalizeHost(hostname) : String(hostname || '').toLowerCase();
    if (!site) return false;
    const list = config && Array.isArray(config.disabledSites) ? config.disabledSites : [];
    return list.some((domain) => (QP.hostMatchesDomain ? QP.hostMatchesDomain(site, domain) : site === domain || site.endsWith('.' + domain)));
  }

  /**
   * 切换当前 host 所属主域名的暂停状态，返回新的规整配置。
   * 暂停时写入主域名；恢复时把覆盖当前 host 的父子域名条目一并清掉。
   */
  function setHostDisabled(config, hostname, disabled) {
    const base = normalizeConfig(config);
    const host = QP.normalizeHost ? QP.normalizeHost(hostname) : String(hostname || '').toLowerCase();
    if (!host) return base;
    const siteKey = QP.getBaseDomain ? QP.getBaseDomain(host) : host;
    if (!siteKey || (QP.isValidDomain && !QP.isValidDomain(siteKey))) return base;

    const match = (a, b) => (QP.hostMatchesDomain ? QP.hostMatchesDomain(a, b) : a === b || a.endsWith('.' + b));
    let sites = base.disabledSites.slice();

    if (disabled) {
      sites = sites.filter((d) => !match(d, siteKey));
      if (!sites.includes(siteKey)) sites.push(siteKey);
    } else {
      sites = sites.filter((d) => !match(host, d) && !match(d, host) && !match(siteKey, d) && !match(d, siteKey));
    }

    base.disabledSites = sites;
    return normalizeConfig(base);
  }

  function hasStorage() {
    return typeof chrome !== 'undefined' && chrome && chrome.storage && chrome.storage.local;
  }

  async function loadConfig() {
    if (!hasStorage()) return normalizeConfig(null);
    try {
      const result = await chrome.storage.local.get(CONFIG_KEY);
      return normalizeConfig(result ? result[CONFIG_KEY] : null);
    } catch (err) {
      return normalizeConfig(null);
    }
  }

  async function saveConfig(config) {
    const normalized = normalizeConfig(config);
    if (hasStorage()) {
      await chrome.storage.local.set({ [CONFIG_KEY]: normalized });
    }
    return normalized;
  }

  function countCustomRuleLines(text) {
    let count = 0;
    for (const line of String(text == null ? '' : text).split(/\r?\n/)) {
      const t = line.trim();
      if (t && !t.startsWith('!')) count += 1;
    }
    return count;
  }

  QP.CONFIG_KEY = CONFIG_KEY;
  QP.CONFIG_VERSION = VERSION;
  QP.CONFIG_MAX_DISABLED_SITES = MAX_DISABLED_SITES;
  QP.CONFIG_BOOL_KEYS = BOOL_KEYS;
  QP.CONFIG_LANGUAGES = LANGUAGES;
  QP.DEFAULT_CONFIG = DEFAULT_CONFIG;
  QP.normalizeLanguage = normalizeLanguage;
  QP.normalizeSiteInput = normalizeSiteInput;
  QP.normalizeConfig = normalizeConfig;
  QP.isHostDisabled = isHostDisabled;
  QP.setHostDisabled = setHostDisabled;
  QP.loadConfig = loadConfig;
  QP.saveConfig = saveConfig;
  QP.countCustomRuleLines = countCustomRuleLines;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);