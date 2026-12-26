#!/usr/bin/env node
/*
 * 清页 · 广告与干扰过滤 —— 商店宣传图 / 截图生成脚本
 *
 * 用无头 Microsoft Edge 把原创 HTML 设计渲染成 PNG：
 *   store-assets/promo-440x280.png
 *   store-assets/marquee-1400x560.png
 *   store-assets/screenshot-01-overview.png   (1280×800)
 *   store-assets/screenshot-02-categories.png (1280×800)
 *   store-assets/screenshot-03-picker.png     (1280×800)
 *   store-assets/screenshot-04-privacy.png    (1280×800)
 *
 * 所有画面均为原创抽象界面示意，不含真实网站页面、名称或商标；
 * 界面中的主机名仅使用占位示例 www.xxx.com，不代表任何具体网站。
 * 不依赖第三方库；需要本机安装 Microsoft Edge。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'store-assets');
const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const FONT = `"Microsoft YaHei", "Segoe UI", "PingFang SC", Arial, sans-serif`;
const C = {
  teal: '#0f766e',
  tealDark: '#0b4f4a',
  deep: '#073b39',
  mint: '#d1fae5',
  mintSoft: '#e8f7f2',
  paper: '#f6fbf9',
  ink: '#0f2e2c',
  muted: '#5b7a77',
  line: '#d5e7e2',
  amber: '#fbbf24',
  white: '#ffffff',
};

const LOGO_SVG = (size = 64) => `
<svg viewBox="0 0 32 32" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect width="32" height="32" rx="9" fill="${C.teal}"/>
  <path d="M11 8.2h6.3l4.7 4.6v10.4a1.6 1.6 0 0 1-1.6 1.6H11a1.6 1.6 0 0 1-1.6-1.6V9.8A1.6 1.6 0 0 1 11 8.2Z" fill="#ffffff"/>
  <path d="M17.3 8.2v4.6h4.7" fill="${C.mint}"/>
  <path d="M12.6 16.2h6.2M12.6 19.2h4.1" stroke="${C.teal}" stroke-width="1.5" stroke-linecap="round"/>
  <path d="m22.4 5.4.7 1.7 1.8.7-1.8.7-.7 1.7-.7-1.7-1.8-.7 1.8-.7.7-1.7Z" fill="${C.amber}" stroke="#ffffff" stroke-width="0.8" stroke-linejoin="round"/>
</svg>`;

const ICONS = {
  feed: `<svg viewBox="0 0 20 20" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="3.2" width="14.4" height="5.2" rx="1.4"/><rect x="2.8" y="11.4" width="6.4" height="5.2" rx="1.4"/><rect x="11.2" y="11.4" width="6" height="5.2" rx="1.4"/></svg>`,
  display: `<svg viewBox="0 0 20 20" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.6" y="4" width="14.8" height="5.6" rx="1.5"/><path d="M4.8 13.1h10.4M4.8 16h6.6"/></svg>`,
  float: `<svg viewBox="0 0 20 20" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="4.2" width="14.4" height="11.6" rx="2.2"/><path d="M2.8 7.4h14.4"/><path d="M11.6 10.2h3.2v3h-3.2z"/></svg>`,
  video: `<svg viewBox="0 0 20 20" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.6" y="4.6" width="14.8" height="10.8" rx="2.2"/><path d="m8.4 8.1 3.9 1.9-3.9 1.9V8.1Z"/></svg>`,
  network: `<svg viewBox="0 0 20 20" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.8 16 5v4.4c0 3.7-2.5 6.4-6 7.8-3.5-1.4-6-4.1-6-7.8V5l6-2.2Z"/><path d="m8 10 1.5 1.5L12.4 8.6"/></svg>`,
  check: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10.4 3.6 3.6 7.4-8"/></svg>`,
  lock: `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="10" height="6.5" rx="1.5"/><path d="M5.2 7V5.4a2.8 2.8 0 0 1 5.6 0V7"/></svg>`,
  cross: `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>`,
  spark: `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="5.2"/><path d="M10 2.2v3M10 14.8v3M2.2 10h3M14.8 10h3"/></svg>`,
};

function page(width, height, css, body) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${width}, initial-scale=1">
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${width}px; height: ${height}px; overflow: hidden; }
body { font-family: ${FONT}; color: ${C.ink}; background: ${C.paper}; -webkit-font-smoothing: antialiased; }
.logo { display: inline-flex; }
${css}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

const MINI_POPUP_W = 392;
const MINI_POPUP_H = 656;

function miniPopupHtml(scale = 1) {
  const rows = [
    ['feed', '信息流与搜索推广', '内容流、搜索结果里的推广卡片'],
    ['display', '页面广告位', '横幅、侧栏与联盟广告占位'],
    ['float', '浮窗与弹窗', '悬浮广告、遮挡弹窗与浮层'],
    ['video', '视频播放页推广', '播放页周边推广、活动条与广告浮层'],
    ['network', '广告请求拦截', '拦截常见第三方广告请求，可能影响少数页面功能'],
  ];
  return `<div style="width:${MINI_POPUP_W * scale}px;height:${MINI_POPUP_H * scale}px;overflow:hidden;flex:none"><div class="mini-pop" style="transform:scale(${scale});transform-origin:top left;width:392px;background:#fff;border-radius:24px;padding:18px 16px 14px;box-shadow:0 24px 60px rgba(7,59,57,.20), 0 2px 6px rgba(7,59,57,.08);border:1px solid ${C.line}">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
      <div style="display:flex;align-items:center;gap:11px">
        <div style="width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:${C.teal}">
          <svg viewBox="0 0 32 32" width="34" height="34" fill="none"><path d="M11 8.2h6.3l4.7 4.6v10.4a1.6 1.6 0 0 1-1.6 1.6H11a1.6 1.6 0 0 1-1.6-1.6V9.8A1.6 1.6 0 0 1 11 8.2Z" fill="#fff"/><path d="M17.3 8.2v4.6h4.7" fill="#d1fae5"/><path d="M12.6 16.2h6.2M12.6 19.2h4.1" stroke="#0f766e" stroke-width="1.5" stroke-linecap="round"/><path d="m22.4 5.4.7 1.7 1.8.7-1.8.7-.7 1.7-.7-1.7-1.8-.7 1.8-.7.7-1.7Z" fill="#fbbf24" stroke="#fff" stroke-width=".8"/></svg>
        </div>
        <div><div style="font-size:23px;font-weight:800;letter-spacing:.5px;line-height:1.15">清页</div><div style="font-size:12.5px;color:${C.muted};margin-top:2px">广告与干扰过滤</div></div>
      </div>
      <div style="width:42px;height:42px;border-radius:50%;background:#fff;border:1px solid ${C.line};display:grid;place-items:center;color:${C.teal}">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3.2v8.2"/><path d="M7 6.2a7.7 7.7 0 1 0 10 0"/></svg>
      </div>
    </div>
    <div style="background:#fff;border:1px solid ${C.line};border-radius:18px;padding:14px 14px 12px;margin-bottom:12px">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div>
          <div style="font-size:11px;color:${C.muted};display:flex;align-items:center;gap:6px"><span style="width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block"></span>当前站点</div>
          <div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span style="font-size:19px;font-weight:800">www.xxx.com</span><span style="font-size:11px;font-weight:700;color:${C.teal};background:${C.mintSoft};padding:3px 7px;border-radius:99px">通用规则</span></div>
        </div>
        <div style="width:48px;height:28px;border-radius:99px;background:${C.teal};position:relative"><span style="position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.18)"></span></div>
      </div>
      <div style="border-top:1px dashed ${C.line};margin-top:12px;padding-top:10px;display:flex;justify-content:space-between;align-items:baseline">
        <div><span style="font-size:23px;font-weight:800;color:${C.teal}">7</span><span style="font-size:12px;color:${C.muted};margin-left:6px">本页已隐藏</span></div>
        <div style="font-size:11.5px;color:${C.muted}">生效规则 137 条 · 请求拦截开</div>
      </div>
    </div>
    <div style="background:#fff;border:1px solid ${C.line};border-radius:18px;padding:6px 12px 4px">
      <div style="display:flex;justify-content:space-between;padding:8px 2px 4px"><b style="font-size:12.5px">过滤项目</b><span style="font-size:11px;font-weight:700;color:${C.teal}">全部开启</span></div>
      ${rows.map(([k, name, desc], i) => `${i === 4 ? `<div style="display:flex;align-items:center;gap:10px;margin:6px 0 4px"><span style="flex:1;height:1px;background:${C.line}"></span><span style="font-size:10px;color:${C.muted}">进阶</span><span style="flex:1;height:1px;background:${C.line}"></span></div>` : ''}
      <div style="display:flex;align-items:center;gap:10px;padding:6px 0">
        <span style="width:30px;height:30px;border-radius:9px;background:${C.mintSoft};color:${C.teal};display:grid;place-items:center"><span style="display:block;transform:scale(.62)">${ICONS[k]}</span></span>
        <div style="flex:1"><div style="font-size:12.5px;font-weight:700">${name}</div><div style="font-size:10px;color:${C.muted};margin-top:1px">${desc}</div></div>
        <div style="width:36px;height:21px;border-radius:99px;background:${C.teal};position:relative;flex:none"><span style="position:absolute;right:2px;top:2px;width:17px;height:17px;border-radius:50%;background:#fff"></span></div>
      </div>`).join('')}
    </div>
    <div style="display:flex;gap:9px;margin-top:12px">
      <div style="flex:1;height:38px;border-radius:11px;background:${C.teal};color:#fff;display:flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;font-weight:700">${ICONS.spark}选取页面元素</div>
      <div style="flex:1;height:38px;border-radius:11px;background:#fff;border:1px solid ${C.line};display:flex;align-items:center;justify-content:center;gap:6px;font-size:12.5px;font-weight:700"><span style="letter-spacing:1px">≡</span>自定义规则 <span style="font-size:10px;background:${C.mintSoft};color:${C.teal};padding:1px 6px;border-radius:99px">0</span></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;color:${C.muted};font-size:10px">
      <span style="display:inline-flex;align-items:center;gap:4px;transform:scale(.9);transform-origin:left center">${ICONS.lock}配置仅保存在本机</span>
      <span style="display:inline-flex;align-items:center;gap:6px"><span style="display:inline-flex;border:1px solid ${C.line};border-radius:99px;overflow:hidden"><span style="padding:2px 6px;background:${C.mintSoft};color:${C.teal};font-weight:700">中文</span><span style="padding:2px 6px;background:#fff">EN</span></span><span>v0.3.0</span></span>
    </div>
    <div style="margin-top:7px;padding-top:7px;border-top:1px solid ${C.line};text-align:center;color:${C.teal};font-size:9.5px;font-weight:700;letter-spacing:.2px">免费开源 · 禁止倒卖或付费出售</div>
  </div></div>`;
}

function browserMock(contentHtml, options = {}) {
  const { url = 'www.xxx.com', width = 720, height = 540, extra = '' } = options;
  return `<div style="width:${width}px;height:${height}px;background:#fff;border-radius:22px;border:1px solid ${C.line};box-shadow:0 28px 70px rgba(7,59,57,.16);overflow:hidden;position:relative">
    <div style="height:52px;background:#f8fcfb;border-bottom:1px solid ${C.line};display:flex;align-items:center;gap:8px;padding:0 18px">
      <span style="width:11px;height:11px;border-radius:50%;background:#fca5a5"></span><span style="width:11px;height:11px;border-radius:50%;background:#fde68a"></span><span style="width:11px;height:11px;border-radius:50%;background:#86efac"></span>
      <div style="flex:1;margin-left:10px;height:28px;border-radius:99px;background:#fff;border:1px solid ${C.line};display:flex;align-items:center;padding:0 12px;color:${C.muted};font-size:12px;gap:6px">
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="7" width="10" height="6.5" rx="1.5"/><path d="M5.2 7V5.4a2.8 2.8 0 0 1 5.6 0V7"/></svg>${url}
      </div>
    </div>
    <div style="position:relative;height:calc(100% - 52px);background:${C.paper};overflow:hidden">${contentHtml}</div>
    ${extra}
  </div>`;
}

function skeletonCard(label = '', hidden = false, height = 124) {
  if (hidden) {
    return `<div style="height:${height}px;border-radius:14px;border:2px dashed #f0c56a;background:repeating-linear-gradient(135deg,#fff9e8,#fff9e8 10px,#fef3d2 10px,#fef3d2 20px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;color:#a16207;font-size:12px;font-weight:700">
      <span style="width:26px;height:26px;border-radius:50%;background:#fbbf24;color:#fff;display:grid;place-items:center;font-size:15px;line-height:1">✓</span>${label || '推广内容 · 已隐藏'}
    </div>`;
  }
  return `<div style="height:${height}px;border-radius:14px;border:1px solid ${C.line};background:#fff;padding:12px;display:flex;flex-direction:column;gap:8px">
    <div style="height:${Math.max(34, height - 78)}px;border-radius:9px;background:linear-gradient(135deg,#cfe8e2,#e9f5f2)"></div>
    <div style="height:9px;border-radius:99px;background:#d7e8e4;width:78%"></div>
    <div style="height:8px;border-radius:99px;background:#e8f2f0;width:52%"></div>
  </div>`;
}

function shotOverview() {
  const css = `
  body { background: radial-gradient(900px 620px at 88% 8%, #d9f3ec 0%, rgba(217,243,236,0) 62%), linear-gradient(140deg, #f8fdfb 0%, #eef8f5 100%); }
  .wrap { position: relative; width: 1280px; height: 800px; padding: 58px 64px; display: flex; gap: 48px; }
  .copy { width: 520px; flex: none; padding-top: 12px; }
  .brand { display: flex; align-items: center; gap: 12px; font-weight: 800; font-size: 21px; }
  .brand small { display: block; font-size: 12px; font-weight: 500; color: ${C.muted}; margin-top: 2px; letter-spacing: .5px; }
  .pill { display: inline-flex; align-items: center; gap: 8px; margin-top: 54px; padding: 8px 14px; border-radius: 99px; background: #fff; border: 1px solid ${C.line}; color: ${C.teal}; font-size: 13px; font-weight: 700; box-shadow: 0 4px 14px rgba(15,118,110,.06); }
  h1 { margin-top: 22px; font-size: 74px; line-height: 1.12; letter-spacing: 1px; font-weight: 900; color: ${C.deep}; }
  h1 em { font-style: normal; color: ${C.teal}; }
  .lead { margin-top: 24px; font-size: 19px; line-height: 1.75; color: #355955; }
  .feats { margin-top: 32px; display: grid; grid-template-columns: 1fr 1fr; gap: 13px 16px; }
  .feat { display: flex; align-items: center; gap: 10px; font-size: 15.5px; font-weight: 600; color: ${C.ink}; }
  .feat i { width: 24px; height: 24px; border-radius: 50%; background: ${C.teal}; color: #fff; display: grid; place-items: center; flex: none; }
  .feat i svg { width: 14px; height: 14px; }
  .footnote { margin-top: 38px; display: inline-flex; align-items: center; gap: 8px; color: ${C.muted}; font-size: 14px; }
  .stage { position: relative; flex: 1; display: flex; align-items: center; justify-content: center; }
  .blob { position: absolute; width: 520px; height: 520px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #9fe3d5, #c9f1e8 62%, rgba(201,241,232,0) 72%); filter: blur(2px); opacity: .85; }
  .shot { position: relative; width: 522px; border-radius: 26px; overflow: hidden; box-shadow: 0 30px 70px rgba(7,59,57,.22), 0 4px 14px rgba(7,59,57,.10); background: #fff; transform: rotate(1.2deg); }
  .shot img { display: block; width: 100%; height: auto; }
  .tag { position: absolute; left: -34px; bottom: 86px; background: #fff; border: 1px solid ${C.line}; border-radius: 16px; padding: 13px 17px; box-shadow: 0 18px 44px rgba(7,59,57,.16); display: flex; align-items: center; gap: 11px; transform: rotate(-2deg); }
  .tag b { font-size: 26px; color: ${C.teal}; line-height: 1; }
  .tag span { font-size: 12px; color: ${C.muted}; line-height: 1.35; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #34d399; display: inline-block; }
  `;
  const shotHtml = `<div class="shot" style="overflow:visible;background:transparent;box-shadow:none;border-radius:0;width:522px;display:flex;justify-content:center">${miniPopupHtml(1.16)}</div>`;
  const body = `<div class="wrap">
    <div class="copy">
      <div class="brand">${LOGO_SVG(48)}<div>清页<small>CleanPage · 广告与干扰过滤</small></div></div>
      <div class="pill"><span class="dot"></span>通用网页净化 · Microsoft Edge 加载项</div>
      <h1>只留内容，<br><em>清净一页。</em></h1>
      <p class="lead">把推广卡片、广告横幅、浮层弹窗和视频页广告安静地移走。本地规则、中英双语，配置仅保存在本机。</p>
      <div class="feats">
        <div class="feat"><i>${ICONS.check}</i>五类过滤，分别开关</div>
        <div class="feat"><i>${ICONS.check}</i>智能识别推广短标签</div>
        <div class="feat"><i>${ICONS.check}</i>点选页面元素即可隐藏</div>
        <div class="feat"><i>${ICONS.check}</i>中英双语，随时切换</div>
        <div class="feat"><i>${ICONS.check}</i>无账号 · 无统计 · 无上传</div>
      </div>
      <div class="footnote">${ICONS.lock}配置仅保存在本机 · 免费开源 · v0.3.0</div>
    </div>
    <div class="stage">
      <div class="blob"></div>
      ${shotHtml}
      <div class="tag"><b>7</b><span>本页已隐藏<br>自动计数与角标</span></div>
    </div>
  </div>`;
  return page(1280, 800, css, body);
}

function shotCategories() {
  const cats = [
    ['01', 'feed', '信息流与搜索推广', '内容流、搜索结果里的推广卡片与信息流广告位', '推广卡片', '自动识别短标签'],
    ['02', 'display', '页面广告位', '横幅、侧栏、联盟广告占位与常见广告容器', '横幅广告', '常见命名与结构'],
    ['03', 'float', '浮窗与弹窗', '悬浮广告、遮挡弹窗与浮层', '浮层弹窗', '不挡阅读视线'],
    ['04', 'video', '视频播放页推广', '播放页周边推广、活动条与播放器广告浮层', '播放页广告', '周边与浮层'],
    ['05', 'network', '广告请求拦截', '拦截常见第三方广告请求，可能影响少数页面功能', '广告请求', '本地静态规则'],
  ];
  const css = `
  body { background: radial-gradient(880px 520px at 96% 0%, #d9f3ec 0%, rgba(217,243,236,0) 60%), linear-gradient(160deg, #fbfefd 0%, #eef8f5 100%); }
  .wrap { width: 1280px; height: 800px; padding: 54px 64px 44px; display: flex; flex-direction: column; }
  .top { display: flex; align-items: flex-end; justify-content: space-between; }
  .kicker { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 700; color: ${C.teal}; background: #fff; border: 1px solid ${C.line}; padding: 7px 13px; border-radius: 99px; }
  h1 { margin-top: 16px; font-size: 46px; font-weight: 900; color: ${C.deep}; letter-spacing: .5px; }
  .sub { margin-top: 10px; font-size: 17px; color: ${C.muted}; }
  .badge { display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid ${C.line}; border-radius: 16px; padding: 13px 18px; color: ${C.teal}; font-weight: 700; font-size: 14px; box-shadow: 0 8px 24px rgba(15,118,110,.07); }
  .grid { margin-top: 32px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 18px; flex: 1; }
  .card { background: #fff; border: 1px solid ${C.line}; border-radius: 22px; padding: 22px 18px 18px; display: flex; flex-direction: column; position: relative; overflow: hidden; box-shadow: 0 12px 30px rgba(7,59,57,.06); }
  .card:after { content: ''; position: absolute; width: 150px; height: 150px; border-radius: 50%; background: ${C.mintSoft}; right: -64px; top: -64px; }
  .num { position: relative; z-index: 1; font-size: 12px; font-weight: 800; color: ${C.teal}; letter-spacing: 1.5px; }
  .ico { position: relative; z-index: 1; width: 52px; height: 52px; border-radius: 15px; background: ${C.teal}; color: #fff; display: grid; place-items: center; margin-top: 18px; box-shadow: 0 8px 18px rgba(15,118,110,.25); }
  .name { margin-top: 18px; font-size: 18px; font-weight: 800; color: ${C.deep}; line-height: 1.35; min-height: 48px; }
  .desc { margin-top: 8px; font-size: 13px; line-height: 1.65; color: ${C.muted}; min-height: 64px; }
  .scene { margin-top: auto; background: ${C.paper}; border: 1px solid ${C.line}; border-radius: 14px; padding: 12px; }
  .scene .hidden-card { height: 64px; border-radius: 10px; border: 2px dashed #f0c56a; background: repeating-linear-gradient(135deg,#fff9e8,#fff9e8 8px,#fef3d2 8px,#fef3d2 16px); display: flex; align-items: center; justify-content: center; gap: 7px; color: #a16207; font-size: 11.5px; font-weight: 700; }
  .scene .hidden-card b { width: 20px; height: 20px; border-radius: 50%; background: ${C.amber}; color: #fff; display: grid; place-items: center; font-size: 12px; }
  .scene .normal { margin-top: 8px; height: 44px; border-radius: 10px; background: #fff; border: 1px solid ${C.line}; display: flex; align-items: center; gap: 8px; padding: 0 9px; }
  .scene .normal i { width: 26px; height: 26px; border-radius: 7px; background: linear-gradient(135deg,#cfe8e2,#e9f5f2); flex: none; }
  .scene .normal span { display: block; height: 7px; border-radius: 99px; background: #d7e8e4; width: 100%; }
  .scene .normal span + span { width: 60%; margin-top: 5px; }
  .scene .cap { margin-top: 9px; display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; color: ${C.muted}; }
  .foot { margin-top: 22px; display: flex; justify-content: space-between; align-items: center; color: ${C.muted}; font-size: 13px; }
  .foot b { color: ${C.teal}; }
  .switch { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; color: ${C.deep}; }
  .switch i { width: 40px; height: 23px; border-radius: 99px; background: ${C.teal}; position: relative; display: inline-block; }
  .switch i:after { content: ''; position: absolute; right: 2px; top: 2px; width: 19px; height: 19px; border-radius: 50%; background: #fff; }
  `;
  const body = `<div class="wrap">
    <div class="top">
      <div>
        <div class="kicker"><span class="dot" style="width:7px;height:7px;border-radius:50%;background:#10b981;display:inline-block"></span>五类过滤项目</div>
        <h1>五类过滤，按需开关。</h1>
        <div class="sub">外观隐藏与广告请求拦截彼此独立；顶部总开关一键停用全部。</div>
      </div>
      <div class="badge">${ICONS.lock}配置仅保存在本机</div>
    </div>
    <div class="grid">
      ${cats.map(([num, key, name, desc, hidden, note]) => `<div class="card">
        <div class="num">${num}</div>
        <div class="ico">${ICONS[key]}</div>
        <div class="name">${name}</div>
        <div class="desc">${desc}</div>
        <div class="scene">
          <div class="hidden-card"><b>✓</b>${hidden} · 已隐藏</div>
          <div class="normal"><i></i><div style="flex:1"><span></span><span></span></div></div>
          <div class="cap"><span>${note}</span><span class="switch"><i></i>开</span></div>
        </div>
      </div>`).join('')}
    </div>
    <div class="foot"><span>清页 · 广告与干扰过滤</span><span>通用规则覆盖全部网页 · 站点专属规则按域名匹配 · <b>零收集</b></span></div>
  </div>`;
  return page(1280, 800, css, body);
}

function shotPicker() {
  const css = `
  body { background: radial-gradient(760px 560px at 8% 10%, #d9f3ec 0%, rgba(217,243,236,0) 62%), linear-gradient(150deg, #f9fdfc 0%, #edf7f4 100%); }
  .wrap { width: 1280px; height: 800px; padding: 44px 64px 40px; display: flex; gap: 44px; }
  .copy { width: 430px; flex: none; padding-top: 10px; }
  .brand { display: flex; align-items: center; gap: 11px; font-weight: 800; font-size: 19px; }
  h1 { margin-top: 28px; font-size: 50px; line-height: 1.2; font-weight: 900; color: ${C.deep}; }
  h1 em { font-style: normal; color: ${C.teal}; }
  .lead { margin-top: 14px; font-size: 16px; line-height: 1.7; color: #355955; }
  .steps { margin-top: 24px; display: flex; flex-direction: column; gap: 12px; }
  .step { display: flex; gap: 12px; align-items: flex-start; background: #fff; border: 1px solid ${C.line}; border-radius: 15px; padding: 13px 14px; box-shadow: 0 8px 22px rgba(7,59,57,.05); }
  .step b { width: 28px; height: 28px; border-radius: 9px; background: ${C.mintSoft}; color: ${C.teal}; display: grid; place-items: center; font-size: 13px; flex: none; }
  .step strong { display: block; font-size: 15px; color: ${C.deep}; }
  .step span { display: block; margin-top: 4px; font-size: 12px; color: ${C.muted}; line-height: 1.6; }
  kbd { display: inline-block; font-family: ${FONT}; font-size: 10.5px; font-weight: 700; background: #fff; border: 1px solid #c7dcd7; border-bottom-width: 2px; border-radius: 5px; padding: 0 5px; color: ${C.tealDark}; line-height: 1.55; }
  .stage { flex: 1; position: relative; display: flex; align-items: center; justify-content: center; }
  .glow { position: absolute; width: 560px; height: 500px; border-radius: 50%; background: radial-gradient(circle at 50% 50%, #bdeee3, rgba(189,238,227,0) 70%); }
  .mock { position: relative; width: 690px; height: 560px; }
  .page-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 13px; padding: 20px; }
  .pick-box { position: relative; border-radius: 14px; outline: 3px solid #14b8a6; outline-offset: 3px; background: #fff; box-shadow: 0 0 0 8px rgba(20,184,166,.14); }
  .pick-box .tag { position: absolute; left: -3px; top: -30px; background: #0f766e; color: #fff; font-size: 11px; font-weight: 700; padding: 4px 9px; border-radius: 7px 7px 7px 0; white-space: nowrap; }
  .bar { position: absolute; left: 50%; bottom: 66px; transform: translateX(-50%); background: rgba(9, 38, 37, .94); color: #eafffb; border-radius: 12px; padding: 11px 18px; font-size: 13px; font-weight: 600; white-space: nowrap; box-shadow: 0 16px 36px rgba(7,59,57,.28); display: flex; align-items: center; gap: 9px; }
  .bar b { color: #fbbf24; font-weight: 800; }
  .bar span { color: #9fd8cf; }
  .toast { position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%); background: #082f2d; color: #ecfffb; border-radius: 11px; padding: 11px 18px; font-size: 13px; font-weight: 600; box-shadow: 0 14px 30px rgba(7,59,57,.26); white-space: nowrap; }
  .toast b { color: #5eead4; }
  .node { position: absolute; width: 13px; height: 13px; border-radius: 50%; background: #14b8a6; border: 2px solid #fff; box-shadow: 0 2px 6px rgba(7,59,57,.25); }
  `;
  const cards = [
    skeletonCard('', false, 132), skeletonCard('', true, 132), skeletonCard('', false, 132),
    skeletonCard('', false, 132), skeletonCard('', false, 132), skeletonCard('', true, 132),
    skeletonCard('', false, 132), skeletonCard('', false, 132), skeletonCard('', false, 132),
  ];
  const pageContent = `<div style="padding:12px 16px 0;display:flex;align-items:center;justify-content:space-between"><div style="width:110px;height:12px;border-radius:99px;background:#d7e8e4"></div><div style="display:flex;gap:8px"><span style="width:54px;height:22px;border-radius:99px;background:#dff2ed"></span><span style="width:54px;height:22px;border-radius:99px;background:#dff2ed"></span></div></div>
  <div class="page-grid">
    ${cards.map((c, i) => i === 4 ? `<div class="pick-box"><span class="tag">隐藏：#promo-card</span>${c}</div>` : c).join('')}
  </div>
  <div class="bar"><b>隐藏：#promo-card</b><span>·</span>点击隐藏 · ↑ 扩大范围 · ↓ 缩小范围 · Esc 取消</div>
  <div class="toast"><b>✓</b> 已隐藏该元素，规则已保存</div>
  <span class="node" style="right: 26px;top: 314px"></span><span class="node" style="right: 40px;top: 300px"></span>`;
  const body = `<div class="wrap">
    <div class="copy">
      <div class="brand">${LOGO_SVG(42)}清页 · 元素拾取</div>
      <h1>看哪个碍眼，<br>就<em>点哪个。</em></h1>
      <p class="lead">内置规则覆盖不到的地方，用拾取器直接点选。自动生成稳定的 CSS 选择器，保存后立即隐藏，下次访问同样生效。</p>
      <div class="steps">
        <div class="step"><b>1</b><div><strong>点击「选取页面元素」</strong><span>高亮框跟随鼠标，提示条实时显示将要隐藏的元素。</span></div></div>
        <div class="step"><b>2</b><div><strong>点击目标即可隐藏</strong><span>只想隐藏卡片里的某一块？点卡片内的小元素，再把范围扩大一层。</span></div></div>
        <div class="step"><b>3</b><div><strong>用键盘微调范围</strong><span><kbd>↑</kbd> 扩大范围　<kbd>↓</kbd> 缩小范围　<kbd>Esc</kbd> 取消，右键同样可退出。</span></div></div>
      </div>
    </div>
    <div class="stage">
      <div class="glow"></div>
      <div class="mock">${browserMock(pageContent, { width: 690, height: 560, url: 'www.xxx.com' })}</div>
    </div>
  </div>`;
  return page(1280, 800, css, body);
}

function shotPrivacy() {
  const css = `
  body { background: radial-gradient(820px 600px at 92% 12%, #d4f1ea 0%, rgba(212,241,234,0) 62%), linear-gradient(145deg, #fbfefd 0%, #eef8f5 100%); }
  .wrap { width: 1280px; height: 800px; padding: 58px 64px; display: flex; gap: 54px; }
  .left { width: 560px; flex: none; }
  .brand { display: flex; align-items: center; gap: 11px; font-weight: 800; font-size: 19px; }
  .shield { position: relative; margin-top: 30px; width: 100%; height: 210px; display: flex; align-items: center; justify-content: center; }
  .shield svg.big { width: 190px; height: 190px; filter: drop-shadow(0 20px 34px rgba(15,118,110,.22)); }
  .ring { position: absolute; width: 250px; height: 250px; border-radius: 50%; border: 1.5px dashed #9fd8cd; opacity: .8; }
  .ring.r2 { width: 320px; height: 320px; border-color: #c3e8e0; }
  .badge-local { position: absolute; right: 10px; bottom: 12px; background: #fff; border: 1px solid ${C.line}; border-radius: 14px; padding: 10px 14px; display: flex; align-items: center; gap: 8px; color: ${C.deep}; font-size: 12.5px; font-weight: 700; box-shadow: 0 10px 26px rgba(7,59,57,.10); }
  .badge-local i { width: 8px; height: 8px; border-radius: 50%; background: #10b981; display: inline-block; }
  h1 { margin-top: 26px; font-size: 50px; font-weight: 900; color: ${C.deep}; line-height: 1.2; letter-spacing: .5px; }
  h1 em { font-style: normal; color: ${C.teal}; }
  .lead { margin-top: 16px; font-size: 16.5px; line-height: 1.75; color: #355955; }
  .chips { margin-top: 22px; display: flex; flex-wrap: wrap; gap: 9px; }
  .chips span { font-size: 12.5px; font-weight: 700; color: ${C.tealDark}; background: #fff; border: 1px solid ${C.line}; padding: 7px 12px; border-radius: 99px; }
  .right { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 16px; }
  .panel { background: #fff; border: 1px solid ${C.line}; border-radius: 22px; padding: 24px 26px; box-shadow: 0 18px 44px rgba(7,59,57,.08); }
  .panel h2 { font-size: 15px; color: ${C.muted}; font-weight: 700; letter-spacing: .4px; display: flex; align-items: center; gap: 9px; }
  .panel h2 i { width: 28px; height: 28px; border-radius: 9px; background: ${C.mintSoft}; color: ${C.teal}; display: grid; place-items: center; }
  .list { margin-top: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 11px 14px; }
  .list div { display: flex; align-items: center; gap: 9px; font-size: 14px; font-weight: 600; color: ${C.ink}; background: ${C.paper}; border: 1px solid ${C.line}; border-radius: 11px; padding: 10px 12px; }
  .list i { width: 21px; height: 21px; border-radius: 50%; background: #fee2e2; color: #b91c1c; display: grid; place-items: center; flex: none; }
  .list i svg { width: 12px; height: 12px; }
  .yes { display: flex; align-items: center; gap: 12px; margin-top: 13px; font-size: 14px; color: ${C.ink}; }
  .yes i { width: 24px; height: 24px; border-radius: 50%; background: ${C.teal}; color: #fff; display: grid; place-items: center; flex: none; }
  .yes i svg { width: 14px; height: 14px; }
  .yes small { display: block; color: ${C.muted}; font-size: 12px; margin-top: 2px; }
  .perm { margin-top: 8px; display: flex; flex-wrap: wrap; gap: 7px; }
  .perm code { font-family: Consolas, "Courier New", monospace; font-size: 12px; color: ${C.tealDark}; background: ${C.mintSoft}; padding: 4px 9px; border-radius: 7px; }
  .foot { margin-top: 6px; font-size: 12px; color: ${C.muted}; }
  `;
  const shieldSvg = `<svg class="big" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sg" x1="20" y1="12" x2="100" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#14b8a6"/><stop offset="1" stop-color="#0b4f4a"/></linearGradient></defs>
    <path d="M60 8 102 24v30c0 26-17 45-42 56C35 99 18 80 18 54V24L60 8Z" fill="url(#sg)"/>
    <path d="M60 16 94 29v25c0 21-13 37-34 47-21-10-34-26-34-47V29l34-13Z" stroke="#99f6e4" stroke-opacity=".45" stroke-width="2"/>
    <rect x="39" y="47" width="42" height="32" rx="8" fill="#fff"/>
    <path d="M47 47v-6a13 13 0 0 1 26 0v6" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
    <circle cx="60" cy="61" r="5" fill="#0f766e"/><path d="M60 64v7" stroke="#0f766e" stroke-width="4" stroke-linecap="round"/>
    <path d="m90 22.5 2.4 5.6 6 2.4-6 2.4-2.4 5.6-2.4-5.6-6-2.4 6-2.4 2.4-5.6Z" fill="#fbbf24"/>
  </svg>`;
  const body = `<div class="wrap">
    <div class="left">
      <div class="brand">${LOGO_SVG(42)}清页 · 广告与干扰过滤</div>
      <div class="shield">
        <span class="ring"></span><span class="ring r2"></span>
        ${shieldSvg}
        <div class="badge-local"><i></i>本机运行 · 零上传</div>
      </div>
      <h1>配置仅保存在本机，<br><em>不收集任何数据。</em></h1>
      <p class="lead">没有账号、没有统计、没有广告 SDK、没有远程配置。规则文件随扩展一起安装，隐藏与拦截都在你的浏览器里完成。</p>
      <div class="chips"><span>无远程代码</span><span>无远程请求</span><span>离线可用</span><span>卸载即清除</span></div>
    </div>
    <div class="right">
      <div class="panel">
        <h2><i>${ICONS.cross}</i>不会收集或上传</h2>
        <div class="list">
          <div><i>${ICONS.cross}</i>浏览历史与网址</div>
          <div><i>${ICONS.cross}</i>页面正文与表单内容</div>
          <div><i>${ICONS.cross}</i>Cookie 与账号信息</div>
          <div><i>${ICONS.cross}</i>使用统计与崩溃上报</div>
          <div><i>${ICONS.cross}</i>位置、剪贴板与下载</div>
          <div><i>${ICONS.cross}</i>设备标识与个人信息</div>
        </div>
      </div>
      <div class="panel">
        <h2><i>${ICONS.check}</i>只做三件事，而且都在本地</h2>
        <div class="yes"><i>${ICONS.check}</i><div>本机保存开关与自定义规则<small>使用浏览器本地存储，不跨设备同步、不上传云端</small></div></div>
        <div class="yes"><i>${ICONS.check}</i><div>在页面内注入本地 CSS 隐藏广告元素<small>智能短标签只匹配精确短词，不读取也不外传页面内容</small></div></div>
        <div class="yes"><i>${ICONS.check}</i><div>用随扩展安装的静态规则拦截第三方广告请求<small>不拦截页面主文档导航，可随时单独关闭</small></div></div>
        <div class="perm"><code>storage</code><code>activeTab</code><code>scripting</code><code>declarativeNetRequest</code></div>
        <div class="foot">不申请 host_permissions · 不申请 tabs / webRequest / cookies / history</div>
      </div>
    </div>
  </div>`;
  return page(1280, 800, css, body);
}

function promo() {
  const css = `
  body { background: linear-gradient(135deg, #f8fdfb 0%, #dcf3ec 100%); position: relative; overflow: hidden; }
  .bg1 { position: absolute; z-index: 0; width: 260px; height: 260px; border-radius: 50%; right: -70px; top: -92px; background: radial-gradient(circle at 40% 40%, #99e2d3, rgba(153,226,211,0)); }
  .bg2 { position: absolute; z-index: 0; width: 190px; height: 190px; border-radius: 50%; left: -72px; bottom: -90px; background: radial-gradient(circle at 50% 50%, #b8ebdf, rgba(184,235,223,0)); }
  .wrap { position: relative; z-index: 1; width: 440px; height: 280px; padding: 28px 28px; display: flex; gap: 14px; }
  .left { width: 238px; flex: none; padding-top: 4px; }
  .brand { display: flex; align-items: center; gap: 9px; }
  .brand b { font-size: 23px; font-weight: 900; color: ${C.deep}; letter-spacing: 1px; line-height: 1; }
  .brand small { display: block; color: ${C.muted}; font-size: 10px; margin-top: 3px; letter-spacing: .3px; }
  h1 { margin-top: 18px; font-size: 31px; line-height: 1.24; font-weight: 900; color: ${C.deep}; letter-spacing: .5px; }
  h1 em { font-style: normal; color: ${C.teal}; }
  p { margin-top: 11px; font-size: 12.5px; line-height: 1.65; color: #355955; }
  .pill { margin-top: 15px; display: inline-flex; align-items: center; gap: 6px; background: ${C.teal}; color: #fff; font-size: 11px; font-weight: 700; padding: 6px 11px; border-radius: 99px; }
  .cards { position: relative; z-index: 2; flex: 1; min-width: 0; }
  .c { position: absolute; z-index: 3; width: 126px; border-radius: 12px; background: #fff; border: 1px solid #bcdad2; box-shadow: 0 12px 24px rgba(7,59,57,.16); }
  .c.a { right: 0; top: 4px; padding: 9px; transform: rotate(3deg); }
  .c.b { right: 22px; top: 84px; padding: 9px; transform: rotate(-3deg); }
  .c.hidden { right: 4px; top: 176px; height: 48px; transform: rotate(2deg); background: repeating-linear-gradient(135deg,#fff9e8,#fff9e8 8px,#fef3d2 8px,#fef3d2 16px); border: 2px dashed #eab308; display: flex; align-items: center; justify-content: center; gap: 5px; color: #a16207; font-size: 10px; font-weight: 800; }
  .bar { height: 8px; border-radius: 99px; background: #d7e8e4; margin-bottom: 6px; }
  .bar.s { width: 62%; background: #e8f2f0; }
  .thumb { height: 46px; border-radius: 8px; background: linear-gradient(135deg,#cfe8e2,#e9f5f2); margin-bottom: 8px; }
  .chk { width: 18px; height: 18px; border-radius: 50%; background: ${C.amber}; color: #fff; display: grid; place-items: center; font-size: 11px; }
  `;
  const body = `<div class="bg1"></div><div class="bg2"></div>
  <div class="wrap">
    <div class="left">
      <div class="brand">${LOGO_SVG(40)}<div><b>清页</b><small>广告与干扰过滤</small></div></div>
      <h1>只留内容，<br><em>清净一页。</em></h1>
      <p>隐藏推广卡片、横幅、浮窗与视频页广告，配置仅保存在本机。</p>
      <span class="pill">${ICONS.lock}本地规则 · 零收集</span>
    </div>
    <div class="cards">
      <div class="c a"><div class="thumb"></div><div class="bar"></div><div class="bar s"></div></div>
      <div class="c b"><div class="thumb" style="height:36px"></div><div class="bar"></div><div class="bar s"></div></div>
      <div class="c hidden"><span class="chk">✓</span>已隐藏</div>
    </div>
  </div>`;
  return page(440, 280, css, body);
}

function marquee() {
  const css = `
  body { background: radial-gradient(760px 620px at 96% 4%, #12857c 0%, rgba(18,133,124,0) 62%), linear-gradient(128deg, #052e2c 0%, #073b39 48%, #0b5a54 100%); color: #fff; position: relative; overflow: hidden; }
  .grid-lines { position: absolute; inset: 0; background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px); background-size: 44px 44px; }
  .glow { position: absolute; width: 540px; height: 540px; border-radius: 50%; left: -200px; bottom: -300px; background: radial-gradient(circle, rgba(45,212,191,.28), rgba(45,212,191,0) 68%); }
  .wrap { position: relative; width: 1400px; height: 560px; padding: 62px 72px; display: flex; gap: 54px; align-items: center; }
  .left { width: 650px; flex: none; }
  .brand { display: inline-flex; align-items: center; gap: 12px; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14); padding: 9px 16px 9px 10px; border-radius: 99px; font-size: 16px; font-weight: 700; color: #ccfbf1; letter-spacing: .3px; }
  h1 { margin-top: 26px; font-size: 66px; line-height: 1.16; font-weight: 900; letter-spacing: 1.5px; color: #fff; }
  h1 em { font-style: normal; color: #5eead4; }
  .lead { margin-top: 20px; font-size: 19px; line-height: 1.75; color: #b8e6df; max-width: 590px; }
  .tags { margin-top: 30px; display: flex; gap: 12px; flex-wrap: wrap; }
  .tags span { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; color: #d5faf4; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); padding: 9px 14px; border-radius: 11px; }
  .tags i { width: 18px; height: 18px; border-radius: 50%; background: #14b8a6; display: grid; place-items: center; flex: none; }
  .tags i svg { width: 11px; height: 11px; }
  .right { position: relative; flex: 1; height: 440px; }
  .browser { position: absolute; right: 0; top: 6px; width: 620px; height: 420px; }
  .inner-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 18px; }
  .hid { border: 2px dashed #f0c56a !important; background: repeating-linear-gradient(135deg,#fff9e8,#fff9e8 9px,#fef3d2 9px,#fef3d2 18px) !important; display: flex; align-items: center; justify-content: center; gap: 6px; color: #a16207; font-size: 11.5px; font-weight: 800; }
  .hid b { width: 20px; height: 20px; border-radius: 50%; background: ${C.amber}; color: #fff; display: grid; place-items: center; font-size: 12px; }
  .pop-float { position: absolute; z-index: 4; left: -44px; bottom: -10px; transform: rotate(-3deg); filter: drop-shadow(0 24px 34px rgba(0,0,0,.28)); width: 236px; }
  .pop-scale { width: 236px; height: 394px; overflow: hidden; border-radius: 15px; }
  .stat-float { position: absolute; z-index: 5; right: -10px; top: -16px; background: #fff; color: ${C.deep}; border-radius: 15px; padding: 11px 16px; display: flex; align-items: center; gap: 10px; box-shadow: 0 16px 36px rgba(0,0,0,.24); transform: rotate(2deg); }
  .stat-float b { font-size: 25px; color: ${C.teal}; line-height: 1; }
  .stat-float span { font-size: 11.5px; color: ${C.muted}; line-height: 1.35; }
  `;
  // 用缩小的弹窗示意，而不是依赖 test 截图，保证 1400×560 版面独立自洽
  const pop = `<div class="pop-scale">${miniPopupHtml(0.6)}</div>`;
  const grid = `
    ${skeletonCard('', true, 104).replace('border-radius:14px', 'border-radius:12px')}
    ${skeletonCard('', false, 104).replace('border-radius:14px', 'border-radius:12px')}
    ${skeletonCard('', false, 104).replace('border-radius:14px', 'border-radius:12px')}
    ${skeletonCard('', false, 104).replace('border-radius:14px', 'border-radius:12px')}
    ${skeletonCard('', true, 104).replace('border-radius:14px', 'border-radius:12px')}
    ${skeletonCard('', false, 104).replace('border-radius:14px', 'border-radius:12px')}
  `;
  const body = `<div class="grid-lines"></div><div class="glow"></div>
  <div class="wrap">
    <div class="left">
      <div class="brand">${LOGO_SVG(30)}清页 · 广告与干扰过滤 · CleanPage</div>
      <h1>把广告和干扰，<br><em>留在页面之外。</em></h1>
      <p class="lead">通用网页净化扩展：五类过滤按需开关，中英双语界面，点选元素即可隐藏，广告请求在本地拦截。无账号、无统计，配置仅保存在本机。</p>
      <div class="tags">
        <span><i>${ICONS.check}</i>五类过滤</span>
        <span><i>${ICONS.check}</i>元素拾取</span>
        <span><i>${ICONS.check}</i>自定义规则</span>
        <span><i>${ICONS.check}</i>中英双语</span>
        <span><i>${ICONS.check}</i>零收集 · 本地规则</span>
      </div>
    </div>
    <div class="right">
      ${browserMock(`<div style="padding:12px 16px 0;display:flex;align-items:center;justify-content:space-between"><div style="width:120px;height:12px;border-radius:99px;background:#d7e8e4"></div><div style="display:flex;gap:8px"><span style="width:66px;height:24px;border-radius:99px;background:#dff2ed"></span><span style="width:66px;height:24px;border-radius:99px;background:#dff2ed"></span></div></div><div class="inner-grid">${grid}</div>`, { width: 620, height: 420, url: 'www.xxx.com', extra: '' }).replace('class="inner-grid"', 'class="inner-grid"')}
      <div style="position:absolute;right:0;top:6px;width:620px;height:420px;pointer-events:none;border-radius:22px;box-shadow:0 30px 70px rgba(0,0,0,.32)"></div>
      <div class="stat-float"><b>7</b><span>本页已隐藏<br>自动计数 · 角标同步</span></div>
      <div class="pop-float">${pop}</div>
    </div>
  </div>`;
  // 给 marquee 里的卡片的隐藏状态加通用样式（skeletonCard 的 hidden 样式已内联，无需额外处理）
  return page(1400, 560, css, body);
}

function render(name, html, width, height) {
  const edge = EDGE_CANDIDATES.find((p) => fs.existsSync(p));
  if (!edge) throw new Error('未找到 Microsoft Edge：' + EDGE_CANDIDATES.join(' / '));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qp-store-'));
  const htmlPath = path.join(tmp, name + '.html');
  const pngPath = path.join(OUT, name + '.png');
  fs.writeFileSync(htmlPath, html, 'utf8');
  if (process.env.QP_KEEP_HTML) fs.copyFileSync(htmlPath, path.join(ROOT, 'tests', 'artifacts', name + '.html'));
  fs.mkdirSync(OUT, { recursive: true });
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--force-device-scale-factor=1', '--default-background-color=ffffffff',
    `--window-size=${width},${height}`, `--screenshot=${pngPath}`, pathToFileURL(htmlPath).href,
  ];
  const res = spawnSync(edge, args, { timeout: 90000, stdio: 'ignore' });
  if (res.error) throw res.error;
  if (!fs.existsSync(pngPath)) throw new Error('渲染失败，未生成 ' + pngPath + '（exit=' + res.status + '）');
  const buf = fs.readFileSync(pngPath);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (w !== width || h !== height) throw new Error(`${name}: 尺寸 ${w}×${h}，期望 ${width}×${height}`);
  console.log(`✓ ${name}.png  ${w}×${h}  ${(buf.length / 1024).toFixed(1)} KB`);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (err) { /* ignore */ }
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  render('promo-440x280', promo(), 440, 280);
  render('marquee-1400x560', marquee(), 1400, 560);
  render('screenshot-01-overview', shotOverview(), 1280, 800);
  render('screenshot-02-categories', shotCategories(), 1280, 800);
  render('screenshot-03-picker', shotPicker(), 1280, 800);
  render('screenshot-04-privacy', shotPrivacy(), 1280, 800);
}

main();