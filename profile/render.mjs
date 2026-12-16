// Desenha os cartões do perfil (claro e escuro) em profile/cards/ e escreve o README.md.
// Tudo é feito de quadrados, como o gráfico de contribuições do GitHub.
// Os SVGs são carregados como imagem: só CSS (keyframes), sem JavaScript nem arquivos externos.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const config = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'));
const cardsDir = join(here, 'cards');
await mkdir(cardsDir, { recursive: true });

const FULL = 1280;
const HALF = 630;
const THEMES = ['light', 'dark'];

// ---------- dados ----------
const dataFile = join(here, 'data', 'github.json');
const real = existsSync(dataFile) ? JSON.parse(await readFile(dataFile, 'utf8')) : null;
const data = real ?? sampleData();
const isSample = !real;
if (isSample) console.log('Sem profile/data/github.json: usando dados de exemplo (com o selo "Sample data").');

function sampleData() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 364 - end.getDay());
  const calendar = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const r = rnd();
    calendar.push({ date: d.toISOString().slice(0, 10), count: r < 0.45 ? 0 : Math.floor(r * 9) });
  }
  return {
    stats: { commits: 240, pullRequests: 12, issues: 6, stars: 4, repos: 5, followers: 3 },
    languages: { Python: { size: 52 }, JavaScript: { size: 31 }, HTML: { size: 11 }, CSS: { size: 6 } },
    calendar,
  };
}

// ---------- fonte (JetBrains Mono, só com as letras usadas) ----------
const fontFile = (w) =>
  join(root, 'node_modules', '@fontsource', 'jetbrains-mono', 'files', `jetbrains-mono-latin-${w}-normal.woff2`);
const fontBuf = { 400: await readFile(fontFile(400)), 700: await readFile(fontFile(700)) };

