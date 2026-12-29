#!/usr/bin/env node
/*
 * 清页 · 广告与干扰过滤 —— 核心纯函数 / 清单 / 公开文案单元测试
 * 运行：node --test tests/unit-core.test.mjs
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const EXT = path.join(ROOT, 'extension');

for (const name of ['domains.js', 'i18n.js', 'adfilters.js', 'builtin-rules.js', 'network-rules.js', 'config.js']) {
  await import(pathToFileURL(path.join(EXT, 'core', name)).href);
}
const QP = globalThis.QP;
const readExt = (rel) => fs.readFileSync(path.join(EXT, rel), 'utf8');
const readRoot = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

// ---------------------------------------------------------------------------
// domains
// ---------------------------------------------------------------------------
test('domains: normalizeHost / isValidDomain', () => {
  assert.equal(QP.normalizeHost('  WWW.Example.COM. '), 'www.example.com');
  assert.equal(QP.normalizeHost(''), '');
  assert.equal(QP.isValidDomain('example.com'), true);
  assert.equal(QP.isValidDomain('localhost'), true);
  assert.equal(QP.isValidDomain('127.0.0.1'), true);
  assert.equal(QP.isValidDomain('sub.example.co.uk'), true);
  assert.equal(QP.isValidDomain('bad_domain.com'), false);
  assert.equal(QP.isValidDomain('single'), false);
  assert.equal(QP.isValidDomain('a..b.com'), false);
});

test('domains: hostMatchesDomain 按点边界', () => {
  assert.equal(QP.hostMatchesDomain('example.com', 'example.com'), true);
  assert.equal(QP.hostMatchesDomain('a.b.example.com', 'example.com'), true);
  assert.equal(QP.hostMatchesDomain('notexample.com', 'example.com'), false);
  assert.equal(QP.hostMatchesDomain('example.com.evil.test', 'example.com'), false);
  assert.equal(QP.hostMatchesDomain('', 'example.com'), false);
});

test('domains: getBaseDomain 常见二级后缀 / IP / localhost', () => {
  assert.equal(QP.getBaseDomain('www.example.com'), 'example.com');
  assert.equal(QP.getBaseDomain('search.sub.example.com.cn'), 'example.com.cn');
  assert.equal(QP.getBaseDomain('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(QP.getBaseDomain('localhost'), 'localhost');
  assert.equal(QP.getBaseDomain('127.0.0.1'), '127.0.0.1');
  assert.equal(QP.getBaseDomain('example.com'), 'example.com');
  // 共享托管子域名各自独立，暂停某个页面不应连带整个平台
  assert.equal(QP.getBaseDomain('user.github.io'), 'user.github.io');
  assert.equal(QP.getBaseDomain('www.user.github.io'), 'user.github.io');
  assert.equal(QP.getBaseDomain('demo.pages.dev'), 'demo.pages.dev');
  assert.equal(QP.getBaseDomain('blog.blogspot.com'), 'blog.blogspot.com');
});

test('domains: hostFromUrl 只接受 http(s)', () => {
  assert.equal(QP.hostFromUrl('https://WWW.Example.com:8443/a?b=1'), 'www.example.com');
  assert.equal(QP.hostFromUrl('http://example.com'), 'example.com');
  assert.equal(QP.hostFromUrl('chrome://extensions'), '');
  assert.equal(QP.hostFromUrl('file:///C:/x.html'), '');
  assert.equal(QP.hostFromUrl('not a url'), '');
  assert.equal(QP.hostFromUrl(''), '');
});

// ---------------------------------------------------------------------------
// adfilters
// ---------------------------------------------------------------------------
test('adfilters: 解析常见隐藏规则', () => {
  const a = QP.parseAdRuleLine('##.ad-box');
  assert.equal(a.kind, 'hide');
  assert.equal(a.selector, '.ad-box');
  assert.deepEqual(a.domains, []);

  const b = QP.parseAdRuleLine('example.com,sub.example.org##.sponsor > div');
  assert.equal(b.kind, 'hide');
  assert.equal(b.selector, '.sponsor > div');
  assert.deepEqual(b.domains, [
    { name: 'example.com', negate: false },
    { name: 'sub.example.org', negate: false },
  ]);

  const c = QP.parseAdRuleLine('~example.com##.promo[data-x="1" i]');
  assert.equal(c.kind, 'hide');
  assert.deepEqual(c.domains, [{ name: 'example.com', negate: true }]);
  assert.equal(c.selector, '.promo[data-x="1" i]');

  const d = QP.parseAdRuleLine('example.com#@#.ad-box');
  assert.equal(d.kind, 'allow');
  assert.equal(d.selector, '.ad-box');

  const e = QP.parseAdRuleLine('example.com#?#.list > div:has(.ad)');
  assert.equal(e.kind, 'hide');
  assert.equal(e.selector, '.list > div:has(.ad)');

  const f = QP.parseAdRuleLine('example.com##div:-abp-has(.ad)');
  assert.equal(f.selector, 'div:has(.ad)');

  assert.equal(QP.parseAdRuleLine('').kind, 'ignore');
  assert.equal(QP.parseAdRuleLine('! comment').kind, 'ignore');

  const badDomain = QP.parseAdRuleLine('bad_domain.com##.ad');
  assert.equal(badDomain.kind, 'error');
  assert.equal(badDomain.errorCode, 'ruleErrDomainFormat');
  const enError = QP.parseAdRuleLine('bad_domain.com##.ad', 'en');
  assert.equal(enError.errorCode, 'ruleErrDomainFormat');
  assert.ok(enError.error.includes('Invalid domain format'));
  assert.ok(QP.parseAdRuleLine('##body', 'en').error.includes('whole page'));
});

test('adfilters: 拒绝整页、插件自身、注入与扩展语法', () => {
  for (const bad of [
    '##html', '##body', '##*', '##:root', 'example.com##BODY',
    '##.qp-picker', '##[data-qp-hidden="1"]', '##div[class*="qp-"]',
    '##.a { color: red }', '##.a;body', '##<script>', '##.a > :upward(2)',
    '##.a:has-text(广告)', '##.a:remove()', '##.a:style(display:none)',
    '##div:contains(广告)', '##.a:xpath(//div)', '##.a:matches-css(color: red)',
    '##', 'example.*##.ad', 'bad_domain.com##.ad',
    'example.com##', 'just-a-selector', '~##.ad',
  ]) {
    const parsed = QP.parseAdRuleLine(bad);
    assert.equal(parsed.kind, 'error', `应拒绝：${bad}`);
    assert.ok(parsed.error && parsed.error.length > 0);
  }
});

test('adfilters: compileAdRules 报告错误行与行号', () => {
  const res = QP.compileAdRules([
    '! 注释',
    '##.ok',
    '',
    '##body',
    'example.com##.second',
    '##.ok',
    '##.a:remove()',
  ]);
  assert.equal(res.rules.length, 3);
  assert.equal(res.ignored, 2);
  assert.equal(res.errors.length, 2);
  assert.equal(res.errors[0].line, 3);
  assert.equal(res.errors[1].line, 6);
});

test('adfilters: ruleAppliesToHost / selectorsForHost 含排除与例外', () => {
  const compiled = QP.compileAdRules([
    '##.generic-ad',
    'example.com##.site-ad',
    'a.example.com,~skip.example.com##.multi-ad',
    '~example.com##.outside-ad',
    'example.com#@#.site-ad',
    'example.com#@#.generic-ad',
    'other.org#@#.generic-ad',
  ]);
  assert.equal(compiled.errors.length, 0);

  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'www.example.com'), []);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'a.example.com'), ['.multi-ad']);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'skip.example.com'), []);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'example.org'), ['.generic-ad', '.outside-ad']);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'notexample.com'), ['.generic-ad', '.outside-ad']);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'sub.other.org'), ['.outside-ad']);
  assert.deepEqual(QP.selectorsForHost(compiled.rules, 'other.org'), ['.outside-ad']);
});

test('adfilters: buildAdCss / splitRuleText / normalizeCustomRules', () => {
  assert.equal(QP.buildAdCss(['.a', ' .b ', '']), '.a { display: none !important; }\n.b { display: none !important; }');
  assert.deepEqual(QP.splitRuleText('a\r\nb\rc\n'), ['a', 'b', 'c', '']);
  const normalized = QP.normalizeCustomRules('! c\n\n.a\n.b\n.a\n  .c  ');
  assert.equal(normalized, '.a\n.b\n.c');

  // 超长按整行截断，不产生半行
  const longA = '##.' + 'a'.repeat(7000);
  const longB = '##.' + 'b'.repeat(6000);
  const truncated = QP.normalizeCustomRules(longA + '\n' + longB);
  assert.equal(truncated, longA);
  assert.ok(truncated.length <= QP.AD_RULE_CUSTOM_MAX);
  assert.ok(!truncated.includes('\n##.b'));
});

// ---------------------------------------------------------------------------
// builtin rules + smart labels
// ---------------------------------------------------------------------------
test('builtin: 四类规则齐全、全部可解析、无错误', () => {
  assert.deepEqual(Object.keys(QP.BUILTIN_RULES).sort(), ['display', 'feed', 'float', 'video']);
  let total = 0;
  for (const cat of Object.keys(QP.BUILTIN_RULES)) {
    const lines = QP.BUILTIN_RULES[cat];
    assert.ok(lines.length > 0, cat);
    const compiled = QP.compileAdRules(lines);
    assert.equal(compiled.errors.length, 0, `${cat}: ${JSON.stringify(compiled.errors)}`);
    assert.equal(compiled.rules.length, lines.length);
    total += lines.length;
  }
  assert.equal(QP.countBuiltinRules(), total);
  assert.ok(total >= 150);
});

test('builtin: 目标主域名都有专属规则，子域名可继承、近似域名不误命中', () => {
  const expectDedicated = [
    'bilibili.com', 'www.bilibili.com', 'search.bilibili.com',
    'youtube.com', 'www.youtube.com',
    'x.com', 'twitter.com',
    'facebook.com', 'www.facebook.com',
    'douyin.com', 'www.douyin.com',
    'taobao.com', 'www.taobao.com', 'tmall.com',
    'jd.com', 'www.jd.com',
    'pinduoduo.com', 'yangkeduo.com', 'mobile.yangkeduo.com',
    'pixiv.net', 'www.pixiv.net',
    'civitai.com', 'civitai.red', 'liblib.art', 'www.liblib.art', 'liblibai.com',
    'www.baidu.com', 'www.so.com',
  ];
  for (const host of expectDedicated) assert.equal(QP.hostHasDedicatedRules(host), true, host);
  for (const host of ['notbilibili.com', 'example.com', 'youtube.com.evil.test', 'jd.com.cn.evil.org', 'zhidao.baidu.com', 'notso.com']) {
    assert.equal(QP.hostHasDedicatedRules(host), false, host);
  }
});

test('builtin: 每类规则在对应站点能解析出选择器', () => {
  const byCat = {};
  for (const cat of Object.keys(QP.BUILTIN_RULES)) byCat[cat] = QP.compileAdRules(QP.BUILTIN_RULES[cat]).rules;

  for (const cat of Object.keys(byCat)) {
    assert.ok(QP.selectorsForHost(byCat[cat], 'example.com').length > 0, `通用 ${cat}`);
  }
  const biliFeed = QP.selectorsForHost(byCat.feed, 'www.bilibili.com');
  assert.ok(biliFeed.includes('.feed-card:has(.bili-video-card__info--ad)'));
  assert.ok(biliFeed.includes('.recommended-swipe'));
  const biliVideo = QP.selectorsForHost(byCat.video, 'www.bilibili.com');
  assert.ok(biliVideo.includes('.video-page-game-card'));
  const ytDisplay = QP.selectorsForHost(byCat.display, 'www.youtube.com');
  assert.ok(ytDisplay.includes('ytd-masthead #masthead-ad'));
  const xFeed = QP.selectorsForHost(byCat.feed, 'x.com');
  assert.ok(xFeed.some((s) => s.includes('adBadge')));
  const jd = QP.selectorsForHost(byCat.display, 'www.jd.com');
  assert.ok(jd.includes('#J_promo_lk'));
  const pdd = QP.selectorsForHost(byCat.feed, 'mobile.yangkeduo.com');
  assert.ok(pdd.some((s) => s.includes('ad-card')));
  const pixiv = QP.selectorsForHost(byCat.display, 'www.pixiv.net');
  assert.ok(pixiv.includes('div:has(> iframe[src*="ads-pixiv.net"])'));
  const liblib = QP.selectorsForHost(byCat.display, 'www.liblib.art');
  assert.ok(liblib.some((s) => s.includes('adBanner')));
  // 新增：用户实测选定的模型站选择器（含 CSS 转义）
  const civitai = QP.selectorsForHost(byCat.display, 'civitai.com');
  for (const sel of [
    'div.mb-3.min-h-\\[203px\\]',
    'div.MwXDNW_container > div:nth-of-type(1) > div.\\@container',
    'div.ad-r1g.relative > div',
    'div.ad-r1g.relative',
    'div.ad-r3g.relative > div',
    'div.ad-r3g.relative',
    'div.ad-r12r.relative',
    'div.ad-r344.relative',
    'div.ad-r3nk.relative',
  ]) assert.ok(civitai.includes(sel), `civitai 缺少 ${sel}`);
  assert.ok(liblib.includes('div.usePinBanners_banners__0BtMt'));
  assert.ok(liblib.includes('header.mantine-Header-root.z-\\[100\\]'));
  assert.ok(liblib.includes('[class*="usePinBanners_banners"]'));
  // 新增：搜索引擎推广规则只出现在对应搜索站点，不外泄到其他站点或百度的其他子域
  const baiduFeed = QP.selectorsForHost(byCat.feed, 'www.baidu.com');
  assert.ok(baiduFeed.includes('#content_left > div:has(.ec-tuiguang)'));
  assert.ok(baiduFeed.includes('#content_left .ecom-result'));
  assert.ok(baiduFeed.includes('#content_right > table > tbody > tr > td'));
  const soFeed = QP.selectorsForHost(byCat.feed, 'www.so.com');
  assert.ok(soFeed.includes('.e-buss'));
  assert.ok(soFeed.includes('.spread'));
  assert.ok(soFeed.includes('#e_idea_pp'));
  assert.ok(soFeed.includes('#m-mohe-right'));
  assert.ok(soFeed.includes('#side_wrap'));
  for (const s of ['#mohe-softbox', '#mohe-biu_software_test', '#mohe-biu_360xiaoyouxi', '#mohe-biu_3dmgame_strategy',
    'div.image-text-rich-list.inter', '#mohe-b2b_360', '#mohe-biu_softbox', '.g-mohe[data-commerce]']) {
    assert.ok(soFeed.includes(s), `360 搜索规则缺少 ${s}`);
  }
  // 正常功能放行：通用卡片布局类被 AI 回答 / 文库等正常模块复用，不能整类隐藏
  assert.equal(QP.selectorsForHost(byCat.feed, 'www.so.com').some((s) => s.includes('g-card-layout')), false);
  assert.equal(QP.selectorsForHost(byCat.feed, 'example.com').includes('#mohe-softbox'), false);
  assert.equal(QP.selectorsForHost(byCat.feed, 'image.so.com').includes('#mohe-softbox'), false);
  assert.ok(biliVideo.includes('a.promo-banner > div.video-resource-card.video-resource-card--paired'));
  assert.ok(biliVideo.includes('.promo-banner'));
  assert.equal(QP.selectorsForHost(byCat.feed, 'example.com').includes('#side_wrap'), false);
  assert.equal(QP.selectorsForHost(byCat.video, 'example.com').includes('.promo-banner'), false);
  const genericFeed = QP.selectorsForHost(byCat.feed, 'example.com');
  const genericDisplay = QP.selectorsForHost(byCat.display, 'example.com');
  for (const s of ['.ec-tuiguang', '.e-buss', '#e_idea_pp', '#content_left > div:has(.ec-tuiguang)']) {
    assert.equal(genericFeed.includes(s), false, `通用 feed 不应包含 ${s}`);
  }
  assert.equal(QP.selectorsForHost(byCat.feed, 'zhidao.baidu.com').includes('#content_left > div:has(.ec-tuiguang)'), false);
  // 新增：面向任意网站的通用广告规则
  for (const s of ['[class^="ad-" i]', '[class*=" ad-" i]', '[id^="ad-" i]', '[class$="-ad" i]']) {
    assert.ok(genericDisplay.some((x) => x.startsWith(s)), `通用 display 缺少 ${s}`);
  }
  for (const s of ['.guanggao', '.ads', '[data-ad-placement]']) assert.ok(genericDisplay.includes(s), `通用 display 缺少 ${s}`);
  // 分类隔离：通用 ad-* 规则不能抢走浮窗 / 播放页的专属类名，否则关闭对应分类时无法恢复
  for (const s of ['[class^="ad-" i]', '[class*=" ad-" i]']) {
    const full = genericDisplay.find((x) => x.startsWith(s));
    for (const token of ['ad-float', 'ad-overlay', 'ad-popup', 'ad-modal', 'ad-player']) {
      assert.ok(full.includes(`[class*="${token}" i]`), `${s} 应排除 ${token}`);
    }
  }
  for (const token of ['float-ad', 'popup-ad', 'player-ad']) {
    assert.ok(genericDisplay.find((x) => x.startsWith('[class$="-ad" i]')).includes(`[class*="${token}" i]`), token);
  }
  for (const s of ['[class^="sponsored-" i]', '[data-testid="sponsored-card"]']) {
    assert.ok(genericFeed.includes(s), `通用 feed 缺少 ${s}`);
  }
  for (const s of ['[class*="popunder"]', '[class^="sticky-ad" i]']) assert.ok(QP.selectorsForHost(byCat.float, 'example.com').includes(s), s);
  for (const s of ['[class^="video-ads" i]']) assert.ok(QP.selectorsForHost(byCat.video, 'example.com').includes(s), s);
});

test('smart labels: 精确短标签集合，通用集合不含单字 ad', () => {
  const generic = new Set(QP.SMART_LABELS.generic.map((s) => s.toLowerCase()));
  const social = new Set(QP.SMART_LABELS.social.map((s) => s.toLowerCase()));
  for (const label of ['广告', '廣告', '赞助', '贊助', '赞助内容', '推广', '商业推广', 'Sponsored', 'Promoted', 'Paid partnership', 'Advertisement']) {
    const key = label.toLowerCase();
    assert.ok(generic.has(key), label);
    assert.ok(social.has(key), label);
  }
  assert.equal(generic.has('ad'), false);
  for (const label of ['Ad', 'Ads', 'Promoted by', 'Sponsored by', 'Anzeige', 'Gesponsert', 'プロモーション', 'スポンサー', '광고', 'Реклама']) {
    assert.ok(social.has(label.toLowerCase()), label);
  }
  // 不能包含容易误伤正文的通用词
  for (const label of ['sponsor', 'promotion', '推广一下', '广告位招租']) {
    assert.equal(generic.has(label), false, label);
  }
});

// ---------------------------------------------------------------------------
// network rules
// ---------------------------------------------------------------------------
test('network: DNR 规则数量、id、第三方限定与禁止 main_frame', () => {
  const rules = QP.buildDnrRules(1);
  assert.equal(rules.length, QP.NETWORK_RULES.thirdPartyHosts.length + QP.NETWORK_RULES.scopedBlocks.length);
  assert.equal(rules.length, 82);
  assert.deepEqual(rules.map((r) => r.id), rules.map((_, i) => i + 1));

  const third = rules.slice(0, QP.NETWORK_RULES.thirdPartyHosts.length);
  for (const r of third) {
    assert.equal(r.action.type, 'block');
    assert.equal(r.priority, 1);
    assert.equal(r.condition.domainType, 'thirdParty');
    assert.equal(r.condition.requestDomains.length, 1);
    assert.equal(r.condition.urlFilter, undefined);
    assert.equal(r.condition.resourceTypes.includes('main_frame'), false);
    assert.ok(r.condition.resourceTypes.includes('script'));
    assert.ok(r.condition.resourceTypes.includes('xmlhttprequest'));
    assert.ok(r.condition.resourceTypes.includes('sub_frame'));
  }

  const hosts = third.map((r) => r.condition.requestDomains[0]);
  for (const h of ['doubleclick.net', 'googlesyndication.com', 'ads-pixiv.net', 'an.facebook.com', 'ads-twitter.com', 'pangolin-sdk-toutiao.com', 'cpro.baidu.com', 'pos.baidu.com', 'gdt.qq.com', 'adsmind.gdtimg.com', 'mediav.com', 'adsterra.com', 'propellerads.com', 'popads.net', 'revcontent.com']) {
    assert.ok(hosts.includes(h), h);
  }
  // 不应把统计 / 登录域名拉进黑名单
  for (const h of ['google-analytics.com', 'googletagmanager.com', 'accounts.google.com', 'passport.bilibili.com', 'login.taobao.com']) {
    assert.equal(hosts.includes(h), false, h);
  }

  const scoped = rules.slice(QP.NETWORK_RULES.thirdPartyHosts.length);
  for (const r of scoped) {
    assert.equal(r.action.type, 'block');
    assert.equal(r.condition.domainType, undefined);
    assert.equal(r.condition.resourceTypes.includes('main_frame'), false);
  }
  const byDomain = Object.fromEntries(scoped.map((r) => [r.condition.requestDomains[0] + (r.condition.urlFilter || ''), true]));
  assert.ok(byDomain['cm.bilibili.com']);
  assert.ok(byDomain['api.bilibili.com/x/ad/']);
  assert.ok(byDomain['imp.pixiv.net']);
  assert.ok(byDomain['youtube.com/pagead/']);
  assert.ok(byDomain['youtube.com/api/stats/ads']);
  assert.ok(byDomain['youtube.com/ptracking']);
});

test('network: 生成的静态规则 JSON 与源码同步', () => {
  const raw = readExt('rules/network-rules.json');
  const parsed = JSON.parse(raw);
  assert.deepEqual(parsed, QP.buildDnrRules(1));
});

// ---------------------------------------------------------------------------
// config
// ---------------------------------------------------------------------------
test('config: 默认值与 normalizeConfig 容错', () => {
  assert.deepEqual(QP.normalizeConfig(null), {
    version: 1, enabled: true, feed: true, display: true, float: true, video: true, network: true,
    language: 'auto', disabledSites: [], customRules: '',
  });
  const c = QP.normalizeConfig({
    enabled: false, feed: 0, display: 'yes', float: null, network: undefined,
    language: 'EN-us',
    disabledSites: ['HTTPS://WWW.Example.COM/path', 'example.com', 'bad domain', '*.sub.example.org', '', 42],
    customRules: '! hi\n.a\n.a\n\n##.b',
    version: 99,
  });
  assert.equal(c.enabled, false);
  assert.equal(c.feed, false);
  assert.equal(c.display, true);
  assert.equal(c.float, true);
  assert.equal(c.video, true);
  assert.equal(c.network, true);
  assert.equal(c.language, 'en');
  assert.equal(c.version, 1);
  assert.deepEqual(c.disabledSites, ['www.example.com', 'example.com', 'sub.example.org']);
  assert.equal(c.customRules, '.a\n##.b');
  assert.equal(QP.normalizeConfig({ language: 'zh-CN' }).language, 'zh');
  assert.equal(QP.normalizeConfig({ language: 'fr' }).language, 'auto');
  assert.equal(QP.normalizeConfig({ language: 'constructor' }).language, 'auto');
});

test('i18n: 中英词典键一致、语言解析与插值', () => {
  const zhKeys = Object.keys(QP.i18n.DICTS.zh).sort();
  const enKeys = Object.keys(QP.i18n.DICTS.en).sort();
  assert.deepEqual(zhKeys, enKeys);
  for (const key of zhKeys) {
    assert.ok(QP.i18n.DICTS.zh[key].trim().length > 0, `zh.${key}`);
    assert.ok(QP.i18n.DICTS.en[key].trim().length > 0, `en.${key}`);
  }
  assert.equal(QP.i18n.resolveLang('auto', 'zh-CN'), 'zh');
  assert.equal(QP.i18n.resolveLang('auto', 'en-US'), 'en');
  assert.equal(QP.i18n.resolveLang('auto', 'fr-FR'), 'zh');
  assert.equal(QP.i18n.resolveLang('zh', 'en-US'), 'zh');
  assert.equal(QP.i18n.resolveLang('en', 'zh-CN'), 'en');
  assert.equal(QP.i18n.resolveLang('', ''), 'zh');
  assert.equal(QP.i18n.t('zh', 'summaryRules', { n: 137 }), '生效规则 137 条');
  assert.equal(QP.i18n.t('en', 'summaryRules', { n: 137 }), '137 active rules');
  assert.equal(QP.i18n.t('en', 'missing.key'), '');
  assert.equal(QP.i18n.normalizePreference('zh_CN'), 'zh');
  assert.equal(QP.i18n.normalizePreference('en-US'), 'en');
  assert.equal(QP.i18n.normalizePreference('de'), 'auto');
});

test('config: normalizeSiteInput', () => {
  assert.equal(QP.normalizeSiteInput('  Example.COM. '), 'example.com');
  assert.equal(QP.normalizeSiteInput('https://sub.example.co.uk:8443/a?x=1'), 'sub.example.co.uk');
  assert.equal(QP.normalizeSiteInput('example.com:8080/abc'), 'example.com');
  assert.equal(QP.normalizeSiteInput('*.example.org'), 'example.org');
  assert.equal(QP.normalizeSiteInput('bad_domain.com'), '');
  assert.equal(QP.normalizeSiteInput(''), '');
  assert.equal(QP.normalizeSiteInput(null), '');
});

test('config: disabledSites 上限 500', () => {
  const sites = Array.from({ length: 520 }, (_, i) => `s${i}.example.com`);
  const c = QP.normalizeConfig({ disabledSites: sites });
  assert.equal(c.disabledSites.length, 500);
  assert.equal(c.disabledSites[0], 's0.example.com');
  assert.equal(c.disabledSites[499], 's499.example.com');
});

test('config: setHostDisabled / isHostDisabled 主域名与子域联动', () => {
  let c = QP.normalizeConfig(null);
  assert.equal(QP.isHostDisabled(c, 'www.example.com'), false);

  c = QP.setHostDisabled(c, 'www.example.com', true);
  assert.deepEqual(c.disabledSites, ['example.com']);
  assert.equal(QP.isHostDisabled(c, 'example.com'), true);
  assert.equal(QP.isHostDisabled(c, 'm.example.com'), true);
  assert.equal(QP.isHostDisabled(c, 'notexample.com'), false);

  // 已经存在子域条目时，暂停主域名会清理掉被覆盖的子域条目
  c.disabledSites = ['www.example.com', 'sub.example.com', 'other.org'];
  c = QP.setHostDisabled(c, 'example.com', true);
  assert.deepEqual(c.disabledSites.sort(), ['example.com', 'other.org']);

  // 恢复当前子域会清掉覆盖它的主域条目，其它站点保留
  c = QP.setHostDisabled(c, 'www.example.com', false);
  assert.deepEqual(c.disabledSites, ['other.org']);
  assert.equal(QP.isHostDisabled(c, 'www.example.com'), false);

  // 再次暂停会写主域名
  c = QP.setHostDisabled(c, 'a.b.example.com', true);
  assert.deepEqual(c.disabledSites.sort(), ['example.com', 'other.org']);
  // 非法 host 不改配置
  const before = JSON.stringify(c);
  assert.equal(JSON.stringify(QP.setHostDisabled(c, '', true)), before);
});

test('config: countCustomRuleLines 与 chrome.storage 模拟读写', async () => {
  assert.equal(QP.countCustomRuleLines('! a\n.a\n\n##.b\n  ! c'), 2);
  assert.equal(QP.countCustomRuleLines(''), 0);

  const store = {};
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: store[key] }; },
        async set(obj) { Object.assign(store, obj); },
      },
    },
  };
  try {
    const loaded = await QP.loadConfig();
    assert.equal(loaded.enabled, true);
    const saved = await QP.saveConfig({ enabled: false, disabledSites: ['example.com'], customRules: '.x\n.x\n.y' });
    assert.equal(saved.enabled, false);
    assert.deepEqual(store[QP.CONFIG_KEY].disabledSites, ['example.com']);
    const again = await QP.loadConfig();
    assert.equal(again.enabled, false);
    assert.equal(again.customRules, '.x\n.y');
  } finally {
    delete globalThis.chrome;
  }
});

// ---------------------------------------------------------------------------
// manifest / 资源引用
// ---------------------------------------------------------------------------
test('manifest: MV3、权限、内容脚本、DNR、图标与文件引用', () => {
  const manifest = JSON.parse(readExt('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, '0.3.2');
  assert.equal(manifest.default_locale, 'zh_CN');
  assert.equal(manifest.name, '__MSG_extName__');
  assert.equal(manifest.description, '__MSG_extDescription__');
  assert.equal(Number(manifest.minimum_chrome_version) >= 105, true);
  assert.deepEqual(manifest.permissions, ['storage', 'activeTab', 'scripting', 'declarativeNetRequest']);
  assert.equal(Object.prototype.hasOwnProperty.call(manifest, 'host_permissions'), false);
  assert.equal(manifest.permissions.includes('tabs'), false);
  assert.equal(manifest.permissions.includes('webRequest'), false);

  const cs = manifest.content_scripts;
  assert.equal(cs.length, 1);
  assert.deepEqual(cs[0].matches, ['http://*/*', 'https://*/*']);
  assert.deepEqual(cs[0].js, ['core/domains.js', 'core/i18n.js', 'core/adfilters.js', 'core/builtin-rules.js', 'core/config.js', 'content/content.js']);
  assert.deepEqual(cs[0].css, ['content/content.css']);
  assert.equal(cs[0].run_at, 'document_start');
  assert.equal(cs[0].all_frames, false);

  assert.equal(manifest.background.service_worker, 'background.js');
  assert.equal(manifest.action.default_popup, 'popup/popup.html');
  assert.equal(manifest.declarative_net_request.rule_resources.length, 1);
  assert.deepEqual(manifest.declarative_net_request.rule_resources[0], { id: 'network', enabled: true, path: 'rules/network-rules.json' });

  for (const rel of [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...cs[0].js, ...cs[0].css,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    manifest.declarative_net_request.rule_resources[0].path,
    '_locales/zh_CN/messages.json', '_locales/en/messages.json',
    'LICENSE', 'NOTICE.txt',
  ]) {
    assert.equal(fs.existsSync(path.join(EXT, rel)), true, `缺少文件：${rel}`);
  }
  assert.equal(fs.readFileSync(path.join(EXT, 'LICENSE'), 'utf8'), readRoot('LICENSE'));
  assert.equal(fs.readFileSync(path.join(EXT, 'NOTICE.txt'), 'utf8'), readRoot('NOTICE.txt'));
  assert.equal(manifest.homepage_url, 'https://github.com/shilibushiyang/cleanpage-ad-filter');

  // 图标必须是有效 PNG，且尺寸与键一致
  for (const [size, rel] of Object.entries(manifest.icons)) {
    const buf = fs.readFileSync(path.join(EXT, rel));
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', rel);
    assert.equal(buf.readUInt32BE(16), Number(size), `${rel} width`);
    assert.equal(buf.readUInt32BE(20), Number(size), `${rel} height`);
  }
});

