#!/usr/bin/env node
/*
 * 清页 · 启动与运行性能基准脚本（仅本地开发测试，不打包进扩展）
 * 用法：node tests/bench-startup.mjs <扩展目录> [标签]
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const targetDir = path.resolve(process.argv[2] || path.join(process.cwd(), 'extension'));
const label = process.argv[3] || path.basename(targetDir);
const EDGE = process.env.EDGE_PATH || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const cardsHtml = Array.from({ length: 6000 }, (_, i) =>
  `<article class="card item-${i}" id="card-${i}"><h3>标题 ${i}</h3><p>正文内容段落 ${i}，保持正常阅读。</p></article>`
).join('') +
Array.from({ length: 60 }, (_, i) =>
  `<div class="ad-card promo-card" id="ad-${i}"><p>推广内容 ${i}</p></div>`
).join('') +
Array.from({ length: 80 }, (_, i) =>
  `<article class="story-card" id="lbl-card-${i}" style="min-height:80px;padding:10px"><span class="tiny-tag">广告</span><a href="/p/${i}">阅读</a><p>短标签推广内容 ${i}</p></article>`
).join('');

const HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>Bench</title>
<style>.card{padding:8px;margin:2px;border:1px solid #ddd}.ad-label{font-size:10px}</style></head>
<body><main id="root">${cardsHtml}</main><div id="clock">0</div>
<script>
let tick = 0;
window.__clockTimer = setInterval(() => { tick++; document.getElementById('clock').textContent = '时间 ' + tick; }, 50);
</script></body></html>`;

async function httpJson(url, method = 'GET') {
  const res = await fetch(url, { method });
  return res.json();
}

async function waitFor(fn, timeoutMs = 20000, interval = 100) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fn();
      if (r) return r;
    } catch (err) { /* retry */ }
    await sleep(interval);
  }
  throw new Error('waitFor timeout');
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
  }
  async open() {
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = () => reject(new Error('ws error'));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch (e) {} }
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