async function fontCss(text) {
  const chars = [...new Set(text + ' 0123456789')].join('');
  let css = '';
  for (const w of [400, 700]) {
    const sub = await subsetFont(fontBuf[w], chars, { targetFormat: 'woff2' });
    css += `@font-face{font-family:'JBM';font-weight:${w};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  return css;
}

// ---------- utilidades ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));

function ramp(theme, n) {
  // n tons do acento, do vazio ao cheio, interpolando os 5 tons da paleta
  const s = config.colors[theme].squares;
  return Array.from({ length: n }, (_, i) => {
    const x = (i / (n - 1)) * (s.length - 1);
    const k = Math.min(Math.floor(x), s.length - 2);
    return mix(s[k], s[k + 1], x - k);
  });
}

function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > max) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

const iconPath = (slug) => {
  if (!slug) return null;
  const key = 'si' + slug[0].toUpperCase() + slug.slice(1);
  return icons[key]?.path ?? null;
};

// ícones de linha para quem não está no simple-icons
function fallbackIcon(kind, x, y, s, color) {
  const k = s / 24;
  const t = (px, py) => `${r1(x + px * k)},${r1(y + py * k)}`;
  const st = `fill="none" stroke="${color}" stroke-width="${r1(2 * k)}" stroke-linecap="round" stroke-linejoin="round"`;
  if (kind === 'hash')
    return `<path ${st} d="M${t(9, 3)}L${t(7, 21)}M${t(17, 3)}L${t(15, 21)}M${t(4, 8.5)}L${t(21, 8.5)}M${t(3, 15.5)}L${t(20, 15.5)}"/>`;
  if (kind === 'play')
    return `<path ${st} d="M${t(7, 4)}L${t(20, 12)}L${t(7, 20)}Z"/>`;
  if (kind === 'linkedin')
    return `<rect ${st} x="${r1(x + 2 * k)}" y="${r1(y + 2 * k)}" width="${r1(20 * k)}" height="${r1(20 * k)}" rx="${r1(3 * k)}"/><path ${st} d="M${t(7.5, 10.5)}L${t(7.5, 17)}M${t(7.5, 7)}L${t(7.5, 7.2)}M${t(11.5, 17)}L${t(11.5, 10.5)}M${t(11.5, 13.5)}C${t(11.5, 11)} ${t(16.5, 10)} ${t(16.5, 13.5)}L${t(16.5, 17)}"/>`;
  return `<rect ${st} x="${r1(x + 3 * k)}" y="${r1(y + 3 * k)}" width="${r1(18 * k)}" height="${r1(18 * k)}" rx="${r1(3 * k)}"/>`;
}

function logo(item, x, y, s, color) {
  const p = iconPath(item.icon);
  if (p) return `<path transform="translate(${r1(x)} ${r1(y)}) scale(${r1(s / 24)})" fill="${color}" d="${p}"/>`;
  return fallbackIcon(item.fallback, x, y, s, color);
}

// moldura comum: cartão, fonte embutida, animações e movimento reduzido
async function card({ w, h, theme, body, css = '', text = '', sample = false }) {
  const c = config.colors[theme];
  const label = sample
    ? `<g class="fade"><rect x="${w - 150}" y="16" width="134" height="26" rx="6" fill="${c.border}"/><text x="${w - 83}" y="34" text-anchor="middle" class="t s" fill="${c.muted}">Sample data</text></g>`
    : '';
  const fonts = await fontCss(text + (sample ? 'Sample data' : ''));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
<style>${fonts}
.t{font-family:'JBM',ui-monospace,monospace}.b{font-weight:700}.s{font-size:15px}
.sq{transform-box:fill-box;transform-origin:center}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.intro{display:none}}
</style>
<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="14" fill="${c.card}" stroke="${c.border}"/>
${body}
${label}
</svg>`;
}

// keyframes de ciclo: monta, segura, limpa e monta de novo. O estado de repouso é o cartão pronto.
const popKeys = (name, a, b, c, d) =>
  `@keyframes ${name}{0%,${a}%{opacity:0;transform:scale(.35)}${b}%,${c}%{opacity:1;transform:scale(1)}${d}%,100%{opacity:0;transform:scale(.35)}}`;
const fadeKeys = (name, a, b, c, d) =>
  `@keyframes ${name}{0%,${a}%{opacity:0}${b}%,${c}%{opacity:1}${d}%,100%{opacity:0}}`;

// classes de atraso (d0...dN) para não repetir estilos em cada quadrado
const delayClasses = (prefix, n, step, anim) =>
  Array.from({ length: n }, (_, i) => `.${prefix}${i}{animation:${anim};animation-delay:${r1(i * step)}s}`).join('');

const out = {};

// ---------- 1. Header ----------
async function photoGrid() {
  const { left, top, size } = config.photo.crop;
  const img = sharp(join(here, config.photo.file));
  const meta = await img.metadata();
  const s = Math.round(Math.min(meta.width, meta.height) * size);
  const { data: px } = await img
    .extract({ left: Math.round(meta.width * left), top: Math.round(meta.height * top), width: s, height: s })
    .resize(40, 40, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const cells = [];
  for (let i = 0; i < 1600; i++) {
    const [r, g, b] = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const sat = max ? (max - min) / max : 0;
    // fundo liso: cinza claro ou verde (folhas) vira quadrado vazio
    const bg = (sat < 0.16 && lum > 0.42) || (g > r + 8 && g >= b);
    cells.push({ lum, bg });
  }
  // contraste: estica a luminância das partes que não são fundo
  const fg = cells.filter((c) => !c.bg).map((c) => c.lum).sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.03)] ?? 0;
  const hi = fg[Math.floor(fg.length * 0.97)] ?? 1;
  return cells.map((c) => ({ bg: c.bg, v: Math.min(1, Math.max(0, (c.lum - lo) / (hi - lo || 1))) }));
}

const FONT5x7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
};

