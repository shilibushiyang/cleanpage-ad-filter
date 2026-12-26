/*
 * 清页 · 广告与干扰过滤 —— 离线 E2E 网页夹具
 *
 * 全部页面由本地 HTTPS 夹具服务提供（自签名测试证书，仅用于离线测试），通过 Edge 的
 * --host-resolver-rules 把测试域名映射到 127.0.0.1，因此不访问网络、不依赖真实站点登录态。
 * 使用 HTTPS 是因为部分测试主机会被浏览器 HSTS 预载强制升级，HTTP 夹具会直接报 SSL 协议错误。
 * 每个夹具只还原与内置规则 / 智能标记 / 网络拦截相关的最小结构，并搭配正常元素做误伤对照。
 */
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TLS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tls');
const TLS_KEY = fs.readFileSync(path.join(TLS_DIR, 'fixture-key.pem'));
const TLS_CERT = fs.readFileSync(path.join(TLS_DIR, 'fixture-cert.pem'));

const BASE_CSS = `
* { box-sizing: border-box; }
body { margin: 0; font-family: Arial, "Microsoft YaHei", sans-serif; background: #edf2f6; color: #17212b; }
.site-nav { display: flex; gap: 16px; align-items: center; height: 48px; padding: 0 20px; background: #fff; border-bottom: 1px solid #d7dee6; }
.site-nav a { display: inline-block; padding: 6px 10px; color: #17212b; }
.page { max-width: 1200px; margin: 0 auto; padding: 16px; }
.grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; align-items: start; }
.grid > * { display: block; min-height: 120px; background: #fff; border: 1px solid #cdd8e3; border-radius: 8px; padding: 10px; overflow: hidden; }
.grid > ytd-rich-item-renderer,
.grid > ytd-ad-slot-renderer,
.grid > ytd-in-feed-ad-layout-renderer,
.grid > ytd-banner-promo-renderer,
.grid > ytd-display-ad-renderer,
.grid > ytd-promoted-sparkles-web-renderer,
.grid > ytd-statement-banner-renderer,
.grid > ytd-rich-section-renderer,
.grid > .ytp-ad-overlay-container,
.grid > .video-ads { display: block; min-height: 70px; }
.thumb { display: block; width: 100%; height: 72px; border-radius: 6px; background: linear-gradient(135deg, #c7d9ec, #e3edf7); }
h3 { margin: 8px 0 4px; font-size: 15px; }
p { margin: 4px 0; font-size: 13px; line-height: 1.5; }
.banner { min-height: 72px; margin: 12px 0; background: #fff3cd; border: 1px solid #f0d58c; border-radius: 8px; padding: 12px; }
iframe { display: block; border: 1px solid #bbb; }
ul.plain { list-style: none; padding: 0; margin: 12px 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
ul.plain > li { display: block; min-height: 120px; background: #fff; border: 1px solid #cdd8e3; border-radius: 8px; padding: 10px; overflow: hidden; }
.x-cell, .fb-article { min-height: 120px; background: #fff; border: 1px solid #cdd8e3; border-radius: 8px; padding: 10px; margin: 10px 0; }
.x-cell article, .fb-article { display: block; min-height: 100px; }
.flex-row { display: flex; gap: 12px; }
`;

function pageHtml(key, title, body, extraCss = '') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>${BASE_CSS}${extraCss}</style>
</head>
<body>
${body}
</body>
</html>`;
}

const FIXTURES = {
  example: {
    host: 'www.example.com',
    html: (p) => pageHtml('example', '示例站点 · 夹具', `
<nav class="site-nav" id="ex-nav">
  <a href="/">首页</a>
  <a href="/ad" id="ex-nav-ad">广告</a>
  <a href="/about" id="ex-nav-about">关于</a>
