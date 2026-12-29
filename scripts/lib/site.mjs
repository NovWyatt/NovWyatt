// Sinh trang wyattos.cyou vào site/dist từ profile.yml, dùng chung dữ liệu và nhận diện Wyatt (Steel & Ice-Cyan) với README.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import { metricText, statusLabel } from './cards.mjs';
import { flattenSvg } from './flatten.mjs';
import { loadIcon } from './icons.mjs';
import { mix, THEMES } from './theme.mjs';
import { buildVietQR, renderQrSvg } from './vietqr.mjs';

const SITE_URL = 'https://wyattos.cyou';

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escJson = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c');

// Gom các icon dùng chung ra một SVG sprite ngoài (/img/icons-<hash>.svg, cache immutable 1 năm)
// để index.html gọn nhẹ tối đa cho PageSpeed Insights; riêng biểu trưng Wyatt W dùng CSS var giữ inline.
class IconSprite {
  constructor() {
    this.map = new Map();
    this.symbols = [];
  }

  icon(spec, { weight = 'regular', cls = '' } = {}) {
    const key = `${spec}:${weight}`;
    let id = this.map.get(key);
    if (!id) {
      const { body, box } = loadIcon(spec, weight);
      id = `i${this.map.size}`;
      this.map.set(key, id);
      this.symbols.push(`<symbol id="${id}" viewBox="0 0 ${box} ${box}">${body}</symbol>`);
    }
    return `<svg${cls ? ` class="${cls}"` : ''} fill="currentColor" aria-hidden="true" focusable="false"><use href="__SPRITE_URL__#${id}"/></svg>`;
  }

  brandMark(cls = '') {
    return `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true" focusable="false"><use href="#i-brand"/></svg>`;
  }

  inlineBrandSprite() {
    return (
      '<svg class="sprite" aria-hidden="true" focusable="false"><defs>' +
      '<linearGradient id="w-st" x1="88" y1="140" x2="424" y2="372" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="var(--steelHi)"/>' +
      '<stop offset="50%" stop-color="var(--steelMid)"/>' +
      '<stop offset="100%" stop-color="var(--steelLo)"/>' +
      '</linearGradient>' +
      '<linearGradient id="w-dk" x1="120" y1="140" x2="392" y2="372" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="var(--steelMid)"/>' +
      '<stop offset="100%" stop-color="var(--steelLo)"/>' +
      '</linearGradient>' +
      '<symbol id="i-brand" viewBox="0 0 512 512">' +
      '<rect width="512" height="512" rx="112" fill="var(--surface)" stroke="var(--line)" stroke-width="14"/>' +
      '<polygon points="104,152 146,152 216,312 184,360" fill="url(#w-dk)"/>' +
      '<polygon points="408,152 366,152 296,312 328,360" fill="url(#w-dk)"/>' +
      '<polygon points="82,152 126,152 204,332 184,368" fill="url(#w-st)"/>' +
      '<polygon points="430,152 386,152 308,332 328,368" fill="url(#w-st)"/>' +
      '<polygon points="184,368 256,174 282,216 218,368" fill="url(#w-st)"/>' +
      '<polygon points="328,368 256,174 230,216 294,368" fill="url(#w-st)"/>' +
      '<polyline points="208,324 256,204 304,324" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>' +
      '</symbol></defs></svg>'
    );
  }

  externalSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg"><defs>${this.symbols.join('')}</defs></svg>`;
  }
}

// Ký tự Latin cơ bản, Latin mở rộng dùng cho tiếng Việt, dấu câu và mũi tên.
function vietnameseLatinChars() {
  const ranges = [
    [0x20, 0x7e], [0xa0, 0xff], [0x102, 0x103], [0x110, 0x111], [0x128, 0x129], [0x168, 0x169],
    [0x1a0, 0x1a1], [0x1af, 0x1b0], [0x300, 0x301], [0x303, 0x303], [0x309, 0x309], [0x323, 0x323],
    [0x1ea0, 0x1ef9], [0x2010, 0x2027], [0x2190, 0x2193], [0x20ab, 0x20ab],
  ];
  let s = '';
  for (const [a, b] of ranges) for (let c = a; c <= b; c++) s += String.fromCodePoint(c);
  return s;
}

const FONT_FACES = [
  ['Unbounded', 800, 'Unbounded-ExtraBold.ttf', 'unbounded-800.woff2'],
  ['Be Vietnam Pro', 400, 'BeVietnamPro-Regular.ttf', 'bevietnampro-400.woff2'],
  ['Be Vietnam Pro', 600, 'BeVietnamPro-SemiBold.ttf', 'bevietnampro-600.woff2'],
  ['JetBrains Mono', 500, 'JetBrainsMono-Medium.ttf', 'jetbrainsmono-500.woff2'],
  ['JetBrains Mono', 700, 'JetBrainsMono-Bold.ttf', 'jetbrainsmono-700.woff2'],
];

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'web', label: 'Web & Cloud' },
  { id: 'windows', label: 'Windows & Tools' },
  { id: 'ai', label: 'Python & AI' },
  { id: 'security', label: 'Security' },
];