async function header(theme, photo) {
  const c = config.colors[theme];
  const shades = ramp(theme, 7);
  const P = 12;
  let body = '';
  // foto: 40x40 quadrados, 7 tons, fundo vazio. No escuro, inverte para continuar lendo como rosto.
  const ox = 40, oy = 40, pitch = 8.5, sq = 7.2;
  photo.forEach((cell, i) => {
    const x = i % 40, y = Math.floor(i / 40);
    let level = 0;
    if (!cell.bg) {
      const v = theme === 'light' ? 1 - cell.v : cell.v;
      level = 1 + Math.round(v * 5);
    }
    const dist = Math.hypot(x - 19.5, y - 19.5);
    body += `<rect class="sq ph p${Math.min(27, Math.round(dist))}" x="${r1(ox + x * pitch)}" y="${r1(oy + y * pitch)}" width="${sq}" height="${sq}" rx="1.6" fill="${shades[level]}"/>`;
  });
  // nome: fonte 5x7 sobre uma grade que começa como gráfico de contribuições
  const name = config.headerName.toUpperCase().slice(0, 8);
  const cols = name.length * 6 + 1, rows = 9;
  const npitch = Math.min(21, 640 / cols), nsq = npitch * 0.82;
  const nx = 450, ny = 52;
  const lit = new Set();
  [...name].forEach((ch, li) => {
    (FONT5x7[ch] ?? FONT5x7.O).forEach((row, ry) =>
      [...row].forEach((bit, rx) => bit === '1' && lit.add(`${1 + li * 6 + rx},${1 + ry}`)),
    );
  });
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sq5 = c.squares;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const X = r1(nx + x * npitch), Y = r1(ny + y * npitch);
      body += `<rect x="${X}" y="${Y}" width="${r1(nsq)}" height="${r1(nsq)}" rx="2.5" fill="${sq5[0]}"/>`;
      const lv = rnd() < 0.5 ? 0 : 1 + Math.floor(rnd() * 3);
      if (lv) body += `<rect class="sq intro nz n${x % 12}" x="${X}" y="${Y}" width="${r1(nsq)}" height="${r1(nsq)}" rx="2.5" fill="${sq5[lv]}"/>`;
      if (lit.has(`${x},${y}`))
        body += `<rect class="sq nm m${x}" x="${X}" y="${Y}" width="${r1(nsq)}" height="${r1(nsq)}" rx="2.5" fill="${sq5[3]}"/>`;
    }
  const gw = cols * npitch, gh = rows * npitch;
  body += `<defs><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${theme === 'light' ? 0.55 : 0.28}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><clipPath id="gc"><rect x="${r1(nx)}" y="${ny}" width="${r1(gw)}" height="${r1(gh)}"/></clipPath></defs>`;
  body += `<g clip-path="url(#gc)"><rect class="intro sweep" x="${r1(nx - 160)}" y="${ny}" width="160" height="${r1(gh)}" fill="url(#sw)"/></g>`;
  const ty = ny + gh + 54;
  body += `<text x="${r1(nx)}" y="${r1(ty)}" class="t b fade" font-size="23" fill="${c.text}">${esc(config.role)}</text>`;
  body += `<text x="${r1(nx)}" y="${r1(ty + 40)}" class="t fade" font-size="19" fill="${c.muted}">📍 ${esc(config.location)}</text>`;
  body += `<text x="${r1(nx)}" y="${r1(ty + 72)}" class="t b fade" font-size="19" fill="${sq5[3]}">▸ ${esc(config.status)}</text>`;
  const css = [
    popKeys('ph', 0, 8, 84, 92),
    delayClasses('p', 28, 0.06, `ph ${P}s infinite both`),
    `@keyframes nz{0%,2%{opacity:0;transform:scale(.4)}8%,26%{opacity:1;transform:scale(1)}34%,100%{opacity:0;transform:scale(.4)}}`,
    delayClasses('n', 12, 0.05, `nz ${P}s infinite both`),
    `.nz{opacity:0}`,
    popKeys('nm', 26, 31, 86, 93),
    delayClasses('m', cols, 0.045, `nm ${P}s infinite both`),
    `@keyframes sweep{0%,34%{transform:translateX(0)}50%,100%{transform:translateX(${r1(gw + 160)}px)}}`,
    `.sweep{animation:sweep ${P}s infinite both}`,
    fadeKeys('fd', 28, 36, 86, 93),
    `.fade{animation:fd ${P}s infinite both}`,
  ].join('');
  return card({ w: FULL, h: 420, theme, body, css, text: config.role + config.location + config.status + '📍▸' });
}