test('locales: 中英文键一致且非空，popup 文案只使用中性描述', () => {
  for (const lang of ['zh_CN', 'en']) {
    const m = JSON.parse(fs.readFileSync(path.join(EXT, '_locales', lang, 'messages.json'), 'utf8'));
    for (const key of ['extName', 'extShortName', 'extDescription', 'actionTitle']) {
      assert.equal(typeof m[key]?.message, 'string', `${lang}.${key}`);
      assert.ok(m[key].message.trim().length > 0, `${lang}.${key}`);
    }
  }
  const zh = JSON.parse(fs.readFileSync(path.join(EXT, '_locales', 'zh_CN', 'messages.json'), 'utf8'));
  const en = JSON.parse(fs.readFileSync(path.join(EXT, '_locales', 'en', 'messages.json'), 'utf8'));
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  assert.ok(zh.extDescription.message.length <= 132, '中文简介不宜超过 132 字');
  assert.ok(en.extDescription.message.length <= 132, '英文简介不宜超过 132 字符');

  const html = readExt('popup/popup.html');
  const requiredTexts = ['清页', '广告与干扰过滤', '当前站点', '本页已隐藏', '信息流与搜索推广', '页面广告位', '浮窗与弹窗', '视频播放页推广', '广告请求拦截', '选取页面元素', '自定义规则', '配置仅保存在本机', '恢复默认', '保存并生效'];
  for (const text of requiredTexts) assert.ok(html.includes(text), `弹窗缺少文案：${text}`);
  assert.equal((html.match(/id="toggle-(feed|display|float|video|network)"/g) || []).length, 5, '应有 5 个过滤项目');
  assert.ok(html.indexOf('id="masterToggle"') < html.indexOf('id="siteHost"'));
  assert.ok(html.indexOf('id="siteHost"') < html.indexOf('id="toggle-feed"'));
  assert.ok(html.indexOf('id="toggle-video"') < html.indexOf('id="toggle-network"'));
  assert.ok(html.indexOf('id="pickBtn"') < html.indexOf('id="rulesBtn"'));
  for (const key of ['feed', 'display', 'float', 'video', 'network']) {
    assert.ok(html.includes(`id="toggle-${key}"`), `缺少开关：${key}`);
  }
  // 双语静态钩子与语言按钮
  for (const key of ['docTitle', 'brandName', 'brandSub', 'footerPrivacy', 'footerNotice', 'catFeedName', 'catNetworkName', 'pickBtn', 'rulesBtn', 'modalTitle', 'resetBtn', 'saveRules']) {
    assert.ok(html.includes(`data-i18n="${key}"`), `弹窗缺少双语键：${key}`);
  }
  assert.ok(html.includes('data-i18n-aria-label="langGroupAria"'));
  assert.ok(html.includes('data-i18n-aria-label="masterToggleAria"'));
  assert.ok(html.includes('data-i18n-html="rulesHint"'));
  assert.ok(html.includes('../core/i18n.js'));
  assert.equal((html.match(/data-lang="(zh|en)"/g) || []).length, 2, '应有中英语言按钮');
  assert.ok(readExt('popup/popup.js').includes('core/i18n.js'));
  assert.ok(readExt('content/content.js').includes('__QP_CONTENT_LOADED__'));
  assert.ok(readExt('background.js').includes('chrome.tabs.onUpdated'));
});