</nav>
<main class="page" id="ex-main">
  <div class="banner sponsored-post" id="ex-sponsored">赞助帖子</div>
  <div class="banner ad-banner" id="ex-banner">横幅广告</div>
  <div class="banner float-ad" id="ex-float">浮窗广告</div>
  <div class="banner ad-overlay" id="ex-overlay">遮罩广告</div>
  <div class="banner video-ads" id="ex-video">视频广告</div>
  <div class="banner my-custom-box" id="ex-custom">自定义隐藏目标</div>
  <div class="banner global-custom-box" id="ex-global-custom">全局自定义隐藏目标</div>
  <div class="banner pick-target" id="ex-pick-target" style="min-height:80px;background:#fff3cd;border:1px solid #f0d58c;border-radius:8px;margin:12px 0;padding:12px;">待拾取目标</div>
  <div class="grid">
    <div class="content-card" id="ex-normal">
      <a href="/article/1"><span class="thumb"></span></a>
      <h3>正常内容卡片</h3>
      <p>这是一段普通内容，里面提到广告两个字但不应该被隐藏。</p>
    </div>
    <article class="search-card" id="ex-label-card">
      <a href="/article/2"><span class="thumb"></span></a>
      <div>带广告标记的普通卡片</div>
      <span id="ex-label">广告</span>
    </article>
    <article class="content-card" id="ex-label-en">
      <a href="/article/3"><span class="thumb"></span></a>
      <div>带英文标记的内容</div>
      <span id="ex-label-en-text">Paid partnership</span>
    </article>
    <div class="content-card" id="ex-label-trap">
      <span>广告位招租</span>
      <a href="/article/4"><span class="thumb"></span></a>
      <p>广告位招租不是精确短标签，不应当被隐藏。</p>
    </div>
    <div class="content-card" id="ex-short-text">
      <a href="/article/5"><span class="thumb"></span></a>
      <p>只有普通文字。</p>
    </div>
    <div class="content-card" id="ex-dialog-wrap">
      <div role="dialog"><span>广告</span><p>对话框里的广告文字不是推广卡片，不应隐藏外层内容。</p></div>
    </div>
  </div>
  <script src="https://www.example.com:{{PORT}}/normal.js"></script>
</main>
`),
  },

  bilibili: {
    host: 'www.bilibili.com',
    html: () => pageHtml('bilibili', '视频站 · 夹具', `
<nav class="site-nav" id="bili-nav">
  <a href="/">首页</a>
  <a href="/v/ad" id="bili-nav-ad">广告</a>
  <a href="/v/dynamic">动态</a>
</nav>
<main class="page" id="bili-main">
  <div class="recommended-swipe banner" id="bili-swipe"><span class="thumb"></span><p>滚动大屏活动轮播</p></div>
  <div class="grid">
    <div class="feed-card normal" id="bili-normal">
      <div class="bili-video-card">
        <div class="bili-video-card__wrap"><a href="https://www.bilibili.com/video/BV1normal"><span class="thumb"></span></a></div>
        <h3>正常视频标题</h3>
        <div class="bili-video-card__stats">
          <span class="bili-video-card__stats--left"><span class="bili-video-card__stats--item">12万播放</span></span>
          <span class="bili-video-card__stats__duration">03:21</span>
        </div>
      </div>
    </div>

    <div class="feed-card old-ad" id="bili-old">
      <div class="bili-video-card">
        <div class="bili-video-card__wrap"><a href="https://www.bilibili.com/video/BV1old"><span class="thumb"></span></a></div>
        <h3>旧版广告卡片</h3>
        <span class="bili-video-card__info--ad">广告</span>
      </div>
    </div>

    <div class="feed-card new-ad" id="bili-new">
      <div class="bili-video-card">
        <div class="bili-video-card__wrap"><a href="https://www.bilibili.com/video/BV1new"><span class="thumb"></span></a></div>
        <h3>新版广告卡片</h3>
        <div class="bili-video-card__stats"><span class="bili-video-card__stats--text">广告</span></div>
      </div>
    </div>

    <div class="feed-card stats-ad" id="bili-stats-ad">
      <div class="bili-video-card">
        <span class="bili-video-card__stats--ad">广告</span>
        <h3>统计角标广告</h3>
        <a href="https://www.bilibili.com/video/BV1stats"><span class="thumb"></span></a>
      </div>
    </div>

    <div class="bili-video-card standalone-ad" id="bili-standalone">
      <span class="bili-video-card__info--ad">广告</span>
      <a href="https://www.bilibili.com/video/BV1standalone"><span class="thumb"></span></a>
      <h3>没有外层卡片的广告</h3>
    </div>

    <div class="bili-video-card__wrap" id="bili-ext-wrap">
      <a id="bili-ext-link" href="https://external.example/promo"><span class="thumb"></span>外部链接</a>
    </div>

    <div class="bili-video-card__wrap" id="bili-local-wrap">
      <a id="bili-local-link" href="https://www.bilibili.com/video/BV1local"><span class="thumb"></span>站内链接</a>
    </div>

    <div class="search-card" id="bili-label-card">
      <a href="https://www.bilibili.com/video/BV1label"><span class="thumb"></span></a>
      <div>带广告标签的卡片</div>
      <span>广告</span>
    </div>

    <div class="feed-card" id="bili-mention">
      <div class="bili-video-card">
        <a href="https://www.bilibili.com/video/BV1mention"><span class="thumb"></span></a>
        <h3>正常内容介绍</h3>
        <p>这是一段普通视频简介，里面提到广告但并不是广告卡片。</p>
      </div>
    </div>

    <div class="feed-card" id="bili-normal-rcmd">
      <div class="bili-video-card">
        <a href="https://www.bilibili.com/video/BV1rcmd"><span class="thumb"></span></a>
        <h3>普通推荐视频</h3>
        <span class="bili-video-card__info--owner">普通作者</span>
      </div>
    </div>
  </div>

  <div class="banner ad-banner" id="bili-banner-display">横幅广告位</div>
  <div class="banner index-promote" id="bili-banner-home">首页广告横幅</div>

  <div class="fixed-card banner" id="bili-fixed-ad">
    <div class="palette-button-adcard">查看详情</div>
    <div class="adcard">广告浮窗</div>
  </div>
  <div class="fixed-card banner" id="bili-fixed-normal">
    <div class="palette-button">正常浮窗按钮</div>
  </div>

  <div class="banner ad-report" id="bili-ad-report">播放页广告位</div>
  <div class="banner video-page-game-card" id="bili-game-card">游戏推广卡</div>
  <div class="banner video-resource-list__item" id="bili-activity-item"><div class="activity-m-v1">活动条</div></div>
  <div class="banner" id="bili-player-wrap"><div class="ytp-ad-overlay-container" id="bili-player-overlay">播放器浮层广告</div></div>
  <div class="banner video-resource-list" id="bili-promo-list">
    <a class="promo-banner" id="bili-promo-paired" href="https://www.bilibili.com/video/BV1promo">
      <div class="video-resource-card video-resource-card--paired" id="bili-promo-card"><span class="thumb"></span><h3>播放页下方成对资源推广卡</h3></div>
    </a>
  </div>
  <div class="banner" id="bili-resource-normal-wrap">
    <a class="resource-link" id="bili-resource-normal-link" href="https://www.bilibili.com/video/BV1res"><div class="video-resource-card" id="bili-resource-normal-card"><span class="thumb"></span><h3>普通视频资源卡</h3></div></a>
  </div>

  <script src="https://www.bilibili.com:{{PORT}}/normal.js"></script>
  <script src="https://doubleclick.net:{{PORT}}/ad.js"></script>
  <script src="https://api.bilibili.com:{{PORT}}/x/ad/list"></script>