// ---------- 2. About (git log --graph) ----------
function about(theme) {
  const c = config.colors[theme];
  const acc = c.squares[3];
  const P = 12;
  const items = config.about;
  const top = 92, step = 52;
  const h = top + items.length * step + 10;
  let body = `<text x="40" y="52" class="t b" font-size="20" fill="${c.text}"><tspan fill="${acc}">$</tspan> git log --graph --oneline</text>`;
  const lineLen = (items.length - 1) * step;
  body += `<line x1="56" y1="${top}" x2="56" y2="${top + lineLen}" stroke="${acc}" stroke-width="3" class="branch" stroke-dasharray="${lineLen}" stroke-dashoffset="0"/>`;
  let text = '$ git log --graph --oneline (HEAD -> main)';
  items.forEach((it, i) => {
    const y = top + i * step;
    const hash = createHash('sha1').update(it.message).digest('hex').slice(0, 7);
    text += hash + it.message + it.date;
    body += `<g class="cm c${i}">`;
    body += `<rect class="sq" x="47" y="${y - 9}" width="18" height="18" rx="4" fill="${i === 0 ? acc : c.squares[2]}"/>`;
    body += `<text x="86" y="${y + 6}" class="t" font-size="18"><tspan fill="${acc}" class="b">${hash}</tspan>`;
    if (i === 0) body += `<tspan fill="${c.squares[4]}" class="b"> (HEAD -&gt; main)</tspan>`;
    body += `<tspan fill="${c.text}"> ${esc(it.message)}</tspan></text>`;
    body += `<text x="${FULL - 40}" y="${y + 6}" text-anchor="end" class="t" font-size="16" fill="${c.muted}">${esc(it.date)}</text></g>`;
  });
  const css = [
    `@keyframes cm{0%,4%{opacity:0;transform:translateX(-14px)}12%,86%{opacity:1;transform:translateX(0)}94%,100%{opacity:0;transform:translateX(0)}}`,
    delayClasses('c', items.length, 0.45, `cm ${P}s infinite both`),
    `@keyframes br{0%,4%{stroke-dashoffset:${lineLen}}${r1(12 + items.length * 3.6)}%,86%{stroke-dashoffset:0}94%,100%{stroke-dashoffset:${lineLen}}}`,
    `.branch{animation:br ${P}s infinite both}`,
  ].join('');
  return card({ w: FULL, h, theme, body, css, text });
}

// ---------- 3. Stack ----------
function stack(theme) {
  const c = config.colors[theme];
  const P = 12;
  const items = config.stack.slice(0, 16);
  const perRow = 8, tw = 136, th = 112, gap = (FULL - 80 - perRow * tw) / (perRow - 1);
  const rows = Math.ceil(items.length / perRow);
  const h = 86 + rows * (th + 16) + 14;
  let body = `<text x="40" y="52" class="t b" font-size="20" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> ls ~/stack</text>`;
  let text = '$ ls ~/stack';
  items.forEach((it, i) => {
    const x = 40 + (i % perRow) * (tw + gap), y = 80 + Math.floor(i / perRow) * (th + 16);
    text += it.name;
    body += `<g class="sq tl s${i}"><rect x="${r1(x)}" y="${y}" width="${tw}" height="${th}" rx="10" fill="${c.squares[0]}" stroke="${c.border}"/>`;
    body += logo(it, x + tw / 2 - 18, y + 20, 36, c.text);
    body += `<text x="${r1(x + tw / 2)}" y="${y + 88}" text-anchor="middle" class="t b" font-size="15" fill="${c.text}">${esc(it.name)}</text></g>`;
  });
  const css = [
    `@keyframes tl{0%,3%{opacity:0;transform:scaleX(0)}10%,86%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(0)}}`,
    delayClasses('s', items.length, 0.16, `tl ${P}s infinite both`),
  ].join('');
  return card({ w: FULL, h, theme, body, css, text });
}

