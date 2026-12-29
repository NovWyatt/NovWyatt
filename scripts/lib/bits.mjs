// Ảnh nhỏ: nút mạng xã hội dạng phím bấm và tiêu đề từng mục gắn dấu ấn thương hiệu Wyatt W.

import { placeIcon } from './icons.mjs';
import { slab } from './shapes.mjs';
import { MOTION_SWITCH_CSS, r1, svgDocument } from './svg.mjs';
import { themeCss } from './theme.mjs';
import { Typesetter } from './type.mjs';

// Nút mạng xã hội. Chiều rộng co theo nhãn để các nút đứng cạnh nhau đều nhau.
export function renderSocial(social, fonts) {
  const ts = new Typesetter(fonts, 's');
  const H = 64;
  const labelW = ts.measure(social.label, 'sansBold', 19);
  const w = Math.round(22 + 26 + 12 + labelW + 14 + 16 + 22);
  const W = w + 8;
  const body = [
    slab({ x: 0, y: 0, w, h: H - 8, r: 14, depth: 6, dx: 0.6, dy: 1.2, top: 'var(--raised)' }),
    `<path d="M14 1.2H${w - 14}" stroke="#fff" stroke-opacity=".07"/>`,
    placeIcon(social.icon, 22, 15, 26, { cls: 'c-icon' }),
    ts.run(social.label, 'sansBold', 19, 60, 35, { cls: 'c-text' }),
    placeIcon('phosphor:arrow-up-right', 60 + labelW + 14, 20, 16, { cls: 'c-accent', weight: 'bold' }),
  ].join('');
  return svgDocument({
    width: W,
    height: H,
    title: social.label,
    css: themeCss() + '.c-icon{fill:var(--accent)}.c-text{fill:var(--text)}.c-accent{fill:var(--accent)}',
    defs: ts.defs(),
    body,
  });
}

// Tiêu đề mục: biểu trưng chữ W kim loại của Wyatt phát sáng nhẹ ở đường vát cyan, chữ lớn, đường kẻ có chấm sáng chạy.
export function renderHeading(text, fonts, index = 0) {
  const ts = new Typesetter(fonts, 'hd');
  const W = 1200;
  const H = 92;
  const titleX = 78;
  const baseline = 60;
  const titleW = ts.measure(text, 'display', 30);
  const lineX = titleX + titleW + 28;
  const lineY = 49;
  const markId = `hd-w${index}`;
  const body = [
    wyattBadge(14, 24, 46, markId),
    ts.run(text, 'display', 30, titleX, baseline, { cls: 'c-text' }),
    `<path d="M${r1(lineX)} ${lineY}H${W - 6}" stroke="url(#hd-fade${index})" stroke-width="1.2"/>`,
    `<circle class="runner" cx="${r1(lineX)}" cy="${lineY}" r="3" fill="var(--accent)"/>`,
  ].join('');
  const travel = Math.round(W - 40 - lineX);
  const css = [
    themeCss(),
    '.c-text{fill:var(--text)}',
    '.w-tile{fill:var(--surface);stroke:var(--line)}',
    '.w-bevel{fill:none;stroke:var(--accent);stroke-width:12;stroke-linecap:round;stroke-linejoin:round;animation:w-pulse 3.6s ease-in-out infinite}',
    `.runner{animation:run 6s cubic-bezier(.5,0,.3,1) ${-index * 1.7}s infinite}`,
    '@keyframes w-pulse{0%,100%{opacity:.68}50%{opacity:1}}',
    `@keyframes run{0%{transform:translateX(0);opacity:0}10%{opacity:1}80%{opacity:1}100%{transform:translateX(${travel}px);opacity:0}}`,
    MOTION_SWITCH_CSS,
  ].join('');
  const defs = [
    `<linearGradient id="hd-fade${index}" x1="${r1(lineX)}" x2="${W}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--accent)" stop-opacity=".78"/><stop offset=".35" stop-color="var(--line)"/><stop offset="1" stop-color="var(--line)" stop-opacity="0"/></linearGradient>`,
    `<linearGradient id="${markId}-st" x1="88" y1="140" x2="424" y2="372" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--steelHi)"/><stop offset=".5" stop-color="var(--steelMid)"/><stop offset="1" stop-color="var(--steelLo)"/></linearGradient>`,
    `<linearGradient id="${markId}-dk" x1="120" y1="140" x2="392" y2="372" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="var(--steelMid)"/><stop offset="1" stop-color="var(--steelLo)"/></linearGradient>`,
  ].join('');
  return svgDocument({ width: W, height: H, title: text, css, defs: ts.defs() + defs, body });
}

// Logo Wyatt W dựng chuẩn theo media/brand/wyatt-mark.svg, tự thích ứng Dark/Light qua CSS vars.
function wyattBadge(x, y, size, prefix) {
  const s = (size / 512).toFixed(5);
  return [
    `<g transform="translate(${x} ${y}) scale(${s})">`,
    '<rect width="512" height="512" rx="112" class="w-tile" stroke-width="14"/>',
    `<polygon points="104,152 146,152 216,312 184,360" fill="url(#${prefix}-dk)"/>`,
    `<polygon points="408,152 366,152 296,312 328,360" fill="url(#${prefix}-dk)"/>`,
    `<polygon points="82,152 126,152 204,332 184,368" fill="url(#${prefix}-st)"/>`,
    `<polygon points="430,152 386,152 308,332 328,368" fill="url(#${prefix}-st)"/>`,
    `<polygon points="184,368 256,174 282,216 218,368" fill="url(#${prefix}-st)"/>`,
    `<polygon points="328,368 256,174 230,216 294,368" fill="url(#${prefix}-st)"/>`,
    '<polyline class="w-bevel" points="208,324 256,204 304,324"/>',
    '</g>',
  ].join('');
}