</main>
`),
  },

  youtube: {
    host: 'www.youtube.com',
    html: () => pageHtml('youtube', '视频社区 · 夹具', `
<ytd-masthead id="masthead" class="site-nav">
  <span>Fixture Video</span>
  <div id="masthead-ad">顶部广告位</div>
</ytd-masthead>
<main class="page" id="yt-main">
  <div class="grid">
    <ytd-rich-item-renderer id="yt-normal"><a href="/watch?v=normal"><span class="thumb"></span></a><h3>正常视频</h3></ytd-rich-item-renderer>
    <ytd-rich-item-renderer id="yt-ad-item"><ytd-ad-slot-renderer>广告</ytd-ad-slot-renderer></ytd-rich-item-renderer>
    <ytd-ad-slot-renderer id="yt-ad-slot">广告位</ytd-ad-slot-renderer>
    <ytd-in-feed-ad-layout-renderer id="yt-infeed">信息流广告</ytd-in-feed-ad-layout-renderer>
    <ytd-banner-promo-renderer id="yt-banner-promo">横幅推广</ytd-banner-promo-renderer>
    <ytd-display-ad-renderer id="yt-display-ad">展示广告</ytd-display-ad-renderer>
    <ytd-promoted-sparkles-web-renderer id="yt-sparkles">推广</ytd-promoted-sparkles-web-renderer>
    <ytd-statement-banner-renderer id="yt-statement">声明横幅</ytd-statement-banner-renderer>
    <ytd-rich-section-renderer id="yt-rich-section"><ytd-statement-banner-renderer>声明</ytd-statement-banner-renderer></ytd-rich-section-renderer>
    <div class="ytp-ad-overlay-container" id="yt-overlay">浮层广告</div>
    <div class="video-ads" id="yt-video-ads">视频广告</div>
    <div class="ad-banner" id="yt-generic-banner">通用横幅</div>
    <div class="content-card" id="yt-normal-generic"><a href="/watch?v=ok"><span class="thumb"></span></a><h3>普通内容卡片</h3></div>
  </div>
</main>
`),
  },

  x: {
    host: 'x.com',
    html: () => pageHtml('x', '社交动态 · 夹具', `