// ---------- 4. Stats ----------
function stats(theme) {
  const c = config.colors[theme];
  const P = 12;
  const s = data.stats;
  const list = [
    ['commits', s.commits],
    ['PRs', s.pullRequests],
    ['issues', s.issues],
    ['stars', s.stars],
    ['repos', s.repos],
  ];
  const max = Math.max(...list.map((l) => l[1]), 1);
  const maxBlocks = 7, bw = 64, bh = 22, gap = 4;
  const base = 300, colW = (HALF - 80) / list.length;
  let body = `<text x="32" y="48" class="t b" font-size="20" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> git stats</text>`;
  let text = '$ git stats';
  let k = 0;
  list.forEach(([label, v], i) => {
    const n = v > 0 ? Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(max + 1)) * maxBlocks)) : 0;
    const x = 40 + i * colW + (colW - bw) / 2;
    text += label + v;
    for (let b = 0; b < n; b++) {
      const shade = c.squares[Math.min(4, 1 + Math.floor((b / maxBlocks) * 4))];
      body += `<rect class="sq dr d${k++ % 40}" x="${r1(x)}" y="${base - (b + 1) * (bh + gap)}" width="${bw}" height="${bh}" rx="4" fill="${shade}"/>`;
    }
    body += `<text x="${r1(x + bw / 2)}" y="${base - n * (bh + gap) - 12}" text-anchor="middle" class="t b fade" font-size="20" fill="${c.text}">${v}</text>`;
    body += `<text x="${r1(x + bw / 2)}" y="${base + 26}" text-anchor="middle" class="t" font-size="15" fill="${c.muted}">${label}</text>`;
  });
  const css = [
    `@keyframes dr{0%,3%{opacity:0;transform:translateY(-60px)}12%,86%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(0)}}`,
    delayClasses('d', 40, 0.07, `dr ${P}s infinite both`),
    fadeKeys('fd', 20, 28, 86, 93),
    `.fade{animation:fd ${P}s infinite both}`,
  ].join('');
  return card({ w: HALF, h: 350, theme, body, css, text, sample: isSample });
}

// ---------- 5. Languages ----------
function languages(theme) {
  const c = config.colors[theme];
  const P = 12;
  const entries = Object.entries(data.languages).sort((a, b) => b[1].size - a[1].size);
  const total = entries.reduce((sum, [, v]) => sum + v.size, 0) || 1;
  let top = entries.slice(0, 4).map(([name, v]) => ({ name, raw: (v.size / total) * 100 }));
  const rest = 100 - top.reduce((sum, l) => sum + l.raw, 0);
  if (entries.length > 4 && rest > 0.5) top.push({ name: 'Outras', raw: rest });
  // arredonda para somar 100 (maior resto)
  top.forEach((l) => (l.pct = Math.floor(l.raw)));
  let missing = 100 - top.reduce((sum, l) => sum + l.pct, 0);
  [...top].sort((a, b) => (b.raw % 1) - (a.raw % 1)).forEach((l) => missing-- > 0 && l.pct++);
  const shades = [c.squares[4], c.squares[3], c.squares[2], c.squares[1], c.border];
  let body = `<text x="32" y="48" class="t b" font-size="20" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> linguagens</text>`;
  let text = '$ linguagens%';
  let idx = 0;
  top.forEach((l, li) => {
    for (let k = 0; k < l.pct && idx < 100; k++, idx++) {
      const x = 40 + (idx % 10) * 24, y = 80 + Math.floor(idx / 10) * 24;
      body += `<rect class="sq lg g${Math.floor(idx / 2.5)}" x="${x}" y="${y}" width="20" height="20" rx="4" fill="${shades[li]}"/>`;
    }
  });
  top.forEach((l, li) => {
    const y = 104 + li * 40;
    text += l.name + l.pct;
    body += `<g class="fade"><rect x="320" y="${y - 15}" width="18" height="18" rx="4" fill="${shades[li]}"/>`;
    body += `<text x="350" y="${y}" class="t b" font-size="17" fill="${c.text}">${esc(l.name)}</text>`;
    body += `<text x="${HALF - 36}" y="${y}" text-anchor="end" class="t" font-size="17" fill="${c.muted}">${l.pct}%</text></g>`;
  });
  const css = [
    popKeys('lg', 2, 7, 86, 93),
    delayClasses('g', 40, 0.08, `lg ${P}s infinite both`),
    fadeKeys('fd', 20, 30, 86, 93),
    `.fade{animation:fd ${P}s infinite both}`,
  ].join('');
  return card({ w: HALF, h: 350, theme, body, css, text, sample: isSample });
}

