// 公开页面 DOM / 网络请求抽样脚本（仅用于内部整理通用规则，不随扩展发布）。
// 用法：node tests/probe-sites.mjs [站点key...]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'artifacts', 'probe');
fs.mkdirSync(OUT, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SITES = [
  { key: 'video-a', url: 'https://www.bilibili.com/' },
  { key: 'video-b', url: 'https://www.youtube.com/' },
  { key: 'video-c', url: 'https://www.douyin.com/' },
  { key: 'social-a', url: 'https://x.com/' },
  { key: 'social-b', url: 'https://www.facebook.com/' },
  { key: 'shop-a', url: 'https://www.taobao.com/' },
  { key: 'shop-b', url: 'https://www.jd.com/' },
  { key: 'shop-c', url: 'https://www.pinduoduo.com/' },
  { key: 'art-a', url: 'https://www.pixiv.net/' },
  { key: 'model-a', url: 'https://civitai.com/' },
  { key: 'model-b', url: 'https://www.liblib.art/' },
];

const wanted = process.argv.slice(2);
const targets = wanted.length ? SITES.filter((s) => wanted.includes(s.key)) : SITES;

const EXTRA = [
  { key: 'search-bilibili', url: 'https://search.bilibili.com/all?keyword=%E8%80%B3%E6%9C%BA' },
  { key: 'search-youtube', url: 'https://www.youtube.com/results?search_query=%E8%80%B3%E6%9C%BA' },
  { key: 'search-taobao', url: 'https://s.taobao.com/search?q=%E8%80%B3%E6%9C%BA' },
  { key: 'search-jd', url: 'https://search.jd.com/Search?keyword=%E8%80%B3%E6%9C%BA&enc=utf-8' },
  { key: 'search-pdd', url: 'https://mobile.yangkeduo.com/search_result.html?search_key=%E8%80%B3%E6%9C%BA' },
  { key: 'watch-youtube', url: 'https://www.youtube.com/watch?v=jNQXAC9IVRw' },
];
const extraWanted = process.argv.slice(2).filter((x) => x.startsWith('+')).map((x) => x.slice(1));
if (extraWanted.length) targets.push(...EXTRA.filter((s) => extraWanted.includes(s.key)));

class CDP {
  constructor(wsUrl, label) {
    this.ws = new WebSocket(wsUrl);
    this.label = label;
    this.id = 0;
    this.pending = new Map();
    this.requests = [];
    this.console = [];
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
      } else if (msg.method === 'Network.requestWillBeSent') {
        this.requests.push({ url: msg.params.request.url, type: msg.params.type || '' });
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        if (this.console.length < 30) this.console.push(msg.params.type + ': ' + (msg.params.args || []).map((a) => a.value ?? '').join(' ').slice(0, 200));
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
    if (r.exceptionDetails) throw new Error('evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch {} }
}

const PROBE_EXPR = `(() => {
  const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
  };
  const pathOf = (el, depth = 5) => {
    const parts = [];
    let n = el;
    for (let i = 0; n && n.nodeType === 1 && i < depth; i++) {
      let s = n.tagName.toLowerCase();
      if (n.id) s += '#' + n.id;
      const cls = [...n.classList].filter((c) => c.length < 48).slice(0, 3);
      if (cls.length) s += '.' + cls.join('.');
      parts.unshift(s);
      n = n.parentElement;
    }
    return parts.join(' > ');
  };
  const sig = (el) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id || '',
    cls: [...el.classList].slice(0, 8).join(' '),
    testid: el.getAttribute('data-testid') || '',
    role: el.getAttribute('role') || '',
    aria: el.getAttribute('aria-label') || '',
    rect: (() => { const r = el.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    text: norm(el.innerText || el.textContent).slice(0, 100),
    path: pathOf(el),
  });

  const LABELS = ['广告','赞助','赞助内容','推广','推广内容','商业推广','品牌赞助','Ad','Ads','Sponsored','Promoted','Promoted content','Paid partnership','Publicidad','Patrocinado','Gesponsert','Anzeige','Sponsorisé'];
  const labelEls = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const t = norm(el.innerText || el.textContent);
    if (!t || t.length > 24 || !LABELS.includes(t)) continue;
    // 只保留最内层
    if ([...el.children].some((c) => LABELS.includes(norm(c.innerText || c.textContent)))) continue;
    labelEls.push({ ...sig(el), chain: (() => { const a=[]; let n=el; for(let i=0;n&&i<7;i++){a.push(sig(n));n=n.parentElement;} return a; })() });
    if (labelEls.length >= 24) break;
  }

  const AD_TOKEN = /^(ad|ads|adv|advert|advertisement|advertising|sponsor|sponsored|promo|promoted|guanggao|gg|banner-ad)([-_]|$)/i;
  const adEls = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (!vis(el)) continue;
    const id = el.id || '';
    const cls = [...el.classList];
    const testid = el.getAttribute('data-testid') || '';
    const aria = el.getAttribute('aria-label') || '';
    const tokens = [...cls, id, testid].flatMap((v) => String(v).split(/[\\s_-]+/)).filter(Boolean);
    const hit = tokens.some((t) => AD_TOKEN.test(t)) || /广告|赞助|推广/.test(aria) || /^ad(s)?$/i.test(aria);
    if (!hit) continue;
    const clsKey = el.tagName + '|' + id + '|' + cls.join('.') + '|' + testid;
    if (seen.has(clsKey)) continue;
    seen.add(clsKey);
    adEls.push(sig(el));
    if (adEls.length >= 140) break;
  }

  const iframes = [...document.querySelectorAll('iframe')].filter(vis).slice(0, 40).map((f) => ({
    src: (f.getAttribute('src') || '').slice(0, 300),
    id: f.id || '', cls: [...f.classList].slice(0, 4).join(' '),
    rect: (() => { const r = f.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    path: pathOf(f, 4),
  }));

  const scripts = [...document.querySelectorAll('script[src]')].map((s) => s.src).filter((u, i, a) => a.indexOf(u) === i).slice(0, 80);
  const bodyText = norm(document.body ? document.body.innerText : '').slice(0, 1800);
  return {
    title: document.title, href: location.href, ready: document.readyState,
    bodyText, labelEls, adEls, iframes, scripts,
    counts: { els: document.querySelectorAll('*').length, labels: labelEls.length, adCandidates: adEls.length },
  };
})()`;

async function httpJson(url, method = 'GET') {
  const res = await fetch(url, { method });
  return res.json();
}

async function main() {
  const profile = path.join(os.tmpdir(), 'qp_probe_' + Date.now());
  const proc = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--lang=zh-CN', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`,
    '--window-size=1440,1000', '--disable-blink-features=AutomationControlled', 'about:blank',
  ], { stdio: 'ignore' });

  try {
    let ver = null;
    for (let i = 0; i < 60; i++) {
      try { const v = await httpJson(`http://127.0.0.1:${PORT}/json/version`); if (v.webSocketDebuggerUrl) { ver = v; break; } } catch {}
      await sleep(300);
    }
    if (!ver) throw new Error('devtools not reachable');
    for (const site of targets) {
      let target = null;
      try {
        target = await httpJson(`http://127.0.0.1:${PORT}/json/new?about:blank`, 'PUT');
        const cdp = new CDP(target.webSocketDebuggerUrl, site.key);
        await cdp.open();
        await cdp.send('Page.enable');
        await cdp.send('Runtime.enable');
        await cdp.send('Network.enable');
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
        await cdp.send('Page.navigate', { url: site.url });
        await sleep(site.key.startsWith('video') || site.key === 'social-b' ? 9000 : 7500);
        let data;
        try { data = await cdp.evaluate(PROBE_EXPR); } catch (e) { data = { error: String(e.message || e) }; }
        const firstParty = new URL(site.url).hostname.split('.').slice(-2).join('.');
        const reqDomains = {};
        for (const r of cdp.requests) {
          try {
            const u = new URL(r.url);
            if (!/^https?:$/.test(u.protocol)) continue;
            reqDomains[u.hostname] = (reqDomains[u.hostname] || 0) + 1;
          } catch {}
        }
        data.network = {
          firstParty,
          totalRequests: cdp.requests.length,
          domains: Object.entries(reqDomains).sort((a, b) => b[1] - a[1]).slice(0, 80),
          adLike: Object.keys(reqDomains).filter((d) => /(^|[.-])(ad|ads|adx|advert|doubleclick|googlesyndication|googletag|sponsor|promo|analytics|track|tracking|pixel|beacon|log\.|stats?\.)/i.test(d)).sort(),
        };
        data.console = cdp.console;
        fs.writeFileSync(path.join(OUT, site.key + '.json'), JSON.stringify(data, null, 2));
        try {
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
          fs.writeFileSync(path.join(OUT, site.key + '.png'), Buffer.from(shot.data, 'base64'));
        } catch {}
        console.log(`${site.key}\t${data.title || ''}\tlabels=${data.counts?.labels ?? '?'}\tcand=${data.counts?.adCandidates ?? '?'}\tiframes=${data.iframes?.length ?? '?'}\treqs=${cdp.requests.length}`);
        cdp.close();
        try { await httpJson(`http://127.0.0.1:${PORT}/json/close/${target.id}`); } catch {}
      } catch (err) {
        console.log(`${site.key}\tERROR\t${err.message}`);
        if (target) { try { await httpJson(`http://127.0.0.1:${PORT}/json/close/${target.id}`); } catch {} }
      }
    }
  } finally {
    try { proc.kill(); } catch {}
  }
}

main().catch((err) => { console.error(err); process.exit(1); });