<main class="page" id="x-main">
  <div data-testid="cellInnerDiv" class="x-cell" id="x-ad-cell">
    <article data-testid="tweet">
      <div data-testid="User-Name"><span>Brand</span><span id="x-ad-label">Ad</span></div>
      <p>推广内容，点击了解更多。</p>
      <a href="https://example.com/landing"><span class="thumb"></span></a>
    </article>
  </div>

  <div data-testid="cellInnerDiv" class="x-cell" id="x-normal-cell">
    <article data-testid="tweet" id="x-normal-tweet">
      <div data-testid="User-Name"><span>Ada</span><span>@ada</span></div>
      <p>This is a normal post mentioning Ad in a sentence but not a label.</p>
      <a href="https://example.com/post"><span class="thumb"></span></a>
    </article>
  </div>

  <div data-testid="cellInnerDiv" class="x-cell" id="x-sponsor-cell">
    <article data-testid="tweet">
      <div data-testid="User-Name"><span>Brand2</span><span id="x-sponsored-label">Sponsored</span></div>
      <p>带英文赞助标记的帖子。</p>
      <a href="https://example.com/2"><span class="thumb"></span></a>
    </article>
  </div>

  <div data-testid="cellInnerDiv" class="x-cell" id="x-badge-cell">
    <article data-testid="tweet">
      <div data-testid="User-Name"><span>Brand3</span></div>
      <p>带 adBadge 结构标记的广告。</p>
      <div data-testid="adBadge">Ad</div>
      <a href="https://example.com/3"><span class="thumb"></span></a>
    </article>
  </div>

  <div class="banner" data-testid="trend" id="x-promoted-trend"><span>Promoted</span><a href="https://example.com/trend">Trending topic</a></div>
  <div class="banner" data-testid="trend" id="x-normal-trend"><span>Trending</span><a href="https://example.com/trend2">Normal topic</a></div>
</main>
`),
  },

  facebook: {
    host: 'www.facebook.com',
    html: () => pageHtml('facebook', '社交动态 · 夹具 B', `
<main class="page" id="fb-main">
  <div data-pagelet="FeedUnit_0" id="fb-feed-aria" class="banner">
    <div role="article"><span aria-label="Sponsored">Sponsored</span><p>带 aria-label 的推广单元。</p></div>
  </div>

  <div data-pagelet="FeedUnit_1" id="fb-feed-label" class="fb-article">
    <div role="article" id="fb-article-label">
      <div class="post-header"><span>Brand</span><span id="fb-label">Sponsored</span></div>
      <p>带文字赞助标记的推广帖子。</p>
      <a href="https://example.com/fb"><span class="thumb"></span></a>
    </div>
  </div>

  <div data-pagelet="FeedUnit_2" id="fb-normal-feed" class="fb-article">
    <div role="article" id="fb-normal-article">
      <div class="post-header"><span>Normal user</span></div>
      <p>普通帖子，正文里提到广告这个词但没有标记。</p>
      <a href="https://example.com/fb2"><span class="thumb"></span></a>
    </div>
  </div>

  <div data-pagelet="FeedUnit_3" id="fb-comment-feed" class="fb-article">
    <div role="article" id="fb-comment-article">
      <p>帖子正文，评论里出现 Sponsored 不应隐藏帖子。</p>
      <div role="comment" id="fb-comment"><span id="fb-comment-label">Sponsored</span><p>评论内容</p></div>
      <a href="https://example.com/fb3"><span class="thumb"></span></a>
    </div>
  </div>
</main>
`),
  },

  douyin: {
    host: 'www.douyin.com',
    html: () => pageHtml('douyin', '短视频 · 夹具', `
<main class="page" id="dy-main">
  <div class="grid">
    <div data-e2e="feed-ad" id="dy-feed-ad">信息流广告</div>
    <div data-e2e="ad-card" id="dy-ad-card">广告卡片</div>
    <div data-e2e="feed-item" class="feed-card" id="dy-normal"><a href="/video/1"><span class="thumb"></span></a><h3>正常视频</h3></div>
    <div class="search-card" id="dy-label-card"><a href="/video/2"><span class="thumb"></span></a><div>带广告标记的卡片</div><span>广告</span></div>
    <div class="feed-card" id="dy-normal-mention"><a href="/video/3"><span class="thumb"></span></a><p>普通视频文案，提到推广并不是精确标记。</p></div>
    <div class="feed-card" id="dy-normal-2"><a href="/video/4"><span class="thumb"></span></a><h3>另一个正常视频</h3></div>
  </div>
</main>
`),
  },

  taobao: {
    host: 'www.taobao.com',
    html: () => pageHtml('taobao', '综合电商 · 夹具', `