// ---------------------------------------------------------------------------
// 公开文案禁词（真实网站名不得出现在面向用户的描述中）
// ---------------------------------------------------------------------------
const FORBIDDEN_PUBLIC = /bilibili|哔哩哔哩|b站|douyin|抖音|youtube|twitter|推特|(?<![a-z0-9])x\.com|facebook|taobao|淘宝|tmall|天猫|pixiv|p站|civitai|liblib|哩布|拼多多|pinduoduo|yangkeduo|京东|jd\.com|baidu|百度|so\.com|360搜索|so搜索|搜狗|sogou/i;

function publicFiles() {
  const list = [
    'extension/manifest.json',
    'extension/_locales/zh_CN/messages.json',
    'extension/_locales/en/messages.json',
    'extension/core/i18n.js',
    'extension/popup/popup.html',
    'extension/popup/popup.css',
    'extension/popup/popup.js',
    'extension/background.js',
    'extension/content/content.css',
    'extension/LICENSE',
    'extension/NOTICE.txt',
    'NOTICE.txt',
    'CHANGELOG.md',
    'README.md',
    'docs/privacy-policy.md',
    'docs/architecture.md',
    'docs/release-checklist.md',
    'store-assets/store-listing.md',
  ];
  const out = [];
  for (const rel of list) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) out.push({ rel, full });
  }
  const storeDir = path.join(ROOT, 'store-assets');
  if (fs.existsSync(storeDir)) {
    for (const name of fs.readdirSync(storeDir)) {
      if (/\.(html|md|txt|json)$/i.test(name)) out.push({ rel: `store-assets/${name}`, full: path.join(storeDir, name) });
    }
  }
  return out;
}