async function runOnce() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const pageUrl = `http://127.0.0.1:${port}/`;

  const extCopy = path.join(os.tmpdir(), 'qp_bench_ext_' + Date.now() + '_' + Math.floor(Math.random() * 1e5));
  copyDir(targetDir, extCopy);
  const m = JSON.parse(fs.readFileSync(path.join(extCopy, 'manifest.json'), 'utf8'));
  fs.writeFileSync(path.join(extCopy, 'manifest.json'), JSON.stringify({ ...m, host_permissions: ['http://*/*', 'https://*/*'] }, null, 2));

  const profile = path.join(os.tmpdir(), 'qp_bench_profile_' + Date.now() + '_' + Math.floor(Math.random() * 1e5));
  const proc = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-features=DisableLoadExtensionCommandLineSwitch',
    `--user-data-dir=${profile}`,
    `--disable-extensions-except=${extCopy}`,
    `--load-extension=${extCopy}`,
    '--remote-debugging-port=0', '--no-proxy-server', '--lang=zh-CN',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--window-size=1280,900', 'about:blank',
  ], { stdio: 'ignore' });

  try {
    const devPort = await waitFor(() => {
      const f = path.join(profile, 'DevToolsActivePort');
      if (fs.existsSync(f)) return Number(fs.readFileSync(f, 'utf8').trim().split(/\r?\n/)[0]);
      return null;
    });
    await waitFor(() => httpJson(`http://127.0.0.1:${devPort}/json/version`));
    const newTarget = (url) => httpJson(`http://127.0.0.1:${devPort}/json/new?${url}`, 'PUT');

    // 1) 页面内容脚本冷启动（导航开始 -> CSS 与标记就绪、统计返回数字）
    const pageTarget = await newTarget('about:blank');
    const page = new CDP(pageTarget.webSocketDebuggerUrl);
    await page.open();
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('Performance.enable');

    const t0 = Date.now();
    await page.send('Page.navigate', { url: pageUrl });
    await waitFor(async () => page.evaluate(`document.getElementById('ad-0') && getComputedStyle(document.getElementById('ad-0')).display === 'none'`), 10000, 20);
    const cssReadyMs = Date.now() - t0;
    await waitFor(async () => {
      const n = await page.evaluate(`document.querySelectorAll('[data-qp-hidden="1"]').length`);
      return n >= 40 ? n : 0;
    }, 10000, 20);
    const pageReadyMs = Date.now() - t0;

    const extTargets = await httpJson(`http://127.0.0.1:${devPort}/json/list`);
    const candIds = [...new Set(extTargets.filter((t) => t.url && t.url.startsWith('chrome-extension://')).map((t) => new URL(t.url).host))];
    let extIdReal = null;
    for (const cid of candIds) {
      const candTarget = await newTarget(`chrome-extension://${cid}/popup/popup.html`);
      const cand = new CDP(candTarget.webSocketDebuggerUrl);
      await cand.open();
      await sleep(400);
      const ok = await cand.evaluate(`(() => { try { return !!document.getElementById('siteHost') && chrome.runtime.getManifest().version === ${JSON.stringify(m.version)}; } catch (e) { return false; } })()`).catch(() => false);
      cand.close();
      await httpJson(`http://127.0.0.1:${devPort}/json/close/${candTarget.id}`).catch(() => {});
      if (ok) { extIdReal = cid; break; }
    }
    if (!extIdReal) throw new Error('无法找到扩展 ID，候选：' + candIds.join(','));

    const popTarget2 = await newTarget(`chrome-extension://${extIdReal}/popup/popup.html`);
    const popup = new CDP(popTarget2.webSocketDebuggerUrl);
    await popup.open();
    await popup.send('Page.enable');
    await popup.send('Runtime.enable');
    await sleep(600);
    const tabsInPop = await popup.evaluate(`chrome.tabs.query({}).then(ts => ts.map(t => ({ id: t.id, url: t.url })))`);
    const fixedTab = tabsInPop.find((t) => t.url === pageUrl);
    if (!fixedTab) throw new Error('找不到夹具页 tab: ' + JSON.stringify(tabsInPop));
    const pageTabId = fixedTab.id;
    await popup.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const FIXED_TAB_ID = ${Number(pageTabId)};
        const FALLBACK = ${JSON.stringify(pageUrl)};
        const fakeQuery = function (query, callback) {
          const tabs = [{ id: FIXED_TAB_ID, url: FALLBACK, active: true, windowId: 1, index: 0, title: 'bench', status: 'complete' }];
          if (typeof callback === 'function') { callback(tabs); return; }
          return Promise.resolve(tabs);
        };
        try { chrome.tabs.query = fakeQuery; } catch (err) {}
        try { if (chrome.tabs.query !== fakeQuery) Object.defineProperty(chrome.tabs, 'query', { value: fakeQuery, configurable: true }); } catch (err) {}
      })();`,
    });

    const measurePopupOpen = async () => {
      await popup.send('Page.reload', { ignoreCache: true });
      return await waitFor(async () => {
        return popup.evaluate(`(() => {
          const el = document.getElementById('hiddenCount');
          if (!el || el.textContent === '—' || el.textContent === '') return 0;
          if (document.getElementById('siteHost').textContent !== '127.0.0.1') return 0;
          return Math.round(performance.now());
        })()`);
      }, 8000, 15);
    };
    const popupOpenRuns = [];
    for (let i = 0; i < 5; i++) {
      await sleep(200);
      popupOpenRuns.push(await measurePopupOpen());
    }

    // 3) getStats 往返与动态时钟负载下的主线程任务时长
    const statsRtt = [];
    for (let i = 0; i < 12; i++) {
      const s = Date.now();
      await popup.evaluate(`new Promise(r => chrome.tabs.sendMessage(${pageTabId}, { type: 'qp:getStats' }, res => r(res)))`);
      statsRtt.push(Date.now() - s);
    }
    await page.send('Performance.enable');
    await page.evaluate(`window.__clockTimer && clearInterval(window.__clockTimer); window.__t = 0; window.__clockTimer = setInterval(() => { window.__t++; document.getElementById('clock').textContent = '时间 ' + window.__t; }, 50);`);
    const m0 = await page.send('Performance.getMetrics');
    await sleep(3000);
    const m1 = await page.send('Performance.getMetrics');
    const getMetric = (m, k) => m.metrics.find((x) => x.name === k)?.value || 0;
    const taskMsDuringClock3s = Math.round((getMetric(m1, 'TaskDuration') - getMetric(m0, 'TaskDuration')) * 1000);
    const scriptMsDuringClock3s = Math.round((getMetric(m1, 'ScriptDuration') - getMetric(m0, 'ScriptDuration')) * 1000);

    // 4) 连续开关切换（content 侧配置应用与恢复耗时）
    const hiddenBefore = await popup.evaluate(`new Promise(r => chrome.tabs.sendMessage(${pageTabId}, { type: 'qp:getStats' }, res => r(res.hiddenCount)))`);
    await popup.evaluate(`chrome.storage.local.get('qp_config_v1').then(async s => { const c = s.qp_config_v1; c.display = false; await chrome.storage.local.set({ qp_config_v1: c }); })`);
    await sleep(500);
    const hiddenAfterFeedOff = await page.evaluate(`getComputedStyle(document.getElementById('ad-0')).display`);

    page.close();
    popup.close();
    return {
      cssReadyMs, pageReadyMs,
      popupOpenMedianMs: popupOpenRuns.sort((a, b) => a - b)[2],
      popupOpenRuns,
      statsRttMedianMs: statsRtt.sort((a, b) => a - b)[6],
      statsRttAll: statsRtt,
      taskMsDuringClock3s, scriptMsDuringClock3s,
      hiddenBefore, hiddenAfterFeedOff,
      cssReadyConsistent: hiddenAfterFeedOff !== 'none',
    };
  } finally {
    try { proc.kill(); } catch (e) {}
    await sleep(600);
    server.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
    try { fs.rmSync(extCopy, { recursive: true, force: true }); } catch (e) {}
  }
}

const results = [];
for (let round = 0; round < 2; round++) results.push(await runOnce());
const avg = (k) => Math.round(results.reduce((s, r) => s + r[k], 0) / results.length);
const summary = {
  label,
  targetDir,
  cssReadyAvgMs: avg('cssReadyMs'),
  pageReadyAvgMs: avg('pageReadyMs'),
  popupOpenMedianAvgMs: avg('popupOpenMedianMs'),
  statsRttMedianAvgMs: avg('statsRttMedianMs'),
  taskMsDuringClock3sAvg: avg('taskMsDuringClock3s'),
  scriptMsDuringClock3sAvg: avg('scriptMsDuringClock3s'),
  details: results,
};
console.log(JSON.stringify(summary, null, 2));
process.exit(0);