<main class="page" id="tb-main">
  <div class="banner home-ad-banner" id="tb-home-banner">首页广告横幅</div>
  <div class="banner user-ad-banner-single" id="tb-user-banner">用户广告横幅</div>
  <div class="grid">
    <div class="Card--doubleCardWrapper" id="tb-ad-card">
      <a id="tb-simba-link" href="https://click.simba.taobao.com/cc?e=abc"><span class="thumb"></span><h3>推广商品</h3></a>
      <span class="price">¥99</span>
    </div>
    <div class="Card--doubleCardWrapper" id="tb-normal-card">
      <a href="https://item.taobao.com/item.htm?id=1"><span class="thumb"></span><h3>正常商品</h3></a>
      <span class="price">¥199</span>
    </div>
    <div class="shop-search-card" id="tb-label-card">
      <a href="https://item.taobao.com/item.htm?id=2"><span class="thumb"></span></a>
      <div>带广告标记的商品</div>
      <span>广告</span>
    </div>
    <div class="goods-card" id="tb-link-label-card">
      <a href="https://click.simba.taobao.com/cc?e=xyz"><span class="thumb"></span></a>
      <div>带推广链接的商品</div>
    </div>
    <div class="item-card" id="tb-normal-item">
      <a href="https://item.taobao.com/item.htm?id=3"><span class="thumb"></span></a>
      <div>正常商品条目</div>
    </div>
    <div class="banner"><a id="tb-bare-simba" href="https://click.simba.taobao.com/cc?e=bare">裸推广链接</a></div>
  </div>
</main>
`),
  },

  jd: {
    host: 'www.jd.com',
    html: () => pageHtml('jd', '电商平台 · 夹具', `
<main class="page" id="jd-main">
  <div class="banner" id="J_promo_lk">促销位</div>
  <div class="banner promo_lk" id="jd-promo-lk">促销链接位</div>
  <div class="banner ad-wrap" id="jd-ad-wrap">广告包裹</div>
  <ul class="plain" id="jd-list">
    <li class="gl-item" id="jd-ad-item"><span class="p-promo-flag">广告</span><a href="/item/1"><span class="thumb"></span></a><h3>推广商品</h3></li>
    <li class="gl-item" id="jd-normal-item"><a href="/item/2"><span class="thumb"></span></a><h3>正常商品</h3></li>
    <li class="gl-item" id="jd-label-item"><span>赞助</span><a href="/item/3"><span class="thumb"></span></a><h3>带赞助标签商品</h3></li>
  </ul>
</main>
`),
  },

  pinduoduo: {
    host: 'mobile.yangkeduo.com',
    html: () => pageHtml('pinduoduo', '移动购物 · 夹具', `
<main class="page" id="pdd-main">
  <div class="grid">
    <div class="goods-ad-card" id="pdd-ad-card"><a href="/goods/1"><span class="thumb"></span></a><h3>推广商品卡</h3></div>
    <div class="adCard" id="pdd-adCard"><a href="/goods/2"><span class="thumb"></span></a><h3>推广卡片</h3></div>
    <div class="ad-item" id="pdd-ad-item"><a href="/goods/3"><span class="thumb"></span></a><h3>推广条目</h3></div>
    <div class="goods-item" id="pdd-normal"><a href="/goods/4"><span class="thumb"></span></a><h3>正常商品</h3></div>
    <div class="item-card" id="pdd-normal-2"><a href="/goods/5"><span class="thumb"></span></a><h3>另一个正常商品</h3></div>
    <div class="search-card" id="pdd-label-card"><a href="/goods/6"><span class="thumb"></span></a><div>带广告标签商品</div><span>广告</span></div>
  </div>
</main>
`),
  },

  pixiv: {
    host: 'www.pixiv.net',
    html: () => pageHtml('pixiv', '插画社区 · 夹具', `
<main class="page" id="px-main">
  <div class="banner ad-frame-container" id="px-frame">广告框</div>
  <div class="banner" id="adsdk-top"><span class="thumb"></span>广告 SDK 容器</div>
  <ul class="plain">
    <li id="px-ad-li"><div id="adsdk-inner">广告条目</div><a href="/art/1"><span class="thumb"></span></a></li>
    <li id="px-normal-li"><a href="/art/2"><span class="thumb"></span></a><h3>正常插画</h3></li>
    <li class="illust-card" id="px-normal-art"><a href="/art/3"><span class="thumb"></span></a><h3>正常作品</h3></li>
  </ul>
  <div class="banner" id="px-ad-iframe-wrap"><iframe src="https://ads-pixiv.net:{{PORT}}/frame.html" width="300" height="80"></iframe></div>
  <div class="banner" id="px-doubleclick-wrap"><iframe src="https://doubleclick.net:{{PORT}}/frame.html" width="300" height="80"></iframe></div>
</main>
`),
  },

  civitai: {
    host: 'civitai.com',
    html: () => pageHtml('civitai', '模型分享 · 夹具', `