// ---------- 6. Streak ----------
function streakInfo(cal) {
  let longest = { len: 0, start: null, end: null }, cur = { len: 0, start: null };
  for (const d of cal) {
    if (d.count > 0) {
      if (!cur.len) cur.start = d.date;
      cur.len++;
      if (cur.len > longest.len) longest = { len: cur.len, start: cur.start, end: d.date };
    } else cur = { len: 0, start: null };
  }
  // sequência atual: conta para trás a partir de hoje (hoje sem contribuição ainda não quebra)
  let current = 0, i = cal.length - 1;
  if (i >= 0 && cal[i].count === 0) i--;
  let curStart = null;
  for (; i >= 0 && cal[i].count > 0; i--) { current++; curStart = cal[i].date; }
  const total = cal.reduce((sum, d) => sum + d.count, 0);
  return { longest, current, curStart, total };
}

const fmtDate = (iso) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  const mes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m - 1];
  return `${+d} ${mes} ${y}`;
};

function streak(theme) {
  const c = config.colors[theme];
  const P = 14;
  const cal = data.calendar.slice(-371);
  const info = streakInfo(cal);
  const first = new Date(cal[0].date + 'T00:00:00Z').getUTCDay();
  const pitch = 16.4, sq = 13.4, ox = 40, oy = 84;
  const max = Math.max(...cal.map((d) => d.count), 1);
  const inLongest = (date) => info.longest.len && date >= info.longest.start && date <= info.longest.end;
  let body = `<text x="40" y="52" class="t b" font-size="20" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> git streak</text>`;
  let order = 0;
  cal.forEach((d, i) => {
    const pos = i + first, x = Math.floor(pos / 7), y = pos % 7;
    const lv = d.count === 0 ? 0 : Math.min(4, 1 + Math.floor((d.count / max) * 3.99));
    const X = r1(ox + x * pitch), Y = r1(oy + y * pitch);
    body += `<rect x="${X}" y="${Y}" width="${sq}" height="${sq}" rx="2.5" fill="${c.squares[Math.min(lv, 2)]}"/>`;
    if (inLongest(d.date)) {
      body += `<rect class="sq lt l${Math.min(order, 59)}" x="${X}" y="${Y}" width="${sq}" height="${sq}" rx="2.5" fill="${c.squares[4]}"/>`;
      order++;
    }
  });
  const px = 980;
  const rows = [
    ['contribuições no ano', String(info.total), ''],
    ['sequência atual', `${info.current} dias`, info.current ? `desde ${fmtDate(info.curStart)}` : ''],
    ['maior sequência', `${info.longest.len} dias`, info.longest.len ? `${fmtDate(info.longest.start)} → ${fmtDate(info.longest.end)}` : ''],
  ];
  let text = '$ git streak→—' + rows.flat().join('');
  rows.forEach(([label, value, sub], i) => {
    const y = 92 + i * 66;
    body += `<text x="${px}" y="${y}" class="t" font-size="14" fill="${c.muted}">${label}</text>`;
    body += `<text x="${px}" y="${y + 24}" class="t b" font-size="22" fill="${i === 2 ? c.squares[3] : c.text}">${esc(value)}</text>`;
    if (sub) body += `<text x="${px}" y="${y + 42}" class="t" font-size="12" fill="${c.muted}">${esc(sub)}</text>`;
  });
  const steps = Math.min(order, 60);
  const css = [
    popKeys('lt', 6, 9, 86, 93),
    delayClasses('l', steps, Math.min(0.12, 6 / Math.max(steps, 1)), `lt ${P}s infinite both`),
  ].join('');
  return card({ w: FULL, h: 300, theme, body, css, text, sample: isSample });
}