const TECH_PATTERNS = {
  typescript: /\btypescript\b/i,
  javascript: /\bjavascript\b/i,
  php: /\bphp\b/i,
  python: /\bpython\b/i,
  'c#': /(^|\W)c#(\W|$)/i,
  powershell: /\bpowershell\b/i,
  laravel: /\blaravel\b/i,
  react: /\breact\b/i,
  vite: /\bvite\b/i,
  tailwindcss: /\btailwind/i,
  bootstrap: /\bbootstrap\b/i,
  threedotjs: /\bthree\.?js\b/i,
  cloudflare: /\b(cloudflare|wrangler|d1|r2)\b/i,
  hono: /\bhono\b/i,
  nodedotjs: /\bnode\.?js\b/i,
  fastapi: /\bfastapi\b/i,
  flask: /\bflask\b/i,
  dotnet: /\b\.net\b|winforms/i,
  mysql: /\bmysql\b/i,
  postgresql: /\bpostgres/i,
  sqlite: /\bsqlite\b/i,
  'sql server': /\bsql server\b|\.mdf\b/i,
  opencv: /\bopencv\b/i,
  onnx: /\bonnx\b/i,
  windows: /\b(windows|win32|winforms|powershell)\b/i,
};

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

function themeVars() {
  const vars = (t) => Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';');
  return (
    `:root{${vars(THEMES.dark)}}` +
    `@media (prefers-color-scheme:light){:root:not([data-theme="dark"]){${vars(THEMES.light)}}}` +
    `:root[data-theme="light"]{${vars(THEMES.light)}}` +
    `:root[data-theme="dark"]{${vars(THEMES.dark)}}`
  );
}

// Bóng chữ nhiều lớp tạo khối đùn thép chuyển Ice-Cyan; hướng đùn theo --dx/--dy do JS đổi theo chuột.
function nameShadowCss(layers = 16) {
  const shadows = [];
  for (let i = 1; i <= layers; i++) {
    const pct = Math.round(62 - (48 * (i - 1)) / (layers - 1));
    shadows.push(`calc(var(--dx)*${i}px) calc(var(--dy)*${i}px) 0 ${mix('accent', 'bg', pct)}`);
  }
  return (
    '@property --dx{syntax:"<number>";inherits:true;initial-value:1}' +
    '@property --dy{syntax:"<number>";inherits:true;initial-value:1}' +
    `.name{text-shadow:${shadows.join(',')}}`
  );
}