<main class="page" id="cv-main">
  <div class="grid">
    <div data-testid="ad-slot-top" id="cv-ad-slot">广告位</div>
    <div data-testid="ad-container-side" id="cv-ad-container">广告容器</div>
    <div class="ad-banner" id="cv-banner">广告横幅</div>
    <div id="cv-adsense-wrap"><ins class="adsbygoogle" id="cv-adsense" style="display:block;width:200px;height:60px"></ins></div>
    <div class="model-card" id="cv-normal"><a href="/models/1"><span class="thumb"></span></a><h3>正常模型</h3></div>
    <div class="model-card" id="cv-normal-2"><a href="/models/3"><span class="thumb"></span></a><h3>另一个正常模型</h3></div>
    <div class="search-card" id="cv-label-card"><a href="/models/2"><span class="thumb"></span></a><div>赞助模型</div><span>赞助</span></div>
    <div class="mb-3 min-h-[203px]" id="cv-user-mb">侧栏推广位（用户实测选定）</div>
    <div class="MwXDNW_container" id="cv-user-wrap"><div><div class="@container" id="cv-user-container"><a href="/models/9"><span class="thumb"></span></a><h3>容器内推广位（用户实测选定）</h3></div></div></div>
    <div class="ad-r1g relative" id="cv-user-r1g"><div id="cv-user-r1g-child">推广条 A</div></div>
    <div class="ad-r3g relative" id="cv-user-r3g"><div id="cv-user-r3g-child">推广条 B</div></div>
    <div class="ad-r12r relative" id="cv-user-r12r">推广条 C</div>
    <div class="ad-r344 relative" id="cv-user-r344">推广条 D</div>
    <div class="ad-r3nk relative" id="cv-user-r3nk">推广条 E</div>
  </div>
</main>
`),
  },

  liblib: {
    host: 'www.liblib.art',
    html: () => pageHtml('liblib', '模型社区 · 夹具', `
<header class="mantine-Header-root z-[100]" id="lb-user-header">
  <div class="usePinBanners_banners__0BtMt" id="lb-user-header-banner">顶部活动横幅（用户实测选定）</div>
</header>
<main class="page" id="lb-main">
  <div class="grid">
    <div class="adBanner" id="lb-adBanner">广告横幅</div>
    <div class="home-bannerAd" id="lb-bannerAd">横幅广告</div>
    <div data-ad="1" id="lb-data-ad">广告位</div>
    <div data-testid="ad-top" id="lb-testid-ad">广告容器</div>
    <div class="model-card" id="lb-normal"><a href="/model/1"><span class="thumb"></span></a><h3>正常模型</h3></div>
    <div class="model-card" id="lb-normal-2"><a href="/model/3"><span class="thumb"></span></a><h3>另一个正常模型</h3></div>
    <div class="search-card" id="lb-label-card"><a href="/model/2"><span class="thumb"></span></a><div>带赞助标签模型</div><span>赞助</span></div>
    <div class="usePinBanners_banners__0BtMt" id="lb-user-banner">独立活动横幅（用户实测选定）</div>
  </div>
</main>
`),
  },

  generic: {
    host: 'www.example.org',
    html: () => pageHtml('generic', '通用广告夹具', `
<main class="page" id="gen-main">
  <div class="banner ad-banner-extra" id="gen-banner-extra">带后缀的广告横幅</div>
  <div class="banner ad-container-wide" id="gen-container-wide">带后缀的广告容器</div>
  <div class="banner ad-slot-holder" id="gen-slot-holder">广告位包裹</div>
  <div class="banner ad-sidebar-box" id="gen-sidebar-box">侧栏广告</div>
  <div class="banner guanggao-box" id="gen-guanggao">中文拼音广告位</div>
  <div class="banner sponsor-card" id="gen-sponsor-card">赞助卡片</div>
  <div class="banner sponsored-post-wide" id="gen-sponsored-wide">推广帖子</div>
  <div class="banner native-ad-wrap" id="gen-native-ad">原生广告</div>
  <div class="banner ads-top" id="gen-ads-top">ads 前缀广告</div>
  <div class="banner banner-ad" id="gen-banner-ad">后缀广告</div>
  <div class="banner" id="ad-leaderboard-top">id 前缀广告</div>
  <div class="banner popunder-box" id="gen-popunder">弹窗广告</div>
  <div class="banner sticky-ad-box" id="gen-sticky-ad">吸顶广告</div>
  <div class="banner video-ads-wrap" id="gen-video-ads-wrap">视频广告包裹</div>
  <div class="banner" data-ad-placement="hero" id="gen-data-placement">广告位属性</div>
  <ins class="adsbygoogle" id="gen-adsense" style="display:block;width:200px;height:60px"></ins>
  <div class="banner" id="gen-doubleclick-wrap"><iframe id="gen-doubleclick" src="https://doubleclick.net:{{PORT}}/frame.html" width="300" height="80"></iframe></div>
  <div class="banner head-banner" id="gen-head-banner">页头横幅（不应隐藏）</div>
  <div class="banner head-container" id="gen-head-container">页头容器（不应隐藏）</div>
  <div class="banner download-card" id="gen-download-card">下载卡片（不应隐藏）</div>
  <div class="banner address-book" id="gen-address-book">地址簿（不应隐藏）</div>
  <div class="banner gradient-banner" id="gen-gradient-banner">渐变横幅（不应隐藏）</div>
  <div class="banner read-more" id="gen-read-more">阅读更多（不应隐藏）</div>
  <div class="banner shadow-wrapper" id="gen-shadow-wrapper">阴影容器（不应隐藏）</div>
  <div class="banner head-banner-wrap" id="gen-head-banner-wrap">页头横幅包裹（不应隐藏）</div>
  <article class="content-card" id="gen-normal-article"><h3>正常内容</h3><p>正文里提到广告一词，不应被隐藏。</p></article>
  <script src="https://www.example.org:{{PORT}}/normal.js"></script>
  <script src="https://cpro.baidu.com:{{PORT}}/ad.js"></script>
