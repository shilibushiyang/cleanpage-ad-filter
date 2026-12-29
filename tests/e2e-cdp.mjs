#!/usr/bin/env node
/*
 * 清页 · 广告与干扰过滤 —— 无头 Edge 端到端验证
 *
 * 完全离线：本地 HTTPS 夹具（自签名证书）+ --host-resolver-rules 把测试域名映射到 127.0.0.1。
 * 运行：node tests/e2e-cdp.mjs
 *
 * 覆盖：
 *   - 12 类网页夹具上的 CSS 隐藏与智能短标签识别（含正常元素误伤对照）
 *   - 分类开关 / 站点暂停 / 总开关 / 自定义规则编辑与校验 / 元素拾取器
 *   - 网络层 DNR：第三方广告请求与限定路径拦截；关闭“广告请求拦截”、暂停站点时放行
 *   - 弹窗布局尺寸、顺序、角标统计、中英文案与公开文案禁词
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIXTURES, startFixtureServer } from './fixtures/site-fixtures.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const OUT = path.join(__dirname, 'artifacts');
fs.mkdirSync(OUT, { recursive: true });

const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

let passCount = 0;
let failCount = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) {
    passCount += 1;
    log('  PASS', name, detail !== undefined ? '→ ' + JSON.stringify(detail) : '');
  } else {
    failCount += 1;
    failures.push({ name, detail });
    log('  FAIL', name, detail !== undefined ? '→ ' + JSON.stringify(detail) : '');
  }
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else if (entry.isFile()) fs.copyFileSync(s, d);
  }
}

async function httpJson(url, method = 'GET') {
  const res = await fetch(url, { method });
  return res.json();
}

async function waitFor(fn, timeoutMs = 8000, interval = 150) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    try {
      last = await fn();
      if (last) return last;
    } catch (err) {
      last = err && err.message ? err.message : String(err);
    }
    await sleep(interval);
  }
  return null;
}

class CDP {
  constructor(wsUrl, label) {
    this.ws = new WebSocket(wsUrl);
    this.label = label;
    this.id = 0;
    this.pending = new Map();
    this.consoleLogs = [];
    this.closed = false;
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('ws error ' + this.label));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else p.resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        this.consoleLogs.push(msg.params.type + ': ' + text);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.consoleLogs.push('EXCEPTION: ' + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || ''));
      }
    };
    this.ws.onclose = () => {
      this.closed = true;
      for (const p of this.pending.values()) p.reject(new Error('CDP closed: ' + this.label));
      this.pending.clear();
    };
  }
  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error('CDP closed: ' + this.label));
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) {
      throw new Error('evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result.value;
  }
  async screenshot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  }
  close() {
    try { this.ws.close(); } catch (err) { /* ignore */ }
  }
}

function makeManifestTestCopy() {
  const testDir = path.join(os.tmpdir(), 'qp_e2e_ext_' + Date.now());
  copyDir(EXT, testDir);
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const testManifest = { ...manifest, host_permissions: manifest.content_scripts[0].matches };
  fs.writeFileSync(path.join(testDir, 'manifest.json'), JSON.stringify(testManifest, null, 2));
  return testDir;
}

