// Tạo chuỗi NAPAS VietQR (chuẩn EMVCo QRCPS / IBFT 2.0) và dựng mã QR SVG/PNG dùng chung cho cả build và trình duyệt.

import { encode } from 'uqr';

function tlv(id, value) {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

// CRC-16/CCITT-FALSE theo chuẩn EMVCo QR (poly 0x1021, init 0xFFFF).
export function crc16(input) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Chuẩn hoá nội dung chuyển khoản về ASCII sạch để mọi app ngân hàng VN đọc chuẩn và độ dài khớp số byte.
export function sanitizeNote(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'))
    .replace(/[^A-Za-z0-9 ._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

// Sinh payload VietQR (method 11 = QR tĩnh tự nhập tiền, method 12 = QR động có sẵn số tiền).
export function buildVietQR({ bin, accountNumber, amount = 0, note = '' }) {
  const cleanAcc = String(accountNumber).replace(/\s+/g, '');
  const cleanBin = String(bin).replace(/\s+/g, '');
  const cleanAmt = Math.max(0, Math.floor(Number(amount) || 0));
  const cleanNote = sanitizeNote(note);

  const merchant =
    tlv('00', 'A000000727') +
    tlv('01', tlv('00', cleanBin) + tlv('01', cleanAcc)) +
    tlv('02', 'QRIBFTTA');

  let body = tlv('00', '01') + tlv('01', cleanAmt > 0 ? '12' : '11') + tlv('38', merchant) + tlv('53', '704');
  if (cleanAmt > 0) body += tlv('54', String(cleanAmt));
  body += tlv('58', 'VN');
  if (cleanNote) body += tlv('62', tlv('08', cleanNote));
  body += '6304';
  return body + crc16(body);
}

function isFinder(x, y, size) {
  const inBox = (bx, by) => x >= bx && x < bx + 7 && y >= by && y < by + 7;
  return inBox(0, 0) || inBox(size - 7, 0) || inBox(0, size - 7);
}

// Dựng SVG QR chấm tròn + 3 góc định vị bo góc trên nền trắng để quét mượt ngay cả trên giao diện tối.
export function renderQrSvg(payload, { ink = '#0B1220', bg = '#FBFBFD', cls = '', ariaLabel = 'VietQR transfer code' } = {}) {
  const qr = encode(payload, { ecc: 'M', border: 0 });
  const { size, data } = qr;
  let dots = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y][x] && !isFinder(x, y, size)) {
        dots += `M${x + 0.1},${y + 0.5}a0.4,0.4 0 1,0 0.8,0a0.4,0.4 0 1,0 -0.8,0`;
      }
    }
  }
  const finders = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ]
    .map(
      ([x, y]) =>
        `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.6" fill="none" stroke="${ink}" stroke-width="1"/>` +
        `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.8" fill="${ink}"/>`,
    )
    .join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg"${cls ? ` class="${cls}"` : ''} viewBox="-2 -2 ${size + 4} ${size + 4}" role="img" aria-label="${ariaLabel}">` +
    `<rect x="-2" y="-2" width="${size + 4}" height="${size + 4}" rx="2.5" fill="${bg}"/>` +
    `<path d="${dots}" fill="${ink}"/>` +
    finders +
    '</svg>'
  );
}

// Xuất dữ liệu ma trận cho canvas PNG tải về trên trình duyệt.
export function encodeQrMatrix(payload) {
  return encode(payload, { ecc: 'M', border: 0 });
}
