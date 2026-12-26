/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter)
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 内置隐藏规则与「推广」文字标记。
 *
 * 规则由本项目自行整理：通用规则只使用语义明确的广告位命名与标准广告标记；
 * 站点规则只覆盖目标站点的结构性广告位（信息流 / 页面广告位 / 浮窗 / 播放页）。
 * 对外描述、弹窗文案与商店文案不列举站点名称。
 *
 * 分类：
 *   feed    信息流与搜索推广：推广卡片、搜索结果广告、带「广告 / 赞助」标记的内容
 *   display 页面广告位：横幅、侧栏、广告占位、联盟广告 iframe
 *   float   浮窗与弹窗：悬浮广告、弹窗、右下角推广浮层
 *   video   视频播放页推广：播放页周边推广、活动条与播放器广告浮层
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  const RULES = {
    // 信息流与搜索推广
    feed: [
      // ---- 通用：带明确“推广 / 赞助”语义的卡片 ----
      '##.sponsored-post',
      '##.promoted-post',
      '##.sponsored-card',
      '##.promoted-card',
      '##.sponsored-content',
      '##.promoted-content',
      '##[data-testid="ad-slot"]',
      '##[data-testid="ad-card"]',
      '##[data-testid="sponsored-post"]',
      '##[data-testid="promoted-post"]',
      '##[data-testid*="sponsored" i]',
      '##[data-testid*="promoted" i]',
      '##[data-testid="ad"]',
      '##[data-testid="ads"]',
      '##[data-testid="ad-item"]',
      '##[data-testid="ad-container"]',
      '##[data-testid="sponsored-card"]',
      '##[data-testid="promoted-card"]',
      // 通用：类名 token 以 sponsored- / promoted- 开头的推广卡片（含带后缀的变体）
      '##[class^="sponsored-" i]',
      '##[class*=" sponsored-" i]',
      '##[class^="sponsor-" i]',
      '##[class*=" sponsor-" i]',
      '##[class^="promoted-" i]',
      '##[class*=" promoted-" i]',
      '##[class^="native-ad" i]',
      '##[class*=" native-ad" i]',

      // ---- 视频 / 内容信息流 ----
      'bilibili.com##.brand-ad-list',
      'bilibili.com##.bili-dyn-ads',
      'bilibili.com##.gg-floor-module',
      'bilibili.com##.feed-card:has(.bili-video-card__info--ad)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__info--ad)',
      'bilibili.com##.feed-card:has(.bili-video-card__info--creative-ad)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__info--creative-ad)',
      'bilibili.com##.feed-card:has(.bili-video-card__stats > .bili-video-card__stats--text)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__stats > .bili-video-card__stats--text)',
      'bilibili.com##.feed-card:has(.bili-video-card__stats > .bili-video-card__stats--icon)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__stats > .bili-video-card__stats--icon)',
      'bilibili.com##.feed-card:has(.bili-video-card__stats--ad)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__stats--ad)',
      'bilibili.com##.feed-card:has(.bili-video-card__stats--ad-creative)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__stats--ad-creative)',
      'bilibili.com##.feed-card:has(.bili-video-card__info--rcmd-text)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__info--rcmd-text)',
      'bilibili.com##.feed-card:has(.bili-video-card__info--owner.disable-hover)',
      'bilibili.com##.bili-feed-card:has(.bili-video-card__info--owner.disable-hover)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__info--ad)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__stats--ad)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__stats--ad-creative)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__stats > .bili-video-card__stats--text)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__stats > .bili-video-card__stats--icon)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__info--rcmd-text)',
      'bilibili.com##.bili-video-card:has(.bili-video-card__info--owner.disable-hover)',
      'bilibili.com##.bili-video-card__wrap > a[href^="http"]:not([href*=".bilibili.com/"])',
      'search.bilibili.com##.video-list > div:has(.bili-video-card__info--ad)',
      'search.bilibili.com##.video-list > div:has(.bili-video-card__info--ad-creative)',
      'search.bilibili.com##.video-list > div:has(.bili-video-card__stats--ad)',
      'search.bilibili.com##.video-list > div:has(.bili-video-card__stats--ad-creative)',
      'search.bilibili.com##.video-list > div:has(.bili-video-card__stats > .bili-video-card__stats--text)',
      'bilibili.com##.recommended-swipe',

      'youtube.com##ytd-ad-slot-renderer',
      'youtube.com##ytd-in-feed-ad-layout-renderer',
      'youtube.com##ytd-banner-promo-renderer',
      'youtube.com##ytd-statement-banner-renderer',
      'youtube.com##ytd-brand-video-shelf-renderer',
      'youtube.com##ytd-brand-video-singleton-renderer',
      'youtube.com##ytd-display-ad-renderer',
      'youtube.com##ytd-promoted-sparkles-web-renderer',
      'youtube.com##ytd-promoted-video-renderer',
      'youtube.com##ytd-companion-slot-renderer',
      'youtube.com##ytd-action-companion-ad-renderer',
      'youtube.com##ytd-search-pyv-renderer',
      'youtube.com##ytd-rich-item-renderer:has(ytd-ad-slot-renderer)',
      'youtube.com##ytd-rich-item-renderer:has(ytd-in-feed-ad-layout-renderer)',
      'youtube.com##ytd-rich-item-renderer:has(ytd-display-ad-renderer)',
      'youtube.com##ytd-rich-item-renderer:has(ytd-promoted-sparkles-web-renderer)',
      'youtube.com##ytd-rich-section-renderer:has(ytd-statement-banner-renderer)',
      'youtube.com##ytd-rich-section-renderer:has(ytd-banner-promo-renderer)',
      'youtube.com##ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer)',

      'douyin.com##[data-e2e="feed-ad"]',
      'douyin.com##[data-e2e="ad-card"]',
      'douyin.com##[data-e2e*="feedAd"]',
      'douyin.com##[data-e2e*="ad-card"]',
      'douyin.com##[data-e2e*="adCard"]',

      // ---- 社交信息流：结构标记 + 运行时「推广 / 赞助」短标签识别 ----
      'x.com##article[data-testid="tweet"]:has([data-testid="adBadge"])',
      'x.com##div[data-testid="cellInnerDiv"]:has([data-testid="adBadge"])',
      'x.com##[data-testid="placementTracking"]:has([data-testid="adBadge"])',
      'twitter.com##article[data-testid="tweet"]:has([data-testid="adBadge"])',
      'twitter.com##div[data-testid="cellInnerDiv"]:has([data-testid="adBadge"])',
      'facebook.com##[data-pagelet^="FeedUnit"]:has([aria-label="Sponsored"])',
      'facebook.com##[data-pagelet^="FeedUnit"]:has([aria-label="赞助内容"])',
      'facebook.com##[data-pagelet^="FeedUnit"]:has([aria-label="Ad"])',
      'facebook.com##[role="article"]:has([aria-label="Sponsored"])',
      'facebook.com##[role="article"]:has([aria-label="赞助内容"])',

      // ---- 搜索 / 商品信息流 ----
      'taobao.com##[class*="doubleCardWrapper" i]:has(a[href*="click.simba.taobao.com"])',
      'taobao.com##[class*="itemWrapper" i]:has(a[href*="click.simba.taobao.com"])',
      'taobao.com##a[href*="click.simba.taobao.com"]',
      'tmall.com##[class*="doubleCardWrapper" i]:has(a[href*="click.simba.taobao.com"])',
      'tmall.com##[class*="itemWrapper" i]:has(a[href*="click.simba.taobao.com"])',

      'jd.com##li.gl-item:has(.p-promo-flag)',
      'jd.com##li.gl-item[data-ad]',
      'jd.com##.p-promo-flag',

      'pinduoduo.com##[class*="ad-card" i]',
      'pinduoduo.com##[class*="adCard"]',
      'pinduoduo.com##[class*="ad-item" i]',
      'yangkeduo.com##[class*="ad-card" i]',
      'yangkeduo.com##[class*="adCard"]',
      'yangkeduo.com##[class*="ad-item" i]',

      // ---- 搜索结果推广（只限定到具体搜索站点，其他页面不受影响） ----
      // 左侧结果区：带「广告」标记 / 推广属性 / 广告占位属性的顶层结果块，以及电商与软件推广模板
      'www.baidu.com###content_left > div:has(.ec-tuiguang)',
      'www.baidu.com###content_left > div:has(span[data-tuiguang])',
      'www.baidu.com###content_left > div:has([data-placeid])',
      'www.baidu.com###content_left > div:has([data-landurl])',
      'www.baidu.com###content_left .ecom-result',
      'www.baidu.com###content_left [data-placeid]',
      'www.baidu.com###content_left .result-op[tpl="pc-soft-accurate"]',
      'www.baidu.com##.ec-tuiguang',
      // 右侧栏：带「广告」标记的区块，以及右侧表格里的推广单元格
      'www.baidu.com###content_right > div:has(.ec-tuiguang)',
      'www.baidu.com###content_right > table > tbody > tr > td',
      // 另一家搜索引擎：顶部 / 底部 / 右侧商业推广容器与结果列表
      'www.so.com##.e-buss',
      'www.so.com##.spread',
      'www.so.com###so_kw-ad',
      'www.so.com###e_idea_pp',
      'www.so.com##ul[id^="e_idea_pp"]',
      'www.so.com###m-mohe-right',
      'www.so.com###side_wrap',
      // 360 搜索：结果流里的软件下载、小游戏、攻略等商业推广卡与推荐图文列表
      'www.so.com###mohe-softbox',
      'www.so.com###mohe-biu_software_test',
      'www.so.com###mohe-biu_360xiaoyouxi',
      'www.so.com###mohe-biu_3dmgame_strategy',
      'www.so.com##div.image-text-rich-list.inter',
      // 同类商业卡片：B2B 货源、软件下载、3C 导购；
      // 不直接隐藏 .g-card-layout：AI 回答、文库、地图等正常卡片也复用这个布局类
      'www.so.com###mohe-b2b_360',
      'www.so.com###mohe-biu_softbox',
      'www.so.com##.g-mohe[data-commerce]',

      // ---- 图片 / 模型站点信息流里的联盟广告位 ----
      'civitai.com##[data-testid*="ad-slot" i]',
      'civitai.com##[data-testid*="ad-container" i]',
      'civitai.red##[data-testid*="ad-slot" i]',
      'civitai.red##[data-testid*="ad-container" i]',
    ],

    // 页面广告位
    display: [
      // ---- 通用：明确的广告位命名 ----
      '##.ad-banner',
      '##.ads-banner',
      '##.ad-container',
      '##.ads-container',
      '##.ad-wrapper',
      '##.ads-wrapper',
      '##.ad-slot',
      '##.ad-unit',
      '##.ad-box',
      '##.ad-block',
      '##.ad-card',
      '##.ad-item',
      '##.ad-placeholder',
      '##.ad-leaderboard',
      '##.ad-sidebar',
      '##.ad-inline',
      '##.advert',
      '##.advertisement',
      '##.advertising',
      '##[class^="ad-banner"]',
      '##[class^="ad-container"]',
      '##[class^="ad-wrapper"]',
      '##[class^="ad-slot"]',
      '##[class^="ad-unit"]',
      '##[class^="advert"]',
      '##[class^="sponsor"]',
      '##[class*="advertisement"]',
      '##[id^="ad-banner"]',
      '##[id^="ad-container"]',
      '##[id^="ad-wrapper"]',
      '##[id^="ad-slot"]',
      '##[id^="ad-unit"]',
      '##[id^="advert"]',
      '##[id^="div-gpt-ad"]',

      // ---- 通用：标准广告位属性 / 联盟广告 iframe ----
      '##[data-ad]',
      '##[data-ad-slot]',
      '##[data-ad-client]',
      '##[data-ad-unit]',
      '##[data-ad-format]',
      '##[data-google-query-id]',
      '##[aria-label="Advertisement"]',
      '##ins.adsbygoogle',
      '##.adsbygoogle',
      '##[id^="google_ads_iframe"]',
      '##iframe[name^="google_ads_iframe"]',
      '##iframe[id^="aswift_"]',
      '##iframe[src*="doubleclick.net"]',
      '##iframe[src*="googlesyndication.com"]',
      '##iframe[src*="amazon-adsystem.com"]',
      '##iframe[src*="adnxs.com"]',
      '##iframe[src*="criteo"]',

      // ---- 通用：按 ad / ads 词边界匹配类名与 id ----
      // 只匹配独立 token（ad-*、ads-*、*-ad、* ad-* 等），不会命中 head-banner、download-card、address-book 等普通类名。
      // 同时排除属于「浮窗」或「视频播放页」分类的类名 / id，保证单独关闭对应分类时能恢复显示；也不隐藏 <a>/<button> 导航链接。
      '##[class^="ad-" i]:not([class*="ad-float" i]):not([class*="ad-floating" i]):not([class*="ad-overlay" i]):not([class*="ad-popup" i]):not([class*="ad-modal" i]):not([class*="ad-sticky" i]):not([class*="ad-interstitial" i]):not([class*="ad-player" i])',
      '##[class*=" ad-" i]:not([class*="ad-float" i]):not([class*="ad-floating" i]):not([class*="ad-overlay" i]):not([class*="ad-popup" i]):not([class*="ad-modal" i]):not([class*="ad-sticky" i]):not([class*="ad-interstitial" i]):not([class*="ad-player" i])',
      '##[class^="ads-" i]',
      '##[class*=" ads-" i]',
      '##[class^="ad_" i]',
      '##[class*=" ad_" i]',
      '##[class$="-ad" i]:not(a):not(button):not([class*="float-ad" i]):not([class*="popup-ad" i]):not([class*="player-ad" i]):not([class*="sticky-ad" i]):not([class*="interstitial-ad" i])',
      '##[class$="-ads" i]:not(a):not(button):not([class*="video-ads" i])',
      '##[class*="-ad " i]:not(a):not(button):not([class*="float-ad" i]):not([class*="popup-ad" i]):not([class*="player-ad" i]):not([class*="sticky-ad" i]):not([class*="interstitial-ad" i])',
      '##[class*="-ads " i]:not(a):not(button):not([class*="video-ads" i])',
      '##[id^="ad-" i]:not([id*="ad-float" i]):not([id*="ad-floating" i]):not([id*="ad-overlay" i]):not([id*="ad-popup" i]):not([id*="ad-modal" i]):not([id*="ad-sticky" i]):not([id*="ad-interstitial" i]):not([id*="ad-player" i])',
      '##[id^="ads-" i]',
      '##[id^="ad_" i]',
      '##[id$="-ad" i]:not(a):not(button):not([id*="float-ad" i]):not([id*="popup-ad" i]):not([id*="player-ad" i]):not([id*="sticky-ad" i]):not([id*="interstitial-ad" i])',
      '##[id$="-ads" i]:not(a):not(button):not([id*="video-ads" i])',
      '##.ads',

      // ---- 通用：中文拼音广告位命名 ----
      '##.guanggao',
      '##[class^="guanggao" i]',
      '##[class*=" guanggao" i]',
      '##[id^="guanggao" i]',

      // ---- 通用：常见广告位数据属性 ----
      '##[data-ad-placement]',
      '##[data-ad-position]',
      '##[data-ad-id]',
      '##[data-ad-name]',
      '##[data-ad-index]',
      '##[data-adunit]',
      '##[data-ad-slot-id]',
      '##[data-ad-unit-id]',

      // ---- 通用：更多常见广告联盟 iframe ----
      '##iframe[src*="taboola.com"]',
      '##iframe[src*="outbrain.com"]',
      '##iframe[src*="pos.baidu.com"]',
      '##iframe[src*="cpro.baidu.com"]',
      '##iframe[src*="gdt.qq.com"]',
      '##iframe[src*="e.qq.com"]',
      '##iframe[src*="adsterra"]',
      '##iframe[src*="propellerads"]',

      // ---- 页面级广告位 ----
      'youtube.com##ytd-masthead #masthead-ad',

      'taobao.com##.home-ad-banner',
      'taobao.com##.user-ad-banner-single',

      'jd.com##.ad-wrap',
      'jd.com##.promo_lk',
      'jd.com###J_promo_lk',

      'pinduoduo.com##[class*="ad-banner" i]',
      'pinduoduo.com##[class*="ad-container" i]',
      'pinduoduo.com##[class*="ad-slot" i]',
      'yangkeduo.com##[class*="ad-banner" i]',
      'yangkeduo.com##[class*="ad-container" i]',
      'yangkeduo.com##[class*="ad-slot" i]',

      'pixiv.net##.ad-frame-container',
      'pixiv.net##[id^="adsdk"]',
      'pixiv.net##iframe[name^="topbranding"]',
      'pixiv.net##div:has(> iframe[src*="ads-pixiv.net"])',
      'pixiv.net##div:has(> iframe[src*="doubleclick.net"])',
      'pixiv.net##div:has(> iframe[src*="googlesyndication.com"])',
      'pixiv.net##div:has(> iframe[src*="d.pixiv.org"])',
      'pixiv.net##li:has([id^="adsdk"])',

      'civitai.com##[class*="ad-banner" i]',
      'civitai.com##[class*="ad-container" i]',
      'civitai.com##[class*="ad-slot" i]',
      'civitai.com##[class*="ad-wrapper" i]',
      'civitai.com##div:has(> ins.adsbygoogle)',
      'civitai.com##div:has(> iframe[src*="doubleclick.net"])',
      'civitai.com##div:has(> iframe[src*="googlesyndication.com"])',
      'civitai.com##div:has(> [id^="google_ads_iframe"])',
      'civitai.red##[class*="ad-banner" i]',
      'civitai.red##[class*="ad-container" i]',
      'civitai.red##div:has(> ins.adsbygoogle)',

      // 模型分享站：用户实测选定的广告位结构（仅限定到对应域名；含转义方括号与 @ 的类名）
      'civitai.com##div.mb-3.min-h-\\[203px\\]',
      'civitai.com##div.MwXDNW_container > div:nth-of-type(1) > div.\\@container',
      'civitai.com##div.ad-r1g.relative > div',
      'civitai.com##div.ad-r1g.relative',
      'civitai.com##div.ad-r3g.relative > div',
      'civitai.com##div.ad-r3g.relative',
      'civitai.com##div.ad-r12r.relative',
      'civitai.com##div.ad-r344.relative',
      'civitai.com##div.ad-r3nk.relative',
      'civitai.red##div.mb-3.min-h-\\[203px\\]',
      'civitai.red##div.MwXDNW_container > div:nth-of-type(1) > div.\\@container',
      'civitai.red##div.ad-r1g.relative > div',
      'civitai.red##div.ad-r1g.relative',
      'civitai.red##div.ad-r3g.relative > div',
      'civitai.red##div.ad-r3g.relative',
      'civitai.red##div.ad-r12r.relative',
      'civitai.red##div.ad-r344.relative',
      'civitai.red##div.ad-r3nk.relative',

      'liblib.art##[class*="adBanner"]',
      'liblib.art##[class*="adContainer"]',
      'liblib.art##[class*="bannerAd"]',
      'liblib.art##[class*="ad-banner" i]',
      'liblib.art##[class*="ad-container" i]',
      'liblib.art##[class*="ad-slot" i]',
      'liblib.art##[data-ad]',
      'liblib.art##[data-testid*="ad-" i]',
      'liblibai.com##[class*="ad-banner" i]',
      'liblibai.com##[class*="ad-container" i]',
      'liblibai.com##[data-ad]',
      // 模型社区：用户实测选定的顶部活动横幅与固定页头；另附不依赖哈希后缀 / z-index 类名的兜底写法
      'liblib.art##div.usePinBanners_banners__0BtMt',
      'liblib.art##header.mantine-Header-root.z-\\[100\\]',
      'liblib.art##[class*="usePinBanners_banners"]',
      'liblib.art##header.mantine-Header-root:has([class*="usePinBanners_banners"])',
      'liblibai.com##[class*="usePinBanners_banners"]',
    ],

    // 浮窗与弹窗
    float: [
      '##[class*="popup-ad"]',
      '##[class*="ad-popup"]',
      '##[class*="float-ad"]',
      '##[class*="floating-ad"]',
      '##[class*="ad-float"]',
      '##[class*="ad-overlay"]',
      '##[id*="popup-ad"]',
      '##[id*="float-ad"]',
      '##[id*="floating-ad"]',
      '##[class^="ad-modal"]',
      '##[id^="ad-modal"]',
      '##[class*="popunder"]',
      '##[id*="popunder"]',
      '##[class*="interstitial-ad"]',
      '##[id*="interstitial-ad"]',
      '##[class^="sticky-ad" i]',
      '##[class*=" sticky-ad" i]',

      'bilibili.com##.palette-button-adcard',
      'bilibili.com##.pop-ad',
      'bilibili.com##.adcard',
      'bilibili.com##.adcard-content',
      'bilibili.com##.palette-button-wrap .adcard-content',
      'bilibili.com##.fixed-card:has(.palette-button-adcard)',
      'bilibili.com##.fixed-card:has(.adcard)',
      'bilibili.com##.fixed-card:has(.pop-ad)',
      'bilibili.com##.index-promote',
      'bilibili.com##.eva-banner',
      'bilibili.com##.eva-extension-body > .bili-video-card:has(.bili-video-card__info--ad)',
    ],

    // 视频播放页推广
    video: [
      '##.video-ads',
      '##.video-ad-overlay',
      '##[class*="player-ad"]',
      '##[id^="player-ad"]',
      '##[class^="video-ads" i]',
      '##[class*=" video-ads" i]',
      '##[id^="video-ads" i]',

      'bilibili.com##.ad-report',
      'bilibili.com##.ad-e1',
      'bilibili.com##.ad-f',
      'bilibili.com###slide_ad',
      'bilibili.com##.slide-ad',
      'bilibili.com##.video-page-game-card-small',
      'bilibili.com##.video-page-game-card',
      'bilibili.com##.video-page-special-card-small',
      'bilibili.com##.video-card-ad-small',
      'bilibili.com##.video-card-ad-small-inner',
      'bilibili.com##.strip-ad-stock',
      'bilibili.com##.strip-ad-stock-anchor',
      'bilibili.com##.activity-m-v1',
      'bilibili.com##.video-resource-list__item:has(.activity-m-v1)',
      'bilibili.com##.video-card-common:has(> .card-pic > a[href*="cm.bilibili.com"][data-target-url])',
      // 视频播放页下方的成对资源推广卡：用户实测补充；同时隐藏推广链接外层，避免留下可点击空白区域
      'bilibili.com##a.promo-banner > div.video-resource-card.video-resource-card--paired',
      'bilibili.com##.promo-banner',

      'youtube.com##.ytp-ad-module',
      'youtube.com##.ytp-ad-overlay-container',
      'youtube.com##.ytp-ad-overlay-slot',
      'youtube.com##.ytp-ad-image-overlay',
      'youtube.com##.ytp-ad-text-overlay',
      'youtube.com##.ytp-ad-player-overlay',
      'youtube.com##.ytp-ad-player-overlay-layout',
      'youtube.com##ytd-player-legacy-desktop-watch-ads-renderer',
    ],
  };

  // 运行时的“推广 / 赞助”短标签（仅精确匹配，并且必须落在合理的卡片 / 帖子容器里才会隐藏）。
  const GENERIC_LABELS = [
    '广告', '廣告', '赞助', '贊助', '赞助内容', '贊助內容', '推广', '推廣', '推广内容', '推廣內容',
    '商业推广', '商業推廣', '品牌赞助', '品牌贊助', '广告推广', '廣告推廣', '广告推荐', '廣告推薦',
    '赞助商', '贊助商',
    'sponsored', 'promoted', 'sponsored content', 'promoted content', 'sponsored post', 'promoted post',
    'paid partnership', 'advertisement', 'advertising',
  ];
  const SOCIAL_LABELS = Array.from(new Set([
    ...GENERIC_LABELS,
    'ad', 'ads', 'promoted by', 'paid partnership with', 'sponsored by',
    'anzeige', 'gesponsert', 'sponsorisé', 'publicité', 'publicidad', 'patrocinado', 'patrocinado por',
    'sponsorizzato', 'sponsorizzato da', 'promowane', 'reklama', 'реклама',
    'プロモーション', 'スポンサー', '광고', 'sponsrad', 'promotert', 'sponsoreret', 'sponsorlu', 'promowany',
  ]));

  // 收集规则里出现的专属域名，供弹窗显示「专属规则 / 通用规则」。
  const DEDICATED_DOMAINS = (function () {
    const set = new Set();
    for (const cat of Object.keys(RULES)) {
      for (const line of RULES[cat]) {
        const m = /^([^#]+?)(?:#@\?#|#@#|#\?#|##)/.exec(line);
        if (!m) continue;
        for (const part of m[1].split(',')) {
          const item = part.trim().replace(/^~/, '').toLowerCase();
          if (item && !item.includes('*')) set.add(item);
        }
      }
    }
    return Array.from(set).sort();
  })();

  function hostHasDedicatedRules(hostname) {
    if (typeof QP.hostMatchesDomain !== 'function') return false;
    return DEDICATED_DOMAINS.some((domain) => QP.hostMatchesDomain(hostname, domain));
  }

  function countBuiltinRules() {
    return Object.keys(RULES).reduce((sum, key) => sum + RULES[key].length, 0);
  }

  QP.BUILTIN_RULES = RULES;
  QP.SMART_LABELS = { generic: GENERIC_LABELS, social: SOCIAL_LABELS };
  QP.DEDICATED_DOMAINS = DEDICATED_DOMAINS;
  QP.hostHasDedicatedRules = hostHasDedicatedRules;
  QP.countBuiltinRules = countBuiltinRules;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);