async function main() {
  // 静态前置检查
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  check('生产 manifest 不申请 host_permissions，权限仅 storage/activeTab/scripting/declarativeNetRequest',
    !manifest.host_permissions &&
      JSON.stringify(manifest.permissions) === JSON.stringify(['storage', 'activeTab', 'scripting', 'declarativeNetRequest']),
    manifest.permissions);

  const rules = JSON.parse(fs.readFileSync(path.join(EXT, 'rules', 'network-rules.json'), 'utf8'));
  check('静态 DNR 规则文件存在且为 82 条', Array.isArray(rules) && rules.length === 82, rules.length);

  const server = await startFixtureServer();
  const port = server.port;
  const TEST_EXT = makeManifestTestCopy();
  const profile = path.join(os.tmpdir(), 'qp_e2e_profile_' + Date.now());
  const proc = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-features=DisableLoadExtensionCommandLineSwitch',
    `--user-data-dir=${profile}`,
    `--disable-extensions-except=${TEST_EXT}`,
    `--load-extension=${TEST_EXT}`,
    '--remote-debugging-port=0',
    '--no-proxy-server',
    '--ignore-certificate-errors',
    '--host-resolver-rules=MAP * 127.0.0.1, EXCLUDE localhost',
    '--window-size=1440,1000',
    '--lang=zh-CN',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    'about:blank',
  ], { stdio: 'ignore' });

  let page = null;
  let popup = null;
  let popupTargetId = '';
  let extId = '';
  let pageTabId = 0;
  let currentUrl = '';
  let devPort = 0;

  try {
    // DevTools 端口（--remote-debugging-port=0 写入 DevToolsActivePort）
    const activePortFile = path.join(profile, 'DevToolsActivePort');
    const activePort = await waitFor(() => {
      if (fs.existsSync(activePortFile)) {
        const lines = fs.readFileSync(activePortFile, 'utf8').trim().split(/\r?\n/);
        if (lines[0] && Number(lines[0])) return Number(lines[0]);
      }
      return null;
    }, 20000, 200);
    if (!activePort) throw new Error('Edge DevToolsActivePort 未生成');
    devPort = activePort;
    const ver = await waitFor(async () => {
      const v = await httpJson(`http://127.0.0.1:${devPort}/json/version`);
      return v && v.webSocketDebuggerUrl ? v : null;
    }, 10000, 200);
    if (!ver) throw new Error('Edge DevTools 不可达');

    const newTarget = (url) => httpJson(`http://127.0.0.1:${devPort}/json/new?${url}`, 'PUT');

    // 找到「清页」扩展（可能同时存在浏览器自带扩展 target，按 popup 页面与版本确认）
    const triedExtIds = new Set();
    const findDeadline = Date.now() + 20000;
    let popupTarget = null;
    while (!popup && Date.now() < findDeadline) {
      let list = [];
      try { list = await httpJson(`http://127.0.0.1:${devPort}/json/list`); } catch (err) { list = []; }
      const ids = [...new Set(list
        .filter((t) => t.url && t.url.startsWith('chrome-extension://'))
        .map((t) => new URL(t.url).host))];
      for (const id of ids) {
        if (triedExtIds.has(id)) continue;
        triedExtIds.add(id);
        let candidateTarget = null;
        try { candidateTarget = await newTarget(`chrome-extension://${id}/popup/popup.html`); } catch (err) { continue; }
        const cand = new CDP(candidateTarget.webSocketDebuggerUrl, 'popup-candidate-' + id);
        try {
          await cand.open();
          await cand.send('Page.enable');
          await cand.send('Runtime.enable');
          await sleep(500);
          const info = await cand.evaluate(`(() => {
            try {
              const m = chrome.runtime.getManifest();
              return {
                isPopup: !!document.getElementById('siteHost'),
                version: m.version,
                name: (chrome.i18n && chrome.i18n.getMessage && chrome.i18n.getMessage('extName')) || m.name,
                hasTabs: !!chrome.tabs,
              };
            } catch (err) { return { error: String(err) }; }
          })()`);
          if (info && info.isPopup && info.version === '0.3.2' && info.hasTabs) {
            extId = id;
            popup = cand;
            popupTarget = candidateTarget;
            popupTargetId = candidateTarget.id;
            break;
          }
        } catch (err) { /* 不是目标扩展 */ }
        if (!popup) {
          cand.close();
          try { await httpJson(`http://127.0.0.1:${devPort}/json/close/${candidateTarget.id}`); } catch (err) { /* ignore */ }
        }
      }
      if (!popup) await sleep(350);
    }
    if (!popup) {
      const list = await httpJson(`http://127.0.0.1:${devPort}/json/list`);
      throw new Error('未找到清页扩展 popup（候选：' + [...triedExtIds].join(', ') + '）：' + JSON.stringify(list.map((t) => ({ type: t.type, url: t.url }))));
    }
    log('extension:', extId, 'fixture port:', port);

    // 1) 夹具页面 target
    const pageTarget = await newTarget('about:blank');
    page = new CDP(pageTarget.webSocketDebuggerUrl, 'fixture-page');
    await page.open();
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    await page.send('Network.setCacheDisabled', { cacheDisabled: true });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 960, deviceScaleFactor: 1, mobile: false });

    const firstUrl = `https://${FIXTURES.example.host}:${port}/f/example.html`;
    currentUrl = firstUrl;
    await page.send('Page.navigate', { url: firstUrl });
    await waitFor(async () => page.evaluate(`location.href === ${JSON.stringify(firstUrl)} && document.readyState === 'complete'`), 10000);

    // 2) 扩展 popup 页面（独立 target；用 addScriptToEvaluateOnNewDocument 模拟「点击图标时的 activeTab」）
    await popup.send('Page.bringToFront');
    await popup.send('Emulation.setDeviceMetricsOverride', { width: 392, height: 700, deviceScaleFactor: 2, mobile: false });
    await popup.send('Page.reload', { ignoreCache: true });
    await sleep(600);

    const tabsInPopup = await popup.evaluate(`chrome.tabs.query({}).then(ts => ts.map(t => ({id:t.id, url:t.url, active:t.active})))`);
    const fixtureTab = tabsInPopup.find((t) => t.url && t.url.includes(`:${port}/f/example.html`));
    if (!fixtureTab) throw new Error('未找到夹具标签页：' + JSON.stringify(tabsInPopup));
    pageTabId = fixtureTab.id;
    log('fixture tab id:', pageTabId);

    await popup.evaluate(`localStorage.setItem('qp_e2e_tab_url', ${JSON.stringify(firstUrl)})`);
    await popup.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const FIXED_TAB_ID = ${Number(pageTabId)};
        const FALLBACK = ${JSON.stringify(firstUrl)};
        const fakeQuery = function (query, callback) {
          let url = FALLBACK;
          try { url = localStorage.getItem('qp_e2e_tab_url') || FALLBACK; } catch (err) {}
          const tabs = [{ id: FIXED_TAB_ID, url, active: true, windowId: 1, index: 0, title: 'fixture', status: 'complete' }];
          if (typeof callback === 'function') { callback(tabs); return; }
          return Promise.resolve(tabs);
        };
        try { chrome.tabs.query = fakeQuery; } catch (err) {}
        try { if (chrome.tabs.query !== fakeQuery) Object.defineProperty(chrome.tabs, 'query', { value: fakeQuery, configurable: true }); } catch (err) {}
      })();`,
    });
    await popup.send('Page.reload', { ignoreCache: true });
    await sleep(500);

    // ---------------------------------------------------------------------
    // 通用辅助
    // ---------------------------------------------------------------------
    const popupState = () => popup.evaluate(`(() => {
      const q = (id) => document.getElementById(id);
      return {
        host: q('siteHost').textContent,
        hostTitle: q('siteHost').title,
        badge: q('siteBadge').hidden ? '' : q('siteBadge').textContent,
        badgeClass: q('siteBadge').className,
        hidden: q('hiddenCount').textContent,
        summary: q('activeSummary').textContent,
        catSummary: q('categorySummary').textContent,
        rulesCount: q('rulesCount').textContent,
        master: q('masterToggle').getAttribute('aria-checked'),
        siteChecked: q('siteToggle').getAttribute('aria-checked'),
        siteDisabled: q('siteToggle').disabled,
        pickDisabled: q('pickBtn').disabled,
        dotOff: q('siteDot').classList.contains('is-off'),
        appOff: q('app').classList.contains('is-off'),
        toggles: Object.fromEntries([...document.querySelectorAll('.js-toggle')].map((b) => [b.dataset.key, { checked: b.getAttribute('aria-checked'), disabled: b.disabled }])),
        version: q('appVersion').textContent,
        toast: q('toast').hidden ? '' : q('toast').textContent,
        modalOpen: !q('modal').hidden,
        allText: (q('app').innerText || '').replace(/\\s+/g, ' ').trim(),
        appRect: (() => { const r = q('app').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        scrollH: document.documentElement.scrollHeight,
      };
    })()`);

    const popupCfg = () => popup.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || null)()`);

    const contentStats = () => popup.evaluate(`new Promise((resolve) => {
      try {
        chrome.tabs.sendMessage(${Number(pageTabId)}, { type: 'qp:getStats' }, (res) => {
          const err = chrome.runtime.lastError;
          resolve(err ? null : (res || null));
        });
      } catch (err) { resolve(null); }
    })`);

    const startPickerViaMessage = () => popup.evaluate(`new Promise((resolve) => {
      try { chrome.tabs.sendMessage(${Number(pageTabId)}, { type: 'qp:pickerStart' }, (res) => { const e = chrome.runtime.lastError; resolve(e ? null : res); }); } catch (err) { resolve(null); }
    })`);

    const dnrState = () => popup.evaluate(`(async () => {
      try {
        const enabled = await chrome.declarativeNetRequest.getEnabledRulesets();
        const session = await chrome.declarativeNetRequest.getSessionRules();
        return { enabled, session: session.map((r) => ({ id: r.id, priority: r.priority, action: r.action.type, domains: r.condition.requestDomains || [], types: r.condition.resourceTypes || [] })) };
      } catch (err) { return { error: String(err && err.message ? err.message : err) }; }
    })()`);

    const waitDnr = async (predicate, timeoutMs = 5000) => {
      let last = null;
      const ok = await waitFor(async () => {
        const st = await dnrState();
        last = st;
        return !st.error && predicate(st) ? st : null;
      }, timeoutMs, 160);
      return { ok: !!ok, state: last };
    };

    const badgeForPage = async () => {
      try {
        return await popup.evaluate(`chrome.action.getBadgeText({ tabId: ${Number(pageTabId)} })`);
      } catch (err) {
        return null;
      }
    };

    const reloadPopupFor = async (url) => {
      const host = new URL(url).hostname;
      await popup.evaluate(`localStorage.setItem('qp_e2e_tab_url', ${JSON.stringify(url)})`);
      await popup.send('Page.reload', { ignoreCache: true });
      const ok = await waitFor(async () => {
        try {
          const s = await popupState();
          return s.host === host && s.summary !== '正在统计本页…' && s.hidden !== '—' && !/无法连接/.test(s.summary);
        } catch (err) {
          return false;
        }
      }, 10000, 140);
      await waitFor(async () => {
        const st = await contentStats();
        return st && st.ok && st.ready;
      }, 4000, 120);
      await sleep(350);
      return !!ok;
    };

    const navigateFixture = async (key) => {
      const fixture = FIXTURES[key];
      const url = `https://${fixture.host}:${port}/f/${key}.html`;
      currentUrl = url;
      await page.send('Page.bringToFront');
      const navRes = await page.send('Page.navigate', { url });
      let lastDiag = null;
      const ok = await waitFor(async () => {
        try {
          const state = await page.evaluate(`({ href: location.href, rs: document.readyState, ok: location.href === ${JSON.stringify(url)} && document.readyState === 'complete' })`);
          lastDiag = state;
          return state.ok;
        } catch (err) {
          lastDiag = String(err && err.message ? err.message : err);
          return false;
        }
      }, 10000, 100);
      if (!ok) throw new Error('页面加载超时：' + url + ' nav=' + JSON.stringify(navRes) + ' diag=' + JSON.stringify(lastDiag) + ' logs=' + JSON.stringify(page.consoleLogs.slice(-6)));
      await sleep(180);
    };

    const loadSite = async (key) => {
      await navigateFixture(key);
      const ok = await reloadPopupFor(currentUrl);
      await sleep(450);
      return ok;
    };

    const pageEls = (ids) => page.evaluate(`(() => {
      const out = {};
      for (const id of ${JSON.stringify(ids)}) {
        const el = document.getElementById(id);
        if (!el) { out[id] = { missing: true }; continue; }
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        out[id] = {
          hidden: cs.display === 'none' || cs.visibility === 'hidden',
          visible: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0,
          marker: el.getAttribute('data-qp-hidden') === '1',
          display: cs.display,
          rect: [Math.round(r.width), Math.round(r.height)],
        };
      }
      return out;
    })()`);

    const pageMeta = () => page.evaluate(`(() => ({
      style: !!document.getElementById('qp-adblock-style'),
      markerCount: document.querySelectorAll('[data-qp-hidden="1"]').length,
      picker: !!document.getElementById('qp-picker'),
      toast: (document.getElementById('qp-toast') || {}).textContent || '',
      normalLoaded: window.__normalScriptLoaded || 0,
      adLoaded: window.__adScriptLoaded || 0,
      styleText: (document.getElementById('qp-adblock-style') || {}).textContent || '',
    }))()`);

    const assertEls = async (label, expectedHidden, expectedVisible, extraHidden = []) => {
      const hiddenIds = [...new Set([...expectedHidden, ...extraHidden])];
      const visibleIds = [...new Set(expectedVisible)];
      const st = await pageEls([...new Set([...hiddenIds, ...visibleIds])]);
      const bad = [];
      for (const id of hiddenIds) {
        if (!st[id] || !st[id].hidden) bad.push(`${id} 应隐藏(${JSON.stringify(st[id])})`);
      }
      for (const id of visibleIds) {
        if (!st[id] || !st[id].visible) bad.push(`${id} 应可见(${JSON.stringify(st[id])})`);
      }
      check(label, bad.length === 0, bad.length ? bad : 'ok');
      return st;
    };

    const waitCfg = async (predicate, timeoutMs = 4000) => {
      let last = null;
      const ok = await waitFor(async () => {
        const cfg = await popupCfg();
        last = cfg;
        return cfg && predicate(cfg) ? cfg : null;
      }, timeoutMs, 120);
      return ok;
    };

    const sleepAndStats = async () => {
      await sleep(120);
      return contentStats();
    };

    // ---------------------------------------------------------------------
    log('\n[1] 初始默认状态与弹窗布局（示例站点夹具）');
    // ---------------------------------------------------------------------
    await sleep(600);
    const initCfg = await popupCfg();
    check('默认配置：总开关与 5 个过滤项目全部开启，默认语言 auto，无禁用站点、无自定义规则',
      !!initCfg && initCfg.enabled === true && ['feed', 'display', 'float', 'video', 'network'].every((k) => initCfg[k] === true) &&
        initCfg.language === 'auto' &&
        Array.isArray(initCfg.disabledSites) && initCfg.disabledSites.length === 0 && initCfg.customRules === '',
      initCfg);

    const initPopup = await popupState();
    const initialAllText = initPopup.allText;
    const initMeta = await pageMeta();
    const initBadge = await waitFor(async () => {
      const b = await badgeForPage();
      return b === '7' ? b : null;
    }, 3000, 150);
    check('弹窗当前站点：主机名、通用规则徽标、站点开关、版本号、配置仅保存在本机',
      initPopup.host === 'www.example.com' && initPopup.badge === '通用规则' && initPopup.badgeClass.includes('badge--generic') &&
        initPopup.siteChecked === 'true' && initPopup.siteDisabled === false && initPopup.master === 'true' &&
        initPopup.version === 'v0.3.2' && initPopup.allText.includes('配置仅保存在本机') &&
        initPopup.allText.includes('免费开源 · 禁止倒卖或付费出售 · v0.3.2'),
      { host: initPopup.host, badge: initPopup.badge, version: initPopup.version });
    check('弹窗初始统计：本页已隐藏 7、生效规则为正数、角标同步为 7、选取元素按钮可用',
      initPopup.hidden === '7' && /生效规则 \d+ 条 · 请求拦截开/.test(initPopup.summary) && initPopup.catSummary === '全部开启' &&
        initPopup.pickDisabled === false && initPopup.toast === '' && initMeta.style === true && initBadge === '7',
      { hidden: initPopup.hidden, summary: initPopup.summary, badge: initBadge });

    const expectedDefaultHidden = ['ex-sponsored', 'ex-banner', 'ex-float', 'ex-overlay', 'ex-video', 'ex-label-card', 'ex-label-en'];
    const expectedDefaultVisible = ['ex-normal', 'ex-label-trap', 'ex-short-text', 'ex-dialog-wrap', 'ex-nav', 'ex-nav-ad', 'ex-nav-about', 'ex-custom', 'ex-global-custom', 'ex-pick-target'];
    const stExample = await assertEls('示例站点：四类广告与精确短标签被隐藏，正文/导航/对话框/非精确文字不误伤', expectedDefaultHidden, expectedDefaultVisible);
    check('英文短标签 Paid partnership 卡片被标记隐藏（data-qp-hidden）',
      stExample['ex-label-en']?.hidden === true && stExample['ex-label-en']?.marker === true,
      stExample['ex-label-en']);
    check('弹窗顺序：总开关在头部 → 当前站点 → 5 个过滤项目 → 选取元素/自定义规则；页面无真实站点名称',
      await popup.evaluate(`(() => {
        const h = document.querySelector('.header'), main = document.querySelector('.main');
        const order = [...main.children].map((c) => c.id || c.className);
        const keys = [...document.querySelectorAll('.row[data-key]')].map((r) => r.dataset.key);
        return JSON.stringify(order) === JSON.stringify(['site-card', 'panel', 'tools', 'statusNote']) &&
          JSON.stringify(keys) === JSON.stringify(['feed', 'display', 'float', 'video', 'network']) &&
          !!h.querySelector('#masterToggle');
      })()`), true);
    check('弹窗尺寸：宽 392、总高小于 600、无横向溢出',
      initPopup.appRect.w === 392 && initPopup.appRect.h < 600 && initPopup.scrollW <= initPopup.clientW,
      { rect: initPopup.appRect, scrollH: initPopup.scrollH, scrollW: initPopup.scrollW, clientW: initPopup.clientW });

    // 弹窗截图
    await popup.send('Emulation.setDeviceMetricsOverride', { width: 392, height: Math.max(300, initPopup.appRect.h), deviceScaleFactor: 2, mobile: false });
    await sleep(250);
    await popup.screenshot(path.join(OUT, 'popup-main.png'));
    await popup.send('Emulation.setDeviceMetricsOverride', { width: 392, height: 700, deviceScaleFactor: 2, mobile: false });
    await sleep(150);

    // ---------------------------------------------------------------------
    log('\n[2] 过滤项目分类开关（示例站点）');
    // ---------------------------------------------------------------------
    const clickToggle = async (key) => {
      await popup.evaluate(`document.querySelector('.js-toggle[data-key=${JSON.stringify(key)}]').click()`);
    };
    const expectField = async (key, value) => waitCfg((c) => c[key] === value);

    await clickToggle('feed');
    await expectField('feed', false);
    await sleepAndStats();
    await assertEls('关闭「信息流与搜索推广」：feed 规则与短标签标记撤销，其余分类保持隐藏',
      ['ex-banner', 'ex-float', 'ex-overlay', 'ex-video'], ['ex-sponsored', 'ex-label-card', 'ex-label-en', 'ex-normal']);
    let pp = await popupState();
    check('关闭 feed 后弹窗开关与摘要同步', pp.toggles.feed.checked === 'false' && pp.catSummary === '已开启 4/5', pp.toggles.feed);
    await clickToggle('feed');
    await expectField('feed', true);
    await sleepAndStats();
    await assertEls('重新开启「信息流与搜索推广」：推广卡片与短标签重新隐藏', ['ex-sponsored', 'ex-label-card', 'ex-label-en'], ['ex-normal']);

    await clickToggle('display');
    await expectField('display', false);
    await sleepAndStats();
    await assertEls('关闭「页面广告位」：横幅恢复显示', ['ex-sponsored', 'ex-float', 'ex-video'], ['ex-banner', 'ex-normal']);
    await clickToggle('display');
    await expectField('display', true);
    await sleepAndStats();

    await clickToggle('float');
    await expectField('float', false);
    await sleepAndStats();
    await assertEls('关闭「浮窗与弹窗」：浮窗/遮罩恢复显示', ['ex-sponsored', 'ex-banner', 'ex-video'], ['ex-float', 'ex-overlay', 'ex-normal']);
    await clickToggle('float');
    await expectField('float', true);
    await sleepAndStats();

    await clickToggle('video');
    await expectField('video', false);
    await sleepAndStats();
    await assertEls('关闭「视频播放页推广」：视频广告位恢复显示', ['ex-sponsored', 'ex-banner', 'ex-float'], ['ex-video', 'ex-normal']);
    await clickToggle('video');
    await expectField('video', true);
    await sleepAndStats();
    await assertEls('四项恢复开启后回到初始隐藏状态', expectedDefaultHidden, expectedDefaultVisible);

    // ---------------------------------------------------------------------
    log('\n[3] 站点暂停 / 恢复 与 DNR 会话放行（示例站点）');
    // ---------------------------------------------------------------------
    await popup.evaluate(`document.getElementById('siteToggle').click()`);
    const pausedCfg = await waitCfg((c) => Array.isArray(c.disabledSites) && c.disabledSites.includes('example.com'));
    check('点击站点开关：disabledSites 写入主域名 example.com', !!pausedCfg && pausedCfg.disabledSites.length === 1, pausedCfg && pausedCfg.disabledSites);
    const sess1 = await waitDnr((st) => st.session.some((r) => r.action === 'allowAllRequests' && r.domains.includes('example.com')), 4000);
    check('DNR 会话规则：为暂停站点生成 allowAllRequests 放行规则（高优先级）',
      sess1.ok && sess1.state.session[0].priority === 1000 && sess1.state.session[0].id === 1000 &&
        sess1.state.session[0].types.includes('main_frame'),
      sess1.state);
    await sleepAndStats();
    const armedMeta = await pageMeta();
    await assertEls('暂停站点后：页面所有元素恢复显示，样式与标记全部移除',
      [], [...expectedDefaultHidden, ...expectedDefaultVisible].filter((id) => id !== 'ex-label-en' && id !== 'ex-dialog-wrap'));
    check('暂停站点后：注入样式节点与隐藏标记清空', armedMeta.style === false && armedMeta.markerCount === 0, armedMeta);
    pp = await popupState();
    check('暂停站点后的弹窗状态：徽标已暂停、站点开关关闭、本页隐藏 0、选取按钮禁用',
      pp.badge === '已在此站点暂停' && pp.siteChecked === 'false' && pp.hidden === '0' && pp.summary.includes('已在此站点暂停') && pp.pickDisabled === true && pp.dotOff === true,
      { badge: pp.badge, hidden: pp.hidden, pickDisabled: pp.pickDisabled });
    const pausedBadge = await waitFor(async () => { const b = await badgeForPage(); return b === '' ? 'empty' : null; }, 2500, 150);
    check('暂停站点后角标清空', pausedBadge === 'empty', pausedBadge);

    await popup.evaluate(`document.getElementById('siteToggle').click()`);
    const resumedCfg = await waitCfg((c) => c.disabledSites.length === 0);
    check('再次点击站点开关：disabledSites 清空', !!resumedCfg, resumedCfg && resumedCfg.disabledSites);
    const sess2 = await waitDnr((st) => st.session.length === 0, 4000);
    check('恢复站点后 DNR 会话放行规则移除', sess2.ok, sess2.state);
    await sleepAndStats();
    await assertEls('恢复站点后：过滤立即重新生效', expectedDefaultHidden, expectedDefaultVisible);

    // ---------------------------------------------------------------------
    log('\n[4] 总开关（示例站点）');
    // ---------------------------------------------------------------------
    await popup.evaluate(`document.getElementById('masterToggle').click()`);
    const offCfg = await waitCfg((c) => c.enabled === false);
    check('点击总开关：配置 enabled=false', !!offCfg);
    const offDnr = await waitDnr((st) => !st.enabled.includes('network'), 5000);
    check('总开关关闭后 DNR 静态规则集 network 被禁用', offDnr.ok, offDnr.state && offDnr.state.enabled);
    await sleep(350);
    const offPopup = await popupState();
    const offMeta = await pageMeta();
    check('总开关关闭后弹窗：is-off、5 个分类开关禁用、隐藏数为 0、选取按钮禁用',
      offPopup.appOff === true && offPopup.master === 'false' && offPopup.hidden === '0' && offPopup.summary === '总开关已关闭' &&
        Object.values(offPopup.toggles).every((t) => t.disabled === true) && offPopup.pickDisabled === true,
      { master: offPopup.master, summary: offPopup.summary });
    check('总开关关闭后页面：样式与标记移除', offMeta.style === false && offMeta.markerCount === 0, offMeta);
    await assertEls('总开关关闭后：页面广告/推广卡片全部恢复显示', [], ['ex-sponsored', 'ex-banner', 'ex-float', 'ex-overlay', 'ex-video', 'ex-label-card', 'ex-label-en', 'ex-normal']);

    await popup.evaluate(`document.getElementById('masterToggle').click()`);
    const onCfg = await waitCfg((c) => c.enabled === true);
    check('再次点击总开关：配置 enabled=true', !!onCfg);
    const onDnr = await waitDnr((st) => st.enabled.includes('network'), 5000);
    check('总开关恢复后 DNR 静态规则集 network 重新启用', onDnr.ok, onDnr.state && onDnr.state.enabled);
    await sleepAndStats();
    await sleep(250);
    await assertEls('总开关恢复后：隐藏恢复', expectedDefaultHidden, expectedDefaultVisible);
    const onPopup = await popupState();
    check('总开关恢复后弹窗：开关可用、统计恢复 7', onPopup.appOff === false && onPopup.master === 'true' && onPopup.hidden === '7' && onPopup.pickDisabled === false, { hidden: onPopup.hidden });

    // ---------------------------------------------------------------------
    log('\n[5] 自定义规则弹层：校验 / 取消 / 保存 / 恢复默认');
    // ---------------------------------------------------------------------
    const modalInfo = () => popup.evaluate(`(() => {
      const m = document.getElementById('modal');
      const card = m.querySelector('.modal-card');
      const r = card.getBoundingClientRect();
      const f = document.getElementById('rulesFeedback');
      return {
        open: !m.hidden,
        input: document.getElementById('rulesInput').value,
        feedback: f.textContent,
        feedbackClass: f.className,
        saveDisabled: document.getElementById('saveRules').disabled,
        resetText: document.getElementById('resetBtn').textContent,
        rect: { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) },
        viewportH: innerHeight,
      };
    })()`);
    const setRules = async (text) => {
      await popup.evaluate(`(() => {
        const t = document.getElementById('rulesInput');
        t.value = ${JSON.stringify(text)};
        t.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await sleep(80);
      return modalInfo();
    };

    await popup.evaluate(`document.getElementById('rulesBtn').click()`);
    await sleep(200);
    let mi = await modalInfo();
    check('点击「自定义规则」打开弹层：空规则显示 0 条 / 当前站点生效 0 条，保存可用，弹层不超出视口',
      mi.open && mi.feedback.includes('共 0 条有效规则') && mi.feedback.includes('当前站点生效 0 条') && mi.saveDisabled === false &&
        mi.rect.bottom <= mi.viewportH + 1 && mi.rect.h < 520,
      { feedback: mi.feedback, rect: mi.rect, viewportH: mi.viewportH });
    await popup.screenshot(path.join(OUT, 'popup-rules.png'));

    mi = await setRules('##body\n.a ||\n');
    check('无效规则行级反馈：拒绝整页规则与非法 CSS 选择器，禁用保存',
      mi.feedbackClass.includes('is-error') && mi.feedback.includes('2 处错误') && mi.feedback.includes('第 1 行') && mi.feedback.includes('第 2 行') &&
        mi.saveDisabled === true,
      { feedback: mi.feedback, disabled: mi.saveDisabled });

    mi = await setRules('example.com##.my-custom-box\n##.global-custom-box\n! 注释\n');
    check('有效规则反馈：共 2 条有效规则、当前站点生效 2 条，允许保存',
      mi.feedbackClass.includes('is-ok') && mi.feedback.includes('共 2 条有效规则') && mi.feedback.includes('当前站点生效 2 条') && mi.saveDisabled === false,
      mi.feedback);

    await popup.evaluate(`document.getElementById('modalCancel').click()`);
    await sleep(150);
    mi = await modalInfo();
    let cfgNow = await popupCfg();
    await assertEls('取消自定义规则弹层：不保存，页面不变', ['ex-sponsored', 'ex-banner', 'ex-label-card'], ['ex-custom', 'ex-global-custom', 'ex-normal']);
    check('取消后弹层关闭且 customRules 仍为空', mi.open === false && cfgNow.customRules === '', { open: mi.open, rules: cfgNow.customRules });

    await popup.evaluate(`document.getElementById('rulesBtn').click()`);
    await sleep(150);
    await setRules('example.com##.my-custom-box\n##.global-custom-box\n! 注释\n');
    await popup.evaluate(`document.getElementById('saveRules').click()`);
    const savedCfg = await waitCfg((c) => c.customRules === 'example.com##.my-custom-box\n##.global-custom-box');
    await sleepAndStats();
    await sleep(150);
    mi = await modalInfo();
    pp = await popupState();
    await assertEls('保存自定义规则后：当前站点与全局自定义选择器立即生效', ['ex-custom', 'ex-global-custom', 'ex-sponsored', 'ex-banner', 'ex-label-card'], ['ex-normal']);
    check('保存后：弹层关闭、规则条数徽标=2、本页隐藏数量 7→9',
      !!savedCfg && mi.open === false && pp.rulesCount === '2' && pp.hidden === '9' && pp.toast.includes('自定义规则已保存'),
      { cfg: savedCfg && savedCfg.customRules, rulesCount: pp.rulesCount, hidden: pp.hidden, toast: pp.toast });
    const badge9 = await waitFor(async () => { const b = await badgeForPage(); return b === '9' ? b : null; }, 2500, 150);
    check('保存自定义规则后角标更新为 9', badge9 === '9', badge9);

    await popup.evaluate(`document.getElementById('rulesBtn').click()`);
    await sleep(150);
    mi = await modalInfo();
    check('重新打开弹层回填已保存规则', mi.open === true && mi.input === 'example.com##.my-custom-box\n##.global-custom-box' && mi.feedback.includes('共 2 条有效规则'), mi.input);
    await popup.evaluate(`document.getElementById('resetBtn').click()`);
    await sleep(80);
    mi = await modalInfo();
    cfgNow = await popupCfg();
    check('恢复默认第一次点击：进入确认态，不立即清空',
      mi.resetText.includes('再点一次确认') && mi.open === true && cfgNow.customRules.length > 0,
      { resetText: mi.resetText, rules: cfgNow.customRules });
    await popup.evaluate(`document.getElementById('resetBtn').click()`);
    const resetCfg = await waitCfg((c) => c.customRules === '');
    await sleepAndStats();
    await sleep(200);
    mi = await modalInfo();
    pp = await popupState();
    await assertEls('恢复默认后：自定义隐藏失效，页面回到初始状态', ['ex-sponsored', 'ex-banner', 'ex-float', 'ex-overlay', 'ex-video', 'ex-label-card', 'ex-label-en'], ['ex-custom', 'ex-global-custom', 'ex-normal']);
    check('恢复默认后：弹层关闭、customRules 清空、徽标=0、本页隐藏回到 7',
      !!resetCfg && mi.open === false && pp.rulesCount === '0' && pp.hidden === '7' && pp.toast.includes('已恢复默认规则'),
      { rulesCount: pp.rulesCount, hidden: pp.hidden, toast: pp.toast });

    // ---------------------------------------------------------------------
    log('\n[6] 视频站夹具：专属规则 + 网络层 DNR + 站点暂停放行');
    // ---------------------------------------------------------------------
    server.resetHits();
    const loadedBili = await loadSite('bilibili');
    check('视频站夹具：弹窗读取当前站点 www.bilibili.com，专属规则徽标，统计为正数',
      loadedBili && (await popupState()).host === 'www.bilibili.com' ? true : false,
      loadedBili ? await popupState() : 'popup 未就绪');
    const biliPopup = await popupState();
    check('专属规则站点：徽标「专属规则」、生效规则数 > 30、本页已隐藏数量与页面匹配',
      biliPopup.badge === '专属规则' && !biliPopup.badgeClass.includes('badge--generic') && /生效规则 (\d+) 条/.test(biliPopup.summary) &&
        Number((biliPopup.summary.match(/生效规则 (\d+) 条/) || [])[1]) > 30 && Number(biliPopup.hidden) > 10,
      { badge: biliPopup.badge, summary: biliPopup.summary, hidden: biliPopup.hidden });

    const biliHidden = ['bili-swipe', 'bili-old', 'bili-new', 'bili-stats-ad', 'bili-standalone', 'bili-ext-link', 'bili-label-card', 'bili-banner-display', 'bili-banner-home', 'bili-fixed-ad', 'bili-ad-report', 'bili-game-card', 'bili-activity-item', 'bili-player-overlay', 'bili-promo-paired'];
    const biliVisible = ['bili-normal', 'bili-fixed-normal', 'bili-mention', 'bili-normal-rcmd', 'bili-local-link', 'bili-nav', 'bili-nav-ad', 'bili-player-wrap', 'bili-promo-list', 'bili-resource-normal-card'];
    const stBili = await assertEls('视频站夹具：信息流/播放页/浮窗/横幅/短标签广告隐藏，普通卡片与导航可见', biliHidden, biliVisible);
    check('视频站夹具：广告卡片含「广告」短标签被标记，普通简介与导航文字不误伤',
      stBili['bili-label-card']?.marker === true && stBili['bili-mention']?.hidden === false && stBili['bili-nav-ad']?.hidden === false,
      { label: stBili['bili-label-card'], mention: stBili['bili-mention'], nav: stBili['bili-nav-ad'] });

    const biliMeta0 = await pageMeta();
    check('网络层默认拦截：同站普通脚本加载成功；第三方广告脚本与限定广告路径均未到达服务器（页面无 __adScriptLoaded）',
      biliMeta0.normalLoaded === 1 && biliMeta0.adLoaded === 0 &&
        server.count('www.bilibili.com', '/normal.js') >= 1 &&
        server.count('doubleclick.net', '/ad.js') === 0 &&
        server.count('api.bilibili.com', '/x/ad/list') === 0,
      { meta: { normal: biliMeta0.normalLoaded, ad: biliMeta0.adLoaded }, hits: { normal: server.count('www.bilibili.com', '/normal.js'), doubleclick: server.count('doubleclick.net', '/ad.js'), biliApi: server.count('api.bilibili.com', '/x/ad/list') } });

    // 关闭广告请求拦截 → DNR 规则集禁用，广告脚本放行，但外观过滤仍生效
    await clickToggle('network');
    await expectField('network', false);
    const netOffDnr = await waitDnr((st) => !st.enabled.includes('network'), 5000);
    check('关闭「广告请求拦截」后 DNR 静态规则集 network 被禁用', netOffDnr.ok, netOffDnr.state && netOffDnr.state.enabled);
    server.resetHits();
    await navigateFixture('bilibili');
    await reloadPopupFor(currentUrl);
    await sleep(500);
    const biliMetaNetOff = await pageMeta();
    const biliPopupNetOff = await popupState();
    check('网络拦截关闭后刷新：第三方广告脚本与限定广告路径均加载成功，普通脚本也正常',
      biliMetaNetOff.normalLoaded === 1 && biliMetaNetOff.adLoaded >= 1 &&
        server.count('doubleclick.net', '/ad.js') >= 1 && server.count('api.bilibili.com', '/x/ad/list') >= 1 &&
        biliPopupNetOff.summary.includes('请求拦截关'),
      { meta: { normal: biliMetaNetOff.normalLoaded, ad: biliMetaNetOff.adLoaded }, summary: biliPopupNetOff.summary });
    await assertEls('仅关闭网络拦截时：外观隐藏仍保持生效', biliHidden, biliVisible);

    await clickToggle('network');
    await expectField('network', true);
    const netOnDnr = await waitDnr((st) => st.enabled.includes('network'), 5000);
    check('重新开启「广告请求拦截」：network 规则集恢复启用', netOnDnr.ok, netOnDnr.state && netOnDnr.state.enabled);

    // 暂停站点 → allowAllRequests 放行网络 + 外观全部还原
    await popup.evaluate(`document.getElementById('siteToggle').click()`);
    const biliPausedCfg = await waitCfg((c) => c.disabledSites.includes('bilibili.com'));
    check('暂停视频站：disabledSites 写入 bilibili.com', !!biliPausedCfg, biliPausedCfg && biliPausedCfg.disabledSites);
    const biliSess = await waitDnr((st) => st.session.some((r) => r.action === 'allowAllRequests' && r.domains.includes('bilibili.com')), 5000);
    check('暂停视频站：DNR 生成 allowAllRequests 会话规则且静态规则集仍保持启用',
      biliSess.ok && biliSess.state.enabled.includes('network'),
      biliSess.state);
    server.resetHits();
    await navigateFixture('bilibili');
    await reloadPopupFor(currentUrl);
    await sleep(600);
    const biliMetaPaused = await pageMeta();
    const biliPopupPaused = await popupState();
    await assertEls('暂停视频站后刷新：页面所有广告与正常内容均显示，样式/标记移除',
      [], [...biliHidden, ...biliVisible], []);
    check('暂停视频站后刷新：ad 请求被 allowAllRequests 放行（到站计数 > 0），普通脚本正常',
      biliMetaPaused.style === false && biliMetaPaused.markerCount === 0 &&
        biliMetaPaused.normalLoaded === 1 && biliMetaPaused.adLoaded >= 1 &&
        server.count('doubleclick.net', '/ad.js') >= 1 && server.count('api.bilibili.com', '/x/ad/list') >= 1 &&
        biliPopupPaused.badge === '已在此站点暂停' && biliPopupPaused.hidden === '0',
      { meta: { style: biliMetaPaused.style, markers: biliMetaPaused.markerCount, normal: biliMetaPaused.normalLoaded, ad: biliMetaPaused.adLoaded }, hits: { dc: server.count('doubleclick.net', '/ad.js'), api: server.count('api.bilibili.com', '/x/ad/list') }, popup: biliPopupPaused.badge });

    await popup.evaluate(`document.getElementById('siteToggle').click()`);
    await waitCfg((c) => c.disabledSites.length === 0);
    const biliSessGone = await waitDnr((st) => st.session.length === 0, 5000);
    check('恢复视频站：会话放行规则移除，network 规则集仍启用', biliSessGone.ok && biliSessGone.state.enabled.includes('network'), biliSessGone.state);
    server.resetHits();
    await navigateFixture('bilibili');
    await reloadPopupFor(currentUrl);
    await sleep(600);
    const biliMetaResumed = await pageMeta();
    await assertEls('恢复视频站后刷新：隐藏重新生效', biliHidden, biliVisible);
    check('恢复视频站后刷新：广告请求重新被拦截（到站计数 0）',
      biliMetaResumed.normalLoaded === 1 && biliMetaResumed.adLoaded === 0 &&
        server.count('doubleclick.net', '/ad.js') === 0 && server.count('api.bilibili.com', '/x/ad/list') === 0,
      { meta: { normal: biliMetaResumed.normalLoaded, ad: biliMetaResumed.adLoaded }, hits: { dc: server.count('doubleclick.net', '/ad.js'), api: server.count('api.bilibili.com', '/x/ad/list') } });

    // DNR 不拦 main_frame：直接访问第三方广告域名夹具页面（仍可打开）
    await page.send('Page.navigate', { url: `https://doubleclick.net:${port}/f/example.html` });
    const mainFrameOk = await waitFor(async () => {
      try {
        return await page.evaluate(`location.hostname === 'doubleclick.net' && document.readyState === 'complete' && !!document.getElementById('ex-main')`);
      } catch (err) { return false; }
    }, 6000, 120);
    check('DNR 不拦截 main_frame 导航：直接打开第三方广告域名的普通页面不受影响', !!mainFrameOk);
    // 返回示例站点（供后续拾取器测试前保持 popup 正常）
    currentUrl = firstUrl;

    // ---------------------------------------------------------------------
    log('\n[7] 各站点夹具：专属规则与短标签识别（离线最小 DOM）');
    // ---------------------------------------------------------------------
    const siteCases = [
      {
        key: 'youtube',
        hidden: ['yt-ad-item', 'yt-ad-slot', 'yt-infeed', 'yt-banner-promo', 'yt-display-ad', 'yt-sparkles', 'yt-statement', 'yt-rich-section', 'yt-overlay', 'yt-video-ads', 'yt-generic-banner', 'masthead-ad'],
        visible: ['yt-normal', 'yt-normal-generic', 'masthead'],
        label: '视频社区夹具：播放页/信息流/横幅广告隐藏，普通卡片与页头可见',
        badge: '专属规则',
      },
      {
        key: 'x',
        hidden: ['x-ad-cell', 'x-sponsor-cell', 'x-badge-cell', 'x-promoted-trend'],
        visible: ['x-normal-cell', 'x-normal-tweet', 'x-normal-trend'],
        label: '社交动态夹具 A：User-Name 下 Ad/Sponsored 标记、Promoted 趋势与 adBadge 隐藏；正文提到 Ad 与普通趋势不误伤',
        badge: '专属规则',
        extra: async () => {
          const st = await pageEls(['x-ad-cell', 'x-sponsor-cell', 'x-promoted-trend', 'x-badge-cell']);
          check('X 夹具：前三条靠标记隐藏（marker=true），adBadge 靠结构 CSS 隐藏',
            st['x-ad-cell'].marker === true && st['x-sponsor-cell'].marker === true && st['x-promoted-trend'].marker === true && st['x-badge-cell'].hidden === true,
            st);
        },
      },
      {
        key: 'facebook',
        hidden: ['fb-feed-aria', 'fb-article-label'],
        visible: ['fb-normal-article', 'fb-comment-article', 'fb-comment'],
        label: '社交动态夹具 B：aria-label 推广单元与带 Sponsored 标签的帖子隐藏；评论里的 Sponsored 与正文中广告一词不误伤',
        badge: '专属规则',
        extra: async () => {
          const st = await pageEls(['fb-article-label', 'fb-normal-feed']);
          check('Facebook 夹具：帖子正文标签走标记隐藏，父级容器不被整块误伤',
            st['fb-article-label'].marker === true && st['fb-article-label'].hidden === true && st['fb-normal-feed'].visible === true,
            st);
        },
      },
      {
        key: 'douyin',
        hidden: ['dy-feed-ad', 'dy-ad-card', 'dy-label-card'],
        visible: ['dy-normal', 'dy-normal-mention', 'dy-normal-2'],
        label: '短视频夹具：data-e2e 广告卡片与带精确广告标签的普通卡片隐藏，普通视频不误伤',
        badge: '专属规则',
      },
      {
        key: 'taobao',
        hidden: ['tb-home-banner', 'tb-user-banner', 'tb-ad-card', 'tb-label-card', 'tb-link-label-card', 'tb-bare-simba'],
        visible: ['tb-normal-card', 'tb-normal-item'],
        label: '综合电商夹具：首页横幅、推广链接商品卡、广告标签卡与裸推广链接隐藏；普通商品卡可见',
        badge: '专属规则',
      },
      {
        key: 'jd',
        hidden: ['J_promo_lk', 'jd-promo-lk', 'jd-ad-wrap', 'jd-ad-item', 'jd-label-item'],
        visible: ['jd-normal-item', 'jd-list'],
        label: '电商平台夹具：促销位、含角标的商品项与带赞助标签的商品隐藏；普通商品可见',
        badge: '专属规则',
      },
      {
        key: 'pinduoduo',
        hidden: ['pdd-ad-card', 'pdd-adCard', 'pdd-ad-item', 'pdd-label-card'],
        visible: ['pdd-normal', 'pdd-normal-2'],
        label: '移动购物夹具（子域名）：ad-card / adCard / ad-item 与广告标签卡隐藏；普通商品可见',
        badge: '专属规则',
      },
      {
        key: 'pixiv',
        hidden: ['px-frame', 'adsdk-top', 'px-ad-li', 'px-ad-iframe-wrap', 'px-doubleclick-wrap'],
        visible: ['px-normal-li', 'px-normal-art'],
        label: '插画社区夹具：广告框、adsdk 容器、含广告 iframe 的外层与列表项隐藏；普通作品可见',
        badge: '专属规则',
      },
      {
        key: 'civitai',
        hidden: ['cv-ad-slot', 'cv-ad-container', 'cv-banner', 'cv-adsense-wrap', 'cv-label-card',
          'cv-user-mb', 'cv-user-container', 'cv-user-r1g', 'cv-user-r3g', 'cv-user-r12r', 'cv-user-r344', 'cv-user-r3nk'],
        visible: ['cv-normal', 'cv-normal-2', 'cv-user-wrap'],
        label: '模型分享夹具：原有结构规则 + 用户实测选定的 9 条广告位选择器全部隐藏；普通模型卡与容器外层可见',
        badge: '专属规则',
      },
      {
        key: 'liblib',
        hidden: ['lb-adBanner', 'lb-bannerAd', 'lb-data-ad', 'lb-testid-ad', 'lb-label-card', 'lb-user-header', 'lb-user-banner'],
        visible: ['lb-normal', 'lb-normal-2'],
        label: '模型社区夹具：原有规则 + 用户实测选定的顶部活动横幅与固定页头隐藏；普通模型卡可见',
        badge: '专属规则',
      },
      {
        key: 'generic',
        hidden: ['gen-banner-extra', 'gen-container-wide', 'gen-slot-holder', 'gen-sidebar-box', 'gen-guanggao',
          'gen-sponsor-card', 'gen-sponsored-wide', 'gen-native-ad', 'gen-ads-top', 'gen-banner-ad',
          'ad-leaderboard-top', 'gen-popunder', 'gen-sticky-ad', 'gen-video-ads-wrap', 'gen-data-placement',
          'gen-adsense', 'gen-doubleclick'],
        visible: ['gen-head-banner', 'gen-head-container', 'gen-download-card', 'gen-address-book',
          'gen-gradient-banner', 'gen-read-more', 'gen-shadow-wrapper', 'gen-head-banner-wrap', 'gen-normal-article'],
        label: '通用广告夹具（任意网站）：ad / ads 词边界与常见广告命名全部隐藏；head-* / download-* / address-* 等相似类名不误伤',
        badge: '通用规则',
        extra: async () => {
          const m = await pageMeta();
          const cproHits = server.count('cpro.baidu.com', '/ad.js');
          check('通用广告夹具：第三方广告联盟脚本被网络规则拦截，本域普通脚本正常加载',
            m.normalLoaded === 1 && m.adLoaded === 0 && cproHits === 0,
            { normalLoaded: m.normalLoaded, adLoaded: m.adLoaded, cproHits });
        },
      },
      {
        key: 'baidu',
        hidden: ['bd-top-ad-1', 'bd-top-ad-2', 'bd-ecom-ad', 'bd-standard-ad', 'bd-right-td'],
        visible: ['bd-normal-1', 'bd-normal-mention', 'bd-recommend', 'bd-right-normal'],
        label: '搜索结果夹具 A：顶部推广块、电商推广卡、标准样式推广结果与右侧推广单元格隐藏；正常结果、相关搜索与含“广告”字样的正文可见',
        badge: '专属规则',
        extra: async () => {
          const m = await pageMeta();
          const gdtHits = server.count('gdt.qq.com', '/ad.js');
          check('搜索结果夹具 A：第三方广告脚本被网络规则拦截，本域普通脚本正常加载',
            m.normalLoaded === 1 && m.adLoaded === 0 && gdtHits === 0,
            { normalLoaded: m.normalLoaded, adLoaded: m.adLoaded, gdtHits });
        },
      },
      {
        key: 'so',
        hidden: ['m-spread-left', 'm-spread-bottom', 'so_kw-ad', 'side_wrap', 'm-mohe-right',
          'mohe-softbox', 'mohe-biu_software_test', 'mohe-biu_360xiaoyouxi', 'mohe-biu_3dmgame_strategy',
          'mohe-b2b_360', 'mohe-biu_softbox', 'mohe-biu_3c_general', 'so-official-recom'],
        visible: ['so-normal-1', 'so-normal-mention', 'so-right-normal', 'so-ai-card'],
        label: '搜索结果夹具 B：商业推广容器、软件/小游戏推广卡、货源/导购卡与推荐图文列表隐藏；正常搜索结果、含“广告”字样的正文、侧栏推荐与 AI 卡片可见',
        badge: '专属规则',
      },
    ];

    for (const c of siteCases) {
      await loadSite(c.key);
      const p = await popupState();
      check(`${c.key} 夹具弹窗：主机名、${c.badge}徽标、隐藏数量与页面一致`,
        p.host === FIXTURES[c.key].host && p.badge === c.badge && p.siteChecked === 'true' && /^\d+$/.test(p.hidden) && Number(p.hidden) >= c.hidden.length,
        { host: p.host, badge: p.badge, hidden: p.hidden, summary: p.summary });
      await assertEls(c.label, c.hidden, c.visible);
      if (c.extra) await c.extra();
      const badge = await waitFor(async () => {
        const b = await badgeForPage();
        return b === p.hidden ? b : null;
      }, 2500, 150);
      check(`${c.key} 夹具：角标数字 = 弹窗本页已隐藏数量 (${p.hidden})`, badge === p.hidden, badge);
    }

    // ---------------------------------------------------------------------
    log('\n[8] 中英双语切换、弹窗校验提示与内容脚本提示语言');
    // ---------------------------------------------------------------------
    await loadSite('example');
    const langDefault = await popup.evaluate(`(() => ({
      htmlLang: document.documentElement.lang,
      title: document.title,
      active: Array.from(document.querySelectorAll('.lang-btn.is-active')).map((b) => b.dataset.lang),
      pressed: Array.from(document.querySelectorAll('.lang-btn')).map((b) => [b.dataset.lang, b.getAttribute('aria-pressed')]),
    }))()`);
    check('默认语言跟随浏览器（zh-CN）：弹窗中文、语言按钮高亮中文',
      langDefault.htmlLang === 'zh-CN' && langDefault.title === '清页 · 广告与干扰过滤' &&
        langDefault.active.length === 1 && langDefault.active[0] === 'zh' &&
        langDefault.pressed.some(([k, v]) => k === 'zh' && v === 'true') &&
        langDefault.pressed.some(([k, v]) => k === 'en' && v === 'false'),
      langDefault);

    await popup.evaluate(`document.querySelector('.lang-btn[data-lang="en"]').click()`);
    const enCfg = await waitCfg((c) => c.language === 'en');
    await sleep(300);
    const enState = await popupState();
    const enMeta = await popup.evaluate(`(() => ({
      htmlLang: document.documentElement.lang,
      title: document.title,
      active: Array.from(document.querySelectorAll('.lang-btn.is-active')).map((b) => b.dataset.lang),
      siteLabel: document.querySelector('.site-label span:last-child').textContent,
      hiddenLabel: document.querySelector('.stat-main span:last-child').textContent,
      pickText: document.querySelector('#pickBtn span[data-i18n]').textContent,
      rulesText: document.querySelector('#rulesBtn span[data-i18n]').textContent,
      notice: document.querySelector('.footer-notice').textContent,
      filterTitle: document.getElementById('filterTitle').textContent,
      masterAria: document.getElementById('masterToggle').getAttribute('aria-label'),
      masterTitle: document.getElementById('masterToggle').getAttribute('title'),
    }))()`);
    check('切换 English：配置写入 language=en，弹窗静态/动态文案与摘要全部切到英文',
      !!enCfg && enState.host === 'www.example.com' && enState.hidden === '7' &&
        enState.badge === 'General rules' && /^\d+ active rules · Request blocking on$/.test(enState.summary) &&
        enState.catSummary === 'All on' && enState.version === 'v0.3.2' &&
        enMeta.htmlLang === 'en' && enMeta.title === 'CleanPage · Ad & Clutter Filter' &&
        enMeta.active.length === 1 && enMeta.active[0] === 'en' &&
        enMeta.siteLabel === 'Current site' && enMeta.hiddenLabel === 'Hidden on this page' &&
        enMeta.pickText === 'Pick page element' && enMeta.rulesText === 'Custom rules' &&
        enMeta.notice === 'Free & open source · Not for resale' && enMeta.filterTitle === 'Filters' &&
        enMeta.masterAria === 'Master switch' && enMeta.masterTitle.includes('click to pause') &&
        enState.allText.includes('Settings stay on this device') && !enState.allText.includes('配置仅保存在本机'),
      { cfgLang: enCfg && enCfg.language, summary: enState.summary, badge: enState.badge, meta: enMeta });

    await popup.evaluate(`document.getElementById('rulesBtn').click()`);
    await sleep(150);
    const enModal = await popup.evaluate(`(() => {
      const input = document.getElementById('rulesInput');
      input.value = '##body';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const f = document.getElementById('rulesFeedback');
      return {
        title: document.getElementById('modalTitle').textContent,
        sub: document.querySelector('.modal-head p').textContent,
        hint: document.querySelector('.hint').textContent,
        reset: document.getElementById('resetBtn').textContent,
        cancel: document.getElementById('modalCancel').textContent,
        save: document.getElementById('saveRules').textContent,
        feedback: f.textContent,
        saveDisabled: document.getElementById('saveRules').disabled,
        rectH: Math.round(document.querySelector('.modal-card').getBoundingClientRect().height),
      };
    })()`);
    check('英文模式：自定义规则弹层文案与错误反馈（含规则解析错误）均为英文且禁用保存',
      enModal.title === 'Custom hiding rules' && enModal.sub.includes('one rule per line') &&
        enModal.hint.includes('Supports') && enModal.reset === 'Reset to defaults' &&
        enModal.cancel === 'Cancel' && enModal.save === 'Save & apply' &&
        enModal.feedback.includes('Line 1') && enModal.feedback.includes('whole page') &&
        enModal.saveDisabled === true && enModal.rectH < 520,
      enModal);
    await popup.evaluate(`document.getElementById('modalCancel').click()`);
    await sleep(120);

    const rEn = await startPickerViaMessage();
    await sleep(200);
    const enBar = await page.evaluate(`(document.querySelector('#qp-picker .qp-pk-bar') || {}).textContent || ''`);
    check('英文模式：页面拾取器提示条为英文', !!rEn && rEn.ok === true && enBar.includes('Click to hide') && enBar.includes('Esc'), { r: rEn, bar: enBar });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await sleep(150);
    check('英文模式：按 Esc 关闭拾取器', (await pageMeta()).picker === false);

    await popup.evaluate(`document.querySelector('.lang-btn[data-lang="zh"]').click()`);
    const zhCfg = await waitCfg((c) => c.language === 'zh');
    await sleep(300);
    const zhState = await popupState();
    const zhMeta = await popup.evaluate(`(() => ({
      htmlLang: document.documentElement.lang,
      title: document.title,
      active: Array.from(document.querySelectorAll('.lang-btn.is-active')).map((b) => b.dataset.lang),
      notice: document.querySelector('.footer-notice').textContent,
    }))()`);
    check('切回中文：配置 language=zh，弹窗与角标/摘要恢复中文',
      !!zhCfg && zhState.badge === '通用规则' && /生效规则 \d+ 条 · 请求拦截开/.test(zhState.summary) &&
        zhMeta.htmlLang === 'zh-CN' && zhMeta.title === '清页 · 广告与干扰过滤' &&
        zhMeta.active.length === 1 && zhMeta.active[0] === 'zh' &&
        zhMeta.notice === '免费开源 · 禁止倒卖或付费出售' &&
        zhState.allText.includes('配置仅保存在本机'),
      { cfgLang: zhCfg && zhCfg.language, summary: zhState.summary, badge: zhState.badge, meta: zhMeta });
    const rZh = await startPickerViaMessage();
    await sleep(180);
    const zhBar = await page.evaluate(`(document.querySelector('#qp-picker .qp-pk-bar') || {}).textContent || ''`);
    check('切回中文：页面拾取器提示条恢复中文', !!rZh && rZh.ok === true && zhBar.includes('点击隐藏') && zhBar.includes('Esc'), { r: rZh, bar: zhBar });
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await sleep(150);

    // ---------------------------------------------------------------------
    log('\n[9] 元素拾取器（示例站点夹具）');
    // ---------------------------------------------------------------------
    await loadSite('example');
    const beforePickerCfg = await popupCfg();
    check('拾取器测试前：示例站点恢复默认状态（隐藏 7、无自定义规则）',
      (await popupState()).hidden === '7' && beforePickerCfg.customRules === '',
      { hidden: (await popupState()).hidden, rules: beforePickerCfg.customRules });

    const rStart = await startPickerViaMessage();
    await sleep(200);
    check('拾取器启动：页面出现 #qp-picker 高亮层，提示条显示操作说明',
      !!rStart && rStart.ok === true && (await pageMeta()).picker === true &&
        (await page.evaluate(`document.querySelector('#qp-picker .qp-pk-bar').textContent`)).includes('点击隐藏'),
      rStart);

    await page.send('Page.bringToFront');
    const targetRect = await page.evaluate(`(() => {
      const el = document.getElementById('ex-pick-target');
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await sleep(120);
    const targetRect2 = await page.evaluate(`(() => {
      const el = document.getElementById('ex-pick-target');
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: targetRect2.x, y: targetRect2.y });
    await sleep(150);
    const hoverInfo = await page.evaluate(`(() => {
      const box = document.querySelector('#qp-picker .qp-pk-box');
      const tip = document.querySelector('#qp-picker .qp-pk-tip');
      const bar = document.querySelector('#qp-picker .qp-pk-bar');
      return { boxDisplay: box.style.display, tip: tip.textContent, bar: bar.textContent, boxRect: (() => { const r = box.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })() };
    })()`);
    check('鼠标悬停：高亮框贴合目标、提示条给出唯一选择器 #ex-pick-target（优先 ID）',
      hoverInfo.boxDisplay === 'block' && hoverInfo.tip.includes('#ex-pick-target') && hoverInfo.boxRect[0] > 200 && hoverInfo.boxRect[1] >= 70 && hoverInfo.bar.includes('↑ 扩大范围'),
      hoverInfo);

    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38, nativeVirtualKeyCode: 38 });
    await sleep(120);
    const upInfo = await page.evaluate(`(() => ({ bar: document.querySelector('#qp-picker .qp-pk-bar').textContent, tip: document.querySelector('#qp-picker .qp-pk-tip').textContent }))()`);
    check('按 ↑ 扩大一层：提示条显示（+1 层）与父级选择器 #ex-main',
      upInfo.bar.includes('+1 层') && upInfo.tip.includes('#ex-main'),
      upInfo);

    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40, nativeVirtualKeyCode: 40 });
    await sleep(120);
    const downInfo = await page.evaluate(`(() => ({ bar: document.querySelector('#qp-picker .qp-pk-bar').textContent, tip: document.querySelector('#qp-picker .qp-pk-tip').textContent }))()`);
    check('按 ↓ 缩小回目标：提示条回到 #ex-pick-target 且层数归零',
      !downInfo.bar.includes('+1 层') && downInfo.tip.includes('#ex-pick-target'),
      downInfo);

    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await sleep(200);
    const afterEscMeta = await pageMeta();
    const afterEscCfg = await popupCfg();
    check('按 Esc 取消拾取：高亮层移除、不新增规则、页面元素不被隐藏',
      afterEscMeta.picker === false && afterEscCfg.customRules === '' && (await pageEls(['ex-pick-target']))['ex-pick-target'].visible === true,
      { picker: afterEscMeta.picker, rules: afterEscCfg.customRules });

    // 通过弹窗「选取页面元素」按钮启动（测试按钮启动与保存闭环；弹窗可能自行关闭）
    try {
      await popup.evaluate(`document.getElementById('pickBtn').click()`);
    } catch (err) { /* 弹窗可能同步关闭 */ }
    const pickerAppeared = await waitFor(async () => {
      try { return (await pageMeta()).picker === true; } catch (err) { return false; }
    }, 3000, 100);
    check('点击弹窗「选取页面元素」：拾取器在页面启动', !!pickerAppeared);
    await page.send('Page.bringToFront');
    await page.evaluate(`document.getElementById('ex-pick-target').scrollIntoView({ block: 'center' })`);
    await sleep(150);
    const rect3 = await page.evaluate(`(() => { const r = document.getElementById('ex-pick-target').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect3.x, y: rect3.y });
    await sleep(150);
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect3.x, y: rect3.y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect3.x, y: rect3.y, button: 'left', clickCount: 1 });
    const savedPick = await waitFor(async () => {
      try { return await page.evaluate(`!!document.querySelector('#qp-toast') && document.querySelector('#qp-toast').textContent.includes('已隐藏该元素，规则已保存')`); } catch (err) { return false; }
    }, 4000, 120);
    const stPick = await pageEls(['ex-pick-target']);
    const pickMeta = await pageMeta();
    check('点击目标元素：拾取层关闭、目标即时隐藏、出现「已隐藏该元素，规则已保存」提示',
      !!savedPick && pickMeta.picker === false && stPick['ex-pick-target'].hidden === true,
      { savedPick: !!savedPick, picker: pickMeta.picker, target: stPick['ex-pick-target'], toast: pickMeta.toast });

    // 新建一个扩展页面读取 storage（弹窗 tab 可能已被 window.close 关闭）
    const readTarget = await newTarget(`chrome-extension://${extId}/popup/popup.html`);
    const reader = new CDP(readTarget.webSocketDebuggerUrl, 'storage-reader');
    await reader.open();
    await reader.send('Runtime.enable');
    await sleep(450);
    const pickedCfg = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || null)()`);
    const pickedBadge = await reader.evaluate(`chrome.action.getBadgeText({ tabId: ${Number(pageTabId)} })`);
    check('拾取保存：customRules 追加 example.com###ex-pick-target，角标增加为 8',
      !!pickedCfg && pickedCfg.customRules === 'example.com###ex-pick-target' && pickedBadge === '8',
      { rules: pickedCfg && pickedCfg.customRules, badge: pickedBadge });

    // ---------------------------------------------------------------------
    // v0.3.2 新增功能回归：同类批量拾取、已暂停站点弹层、域名前缀插入、页面轻提示
    // ---------------------------------------------------------------------
    await reader.evaluate(`(async () => {
      const cur = (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || {};
      await chrome.storage.local.set({ qp_config_v1: { ...cur, customRules: '', disabledSites: [] } });
      return true;
    })()`);
    await sleep(250);
    await page.evaluate(`(() => {
      const old = document.getElementById('grp-test-wrap');
      if (old) old.remove();
      const wrap = document.createElement('div');
      wrap.id = 'grp-test-wrap';
      wrap.style.cssText = 'position:relative;margin:16px;padding:8px;border:1px solid #ccc;background:#fff;';
      for (let i = 0; i < 5; i += 1) {
        const card = document.createElement('section');
        card.className = 'promo-group-card';
        card.style.cssText = 'display:block;width:240px;height:40px;margin:4px;padding:4px;background:#f4f4f4;';
        card.textContent = 'Promo unit number ' + i;
        wrap.appendChild(card);
      }
      document.body.appendChild(wrap);
      return document.querySelectorAll('.promo-group-card').length;
    })()`);
    await sleep(250);

    const startGroupPicker = await reader.evaluate(`new Promise((resolve) => {
      chrome.tabs.sendMessage(${Number(pageTabId)}, { type: 'qp:pickerStart' }, (res) => {
        const err = chrome.runtime.lastError;
        resolve(err ? null : res);
      });
    })`);
    check('v0.3.2 同类拾取：通过扩展消息成功启动拾取器', !!(startGroupPicker && startGroupPicker.ok), startGroupPicker);
    await page.send('Page.bringToFront');
    await page.evaluate(`document.querySelector('.promo-group-card').scrollIntoView({ block: 'center' })`);
    await sleep(200);
    const grpRect = await page.evaluate(`(() => {
      const r = document.querySelector('.promo-group-card').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: grpRect.x, y: grpRect.y });
    await sleep(150);
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
    await sleep(200);
    const grpPreview = await page.evaluate(`(() => {
      const bar = document.querySelector('#qp-picker .qp-pk-bar');
      const tip = document.querySelector('#qp-picker .qp-pk-tip');
      const cards = [...document.querySelectorAll('.promo-group-card')];
      return {
        bar: bar ? bar.textContent : '',
        tip: tip ? tip.textContent : '',
        boxes: document.querySelectorAll('#qp-picker .qp-pk-group-box').length,
        cards: cards.length,
        cleanDom: cards.every((c) => c.attributes.length <= 3),
      };
    })()`);
    check('v0.3.2 按 S 进入同类模式：提示条显示同类模式、预览虚线框覆盖 5 个匹配项且不改动页面元素属性',
      grpPreview.bar.includes('同类模式') && grpPreview.tip.includes('5') && grpPreview.boxes === 5 && grpPreview.cards === 5 && grpPreview.cleanDom,
      grpPreview);

    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: grpRect.x, y: grpRect.y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: grpRect.x, y: grpRect.y, button: 'left', clickCount: 1 });
    const groupToastOk = await waitFor(async () => {
      try {
        return await page.evaluate(`!!document.querySelector('#qp-toast') && document.querySelector('#qp-toast').textContent.includes('已隐藏 5 个相似元素，规则已保存')`);
      } catch (err) { return false; }
    }, 4000, 120);
    const groupResult = await page.evaluate(`({
      hiddenCount: [...document.querySelectorAll('.promo-group-card')].filter((el) => getComputedStyle(el).display === 'none').length,
      pickerOpen: !!document.getElementById('qp-picker'),
    })`);
    const groupCfg = await waitFor(async () => {
      const cfg = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || null)()`);
      return cfg && cfg.customRules.includes('##section.promo-group-card') ? cfg : null;
    }, 3000, 120);
    check('v0.3.2 同类模式单击一次：保存一条类名规则并隐藏全部 5 个同类元素，提示已隐藏 5 个',
      !!groupToastOk && groupResult.hiddenCount === 5 && groupResult.pickerOpen === false && !!groupCfg,
      { groupToastOk, groupResult, rules: groupCfg && groupCfg.customRules });

    // 已暂停站点弹层
    await reader.evaluate(`(async () => {
      const cur = (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || {};
      await chrome.storage.local.set({ qp_config_v1: { ...cur, disabledSites: ['example.com', 'paused-demo.example'] } });
      return true;
    })()`);
    await sleep(300);
    await reader.evaluate(`document.getElementById('sitesBtn').click()`);
    await sleep(120);
    const sitesOpenState = await reader.evaluate(`({
      hidden: document.getElementById('sitesModal').hidden,
      items: document.querySelectorAll('#pausedList .paused-item').length,
      emptyHidden: document.getElementById('pausedEmpty').hidden,
      badge: document.getElementById('pausedCount').textContent,
      badgeHidden: document.getElementById('pausedCount').hidden,
    })`);
    check('v0.3.2 已暂停站点弹层：点击头部按钮打开，列出 2 个暂停站点与徽标数量',
      sitesOpenState.hidden === false && sitesOpenState.items === 2 && sitesOpenState.emptyHidden === true && sitesOpenState.badge === '2' && sitesOpenState.badgeHidden === false,
      sitesOpenState);

    await reader.evaluate(`document.querySelector('.paused-restore[data-domain="paused-demo.example"]').click()`);
    const oneRemoved = await waitFor(async () => {
      const cfg = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || null)()`);
      return cfg && cfg.disabledSites.length === 1 && cfg.disabledSites[0] === 'example.com' ? true : null;
    }, 3000, 120);
    await sleep(120);
    const afterOneRestore = await reader.evaluate(`({ items: document.querySelectorAll('#pausedList .paused-item').length, hiddenBadge: document.getElementById('pausedCount').hidden })`);
    check('v0.3.2 已暂停站点弹层：单个恢复只移除目标站点并同步列表与徽标',
      oneRemoved === true && afterOneRestore.items === 1 && afterOneRestore.hiddenBadge === false, afterOneRestore);

    await reader.evaluate(`document.getElementById('resumeAllBtn').click()`);
    const allRemoved = await waitFor(async () => {
      const cfg = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'] || null)()`);
      return cfg && cfg.disabledSites.length === 0 ? true : null;
    }, 3000, 120);
    await sleep(120);
    const afterAllRestore = await reader.evaluate(`({
      items: document.querySelectorAll('#pausedList .paused-item').length,
      emptyHidden: document.getElementById('pausedEmpty').hidden,
      badgeHidden: document.getElementById('pausedCount').hidden,
      modalOpen: !document.getElementById('sitesModal').hidden,
    })`);
    await reader.evaluate(`document.getElementById('sitesDoneBtn').click()`);
    const sitesClosed = await reader.evaluate(`document.getElementById('sitesModal').hidden`);
    check('v0.3.2 已暂停站点弹层：全部恢复清空 disabledSites、展示空状态并正常关闭弹层',
      allRemoved === true && afterAllRestore.items === 0 && afterAllRestore.emptyHidden === false && afterAllRestore.badgeHidden === true && afterAllRestore.modalOpen === true && sitesClosed === true,
      afterAllRestore);

    // 规则弹窗：插入域名前缀与字数统计，取消不写入
    const rulesBeforeModal = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'].customRules)()`);
    await reader.evaluate(`document.getElementById('rulesBtn').click()`);
    await sleep(100);
    const insertResult = await reader.evaluate(`(() => {
      const before = document.getElementById('rulesInput').value;
      document.getElementById('insertDomainBtn').click();
      const input = document.getElementById('rulesInput');
      const chip = document.getElementById('insertDomainBtn');
      const cardRect = document.querySelector('#modal .modal-card').getBoundingClientRect();
      return {
        before,
        after: input.value,
        hasPrefix: input.value.includes('##'),
        charCount: document.getElementById('rulesCharCount').textContent,
        expectedCharCount: input.value.length + ' / 12000',
        chipVisible: chip.getBoundingClientRect().width > 0,
        cardH: Math.round(cardRect.height),
      };
    })()`);
    await reader.evaluate(`document.getElementById('modalCancel').click()`);
    const rulesAfterCancel = await reader.evaluate(`(async () => (await chrome.storage.local.get('qp_config_v1'))['qp_config_v1'].customRules)()`);
    check('v0.3.2 规则弹窗：插入域名前缀按钮写入“域名##”并更新字数统计，弹层高度 < 520 且取消不保存',
      insertResult.chipVisible && insertResult.hasPrefix && insertResult.charCount === insertResult.expectedCharCount && insertResult.cardH < 520 &&
        rulesBeforeModal === rulesAfterCancel,
      { insertResult, rulesAfterCancel });

    // 开关同步到页面的轻提示消息接口：不计入隐藏元素数、不影响页面布局外元素
    const toastMsgRes = await reader.evaluate(`new Promise((resolve) => {
      chrome.tabs.sendMessage(${Number(pageTabId)}, { type: 'qp:toast', text: '清页：轻提示测试' }, (res) => {
        const err = chrome.runtime.lastError;
        resolve(err ? null : res);
      });
    })`);
    await sleep(80);
    const toastOnPage = await page.evaluate(`document.getElementById('qp-toast') ? document.getElementById('qp-toast').textContent : ''`);
    check('v0.3.2 页面轻提示：qp:toast 在页面展示指定提示文案并返回 ok',
      !!(toastMsgRes && toastMsgRes.ok) && toastOnPage === '清页：轻提示测试', { toastMsgRes, toastOnPage });

    // 导航到不支持内容脚本的页面：旧角标必须在 loading 时清掉，不能残留
    await page.send('Page.navigate', { url: 'about:blank' });
    const aboutOk = await waitFor(async () => {
      try { return await page.evaluate(`location.href === 'about:blank' && document.readyState === 'complete'`); } catch (err) { return false; }
    }, 5000, 120);
    const clearedBadge = await waitFor(async () => {
      try {
        const b = await reader.evaluate(`chrome.action.getBadgeText({ tabId: ${Number(pageTabId)} })`);
        return b === '' ? 'empty' : null;
      } catch (err) { return null; }
    }, 3000, 150);
    check('导航到不支持内容脚本的页面后旧角标自动清空（tabs.onUpdated）', !!aboutOk && clearedBadge === 'empty', { aboutOk, clearedBadge });

    reader.close();
    try { await httpJson(`http://127.0.0.1:${devPort}/json/close/${readTarget.id}`); } catch (err) { /* ignore */ }

    // 公开文案禁词复查（弹窗初始全量文本）
    check('弹窗文案（运行态）不含任何真实网站名称', !/bilibili|哔哩哔哩|b站|douyin|抖音|youtube|twitter|推特|x\.com|facebook|taobao|淘宝|tmall|天猫|pixiv|p站|civitai|liblib|哩布|拼多多|pinduoduo|yangkeduo|京东|jd\.com/i.test(initialAllText), initialAllText.slice(0, 140));

    // 汇总
    const summary = { passed: passCount, failed: failCount, failures, extension: extId, fixturePort: port, time: new Date().toISOString() };
    fs.writeFileSync(path.join(OUT, 'e2e-summary.json'), JSON.stringify(summary, null, 2));
    log(`\n=== E2E 结果：${passCount} 通过，${failCount} 失败 ===`);
    if (failCount) {
      log('失败项：');
      for (const f of failures) log(' -', f.name, f.detail !== undefined ? JSON.stringify(f.detail) : '');
    }
  } finally {
    if (page) page.close();
    if (popup) popup.close();
    try { proc.kill(); } catch (err) { /* ignore */ }
    try { await server.close(); } catch (err) { /* ignore */ }
    await sleep(300);
    for (const dir of [profile, TEST_EXT]) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* ignore */ }
    }
  }

  if (failCount > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error('E2E 运行异常：', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});