test('公开文案：不含真实网站名 / 商标（含弹窗、清单、说明与商店文案）', () => {
  const files = publicFiles();
  const hits = [];
  for (const file of files) {
    const text = fs.readFileSync(file.full, 'utf8');
    const m = text.match(FORBIDDEN_PUBLIC);
    if (m) {
      const line = text.slice(0, m.index).split(/\r?\n/).length;
      hits.push(`${file.rel}:${line} 命中「${m[0]}」`);
    }
  }
  assert.deepEqual(hits, [], '公开文案出现真实网站名称：\n' + hits.join('\n'));

  for (const required of ['README.md', 'docs/privacy-policy.md', 'store-assets/store-listing.md']) {
    assert.equal(fs.existsSync(path.join(ROOT, required)), true, `缺少公开文档：${required}`);
  }
});

test('公开文案：隐私说明与商店文案包含中性免责措辞', () => {
  const readme = readRoot('README.md');
  assert.ok(readme.includes('配置仅保存在本机') || readme.includes('仅保存在本机'));
  assert.ok(/与任何网站.*无关|与任何网站或服务.*无关|不隶属于/.test(readme), 'README 应有与网站无关的声明');
  assert.ok(/PolyForm Noncommercial|禁止倒卖|noncommercial/i.test(readme), 'README 应说明非商业许可');
  assert.ok(readme.includes('English'), 'README 应包含英文说明');
  const privacy = readRoot('docs/privacy-policy.md');
  assert.ok(privacy.includes('不收集') || privacy.includes('不会收集'));
  assert.ok(privacy.includes('本地') || privacy.includes('本机'));
  assert.ok(/English|English version|Privacy/i.test(privacy), '隐私说明应包含英文部分');
  const listing = readRoot('store-assets/store-listing.md');
  assert.ok(/与任何网站.*无关|不隶属于|无关联/.test(listing), '商店文案应有与网站无关的声明');
  const curVer = JSON.parse(readExt('manifest.json')).version;
  assert.ok(listing.includes(curVer), '商店文案应更新到当前版本');
  const notice = readRoot('NOTICE.txt');
  assert.ok(notice.includes('PolyForm Noncommercial License 1.0.0'));
  assert.ok(/禁止倒卖|Resale/i.test(notice));
  assert.ok(notice.includes('https://github.com/shilibushiyang/cleanpage-ad-filter'));
});