// ---------- 7. Projects ----------
function projectsHeading(theme) {
  const c = config.colors[theme];
  const body = `<text x="40" y="56" class="t b" font-size="22" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> ls ~/projetos</text>
<text x="${FULL - 40}" y="56" text-anchor="end" class="t" font-size="16" fill="${c.muted}">clique em um cartão para abrir o repositório</text>`;
  return card({ w: FULL, h: 90, theme, body, text: '$ ls ~/projetosclique em um cartão para abrir o repositório' });
}

const LANG_COLOR = { Python: 3, JavaScript: 4, HTML: 2, TypeScript: 3 };
function project(theme, p) {
  const c = config.colors[theme];
  const P = 12;
  let body = `<text x="32" y="56" class="t b" font-size="23" fill="${c.text}">${esc(p.title)}</text>`;
  body += `<text x="32" y="80" class="t" font-size="13" fill="${c.muted}">${esc(config.username)}/${esc(p.name)}</text>`;
  wrap(p.description, 54).slice(0, 2).forEach((line, i) => {
    body += `<text x="32" y="${118 + i * 24}" class="t" font-size="16" fill="${c.text}">${esc(line)}</text>`;
  });
  body += `<rect x="32" y="${176}" width="14" height="14" rx="3" fill="${c.squares[LANG_COLOR[p.language] ?? 3]}"/>`;
  body += `<text x="54" y="${188}" class="t" font-size="15" fill="${c.muted}">${esc(p.language)}</text>`;
  let x = 54 + p.language.length * 9 + 24;
  for (const tag of p.tags) {
    const w = tag.length * 8.6 + 22;
    body += `<rect x="${r1(x)}" y="171" width="${r1(w)}" height="24" rx="12" fill="${c.squares[0]}" stroke="${c.border}"/>`;
    body += `<text x="${r1(x + w / 2)}" y="188" text-anchor="middle" class="t" font-size="14" fill="${c.text}">${esc(tag)}</text>`;
    x += w + 8;
  }
  for (let i = 0; i < 24; i++)
    body += `<rect class="sq pj q${i}" x="${32 + i * 23.6}" y="214" width="19" height="6" rx="2" fill="${c.squares[1 + (i % 4)]}"/>`;
  const text = p.title + config.username + '/' + p.name + p.description + p.language + p.tags.join('');
  const css = [popKeys('pj', 2, 6, 86, 93), delayClasses('q', 24, 0.06, `pj ${P}s infinite both`)].join('');
  return card({ w: HALF, h: 240, theme, body, css, text });
}

// ---------- 8. Links ----------
function linkButton(theme, l) {
  const c = config.colors[theme];
  const w = 290, h = 80;
  let body = logo(l, 30, 24, 32, c.text);
  body += `<text x="80" y="47" class="t b" font-size="20" fill="${c.text}">${esc(l.name)}</text>`;
  body += `<rect class="sq bt" x="${w - 44}" y="30" width="20" height="20" rx="5" fill="${c.squares[3]}"/>`;
  const css = `@keyframes bt{0%,70%{transform:scale(1)}78%{transform:scale(1.25)}86%,100%{transform:scale(1)}}.bt{animation:bt 6s infinite both}`;
  return card({ w, h, theme, body, css, text: l.name });
}

