/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter)
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 域名工具（纯 JS、零依赖，可同时在扩展、Node 测试与未来桌面壳中使用）。
 * 只做最基本的 eTLD+1 推断，不联网、不依赖公共后缀列表。
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  // 常见的“二级后缀”：遇到这些后缀时，主域名取最后三段。
  const SECOND_LEVEL_SUFFIXES = new Set([
    'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn', 'ac.cn',
    'com.hk', 'net.hk', 'org.hk', 'edu.hk', 'gov.hk',
    'com.tw', 'net.tw', 'org.tw', 'edu.tw', 'gov.tw',
    'com.mo', 'net.mo', 'org.mo',
    'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk',
    'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp',
    'co.kr', 'ne.kr', 'or.kr', 're.kr',
    'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
    'co.nz', 'net.nz', 'org.nz', 'govt.nz',
    'com.sg', 'net.sg', 'org.sg', 'edu.sg', 'gov.sg',
    'com.my', 'net.my', 'org.my', 'edu.my', 'gov.my',
    'co.in', 'net.in', 'org.in', 'ac.in', 'gov.in',
    'com.br', 'net.br', 'org.br', 'gov.br',
    'com.mx', 'org.mx', 'gob.mx',
    'com.tr', 'net.tr', 'org.tr', 'gov.tr',
    'com.vn', 'net.vn', 'org.vn', 'gov.vn',
    'co.id', 'or.id', 'ac.id', 'go.id',
    'co.th', 'or.th', 'ac.th', 'go.th',
    'com.ph', 'net.ph', 'org.ph', 'gov.ph',
    'com.ua', 'net.ua', 'org.ua', 'gov.ua',
    'com.ru', 'net.ru', 'org.ru',
    'com.ar', 'net.ar', 'org.ar', 'gob.ar',
    'com.co', 'net.co', 'org.co', 'gov.co',
    'com.pe', 'net.pe', 'org.pe', 'gob.pe',
    'co.za', 'org.za', 'gov.za', 'ac.za',
    'com.eg', 'com.sa', 'com.pk', 'com.bd', 'com.ng',
    'co.il', 'org.il', 'ac.il', 'gov.il',
  ]);

  const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

  // 共享托管 / 博客平台：每个子域名都是不同站点，暂停时不能把整个平台一起暂停。
  const SHARED_HOSTING_SUFFIXES = new Set([
    'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'vercel.app',
    'netlify.app', 'web.app', 'firebaseapp.com', 'blogspot.com', 'appspot.com',
    'cloudfront.net', 'herokuapp.com', 'onrender.com', 'fly.dev', 'surge.sh',
    'neocities.org', 'wixsite.com', 'wordpress.com', 'tumblr.com',
  ]);

  /** 去掉空白、末尾的点、方括号；转小写。仅接受主机名，不解析 URL 路径。 */
  function normalizeHost(input) {
    let host = String(input == null ? '' : input).trim().toLowerCase();
    if (!host) return '';
    if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
    while (host.endsWith('.')) host = host.slice(0, -1);
    return host;
  }

  function isIpv4(host) {
    const parts = String(host || '').split('.');
    if (parts.length !== 4) return false;
    return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
  }

  function isIpv6(host) {
    return String(host || '').includes(':');
  }

  /** 是否是可用于 siteKey / 禁用列表的普通域名（允许 localhost 与 IP）。 */
  function isValidDomain(input) {
    const host = normalizeHost(input);
    if (!host || host.length > 253) return false;
    if (host === 'localhost' || isIpv4(host) || isIpv6(host)) return true;
    const labels = host.split('.');
    if (labels.length < 2) return false;
    return labels.every((label) => DOMAIN_LABEL_RE.test(label));
  }

  /** host 是否等于 domain 或为其子域名（按点边界，避免 notexample.com 误命中 example.com）。 */
  function hostMatchesDomain(hostname, domain) {
    const host = normalizeHost(hostname);
    const dom = normalizeHost(domain);
    if (!host || !dom) return false;
    return host === dom || host.endsWith('.' + dom);
  }

  /** 取主域名（例如 a.b.example.com.cn → example.com.cn）；IP / localhost 原样返回。 */
  function getBaseDomain(input) {
    const host = normalizeHost(input);
    if (!host) return '';
    if (host === 'localhost' || isIpv4(host) || isIpv6(host)) return host;
    const labels = host.split('.');
    if (labels.length <= 2) return host;
    const lastTwo = labels.slice(-2).join('.');
    if (SECOND_LEVEL_SUFFIXES.has(lastTwo) || SHARED_HOSTING_SUFFIXES.has(lastTwo)) return labels.slice(-3).join('.');
    return lastTwo;
  }

  /** 从 http(s) URL 中取 hostname；其它协议或非法 URL 返回空字符串。 */
  function hostFromUrl(url) {
    try {
      const u = new URL(String(url || ''));
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return normalizeHost(u.hostname);
    } catch (err) {
      return '';
    }
  }

  QP.normalizeHost = normalizeHost;
  QP.isValidDomain = isValidDomain;
  QP.hostMatchesDomain = hostMatchesDomain;
  QP.getBaseDomain = getBaseDomain;
  QP.hostFromUrl = hostFromUrl;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);