test('v0.3.2 性能缓存正确性：selectorsForHost 跨站隔离、#@# 例外与返回副本', () => {
  const text = [
    '##.global-promo',
    '##.allowed-item',
    'alpha.example##.alpha-only',
    'alpha.example#@#.allowed-item',
    'beta.example##.beta-only',
  ].join('\n');
  const compiled = QP.compileAdRules(QP.splitRuleText(text), 'zh');
  const rules = compiled.rules;
  const a1 = QP.selectorsForHost(rules, 'alpha.example');
  const b1 = QP.selectorsForHost(rules, 'beta.example');
  assert.ok(a1.includes('.global-promo') && a1.includes('.alpha-only'));
  assert.ok(!a1.includes('.allowed-item'), 'alpha 的 #@# 例外应在 alpha 生效');
  assert.ok(b1.includes('.allowed-item') && b1.includes('.beta-only') && !b1.includes('.alpha-only'), 'beta 不应继承 alpha 的缓存结果');
  a1.push('.mutated');
  assert.ok(!QP.selectorsForHost(rules, 'alpha.example').includes('.mutated'), '返回副本被外部修改不应污染缓存');
  const nextRules = rules.concat([{ kind: 'hide', selector: '.extra-one', domains: [], excluded: [] }]);
  assert.ok(QP.selectorsForHost(nextRules, 'alpha.example').includes('.extra-one'), '新规则数组引用应触发重新计算而非命中旧缓存');
});

test('v0.3.2 新增 i18n 键：中英文对称且文案非空', () => {
  const keys = [
    'pickerBar', 'pickerBarLift', 'pickerBarGroup', 'pickerBarGroupLift', 'pickerGroupLabel',
    'pickerGroupUnsafe', 'pickerGroupUnsafeToast', 'toastGroupPickedSaved',
    'sitesBtnTitle', 'sitesModalTitle', 'sitesModalDesc', 'sitesEmpty', 'resumeSiteBtn', 'resumeAllBtn', 'closeBtn',
    'insertDomainBtn', 'insertDomainTitle',
    'pageFbMasterOff', 'pageFbMasterOn', 'pageFbSiteOff', 'pageFbSiteOn', 'pageFbCatOn', 'pageFbCatOff',
  ];
  for (const key of keys) {
    for (const lang of ['zh', 'en']) {
      const val = QP.i18n.t(lang, key, { count: 3, n: 1, name: 'X' });
      assert.ok(typeof val === 'string' && val.length > 0, `${lang}.${key} 应有非空文案`);
    }
  }
});