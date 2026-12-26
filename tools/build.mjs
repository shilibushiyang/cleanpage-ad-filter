#!/usr/bin/env node
/*
 * 清页 · 广告与干扰过滤 —— 构建 / 打包脚本
 *
 * 做三件事：
 *   1. 从 extension/core/network-rules.js 生成 declarativeNetRequest 静态规则文件
 *      extension/rules/network-rules.json；
 *   2. 复制 extension/ 到 dist/cleanpage-ad-filter-edge-v<version>/（Edge 加载已解压扩展）；
 *   3. 打出两个 zip：
 *        - dist/cleanpage-ad-filter-edge-v<version>.zip  含顶层文件夹（手动安装/备份）
 *        - dist/cleanpage-ad-filter-store-v<version>.zip 根目录即 manifest（商店上传）
 *
 * 用法：node tools/build.mjs [--no-zip]
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
const EXT = path.join(ROOT, 'extension');
const DIST = path.join(ROOT, 'dist');
const NAME = 'cleanpage-ad-filter';
const NO_ZIP = process.argv.includes('--no-zip');

function stampNow() {
  const d = new Date();
  return {
    time: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((Math.floor(d.getSeconds() / 2)) & 0x1f),
    date: (((Math.max(1980, d.getFullYear()) - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f),
  };
}

let crcTable = null;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** 不依赖第三方库的最小 zip 打包器（deflate，UTF-8 文件名）。 */
function writeZip(zipPath, entries) {
  const { time, date } = stampNow();
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc = crc32(data);
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBuf, body);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);

    offset += local.length + nameBuf.length + body.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  fs.writeFileSync(zipPath, Buffer.concat([...locals, centralBuf, eocd]));
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === '.DS_Store' || entry.name === 'Thumbs.db') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else if (entry.isFile()) out.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
  }
  return out;
}

function validateDnrRules(rules, resourceTypes) {
  const problems = [];
  if (!Array.isArray(rules) || !rules.length) problems.push('规则列表为空');
  const ids = new Set();
  const allowed = new Set(['script', 'image', 'stylesheet', 'font', 'object', 'xmlhttprequest', 'ping', 'media', 'sub_frame', 'other', 'main_frame', 'csp_report', 'websocket', 'webtransport', 'webbundle']);
  for (const rule of rules) {
    if (!Number.isInteger(rule.id) || rule.id < 1) problems.push(`规则 id 非法：${rule.id}`);
    if (ids.has(rule.id)) problems.push(`规则 id 重复：${rule.id}`);
    ids.add(rule.id);
    if (!rule.action || rule.action.type !== 'block') problems.push(`规则 ${rule.id} action 不是 block`);
    const c = rule.condition || {};
    if (!Array.isArray(c.requestDomains) || !c.requestDomains.length) problems.push(`规则 ${rule.id} 缺少 requestDomains`);
    if (!Array.isArray(c.resourceTypes) || !c.resourceTypes.length) problems.push(`规则 ${rule.id} 缺少 resourceTypes`);
    else {
      for (const t of c.resourceTypes) {
        if (!allowed.has(t)) problems.push(`规则 ${rule.id} 资源类型非法：${t}`);
        if (t === 'main_frame') problems.push(`规则 ${rule.id} 不应拦截 main_frame`);
      }
    }
    if (rule.priority !== 1) problems.push(`规则 ${rule.id} priority 应为 1`);
  }
  if (problems.length) throw new Error('DNR 规则校验失败：\n - ' + problems.join('\n - '));
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const version = manifest.version;
  const label = `${NAME}-edge-v${version}`;

  // 1) 生成静态网络规则
  await import(pathToFileURL(path.join(EXT, 'core', 'network-rules.js')).href);
  const QP = globalThis.QP;
  if (!QP || typeof QP.buildDnrRules !== 'function') throw new Error('无法加载 core/network-rules.js 的 buildDnrRules');
  const dnrRules = QP.buildDnrRules(1);
  validateDnrRules(dnrRules, QP.NETWORK_RULES.resourceTypes);
  const rulesDir = path.join(EXT, 'rules');
  fs.mkdirSync(rulesDir, { recursive: true });
  const rulesPath = path.join(rulesDir, 'network-rules.json');
  fs.writeFileSync(rulesPath, JSON.stringify(dnrRules, null, 2) + '\n');
  const manifestCheck = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const res = manifestCheck.declarative_net_request && manifestCheck.declarative_net_request.rule_resources;
  if (!Array.isArray(res) || !res.some((r) => r.id === 'network' && r.path === 'rules/network-rules.json')) {
    throw new Error('manifest 未引用 rules/network-rules.json');
  }
  console.log(`✓ 生成 rules/network-rules.json：${dnrRules.length} 条（第三方 ${QP.NETWORK_RULES.thirdPartyHosts.length}，限定 ${QP.NETWORK_RULES.scopedBlocks.length}）`);

  // 2) 复制到 dist/<label>
  fs.mkdirSync(DIST, { recursive: true });
  const targetDir = path.join(DIST, label);
  fs.rmSync(targetDir, { recursive: true, force: true });
  for (const file of listFiles(EXT)) {
    const dest = path.join(targetDir, ...file.rel.split('/'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file.full, dest);
  }
  const copied = listFiles(targetDir);
  console.log(`✓ 已复制扩展目录：${path.relative(ROOT, targetDir)}（${copied.length} 个文件）`);

  if (NO_ZIP) return;

  // 3) 打包 zip
  const extensionFiles = listFiles(EXT);
  const manualZip = path.join(DIST, `${label}.zip`);
  const storeZip = path.join(DIST, `${NAME}-store-v${version}.zip`);
  fs.rmSync(manualZip, { force: true });
  fs.rmSync(storeZip, { force: true });
  writeZip(manualZip, extensionFiles.map((f) => ({ name: `${label}/${f.rel}`, data: fs.readFileSync(f.full) })));
  writeZip(storeZip, extensionFiles.map((f) => ({ name: f.rel, data: fs.readFileSync(f.full) })));
  const kb = (p) => (fs.statSync(p).size / 1024).toFixed(1) + ' KB';
  console.log(`✓ 手动安装包：${path.relative(ROOT, manualZip)}（${kb(manualZip)}）`);
  console.log(`✓ 商店上传包：${path.relative(ROOT, storeZip)}（${kb(storeZip)}）`);
}

main().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exitCode = 1;
});