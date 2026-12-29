/*
 * 清页 · 广告与干扰过滤 (cleanpage-ad-filter)
 * Copyright (c) 2026 shilibushiyang
 * Licensed under the PolyForm Noncommercial License 1.0.0 (see LICENSE).
 * Required Notice: Copyright (c) 2026 shilibushiyang
 */
/**
 * 轻量「外观过滤」规则引擎（纯 JS、零依赖，浏览器、Node 与未来桌面壳均可加载）。
 *
 * 只实现自行整理规则所需的 ABP / AdGuard 外观过滤子集：
 *   example.com##.ad-box        在 example.com 及其子域名隐藏 .ad-box
 *   ##.ad-box                   所有站点通用
 *   a.com,b.com##.ad-box        多个域名
 *   ~a.com##.ad-box             排除某个域名
 *   example.com#@#.ad-box       例外：同一域名上取消这条隐藏
 *   example.com#?#.list > div:has(.ad)   扩展写法按普通 ## 处理
 *   example.com##div:-abp-has(.ad)       旧版写法归一成 :has(
 *   ! 开头                       注释
 *
 * 不接受：网络规则、scriptlet、:upward / :remove / :style / :has-text 等扩展语法、
 * 隐藏整页（html / body / * / :root）或本扩展自己的界面元素。错误会原样报告，不静默放行。
 */