</main>
`),
  },

  baidu: {
    host: 'www.baidu.com',
    html: () => pageHtml('baidu', '搜索结果 · 夹具 A', `
<main class="page" id="bd-main">
  <div class="flex-row">
    <div id="content_left" style="flex:1;min-width:0">
      <div class="u2a6nht" id="bd-top-ad-1" style="display:block;min-height:90px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <div><div class="gp2k11k" data-placeid="49509">
          <a href="https://www.baidu.com/baidu.php?url=abc" data-landurl="https://example.org/landing">推广标题一</a>
          <span class="ec-tuiguang">广告</span>
        </div></div>
      </div>
      <div class="result c-container" id="bd-normal-1" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <h3><a href="https://example.org/result/1">正常搜索结果一</a></h3>
        <p>这是一条正常搜索结果。</p>
      </div>
      <div class="u2a6nht" id="bd-top-ad-2" style="display:block;min-height:90px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <div><div class="gp2k11k" data-placeid="49510">
          <span class="ec-tuiguang">广告</span>
          <a href="https://www.baidu.com/baidu.php?url=def" data-landurl="https://example.org/landing2">推广标题二</a>
        </div></div>
      </div>
      <div class="result c-container ecom-result" id="bd-ecom-ad" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <a href="https://www.baidu.com/baidu.php?url=ghi" data-landurl="https://example.org/shop">软件推广卡片</a><span>广告</span>
      </div>
      <div class="result c-container new-pmd" id="bd-standard-ad" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <a href="https://example.org/ad" data-landurl="https://example.org/landing3">标准样式推广结果</a>
        <span>广告</span><span>保</span>
      </div>
      <div class="result-op c-container" id="bd-recommend" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
        <strong>大家还在搜</strong>
        <a href="/s?wd=a">相关搜索词</a>
      </div>
      <div class="result c-container" id="bd-normal-mention" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px">
        <h3><a href="https://example.org/result/2">广告法解读（正常结果）</a></h3>
        <p>正文提到广告但不含广告标记，不应隐藏。</p>
      </div>
    </div>
    <div id="content_right" style="width:300px">
      <table><tbody><tr><td id="bd-right-td" style="display:block;min-height:90px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px"><div class="ad-block" id="bd-right-ad">右侧推广位</div></td></tr></tbody></table>
      <div class="result-op" id="bd-right-normal" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px">
        <a href="/s?wd=b">相关搜索</a>
      </div>
    </div>
  </div>
  <script src="https://www.baidu.com:{{PORT}}/normal.js"></script>
  <script src="https://gdt.qq.com:{{PORT}}/ad.js"></script>
</main>
`),
  },

  so: {
    host: 'www.so.com',
    html: () => pageHtml('so', '搜索结果 · 夹具 B', `
