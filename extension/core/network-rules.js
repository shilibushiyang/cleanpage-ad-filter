/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter)
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 网络请求拦截规则（自行整理的少量规则；构建时生成 rules/network-rules.json）。
 *
 * 原则：
 *   1. 第三方常见广告投放 / 联盟广告域名，仅在第三方上下文（domainType: thirdParty）生效；
 *   2. 少量目标站点的第一方广告 / 广告统计路径，限定域名与路径；
 *   3. 不拦截 main_frame 导航，不拦截统计 / 登录 / 普通静态资源域名，避免影响页面正常功能。
 *
 * 浏览器内不直接加载本文件：由 tools/build.mjs 转成 declarativeNetRequest 静态规则集。
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  // 阻断的资源类型（不含 main_frame，不影响直接打开页面；allowAllRequests 例外规则会覆盖整帧）。
  const BLOCK_RESOURCE_TYPES = [
    'script', 'image', 'stylesheet', 'font', 'object',
    'xmlhttprequest', 'ping', 'media', 'sub_frame', 'other',
  ];

  // 第三方广告投放 / 广告联盟域名（只在第三方上下文生效）。
  const THIRD_PARTY_AD_HOSTS = [
    'doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'googletagservices.com',
    'adservice.google.com',
    '2mdn.net',
    'adnxs.com',
    'rubiconproject.com',
    'pubmatic.com',
    'criteo.com',
    'criteo.net',
    'taboola.com',
    'outbrain.com',
    'amazon-adsystem.com',
    'adsrvr.org',
    'casalemedia.com',
    'openx.net',
    'media.net',
    'moatads.com',
    'serving-sys.com',
    'smartadserver.com',
    'adform.net',
    'flashtalking.com',
    'adroll.com',
    'bidswitch.net',
    'sharethrough.com',
    'teads.tv',
    'spotxchange.com',
    'innovid.com',
    'tremorhub.com',
    '3lift.com',
    'gumgum.com',
    'smaato.net',
    'inmobi.com',
    'adfox.ru',
    'an.yandex.ru',
    'tanx.com',
    'ads-pixiv.net',
    'd.pixiv.org',
    'ads-twitter.com',
    'ads-api.twitter.com',
    'an.facebook.com',
    'pangolin-sdk-toutiao.com',
    'pangle.io',
    'advertising.com',
    'yieldmo.com',

    // 国内常见广告联盟 / 广告投放与点击统计（只在第三方上下文生效，不影响对应站点自身功能）
    'cpro.baidu.com',
    'cpro.baidustatic.com',
    'pos.baidu.com',
    'mobads.baidu.com',
    'eclick.baidu.com',
    'gdt.qq.com',
    'adsmind.gdtimg.com',
    'e.qq.com',
    'atanx.alicdn.com',
    'ad.weibo.com',
    'mediav.com',

    // 常见海外广告网络 / 弹窗与原生广告推荐（只在第三方上下文生效）
    'adsterra.com',
    'propellerads.com',
    'onclickads.net',
    'popads.net',
    'popcash.net',
    'adcash.com',
    'revcontent.com',
    'mgid.com',
    'zergnet.com',
    'zemanta.com',
    'lijit.com',
    'exoclick.com',
    'exosrv.com',
    'juicyads.com',
    'trafficjunky.com',
    'adnxs-simple.com',
    'yieldlab.net',
    'stickyadstv.com',
    'ads.yahoo.com',
  ];

  // 目标站点自己的广告接口 / 广告子域（限定域名或路径，不做全站拦截）。
  const SCOPED_BLOCKS = [
    { domain: 'cm.bilibili.com', urlFilter: '' },
    { domain: 'api.bilibili.com', urlFilter: '/x/ad/' },
    { domain: 'imp.pixiv.net', urlFilter: '' },
    { domain: 'youtube.com', urlFilter: '/pagead/' },
    { domain: 'youtube.com', urlFilter: '/api/stats/ads' },
    { domain: 'youtube.com', urlFilter: '/ptracking' },
  ];

  /**
   * 生成 declarativeNetRequest 规则数组。
   * @param {number} [startId=1]
   * @returns {object[]}
   */
  function buildDnrRules(startId = 1) {
    let id = startId;
    const rules = [];

    for (const domain of THIRD_PARTY_AD_HOSTS) {
      rules.push({
        id: id++,
        priority: 1,
        action: { type: 'block' },
        condition: {
          requestDomains: [domain],
          domainType: 'thirdParty',
          resourceTypes: BLOCK_RESOURCE_TYPES.slice(),
        },
      });
    }

    for (const item of SCOPED_BLOCKS) {
      const condition = {
        requestDomains: [item.domain],
        resourceTypes: ['script', 'image', 'xmlhttprequest', 'ping', 'sub_frame', 'other'],
      };
      if (item.urlFilter) condition.urlFilter = item.urlFilter;
      rules.push({
        id: id++,
        priority: 1,
        action: { type: 'block' },
        condition,
      });
    }

    return rules;
  }

  QP.NETWORK_RULES = {
    resourceTypes: BLOCK_RESOURCE_TYPES,
    thirdPartyHosts: THIRD_PARTY_AD_HOSTS,
    scopedBlocks: SCOPED_BLOCKS,
  };
  QP.buildDnrRules = buildDnrRules;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);