(function (global) {
  'use strict';
  const QP = (global.QP = global.QP || {});

  const MARKERS = ['#@?#', '#@#', '#?#', '##'];
  const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  const UNSUPPORTED_SELECTOR_RE = /:(-abp-contains|-abp-properties|contains|has-text|xpath|upward|remove|style|matches-css|matches-attr|matches-path|nth-ancestor|watch-attr|min-text-length|others|if|if-not|properties)\s*\(/i;
  const CUSTOM_RULES_MAX = 12000;

  function localizedError(code, params, fallback, lang) {
    if (String(lang || '').toLowerCase() === 'en' && QP.i18n && typeof QP.i18n.t === 'function') {
      return QP.i18n.t('en', code, params) || fallback;
    }
    return fallback;
  }

  function fail(raw, code, params, fallback, lang) {
    return {
      kind: 'error',
      raw,
      code,
      params: params || null,
      errorCode: code,
      error: localizedError(code, params, fallback, lang),
    };
  }

  /** 找出最早出现的规则分隔符（#@?# / #@# / #?# / ##） */
  function findMarker(text) {
    let best = null;
    for (const marker of MARKERS) {
      const index = text.indexOf(marker);
      if (index < 0) continue;
      if (!best || index < best.index || (index === best.index && marker.length > best.marker.length)) {
        best = { index, marker };
      }
    }
    return best;
  }

  function parseDomains(part, lang) {
    const domains = [];
    const pieces = String(part || '').split(',');
    for (const piece of pieces) {
      let item = piece.trim().toLowerCase();
      if (!item) continue;
      let negate = false;
      if (item.startsWith('~')) {
        negate = true;
        item = item.slice(1).trim();
      }
      if (!item) return { error: localizedError('ruleErrDomainIncomplete', null, '域名写得不完整', lang), code: 'ruleErrDomainIncomplete', params: null };
      if (item.includes('*')) return { error: localizedError('ruleErrDomainWildcard', null, '域名不支持通配符', lang), code: 'ruleErrDomainWildcard', params: null };
      if (!DOMAIN_RE.test(item)) {
        return {
          error: localizedError('ruleErrDomainFormat', { domain: item }, '域名格式不对：' + item, lang),
          code: 'ruleErrDomainFormat',
          params: { domain: item },
        };
      }
      domains.push({ name: item, negate });
    }
    return { domains };
  }

  /**
   * 解析一行隐藏规则。
   * @returns {{kind:'hide'|'allow', domains:{name:string,negate:boolean}[], selector:string, raw:string}
   *          | {kind:'ignore', reason:'empty'|'comment', raw:string}
   *          | {kind:'error', error:string, raw:string}}
   */
  function parseAdRuleLine(line, lang) {
    const raw = String(line == null ? '' : line).trim();
    if (!raw) return { kind: 'ignore', reason: 'empty', raw };
    if (raw.startsWith('!')) return { kind: 'ignore', reason: 'comment', raw };

    const found = findMarker(raw);
    if (!found) {
      return fail(raw, 'ruleErrNoMarker', null, '只支持隐藏元素的规则，例如 ##.ad-box 或 example.com##.ad-box', lang);
    }

    const domainPart = raw.slice(0, found.index).trim();
    let selector = raw.slice(found.index + found.marker.length).trim();
    const kind = found.marker.startsWith('#@') ? 'allow' : 'hide';

    if (!selector) return fail(raw, 'ruleErrMissingSelector', null, '## 后面缺少选择器', lang);
    if (/[{}\r\n;]|<[a-z/]/i.test(selector)) return fail(raw, 'ruleErrBadChars', null, '选择器里有不支持的字符', lang);
    if (UNSUPPORTED_SELECTOR_RE.test(selector)) {
      return fail(raw, 'ruleErrUnsupported', null, '暂不支持这种扩展写法，只用普通 CSS 选择器或 :has(...)', lang);
    }

    // 兼容旧版 Adblock Plus 的 :-abp-has(
    selector = selector.replace(/:-abp-has\(/gi, ':has(');

    // 保护：不允许隐藏整页或本扩展自己的界面 / 状态属性
    if (/^(\*|html|body|:root)$/i.test(selector)) return fail(raw, 'ruleErrWholePage', null, '不能隐藏整页（html / body）', lang);
    if (/(^|[^\w-])qp-/i.test(selector) || /data-qp-/i.test(selector)) {
      return fail(raw, 'ruleErrOwnUi', null, '不能用于本扩展自己的界面元素', lang);
    }

    const dom = parseDomains(domainPart, lang);
    if (dom.error) return fail(raw, dom.code, dom.params, dom.error, lang);

    return { kind, domains: dom.domains, selector, raw };
  }

  /**
   * 编译多行规则（内置规则表 / 自定义规则）。
   * @param {string[]} lines
   * @returns {{rules:object[], errors:{line:number,text:string,error:string}[], ignored:number}}
   */
  function compileAdRules(lines, lang) {
    const rules = [];
    const errors = [];
    let ignored = 0;
    const list = Array.isArray(lines) ? lines : [];
    for (let i = 0; i < list.length; i += 1) {
      const parsed = parseAdRuleLine(list[i], lang);
      if (parsed.kind === 'hide' || parsed.kind === 'allow') rules.push(parsed);
      else if (parsed.kind === 'error') errors.push({ line: i, text: parsed.raw, error: parsed.error, errorCode: parsed.errorCode });
      else ignored += 1;
    }
    return { rules, errors, ignored };
  }

  /** host 命中 domain 本身或其子域名（按点边界） */
  function hostMatchesDomain(hostname, domain) {
    const host = String(hostname || '').trim().toLowerCase();
    const dom = String(domain || '').trim().toLowerCase();
    if (!host || !dom) return false;
    return host === dom || host.endsWith('.' + dom);
  }

  function ruleAppliesToHost(rule, hostname) {
    if (!rule || !Array.isArray(rule.domains)) return false;
    let hasPositive = false;
    let positiveOk = false;
    for (const d of rule.domains) {
      const hit = hostMatchesDomain(hostname, d.name);
      if (d.negate) {
        if (hit) return false; // 命中排除域名 → 整条规则不生效
      } else {
        hasPositive = true;
        if (hit) positiveOk = true;
      }
    }
    if (!hasPositive) return true; // ##selector：通用规则
    return positiveOk;
  }

  /**
   * 当前域名下最终生效的选择器：先收集 hide，再用同域名的 #@# 例外抵消。
   * @param {object[]} rules compileAdRules().rules
   * @param {string} hostname location.hostname
   * @returns {string[]} 去重后的选择器
   */
  // 规则数组不可变，按数组引用与主机名缓存筛选结果，避免弹窗/统计反复扫描数百条规则。
  const hostFilterCache = new WeakMap();

  function computeSelectorsForHost(rules, hostname) {
    const hides = [];
    const hideSet = new Set();
    const allows = new Set();
    for (const rule of Array.isArray(rules) ? rules : []) {
      if (!rule || !ruleAppliesToHost(rule, hostname)) continue;
      if (rule.kind === 'allow') allows.add(rule.selector);
      else if (!hideSet.has(rule.selector)) {
        hideSet.add(rule.selector);
        hides.push(rule.selector);
      }
    }
    return hides.filter((sel) => !allows.has(sel));
  }

  function selectorsForHost(rules, hostname) {
    if (!hostFilterCache || !Array.isArray(rules)) return computeSelectorsForHost(rules, hostname);
    let perHost = hostFilterCache.get(rules);
    if (!perHost) {
      perHost = new Map();
      hostFilterCache.set(rules, perHost);
    }
    const key = (QP.normalizeHost ? QP.normalizeHost(hostname) : String(hostname || '').toLowerCase());
    if (perHost.has(key)) return perHost.get(key).slice();
    const computed = computeSelectorsForHost(rules, hostname);
    if (perHost.size >= 64) perHost.clear();
    perHost.set(key, computed);
    return computed.slice();
  }

  /** 由选择器列表拼出注入用的 CSS（只做隐藏） */
  function buildAdCss(selectors) {
    const list = Array.isArray(selectors) ? selectors : [];
    return list
      .map((sel) => String(sel).trim())
      .filter(Boolean)
      .map((sel) => sel + ' { display: none !important; }')
      .join('\n');
  }

  /** 把任意文本拆成规则行 */
  function splitRuleText(text) {
    return String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n');
  }

  /** 清理自定义规则文本：丢弃空行 / 注释 / 重复行，保持顺序；超长时按整行截断 */
  function normalizeCustomRules(input) {
    const seen = new Set();
    const out = [];
    let total = 0;
    for (const line of splitRuleText(input)) {
      const t = line.trim();
      if (!t || t.startsWith('!')) continue;
      if (seen.has(t)) continue;
      const added = (out.length ? 1 : 0) + t.length;
      if (total + added > CUSTOM_RULES_MAX) break;
      seen.add(t);
      out.push(t);
      total += added;
    }
    return out.join('\n');
  }

  QP.AD_RULE_CUSTOM_MAX = CUSTOM_RULES_MAX;
  QP.parseAdRuleLine = parseAdRuleLine;
  QP.compileAdRules = compileAdRules;
  QP.hostMatchesDomain = hostMatchesDomain;
  QP.ruleAppliesToHost = ruleAppliesToHost;
  QP.selectorsForHost = selectorsForHost;
  QP.buildAdCss = buildAdCss;
  QP.splitRuleText = splitRuleText;
  QP.normalizeCustomRules = normalizeCustomRules;

  if (typeof module !== 'undefined' && module.exports) module.exports = QP;
})(typeof globalThis !== 'undefined' ? globalThis : self);