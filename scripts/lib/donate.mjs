// Thẻ Donate VietQR cho GitHub README (đồng bộ tông Steel & Ice-Cyan).

import { encode } from 'uqr';
import { placeIcon } from './icons.mjs';
import { comet, slab } from './shapes.mjs';
import { MOTION_SWITCH_CSS, r1, svgDocument } from './svg.mjs';
import { themeCss } from './theme.mjs';
import { Typesetter } from './type.mjs';
import { buildVietQR } from './vietqr.mjs';

function qrGroup(payload, x, y, boxSize) {
  const qr = encode(payload, { ecc: 'M', border: 0 });
  const { size, data } = qr;
  const pad = 2;
  const scale = boxSize / (size + pad * 2);
  const ink = '#0B1220';
  const isFinder = (cx, cy) =>
    (cx < 7 && cy < 7) || (cx >= size - 7 && cy < 7) || (cx < 7 && cy >= size - 7);
  let dots = '';
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (data[row][col] && !isFinder(col, row)) {
        dots += `M${col + 0.1},${row + 0.5}a0.4,0.4 0 1,0 0.8,0a0.4,0.4 0 1,0 -0.8,0`;
      }
    }
  }
  const finders = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ]
    .map(
      ([fx, fy]) =>
        `<rect x="${fx + 0.5}" y="${fy + 0.5}" width="6" height="6" rx="1.6" fill="none" stroke="${ink}" stroke-width="1"/>` +
        `<rect x="${fx + 2}" y="${fy + 2}" width="3" height="3" rx="0.8" fill="${ink}"/>`,
    )
    .join('');

  return [
    `<g transform="translate(${r1(x)} ${r1(y)})">`,
    `<rect width="${boxSize}" height="${boxSize}" rx="18" fill="#FBFBFD" stroke="var(--line)" stroke-width="1.5"/>`,
    `<g transform="translate(${r1(pad * scale)} ${r1(pad * scale)}) scale(${scale.toFixed(4)})">`,
    `<path d="${dots}" fill="${ink}"/>`,
    finders,
    '</g></g>',
  ].join('');
}

export function renderDonateCard(donate, fonts) {
  const W = 1200;
  const H = 290;
  const sw = 1188;
  const sh = 276;
  const pad = 38;
  const ts = new Typesetter(fonts, 'dn');

  const payload = buildVietQR({
    bin: donate.bin,
    accountNumber: donate.accountNumber,
    amount: 0,
    note: donate.defaultNote || '',
  });

  const qrSize = 204;
  const qrX = sw - pad - qrSize;
  const qrY = Math.round((sh - qrSize) / 2);

  const tx = pad;
  const iconTile =
    slab({ x: tx, y: pad - 4, w: 62, h: 62, r: 14, depth: 5, top: 'var(--raised)', dx: 0.7, dy: 0.9 }) +
    placeIcon('phosphor:coffee', tx + 13.5, pad + 9.5, 35, { cls: 'ico', weight: 'duotone' });

  const title = ts.run(donate.title || 'Support my work', 'display', 26, tx + 82, pad + 26, { cls: 't-title' });
  const subLine = ts.run(`${donate.bank} (${donate.bankCode || 'VietQR'}) · NAPAS 247`, 'mono', 13.5, tx + 82, pad + 52, {
    cls: 't-accent',
  });

  const maxDescW = qrX - tx - 48;
  const descLines = ts.wrap(
    donate.subtitle || 'Scan the VietQR code with any Vietnamese banking app to buy me a coffee.',
    'sans',
    17,
    maxDescW,
    2,
  );
  const desc = descLines.map((line, i) => ts.run(line, 'sans', 17, tx, 134 + i * 25, { cls: 't-muted' })).join('');

  // Hộp thông tin tài khoản ngân hàng (STK + Chủ TK)
  const boxY = 192;
  const boxH = 54;
  const boxW = maxDescW;
  const infoBox = [
    `<rect x="${tx}" y="${boxY}" width="${boxW}" height="${boxH}" rx="12" class="info-box"/>`,
    ts.run('ACCOUNT', 'mono', 10.5, tx + 16, boxY + 20, { cls: 't-muted', tracking: 0.08 }),
    ts.run(donate.accountNumber, 'monoBold', 18, tx + 16, boxY + 42, { cls: 't-accent' }),
    ts.run('HOLDER', 'mono', 10.5, tx + 240, boxY + 20, { cls: 't-muted', tracking: 0.08 }),
    ts.run(donate.accountName, 'monoBold', 16, tx + 240, boxY + 42, { cls: 't-title' }),
    ts.run('BANK', 'mono', 10.5, tx + 520, boxY + 20, { cls: 't-muted', tracking: 0.08 }),
    ts.run(donate.bank, 'monoBold', 16, tx + 520, boxY + 42, { cls: 't-title' }),
  ].join('');

  const glow = comet({ x: 0, y: 0, w: sw, h: sh, r: 22, length: 160, duration: 14, delay: -2.2 });

  const body = [
    slab({ x: 0, y: 0, w: sw, h: sh, r: 22, depth: 11, dx: 1, dy: 1.25 }),
    glow.svg,
    iconTile,
    title,
    subLine,
    desc,
    infoBox,
    qrGroup(payload, qrX, qrY, qrSize),
  ].join('');

  const css = [
    themeCss(),
    '.t-title{fill:var(--text)}.t-muted{fill:var(--muted)}.t-accent{fill:var(--accent)}.ico{fill:var(--accent)}',
    '.info-box{fill:var(--bg);stroke:var(--line)}',
    glow.css,
    MOTION_SWITCH_CSS,
  ].join('');

  return svgDocument({
    width: W,
    height: H,
    title: `Donate via ${donate.bank} VietQR: ${donate.accountName} - ${donate.accountNumber}`,
    css,
    defs: ts.defs(),
    body,
  });
}