<main class="page" id="so-main">
  <div id="main" class="flex-row" style="align-items:flex-start">
    <div id="so-left" style="flex:1;min-width:0">
      <div id="m-spread-left" class="e-buss" data-pos="top">
        <div class="spread">
          <ul id="e_idea_pp" class="e_result e_clearfix">
            <li class="res-list ad-top-item" id="so-top-ad">顶部推广 <span>广告</span></li>
          </ul>
        </div>
      </div>
      <ul class="result">
        <li class="res-list" id="so-normal-1" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
          <h3><a href="https://example.org/r1">正常搜索结果一</a></h3>
          <p>普通结果内容。</p>
        </li>
        <li class="res-list" id="so-normal-mention" style="display:block;min-height:80px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">
          <h3><a href="https://example.org/r2">广告法解读</a></h3>
          <p>普通结果提到广告。</p>
        </li>
      </ul>
      <div class="g-card-layout" id="so-ai-card" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">AI 分析结果（正常功能，保留）</div>
      <div id="mohe-softbox" class="g-mohe" data-mohe-type="softbox" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">软件下载推广卡（用户实测选定）</div>
      <div id="mohe-biu_software_test" class="g-mohe" data-mohe-type="biu_software_test" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">软件管家下载推广卡（用户实测选定）</div>
      <div id="mohe-biu_360xiaoyouxi" class="g-mohe" data-mohe-type="biu_360xiaoyouxi" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">小游戏推广卡（用户实测选定）</div>
      <div id="mohe-biu_3dmgame_strategy" class="g-mohe" data-mohe-type="biu_3dmgame_strategy" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">游戏攻略推广卡（用户实测选定）</div>
      <div id="mohe-b2b_360" class="g-mohe" data-mohe-type="b2b_360" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">货源推广卡（同类商业卡片）</div>
      <div id="mohe-biu_softbox" class="g-mohe" data-mohe-type="biu_softbox" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">软件极速下载推广卡（同类商业卡片）</div>
      <div id="mohe-biu_3c_general" class="g-mohe" data-commerce data-mohe-type="biu_3c_general" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">数码导购推广卡（data-commerce）</div>
      <div class="image-text-rich-list inter" id="so-official-recom" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px"><div class="inter-item" id="so-official-item">官方推荐图文列表（用户实测选定）</div></div>
      <div id="m-spread-bottom" class="e-buss" data-pos="bottom">
        <div class="spread"><ul id="e_idea_pp_vip_bottom"><li class="res-list" id="so-bottom-ad">底部推广</li></ul></div>
      </div>
    </div>
    <aside id="so-right" style="width:280px">
      <div id="so_kw-ad" class="e-buss" data-pos="right"><div class="spread"><ul id="e_idea_pp_right"><li id="so-right-ad">右侧推广</li></ul></div></div>
      <div id="side_wrap" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">右侧栏商业推广包裹（用户实测选定）</div>
      <div id="m-mohe-right" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px;margin-bottom:10px">右侧商业推广位（用户实测选定）</div>
      <div class="side-card" id="so-right-normal" style="display:block;min-height:70px;background:#fff;border:1px solid #cdd8e3;border-radius:8px;padding:10px">相关推荐（正常）</div>
    </aside>
  </div>
</main>
`),
  },
};

function renderFixture(key, port) {
  const fixture = FIXTURES[key];
  if (!fixture) return null;
  const html = fixture.html(port);
  return html.replace(/\{\{PORT\}\}/g, String(port));
}

const AD_PATHS = new Set(['/ad.js', '/x/ad/list', '/pagead/x.js', '/api/stats/ads', '/ptracking']);

export function startFixtureServer() {
  const hits = {};
  let port = 0;
  const server = https.createServer({ key: TLS_KEY, cert: TLS_CERT }, (req, res) => {
    const host = String(req.headers.host || '').split(':')[0].toLowerCase();
    const pathname = new URL(req.url, 'https://fixture.local').pathname;
    const key = host + pathname;
    hits[key] = (hits[key] || 0) + 1;

    const noStore = { 'cache-control': 'no-store, no-cache, must-revalidate', pragma: 'no-cache' };

    const m = /^\/f\/([a-z0-9-]+)\.html$/.exec(pathname);
    if (m) {
      const html = renderFixture(m[1], port);
      if (!html) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...noStore });
        res.end('fixture not found');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...noStore });
      res.end(html);
      return;
    }

    if (pathname === '/normal.js') {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', ...noStore });
      res.end('window.__normalScriptLoaded = (window.__normalScriptLoaded || 0) + 1;\n');
      return;
    }

    if (AD_PATHS.has(pathname) || pathname.endsWith('.js') && pathname.startsWith('/ad')) {
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', ...noStore });
      res.end('window.__adScriptLoaded = (window.__adScriptLoaded || 0) + 1;\n');
      return;
    }

    if (pathname === '/frame.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...noStore });
      res.end('<!doctype html><html><body style="margin:0;background:#eef">frame</body></html>');
      return;
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...noStore });
    res.end('not found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      port = server.address().port;
      resolve({
        port,
        hits,
        resetHits() {
          for (const k of Object.keys(hits)) delete hits[k];
        },
        count(host, pathname) {
          return hits[host.toLowerCase() + pathname] || 0;
        },
        close() {
          return new Promise((r) => server.close(() => r()));
        },
      });
    });
  });
}

export { FIXTURES };