// ---------- 9. Footer ----------
function footer(theme) {
  const c = config.colors[theme];
  const P = 10;
  const cmd = '$ git push origin main';
  let body = `<text x="40" y="58" class="t b" font-size="20" fill="${c.text}"><tspan fill="${c.squares[3]}">$</tspan> git push origin main</text>`;
  for (let i = 0; i < 40; i++)
    body += `<rect class="sq fb f${i}" x="${40 + i * 30}" y="80" width="24" height="16" rx="3" fill="${c.squares[i < 40 ? 3 : 1]}"/>`;
  body += `<text x="40" y="132" class="t b done" font-size="18" fill="${c.squares[3]}">Everything up-to-date</text>`;
  const css = [
    popKeys('fb', 6, 8, 88, 95),
    delayClasses('f', 40, 0.08, `fb ${P}s infinite both`),
    fadeKeys('dn', 42, 48, 88, 95),
    `.done{animation:dn ${P}s infinite both}`,
  ].join('');
  return card({ w: FULL, h: 160, theme, body, css, text: cmd + 'Everything up-to-date' });
}

// ---------- gerar ----------
const photo = await photoGrid();
const files = [];
for (const theme of THEMES) {
  const add = async (name, svg) => {
    await writeFile(join(cardsDir, `${name}-${theme}.svg`), await svg);
    if (theme === 'light') files.push(name);
  };
  await add('header', header(theme, photo));
  await add('about', about(theme));
  await add('stack', stack(theme));
  await add('stats', stats(theme));
  await add('languages', languages(theme));
  await add('streak', streak(theme));
  await add('projects', projectsHeading(theme));
  for (const p of config.projects) await add(`project-${p.name.toLowerCase()}`, project(theme, p));
  for (const l of config.links) await add(`link-${l.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, linkButton(theme, l));
  await add('footer', footer(theme));
}

// apaga cartões que não são mais gerados (ex.: um link removido do config.json)
const keep = new Set(files.flatMap((n) => [`${n}-light.svg`, `${n}-dark.svg`]));
for (const f of await readdir(cardsDir)) if (f.endsWith('.svg') && !keep.has(f)) await rm(join(cardsDir, f));

// ---------- README ----------
const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const linked = (url, inner) => `<a href="${url}">${inner}</a>`;

const s = data.stats;
const info = streakInfo(data.calendar.slice(-371));
const lines = [
  pic('header', `${config.headerName}: ${config.role}. ${config.location}. ${config.status}.`, '100%'),
  '',
  pic('about', 'Sobre mim, como git log: ' + config.about.map((a) => `${a.message} (${a.date})`).join('; '), '100%'),
  '',
  pic('stack', 'Tecnologias: ' + config.stack.map((t) => t.name).join(', '), '100%'),
  '',
  pic('stats', `Estatísticas: ${s.commits} commits, ${s.pullRequests} PRs, ${s.issues} issues, ${s.stars} estrelas, ${s.repos} repositórios`, '49%') +
    ' ' +
    pic('languages', 'Linguagens mais usadas nos repositórios públicos', '49%'),
  '',
  pic('streak', `${info.total} contribuições no último ano; maior sequência de ${info.longest.len} dias`, '100%'),
  '',
  pic('projects', 'Projetos', '100%'),
  '',
];
for (let i = 0; i < config.projects.length; i += 2) {
  lines.push(
    config.projects
      .slice(i, i + 2)
      .map((p) => linked(p.url, pic(`project-${p.name.toLowerCase()}`, `${p.title}: ${p.description}`, '49%')))
      .join(' '),
  );
  lines.push('');
}
const demos = config.projects.filter((p) => p.demo);
if (demos.length) {
  lines.push(`<p align="center">▶️ <b>Demos ao vivo:</b> ${demos.map((p) => `<a href="${p.demo}">${esc(p.title)}</a>`).join(' · ')}</p>`, '');
}
lines.push(
  config.links
    .map((l) => linked(l.url, pic(`link-${l.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, l.name, '23%')))
    .join(' '),
);
lines.push('', pic('footer', 'git push origin main: Everything up-to-date', '100%'), '');
lines.push(
  '<sub>Cartões gerados por <code>profile/render.mjs</code> e atualizados todo dia pelo GitHub Actions. Ideia do guia "Github Readme" (Notion).</sub>',
  '',
);
await writeFile(join(root, 'README.md'), lines.join('\n'));
console.log(`${files.length} cartões x 2 temas em profile/cards/ e README.md atualizado${isSample ? ' (dados de exemplo)' : ''}.`);