function classifyProject(p) {
  if (Array.isArray(p.categories) && p.categories.length) return p.categories;
  const tags = (p.tags || []).join(' ').toLowerCase();
  const hay = `${p.title} ${p.description} ${tags}`.toLowerCase();
  const cats = new Set();
  if (/(cloudflare|hono|laravel|php|react|vite|browser extension|wrangler|node\.js|filament|b2b)/.test(tags) || /cloudflare|laravel/.test(hay)) {
    cats.add('web');
  }
  if (/(windows|win32|winforms|powershell|c#|\.net|pyside6|sql server)/.test(tags) || /windows|\.mdf/.test(hay)) {
    cats.add('windows');
  }
  if (/\bpython\b|paddleocr|dinov2|onnx|opencv|numpy|streamlit/.test(tags) && !/windows toolkit/.test(hay)) {
    cats.add('ai');
  }
  if (/(security|argon2|web crypto|scapy|pbkdf2)/.test(tags) || /(brute-force|sql injection|intrusion|aes and rsa|pbkdf2|mitre|2fa|totp|hash-chain)/.test(hay)) {
    cats.add('security');
  }
  if (!cats.size) cats.add('web');
  return [...cats];
}

function projectTechs(p) {
  const hay = `${p.title} ${p.description} ${(p.tags || []).join(' ')}`;
  const matched = [];
  for (const [key, rx] of Object.entries(TECH_PATTERNS)) {
    if (rx.test(hay)) matched.push(key);
  }
  return matched;
}

function splitContribThemes(svgText) {
  const mediaRx = /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{([\s\S]*?)\}\s*(?=<\/style>)/g;
  const light = svgText.replace(mediaRx, '');
  const dark = svgText.replace(mediaRx, '$1');
  return { light, dark };
}

function projectCard(p, meta, img, { flip, cats, techs, index, extra }, sprite) {
  const wide = p.size === 'wide' && img;
  const label = statusLabel(p, meta);
  const metric = metricText(p, meta).replace(/\s{2,}/g, ' · ');
  const repoHref = p.repo ? `https://github.com/${p.repo}` : '';
  const href = p.link || repoHref || '';
  const hasSecondaryRepo = Boolean(p.link && repoHref && p.link !== repoHref);
  const sub = p.subtitle || p.repo;
  const heading = href ? `<a class="card-link" href="${esc(href)}">${esc(p.title)}</a>` : esc(p.title);
  const text = [
    '<div class="card-head">',
    `<span class="tile">${sprite.icon(p.icon || 'phosphor:cube', { weight: 'duotone' })}</span>`,
    `<div><h3>${heading}</h3>${sub ? `<p class="repo">${esc(sub)}</p>` : ''}</div>`,
    '</div>',
    `<p class="desc">${esc(p.description.trim())}</p>`,
    `<ul class="tags">${(p.tags || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`,
    '<div class="card-foot">',
    `<span class="status">${esc(label)}${href ? sprite.icon('phosphor:arrow-up-right', { weight: 'bold' }) : ''}</span>`,
    '<span class="card-meta">',
    hasSecondaryRepo ? `<a class="repo-pill" href="${esc(repoHref)}" aria-label="${esc(p.title)} source on GitHub">${sprite.icon('github')}<span>Source</span></a>` : '',
    metric ? `<span class="metric">${metric}</span>` : '',
    '</span>',
    '</div>',
  ].join('');
  const stagger = (index % 4) * 55;
  const extraAttrs = extra ? ' data-extra="true" hidden' : '';
  const attrs = `id="card-${esc(p.id)}" data-id="${esc(p.id)}" data-cats="${esc(cats.join(' '))}" data-techs="${esc(techs.join(','))}" style="--stagger:${stagger}ms"${extraAttrs}`;
  if (!wide) {
    return `<article class="card reveal" ${attrs}>${text}<span class="glare" aria-hidden="true"></span></article>`;
  }
  return [
    `<article class="card card-wide${flip ? ' flip' : ''} reveal" ${attrs}>`,
    `<div class="card-text">${text}</div>`,
    '<div class="shot">',
    `<img src="${img}" width="960" height="600" loading="lazy" decoding="async" alt="Screenshot of ${esc(p.title)}">`,
    `<button type="button" class="shot-zoom" data-zoom-src="${img}" aria-label="Zoom screenshot of ${esc(p.title)}">${sprite.icon('phosphor:arrows-out-simple', { weight: 'bold' })}<span>1:1</span></button>`,
    '</div>',
    '<span class="glare" aria-hidden="true"></span></article>',
  ].join('');
}

function keyboard(stack, techCounts, sprite) {
  const maxKeys = Math.max(...stack.map((row) => row.keys.length));
  const rows = stack.map((row, ri) => {
    const keys = row.keys.map((raw, ci) => {
      const spec = typeof raw === 'string' ? { icon: raw } : raw;
      const label = spec.label || loadIcon(spec.icon).title || spec.icon;
      const techKey = (typeof raw === 'string' ? raw : spec.label || spec.icon).toLowerCase();
      const count = techCounts.get(techKey) || 0;
      return (
        `<button type="button" class="key" role="listitem" data-tech="${esc(techKey)}" data-label="${esc(label)}" data-count="${count}" data-row="${ri}" data-col="${ci}" aria-label="${esc(label)}${count ? `, ${count} projects` : ''}">` +
        `<span class="cap">${sprite.icon(spec.icon)}<span class="lbl">${esc(label)}</span></span>` +
        '</button>'
      );
    });
    return (
      `<div class="kb-row" style="--keys:${maxKeys}">` +
      `<div class="key mod" aria-hidden="true"><span class="cap"><span class="mod-label">${esc(row.row.toUpperCase())}</span>${sprite.icon('phosphor:arrow-right', { weight: 'bold' })}</span></div>` +
      keys.join('') +
      '</div>'
    );
  });
  return [
    '<div class="kb reveal">',
    `<div class="kb-well" role="list" aria-label="Tech stack">${rows.join('')}</div>`,
    '<div class="kb-bar" data-kb-bar aria-live="polite">',
    '<span class="kb-hint mono"><span class="accent">&gt;</span> Click any key to inspect matching projects</span>',
    '</div>',
    '</div>',
  ].join('');
}

export async function buildSite(profile, projects, { root, metaFor, heroSvg, contribFile }) {
  const src = path.join(root, 'site', 'src');
  const dist = path.join(root, 'site', 'dist');
  const brandDir = path.join(root, 'media', 'brand');
  // Dọn bên trong chứ không xoá thư mục: wrangler dev đang theo dõi nó thì Windows không cho xoá.
  fs.mkdirSync(dist, { recursive: true });
  for (const f of fs.readdirSync(dist)) fs.rmSync(path.join(dist, f), { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'fonts'), { recursive: true });
  fs.mkdirSync(path.join(dist, 'img'), { recursive: true });
  const out = (rel, data) => fs.writeFileSync(path.join(dist, rel), data);

  // Font: chỉ giữ ký tự Latin và tiếng Việt, xuất woff2.
  const chars = vietnameseLatinChars();
  const faces = [];
  for (const [family, weight, ttf, woff2] of FONT_FACES) {
    const buf = await subsetFont(fs.readFileSync(path.join(root, 'fonts', ttf)), chars, { targetFormat: 'woff2' });
    out(`fonts/${woff2}`, buf);
    faces.push(`@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/${woff2}) format('woff2')}`);
  }

  // Bộ nhận diện thương hiệu Wyatt: favicon SVG/ICO, apple-touch-icon và bản 3D kim loại WebP.
  const brandSvg = fs.readFileSync(path.join(brandDir, 'wyatt-mark.svg'), 'utf8');
  out('favicon.svg', brandSvg);
  out('favicon.ico', fs.readFileSync(path.join(brandDir, 'wyatt-favicon.ico')));
  out('apple-touch-icon.png', fs.readFileSync(path.join(brandDir, 'wyatt-icon-180.png')));
  const brandPngBuf = fs.readFileSync(path.join(brandDir, 'wyatt-icon-512.png'));
  const brandWebp = await sharp(brandPngBuf).resize(240, 240, { fit: 'cover' }).webp({ quality: 88 }).toBuffer();
  const brandLogoName = `img/wyatt-logo-${hash(brandWebp)}.webp`;
  out(brandLogoName, brandWebp);

  // Ảnh chụp màn hình cho thẻ rộng và phân loại dự án.
  const images = {};
  const flipMap = new Map();
  const catMap = new Map();
  const techMap = new Map();
  const catCounts = new Map(CATEGORIES.map((c) => [c.id, 0]));
  const techCounts = new Map();
  let wideIndex = 0;

  for (const p of projects) {
    const cats = classifyProject(p);
    const techs = projectTechs(p);
    catMap.set(p.id, cats);
    techMap.set(p.id, techs);
    catCounts.set('all', (catCounts.get('all') || 0) + 1);
    for (const c of cats) catCounts.set(c, (catCounts.get(c) || 0) + 1);
    for (const t of techs) techCounts.set(t, (techCounts.get(t) || 0) + 1);

    if (p.size !== 'wide' || !p.image) continue;
    flipMap.set(p.id, wideIndex++ % 2 === 1);
    const buf = await sharp(path.join(root, p.image)).resize(960, 600, { fit: 'cover', position: 'left top' }).webp({ quality: 82 }).toBuffer();
    const name = `img/${p.id}-${hash(buf)}.webp`;
    out(name, buf);
    images[p.id] = `/${name}`;
  }

  // Biểu đồ đóng góp 3D (bản auto + bản dark/light riêng khi người dùng gạt tay).
  let contrib = null;
  if (contribFile && fs.existsSync(contribFile)) {
    const rawSvg = fs.readFileSync(contribFile, 'utf8');
    const { light, dark } = splitContribThemes(rawSvg);
    const autoName = `img/contrib-${hash(rawSvg)}.svg`;
    const darkName = `img/contrib-dark-${hash(dark)}.svg`;
    const lightName = `img/contrib-light-${hash(light)}.svg`;
    out(autoName, rawSvg);
    out(darkName, dark);
    out(lightName, light);
    contrib = { auto: `/${autoName}`, dark: `/${darkName}`, light: `/${lightName}` };
  }

  // Ảnh xem trước khi chia sẻ (og.png 1200x630): nền obsidian + hero.svg Steel-Cyan + huy hiệu Wyatt 3D.
  const heroPng = await sharp(Buffer.from(flattenSvg(heroSvg))).png().toBuffer();
  const ogEmblem = await sharp(brandPngBuf)
    .resize(76, 76)
    .composite([
      {
        input: Buffer.from('<svg width="76" height="76"><rect width="76" height="76" rx="18" fill="#fff"/></svg>'),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
  out(
    'og.png',
    await sharp({ create: { width: 1200, height: 630, channels: 4, background: THEMES.dark.bg } })
      .composite([
        { input: heroPng, top: 95, left: 0 },
        { input: ogEmblem, top: 18, left: 1104 },
      ])
      .png()
      .toBuffer(),
  );

  // CSS và JS: tên tệp kèm mã băm để trình duyệt luôn lấy bản mới; rút gọn comment/khoảng trắng CSS.
  const rawCss = fs
    .readFileSync(path.join(src, 'style.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>~])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
  const css = faces.join('') + themeVars() + rawCss + nameShadowCss();
  const cssName = `style-${hash(css)}.css`;
  out(cssName, css);
  const geo = fs.readFileSync(path.join(root, 'scripts', 'lib', 'geo.mjs'), 'utf8');
  const geoName = `geo-${hash(geo)}.js`;
  out(geoName, geo);

  // Module VietQR chỉ tải lười (dynamic import) khi người dùng bấm mức tiền / tải QR PNG (0 KB lúc tải trang).
  let vietqrName = '';
  if (profile.donate) {
    const uqrSrc = fs.readFileSync(path.join(root, 'node_modules', 'uqr', 'dist', 'index.mjs'), 'utf8');
    const uqrName = `uqr-${hash(uqrSrc)}.js`;
    out(uqrName, uqrSrc);
    const vqrSrc = fs
      .readFileSync(path.join(root, 'scripts', 'lib', 'vietqr.mjs'), 'utf8')
      .replace("from 'uqr'", `from './${uqrName}'`);
    vietqrName = `vietqr-${hash(vqrSrc)}.js`;
    out(vietqrName, vqrSrc);
  }

  const app = fs.readFileSync(path.join(src, 'app.js'), 'utf8').replace("from './geo.js'", `from './${geoName}'`);
  const appName = `app-${hash(app)}.js`;
  out(appName, app);

  // Đoạn script nhỏ đọc theme đã lưu trước khi vẽ khung đầu tiên (tránh chớp màu, khớp CSP bằng sha256).
  const themeInitJs =
    "try{var t=localStorage.getItem('theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;}catch{}";
  const themeInitHash = createHash('sha256').update(themeInitJs).digest('base64');

  const sprite = new IconSprite();
  const year = new Date().getFullYear();
  const description = `${profile.tagline} ${profile.intro.split('. ')[1] || ''}`.trim();
  const title = `${profile.name}, fullstack developer`;
  const github = `https://github.com/${profile.username}`;
  // Nút Website trỏ về chính trang này nên bỏ đi.
  const socials = (profile.socials || []).filter((s) => s.url.replace(/\/$/, '') !== SITE_URL);
  const emailSocial = socials.find((s) => s.url.startsWith('mailto:'));
  const emailAddress = emailSocial ? emailSocial.url.slice('mailto:'.length) : '';

  const totalShipped = projects.length + (profile.more || []).length;
  const openSourceCount = projects.filter((p) => p.status === 'open-source').length + (profile.more || []).length;
  const liveAndReleaseCount = projects.filter((p) => ['production', 'live', 'release'].includes(p.status)).length;
  const stackKeyCount = (profile.stack || []).reduce((acc, r) => acc + r.keys.length, 0);

  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    alternateName: profile.username,
    url: SITE_URL,
    image: `${SITE_URL}/${brandLogoName}`,
    jobTitle: 'Fullstack developer',
    address: { '@type': 'PostalAddress', addressLocality: 'Ho Chi Minh City', addressCountry: 'VN' },
    sameAs: [github, ...socials.map((s) => s.url).filter((u) => u.startsWith('http'))],
  };
  const lead = esc(profile.tagline).replace(/(Windows tools|web apps)/g, '<em>$1</em>');

  const bentoHtml = `
<section class="bento-wrap wrap" aria-label="Overview">
<div class="bento-grid">
  <div class="bento-card bento-mission reveal" style="--stagger:0ms">
    <div class="bento-brand-row">
      <div class="brand-emblem">
        <img src="/${brandLogoName}" width="72" height="72" decoding="async" alt="${esc(profile.name)} brand monogram">
      </div>
      <div class="bento-brand-meta">
        <span class="bento-kicker mono">${esc(profile.name.toUpperCase())} · BRAND IDENTITY</span>
        <span class="status-pill mono"><span class="pulse-dot" aria-hidden="true"></span>Available · Ho Chi Minh City</span>
      </div>
    </div>
    <p class="lead">${lead}</p>
    <p class="intro">${esc(profile.intro.trim())}</p>
    <span class="glare" aria-hidden="true"></span>
  </div>
  <div class="bento-card bento-stats reveal" style="--stagger:80ms">
    <div class="bento-head mono">${sprite.icon('phosphor:sparkle', { weight: 'duotone' })}<span>Shipped footprint</span></div>
    <div class="stat-grid">
      <div class="stat-item"><span class="stat-num" data-countup="${totalShipped}">${totalShipped}</span><span class="stat-lbl mono">Projects</span></div>
      <div class="stat-item"><span class="stat-num" data-countup="${liveAndReleaseCount}">${liveAndReleaseCount}</span><span class="stat-lbl mono">Live &amp; Releases</span></div>
      <div class="stat-item"><span class="stat-num" data-countup="${openSourceCount}">${openSourceCount}</span><span class="stat-lbl mono">Open Source</span></div>
      <div class="stat-item"><span class="stat-num" data-countup="${stackKeyCount}">${stackKeyCount}</span><span class="stat-lbl mono">Core Tools</span></div>
    </div>
    <span class="glare" aria-hidden="true"></span>
  </div>
  <div class="bento-card bento-domains reveal" style="--stagger:140ms">
    <div class="bento-head mono">${sprite.icon('phosphor:compass', { weight: 'duotone' })}<span>Focus areas</span></div>
    <div class="domain-list">
      ${CATEGORIES.slice(1)
        .map(
          (c) =>
            `<button type="button" class="domain-pill" data-jump-filter="${c.id}"><span>${esc(c.label)}</span><span class="mono">${catCounts.get(c.id) || 0}</span></button>`,
        )
        .join('')}
    </div>
    <div class="bento-foot mono">
      <span class="loc-line">${sprite.icon('phosphor:map-pin', { weight: 'bold' })}<span>VN · <time data-clock>UTC+7</time></span></span>
      <button type="button" class="mini-cmd" data-open-cmd>Quick menu <kbd>Ctrl K</kbd></button>
    </div>
    <span class="glare" aria-hidden="true"></span>
  </div>
</div>
</section>`;

  const filterBar = [
    '<div class="filter-bar reveal" role="toolbar" aria-label="Filter projects">',
    ...CATEGORIES.map(
      (c, i) =>
        `<button type="button" class="filter-pill${i === 0 ? ' active' : ''}" data-filter="${c.id}" aria-pressed="${i === 0 ? 'true' : 'false'}">${esc(c.label)}<span class="cnt">${catCounts.get(c.id) || 0}</span></button>`,
    ),
    '<button type="button" class="filter-pill filter-tech" data-clear-tech hidden></button>',
    '</div>',
  ].join('');

  const hasFeatured = projects.some((p) => p.featured === true);
  const extraProjectCount = hasFeatured ? projects.filter((p) => p.featured !== true).length : 0;

  const cardsHtml = projects
    .map((p, index) =>
      projectCard(
        p,
        metaFor(p),
        images[p.id],
        {
          flip: Boolean(flipMap.get(p.id)),
          cats: catMap.get(p.id),
          techs: techMap.get(p.id),
          index,
          extra: hasFeatured && p.featured !== true,
        },
        sprite,
      ),
    )
    .join('');

  const workToggleHtml =
    extraProjectCount > 0
      ? `<div class="work-more-wrap reveal" data-more-wrap>` +
        `<button type="button" class="btn more-btn" data-toggle-more data-extra-count="${extraProjectCount}" data-total-count="${projects.length}" aria-expanded="false">` +
        `<span data-more-label>Show all ${projects.length} projects (+${extraProjectCount} more)</span>` +
        `${sprite.icon('phosphor:caret-down', { weight: 'bold', cls: 'ico-down' })}` +
        `${sprite.icon('phosphor:caret-up', { weight: 'bold', cls: 'ico-up' })}` +
        `</button></div>`
      : '';

  const donateHtml = profile.donate
    ? (() => {
        const d = profile.donate;
        const staticPayload = buildVietQR({ bin: d.bin, accountNumber: d.accountNumber, amount: 0, note: d.defaultNote || '' });
        const initialQr = renderQrSvg(staticPayload, {
          cls: 'donate-qr-svg',
          ariaLabel: `VietQR ${d.bank} ${d.accountName} ${d.accountNumber}`,
        });
        const presets = Array.isArray(d.presets) && d.presets.length ? d.presets : [20000, 50000, 100000, 200000];
        const fmtK = (n) => (n >= 1000 ? `${n / 1000}k` : String(n));
        return `
<section class="section wrap donate-sec" id="donate" data-donate data-bin="${esc(d.bin)}" data-bank="${esc(d.bank)}" data-bank-code="${esc(d.bankCode || 'TCB')}" data-account="${esc(d.accountNumber)}" data-holder="${esc(d.accountName)}" data-default-note="${esc(d.defaultNote || 'Donate Wyatt')}" data-qr-mod="/${vietqrName}">
<h2 class="section-title">${sprite.brandMark()}Support</h2>
<div class="donate-card reveal">
  <div class="donate-qr-panel">
    <div class="qr-frame" data-qr-box>${initialQr}</div>
    <p class="qr-caption mono" data-qr-caption>Open amount · VietQR NAPAS 247</p>
    <button type="button" class="btn qr-dl-btn" data-qr-download>${sprite.icon('phosphor:download-simple', { weight: 'bold' })}<span>Save QR PNG</span></button>
  </div>
  <div class="donate-info">
    <div class="donate-head">
      <span class="tile">${sprite.icon('phosphor:coffee', { weight: 'duotone' })}</span>
      <div>
        <h3>${esc(d.title || 'Buy me a coffee')}</h3>
        <p class="repo">${esc(d.bank)} (${esc(d.bankCode || 'TCB')}) · BIN ${esc(d.bin)} · VietQR</p>
      </div>
    </div>
    <p class="desc">${esc(d.subtitle || '')}</p>
    <div class="bank-fields">
      <div class="bank-field">
        <span class="bank-lbl mono">ACCOUNT NUMBER</span>
        <div class="bank-val-row">
          <strong class="bank-stk mono">${esc(d.accountNumber)}</strong>
          <button type="button" class="mini-copy" data-copy="${esc(d.accountNumber)}" aria-label="Copy account number">${sprite.icon('phosphor:copy', { weight: 'bold', cls: 'ico-copy' })}${sprite.icon('phosphor:check', { weight: 'bold', cls: 'ico-done' })}<span>Copy STK</span></button>
        </div>
      </div>
      <div class="bank-field">
        <span class="bank-lbl mono">ACCOUNT HOLDER · BANK</span>
        <div class="bank-val-row">
          <span class="bank-holder mono">${esc(d.accountName)} · ${esc(d.bank)}</span>
          <button type="button" class="mini-copy" data-copy="${esc(d.accountName)}" aria-label="Copy account holder name">${sprite.icon('phosphor:copy', { weight: 'bold', cls: 'ico-copy' })}${sprite.icon('phosphor:check', { weight: 'bold', cls: 'ico-done' })}<span>Copy</span></button>
        </div>
      </div>
    </div>
    <div class="donate-controls">
      <span class="bank-lbl mono">QUICK VIETQR AMOUNT (VND)</span>
      <div class="preset-row" role="group" aria-label="Quick donation amounts">
        <button type="button" class="preset-pill active" data-qr-amount="0" aria-pressed="true">Any</button>
        ${presets
          .map(
            (amt) =>
              `<button type="button" class="preset-pill" data-qr-amount="${amt}" aria-pressed="false">${fmtK(amt)}</button>`,
          )
          .join('')}
      </div>
      <div class="donate-inputs">
        <label class="field-wrap"><span class="mono">Amount (₫)</span><input type="text" inputmode="numeric" placeholder="Custom e.g. 50000" data-qr-custom autocomplete="off"></label>
        <label class="field-wrap"><span class="mono">Message</span><input type="text" maxlength="50" value="${esc(d.defaultNote || 'Donate Wyatt')}" placeholder="Donate Wyatt" data-qr-note autocomplete="off"></label>
      </div>
    </div>
  </div>
  <span class="glare" aria-hidden="true"></span>
</div>
</section>`;
      })()
    : '';

  const kbHtml = keyboard(profile.stack || [], techCounts, sprite);

  const contactBtns = socials
    .map((s) => {
      if (s.url.startsWith('mailto:')) {
        return (
          `<span class="email-group">` +
          `<a class="btn" data-magnetic href="${esc(s.url)}">${sprite.icon(s.icon)}${esc(s.label)}</a>` +
          `<button type="button" class="btn copy-btn" data-magnetic data-copy="${esc(emailAddress)}" aria-label="Copy email address">${sprite.icon('phosphor:copy', { weight: 'bold', cls: 'ico-copy' })}${sprite.icon('phosphor:check', { weight: 'bold', cls: 'ico-done' })}<span>Copy</span></button>` +
          `</span>`
        );
      }
      return `<a class="btn" data-magnetic href="${esc(s.url)}">${sprite.icon(s.icon)}${esc(s.label)}</a>`;
    })
    .join('');

  // Dữ liệu cho Command Palette (Ctrl+K), chỉ parse khi người dùng mở hộp lệnh.
  const cmdItems = [
    { group: 'Navigate', title: 'Selected work', sub: '#work', action: 'jump', value: '#work' },
    { group: 'Navigate', title: 'Tech stack keyboard', sub: '#stack', action: 'jump', value: '#stack' },
    ...(contrib ? [{ group: 'Navigate', title: 'Contribution activity', sub: '#activity', action: 'jump', value: '#activity' }] : []),
    ...(profile.donate ? [{ group: 'Navigate', title: `Support / Donate (${profile.donate.bank})`, sub: '#donate', action: 'jump', value: '#donate' }] : []),
    { group: 'Navigate', title: 'Contact & socials', sub: '#contact', action: 'jump', value: '#contact' },
    { group: 'Actions', title: 'Toggle Dark / Light theme', sub: 'Switch appearance', action: 'theme', value: '' },
    { group: 'Actions', title: 'Toggle tactile key sounds', sub: 'Web Audio click', action: 'sound', value: '' },
    ...(profile.donate
      ? [{ group: 'Actions', title: `Copy ${profile.donate.bank} STK (${profile.donate.accountNumber})`, sub: profile.donate.accountName, action: 'copy', value: profile.donate.accountNumber }]
      : []),
    ...(emailAddress ? [{ group: 'Actions', title: `Copy email (${emailAddress})`, sub: 'Clipboard', action: 'copy', value: emailAddress }] : []),
    ...CATEGORIES.slice(1).map((c) => ({
      group: 'Filter work',
      title: `Filter: ${c.label}`,
      sub: `${catCounts.get(c.id) || 0} projects`,
      action: 'filter',
      value: c.id,
    })),
    ...projects.map((p) => {
      const href = p.link || (p.repo ? `https://github.com/${p.repo}` : '');
      return {
        group: 'Projects',
        title: p.title,
        sub: (p.tags || []).slice(0, 3).join(' · '),
        ...(href ? { href } : { action: 'jump', value: `#card-${p.id}` }),
        keywords: `${p.description} ${(p.tags || []).join(' ')}`,
      };
    }),
    ...(profile.more || []).map((m) => ({
      group: 'More projects',
      title: m.title,
      sub: m.repo || m.link || '',
      href: m.link || `https://github.com/${m.repo}`,
      keywords: m.description,
    })),
  ];

  const mainHtml = `
<a class="skip" href="#main">Skip to content</a>
<header class="nav"><div class="wrap">
<a class="brand" href="#top" aria-label="${esc(profile.name)}, back to top">${sprite.brandMark('brand-svg')}<span>${esc(profile.username.toLowerCase())}</span></a>
<nav class="nav-links" aria-label="Sections"><a href="#work" data-nav="work">Work</a><a href="#stack" data-nav="stack">Stack</a>${contrib ? '<a href="#activity" data-nav="activity">Activity</a>' : ''}${profile.donate ? '<a href="#donate" data-nav="donate">Donate</a>' : ''}<a class="keep" href="#contact" data-nav="contact">Contact</a></nav>
<div class="nav-actions">
<button type="button" class="icon-btn cmd-trigger" data-magnetic data-open-cmd aria-label="Open command palette (Ctrl+K)" title="Command palette (Ctrl+K)">${sprite.icon('phosphor:terminal', { weight: 'bold' })}<kbd>Ctrl K</kbd></button>
<button type="button" class="icon-btn sound-btn" data-magnetic data-sound-toggle aria-label="Toggle tactile sound effects" aria-pressed="false" title="Toggle tactile key sounds (off)">${sprite.icon('phosphor:speaker-simple-slash', { weight: 'bold', cls: 'ico-muted' })}${sprite.icon('phosphor:speaker-simple-high', { weight: 'bold', cls: 'ico-sound' })}</button>
<button type="button" class="icon-btn theme-btn" data-magnetic data-theme-toggle aria-label="Toggle color theme" title="Toggle Dark / Light theme">${sprite.icon('phosphor:sun', { weight: 'bold', cls: 'ico-sun' })}${sprite.icon('phosphor:moon', { weight: 'bold', cls: 'ico-moon' })}</button>
<a class="icon-btn" data-magnetic href="${github}" aria-label="GitHub" title="GitHub">${sprite.icon('github')}</a>
</div>
</div><span class="nav-progress" aria-hidden="true"></span></header>
<main id="main">
<section class="hero wrap" id="top">
<div class="hero-copy">
<div class="hero-brand-bar">
<span class="hero-mark"><img src="/${brandLogoName}" width="40" height="40" decoding="async" alt="" aria-hidden="true"></span>
<button type="button" class="whoami whoami-btn" data-open-cmd aria-label="~/${esc(profile.username.toLowerCase())} $ whoami — Open command palette"><span class="accent" data-scramble="~/${esc(profile.username.toLowerCase())}">~/${esc(profile.username.toLowerCase())}</span> <span data-scramble="$ whoami">$ whoami</span><kbd class="whoami-kbd">Ctrl K</kbd></button>
</div>
<h1 class="name" data-name>${esc(profile.name.toUpperCase())}</h1>
<p class="typing mono"><span class="accent">&gt;</span> <span data-typing data-roles="${esc(JSON.stringify(profile.roles))}">${esc(profile.roles[0])}</span><span class="caret" aria-hidden="true"></span></p>
<div class="ctas"><a class="btn primary" data-magnetic href="#work">View work</a><a class="btn" data-magnetic href="${github}">${sprite.icon('github')}GitHub</a></div>
</div>
<div class="hero-orb"><canvas id="orb" role="img" aria-label="A rotating steel and cyan geodesic sphere. Drag to spin it."></canvas></div>
</section>
${bentoHtml}
<section class="section wrap" id="work">
<h2 class="section-title">${sprite.brandMark()}Selected work</h2>
${filterBar}
<div class="work-grid" data-work-grid>${cardsHtml}</div>
${workToggleHtml}
${
  profile.more && profile.more.length
    ? `<div class="more reveal"><h3>More projects</h3><ul>${profile.more
        .map(
          (m) =>
            `<li><a href="${esc(m.repo ? `https://github.com/${m.repo}` : m.link)}">${esc(m.title)}</a>${
              m.link && m.repo ? `<a class="demo" href="${esc(m.link)}">live demo</a>` : ''
            }<p>${esc(m.description)}</p></li>`,
        )
        .join('')}</ul></div>`
    : ''
}
</section>
<section class="section wrap" id="stack">
<h2 class="section-title">${sprite.brandMark()}Stack</h2>
${kbHtml}
</section>
${
  contrib
    ? `<section class="section wrap" id="activity">
<h2 class="section-title">${sprite.brandMark()}Activity</h2>
<img class="contrib reveal" src="${contrib.auto}" data-contrib-auto="${contrib.auto}" data-contrib-dark="${contrib.dark}" data-contrib-light="${contrib.light}" width="1280" height="850" loading="lazy" decoding="async" alt="3D contribution calendar of ${esc(profile.username)} over the last year">
<a class="link-arrow" href="${github}">Everything else is on GitHub${sprite.icon('phosphor:arrow-up-right', { weight: 'bold' })}</a>
</section>`
    : ''
}
${donateHtml}
<section class="section wrap contact" id="contact">
<h2 class="section-title">${sprite.brandMark()}Contact</h2>
<p class="lead reveal">Have a project or a role in mind? <em>Send me a message.</em></p>
<div class="socials reveal">${contactBtns}</div>
</section>
</main>
<footer class="footer"><div class="wrap">
<span class="footer-brand">${sprite.brandMark('footer-mark')}<span>${esc(profile.quote || '')}</span></span>
<span>&copy; ${year} ${esc(profile.name)}. <a href="${github}/${profile.username}">Source of this site</a></span>
</div></footer>
<dialog class="modal cmd-dialog" id="cmd" aria-label="Command palette">
<div class="cmd-head">
${sprite.icon('phosphor:magnifying-glass', { weight: 'bold', cls: 'cmd-ico' })}
<input type="text" id="cmd-input" placeholder="Jump to project, filter, toggle theme, copy email..." autocomplete="off" spellcheck="false">
<button type="button" class="modal-close" data-close-dialog aria-label="Close">${sprite.icon('phosphor:x', { weight: 'bold' })}</button>
</div>
<div class="cmd-list" id="cmd-list" role="listbox"></div>
<div class="cmd-foot mono"><span>&uarr;&darr; navigate</span><span>&crarr; select</span><span>esc close</span></div>
</dialog>
<dialog class="modal lightbox" id="lightbox" aria-label="Project screenshot">
<div class="lb-head">
<div><strong id="lb-title"></strong><span class="mono" id="lb-sub"></span></div>
<div class="lb-actions"><a class="btn primary lb-open" id="lb-link" href="#">Open</a><button type="button" class="modal-close" data-close-dialog aria-label="Close">${sprite.icon('phosphor:x', { weight: 'bold' })}</button></div>
</div>
<figure class="lb-body"><img id="lb-img" src="" alt="" width="960" height="600"><figcaption id="lb-desc"></figcaption></figure>
</dialog>
<div class="toast mono" id="toast" role="status" aria-live="polite"></div>
<script type="application/json" id="cmd-data">${escJson(cmdItems)}</script>`;

  const spriteSvg = sprite.externalSvg();
  const spriteName = `img/icons-${hash(spriteSvg)}.svg`;
  out(spriteName, spriteSvg);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE_URL}/">
<meta name="color-scheme" content="dark light">
<meta name="theme-color" content="${THEMES.dark.bg}" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="${THEMES.light.bg}" media="(prefers-color-scheme: light)">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE_URL}/">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE_URL}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/unbounded-800.woff2" as="font" type="font/woff2" crossorigin>
<script>${themeInitJs}</script>
<link rel="stylesheet" href="/${cssName}">
<script type="module" src="/${appName}"></script>
<script type="application/ld+json">${escJson(person)}</script>
</head>
<body>
${sprite.inlineBrandSprite()}${mainHtml.replaceAll('__SPRITE_URL__', `/${spriteName}`)}
</body>
</html>
`;
  out('index.html', html);

  out(
    '404.html',
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Not found</title><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="any"><script>${themeInitJs}</script><link rel="stylesheet" href="/${cssName}"></head><body><main class="wrap" style="min-height:100dvh;display:grid;place-content:center;gap:24px;text-align:center"><p class="whoami"><span class="accent">~/${esc(profile.username.toLowerCase())}</span> $ cd ./this-page</p><h1 class="name" style="font-size:clamp(56px,12vw,120px)">404</h1><p class="intro" style="margin-inline:auto">This page does not exist.</p><p><a class="btn primary" href="/">Back home</a></p></main></body></html>`,
  );

  out('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  out(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url></urlset>\n`,
  );
  out(
    '_headers',
    [
      '/*',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
      // Cloudflare Web Analytics tự chèn beacon từ cloudflareinsights.com; script đổi theme dùng sha256.
      `  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-${themeInitHash}' https://static.cloudflareinsights.com; font-src 'self'; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      '/fonts/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '/img/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '/*.css',
      '  Cache-Control: public, max-age=31536000, immutable',
      '/*.js',
      '  Cache-Control: public, max-age=31536000, immutable',
      '',
    ].join('\n'),
  );

  return fs.readdirSync(dist, { recursive: true }).filter((f) => !fs.statSync(path.join(dist, f)).isDirectory());
}
