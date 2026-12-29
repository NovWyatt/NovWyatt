// Tương tác của wyattos.cyou (Steel & Ice-Cyan). Không dùng thư viện: khối cầu 3D + biểu trưng W
// vẽ bằng canvas 2D với module hình học geo.js, gộp mọi pointer/scroll qua rAF để giữ PageSpeed tối đa.

import { compose, icosphere, PHI_RATIO, project, rotX, rotY, rotZ } from './geo.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const osDark = matchMedia('(prefers-color-scheme: dark)');

// ---------- toast phản hồi nhanh ----------
const toastEl = document.getElementById('toast');
let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2100);
}

// ---------- âm thanh cơ học siêu nhẹ (Web Audio API, tắt mặc định) ----------
const soundBtn = document.querySelector('[data-sound-toggle]');
let soundOn = false;
let audioCtx = null;

try {
  soundOn = localStorage.getItem('sound') === 'on';
} catch {}

function syncSoundBtn() {
  if (!soundBtn) return;
  soundBtn.setAttribute('aria-pressed', String(soundOn));
  soundBtn.title = soundOn ? 'Toggle tactile key sounds (on)' : 'Toggle tactile key sounds (off)';
}
syncSoundBtn();

function playClick(kind = 'key') {
  if (!soundOn) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = kind === 'key' ? 'triangle' : 'sine';
  const base = kind === 'key' ? 210 + Math.random() * 35 : 520;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(kind === 'key' ? 68 : 260, now + 0.045);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(kind === 'key' ? 0.07 : 0.04, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + 0.06);
}

function toggleSound() {
  soundOn = !soundOn;
  try {
    localStorage.setItem('sound', soundOn ? 'on' : 'off');
  } catch {}
  syncSoundBtn();
  if (soundOn) playClick('ui');
  showToast(`Sound: ${soundOn ? 'on' : 'off'}`);
}
soundBtn?.addEventListener('click', toggleSound);

// ---------- màu & chuyển đổi Dark / Light ----------
let colors = {};
function effectiveTheme() {
  const saved = document.documentElement.dataset.theme;
  if (saved === 'dark' || saved === 'light') return saved;
  return osDark.matches ? 'dark' : 'light';
}

function readColors() {
  const css = getComputedStyle(document.documentElement);
  for (const name of ['accent', 'accentSoft', 'bg', 'surface', 'raised', 'line', 'text', 'steelHi', 'steelMid']) {
    colors[name] = css.getPropertyValue(`--${name}`).trim();
  }
}

const contribImg = document.querySelector('[data-contrib-dark]');
function syncContribTheme() {
  if (!contribImg) return;
  const saved = document.documentElement.dataset.theme;
  const target =
    saved === 'dark'
      ? contribImg.dataset.contribDark
      : saved === 'light'
        ? contribImg.dataset.contribLight
        : contribImg.dataset.contribAuto;
  if (target && contribImg.getAttribute('src') !== target) contribImg.setAttribute('src', target);
}

function toggleTheme() {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('theme', next);
  } catch {}
  readColors();
  syncContribTheme();
  orb && orb.draw();
  playClick('ui');
  showToast(`Theme: ${next}`);
}

readColors();
syncContribTheme();
osDark.addEventListener('change', () => {
  readColors();
  syncContribTheme();
  orb && orb.draw();
});
document.querySelector('[data-theme-toggle]')?.addEventListener('click', toggleTheme);

function rgba(hex, alpha) {
  const clean = (hex || '#38BDF8').replace('#', '');
  const n = parseInt(clean, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// ---------- khối cầu trắc địa Steel & Ice-Cyan + chùm tia nối chuột + lõi W ----------
function createOrb(canvas) {
  const ctx = canvas.getContext('2d');
  const { verts, edges } = icosphere(1);
  const align = rotX(Math.atan(-PHI_RATIO));
  const ring = Array.from({ length: 121 }, (_, i) => {
    const a = (i / 120) * Math.PI * 2;
    return [1.62 * Math.cos(a), 0, 1.62 * Math.sin(a)];
  });
  const ringTilt = compose(rotX(0.36), rotZ(0.38));

  let w = 0;
  let h = 0;
  let dpr = 1;
  let spin = 0;
  let velocity = 0.32;
  const baseVelocity = 0.32;
  let pitch = 0.42;
  let targetPitch = 0.42;
  let yawOffset = 0;
  let targetYaw = 0;
  let dragging = false;
  let lastX = 0;
  let lastT = 0;
  let time = 0;
  let running = false;
  let visible = true;
  let pointerX = -9999;
  let pointerY = -9999;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const maxDpr = finePointer.matches ? 2 : 1.5;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    w = rect.width;
    h = rect.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  }

  function drawCoreW(cx, cy, radius) {
    const s = radius * 0.48;
    const tiltX = yawOffset * 28;
    const tiltY = (pitch - 0.42) * 24;
    ctx.save();
    ctx.translate(cx + tiltX, cy + tiltY);
    ctx.strokeStyle = rgba(colors.steelHi, 0.22);
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, -s * 0.42);
    ctx.lineTo(-s * 0.4, s * 0.52);
    ctx.lineTo(0, -s * 0.32);
    ctx.lineTo(s * 0.4, s * 0.52);
    ctx.lineTo(s * 0.85, -s * 0.42);
    ctx.stroke();

    ctx.strokeStyle = rgba(colors.accent, 0.36);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, s * 0.3);
    ctx.lineTo(0, -s * 0.22);
    ctx.lineTo(s * 0.24, s * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  function draw() {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const accent = colors.accent;
    const steel = colors.steelHi;
    const radius = Math.min(w, h) * 0.26;
    const bob = reduceMotion.matches ? 0 : Math.sin(time * 0.9) * 7;
    const cx = w / 2;
    const cy = h * 0.42 + bob;
    const horizon = h * 0.66;

    // Sàn lưới phối cảnh, trôi về phía người xem.
    const unit = h * 0.32;
    const yAt = (z) => horizon + unit / z;
    ctx.lineWidth = 1;
    const phase = reduceMotion.matches ? 0 : (time * 0.32) % 1;
    for (let i = 0; i <= 14; i++) {
      const z = Math.max(0.55, i + 1 - phase);
      const y = yAt(z);
      if (y > h + 2) continue;
      const fade = Math.max(0, 1 - (z - 1) / 13) ** 1.6;
      ctx.strokeStyle = rgba(accent, 0.38 * fade);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    const grad = ctx.createLinearGradient(0, horizon, 0, h);
    grad.addColorStop(0, rgba(accent, 0));
    grad.addColorStop(1, rgba(accent, 0.34));
    ctx.strokeStyle = grad;
    for (let k = -12; k <= 12; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + (k * unit) / 0.8, yAt(0.8));
      ctx.lineTo(cx + (k * unit) / 16, yAt(16));
      ctx.stroke();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(cx, horizon);
    ctx.scale(1, 1.05);
    const edge = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.5);
    edge.addColorStop(0.5, '#000');
    edge.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(-w, -h * 2, w * 2, h * 4);
    ctx.restore();

    // Bóng đổ trên sàn.
    const shadow = ctx.createRadialGradient(cx, h * 0.78, 0, cx, h * 0.78, radius * 1.4);
    shadow.addColorStop(0, rgba(accent, 0.28 - bob * 0.01));
    shadow.addColorStop(1, rgba(accent, 0));
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.78, radius * 1.4, radius * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    const view = { cx, cy, radius, camera: 4 };
    const transform = compose(align, rotY(spin), rotX(pitch), rotZ(-0.2 + yawOffset));
    const ringXform = compose(ringTilt, rotZ(yawOffset));
    const pts = verts.map((v) => project(transform(v), view));
    const ringPts = ring.map((p) => project(ringXform(p), view));

    const strokeRing = (front) => {
      ctx.strokeStyle = rgba(accent, front ? 0.58 : 0.16);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let pen = false;
      for (const p of ringPts) {
        if (p.z >= 0 === front) {
          pen ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
          pen = true;
        } else pen = false;
      }
      ctx.stroke();
    };

    strokeRing(false);

    // Thân khối cầu ánh thép.
    const sil = radius * 1.033;
    const body = ctx.createRadialGradient(cx - sil * 0.3, cy - sil * 0.4, sil * 0.08, cx, cy, sil);
    body.addColorStop(0, colors.raised);
    body.addColorStop(0.68, colors.surface);
    body.addColorStop(1, colors.bg);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, sil, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(accent, 0.26);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Lõi hình học Wyatt W mờ ảo bên trong khối cầu.
    drawCoreW(cx, cy, radius);

    // Cạnh: ánh thép phía sau, chuyển dần sang Ice-Cyan ở mặt trước.
    ctx.lineCap = 'round';
    for (const [a, b] of edges) {
      const z = (pts[a].z + pts[b].z) / 2;
      const frontFactor = (z + 1) / 2;
      ctx.strokeStyle = rgba(frontFactor > 0.52 ? accent : steel, 0.1 + 0.84 * frontFactor ** 1.7);
      ctx.lineWidth = 0.95 + 0.65 * frontFactor;
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    }

    // Đỉnh & tia nối constellation quanh con trỏ chuột (chỉ desktop).
    const proxR = radius * 0.78;
    const near = [];
    for (const p of pts) {
      let boost = 0;
      if (pointerX > -1000 && p.z > -0.15) {
        const d = Math.hypot(p.x - pointerX, p.y - pointerY);
        if (d < proxR) {
          boost = 1 - d / proxR;
          near.push({ p, boost });
        }
      }
      ctx.fillStyle = boost > 0.15 ? steel : accent;
      ctx.globalAlpha = Math.min(1, 0.12 + 0.86 * ((p.z + 1) / 2) ** 1.7 + boost * 0.45);
      ctx.beginPath();
      ctx.arc(p.x, p.y, (2.4 + boost * 1.9) * p.s, 0, Math.PI * 2);
      ctx.fill();
      if (boost > 0.25) {
        ctx.fillStyle = accent;
        ctx.globalAlpha = boost * 0.26;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (6 + boost * 5.5) * p.s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (near.length && pointerX > -1000) {
      near.sort((a, b) => b.boost - a.boost);
      ctx.lineWidth = 1;
      for (const { p, boost } of near.slice(0, 4)) {
        ctx.strokeStyle = rgba(accent, boost * 0.42);
        ctx.beginPath();
        ctx.moveTo(pointerX, pointerY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    strokeRing(true);

    // Vệ tinh nội suy góc liên tục (mượt 60/120/144Hz).
    const satAngle = time * 0.1 * Math.PI * 2;
    const sat = project(ringXform([1.62 * Math.cos(satAngle), 0, 1.62 * Math.sin(satAngle)]), view);
    const hidden = sat.z < 0 && Math.hypot(sat.x - cx, sat.y - cy) < sil;
    if (!hidden) {
      ctx.globalAlpha = sat.z < 0 ? 0.45 : 1;
      const glow = ctx.createRadialGradient(sat.x, sat.y, 0, sat.x, sat.y, 15);
      glow.addColorStop(0, rgba(accent, 0.65));
      glow.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sat.x, sat.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = steel;
      ctx.beginPath();
      ctx.arc(sat.x, sat.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
    lastT = now;
    time += dt;
    if (!dragging) velocity += (baseVelocity - velocity) * Math.min(1, dt * 1.5);
    spin += velocity * dt;
    pitch += (targetPitch - pitch) * Math.min(1, dt * 4);
    yawOffset += (targetYaw - yawOffset) * Math.min(1, dt * 4);
    draw();
    requestAnimationFrame(frame);
  }

  function start() {
    if (running || !visible || document.hidden) return;
    if (reduceMotion.matches && !dragging) {
      draw();
      return;
    }
    running = true;
    lastT = 0;
    requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    start();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (finePointer.matches) {
      const r = canvas.getBoundingClientRect();
      pointerX = e.clientX - r.left;
      pointerY = e.clientY - r.top;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    spin += dx * 0.012;
    velocity = dx * 0.6;
    if (reduceMotion.matches) draw();
  });
  canvas.addEventListener('pointerleave', () => {
    pointerX = -9999;
    pointerY = -9999;
  });
  const release = () => {
    dragging = false;
    if (reduceMotion.matches) stop();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visible ? start() : stop();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  new ResizeObserver(resize).observe(canvas);
  resize();
  start();

  return {
    draw,
    tilt(nx, ny) {
      targetPitch = 0.42 + ny * 0.35;
      targetYaw = nx * 0.25;
    },
    resetTilt() {
      targetPitch = 0.42;
      targetYaw = 0;
    },
  };
}

const orbCanvas = document.getElementById('orb');
const orb = orbCanvas ? createOrb(orbCanvas) : null;

// ---------- hiệu ứng decode chữ terminal ở eyebrow (nhanh ~420ms, không chặn LCP) ----------
if (!reduceMotion.matches) {
  const glyphs = '0123456789abcdef/_$#';
  for (const el of document.querySelectorAll('[data-scramble]')) {
    const target = el.dataset.scramble;
    let step = 0;
    const total = Math.max(10, target.length * 2);
    const id = setInterval(() => {
      step++;
      const settled = Math.floor((step / total) * target.length);
      let out = '';
      for (let i = 0; i < target.length; i++) {
        if (i < settled || target[i] === ' ') out += target[i];
        else out += glyphs[Math.floor(Math.random() * glyphs.length)];
      }
      el.textContent = out;
      if (step >= total) {
        el.textContent = target;
        clearInterval(id);
      }
    }, 24);
  }
}

// ---------- đồng hồ địa phương TP.HCM (UTC+7) trong Bento Overview ----------
const clockEl = document.querySelector('[data-clock]');
if (clockEl) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const tickClock = () => {
    clockEl.textContent = `${fmt.format(new Date())} ICT`;
  };
  tickClock();
  setInterval(tickClock, 30000);
}

// ---------- đếm số liệu mượt khi cuộn tới Bento Stats ----------
const countEls = [...document.querySelectorAll('[data-countup]')];
if (countEls.length && !reduceMotion.matches) {
  const statsObs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        statsObs.unobserve(el);
        const end = Number(el.dataset.countup || 0);
        const startT = performance.now();
        const dur = 680;
        const step = (now) => {
          const p = Math.min(1, (now - startT) / dur);
          const eased = 1 - (1 - p) ** 3;
          el.textContent = String(Math.round(end * eased));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }
    },
    { threshold: 0.4 },
  );
  countEls.forEach((el) => statsObs.observe(el));
}

// ---------- hero spotlight + tên đùn khối + nghiêng orb (gộp 1 listener qua rAF) ----------
const nameEl = document.querySelector('[data-name]');
const heroEl = document.querySelector('.hero');
if (heroEl && finePointer.matches) {
  let heroRaf = 0;
  let lastEv = null;
  heroEl.addEventListener('pointermove', (e) => {
    lastEv = e;
    if (heroRaf) return;
    heroRaf = requestAnimationFrame(() => {
      heroRaf = 0;
      const ev = lastEv;
      const r = heroEl.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const py = ev.clientY - r.top;
      const nx = px / r.width - 0.5;
      const ny = py / r.height - 0.5;
      orb && orb.tilt(nx, ny);
      if (!reduceMotion.matches) {
        heroEl.style.setProperty('--sx', `${px.toFixed(0)}px`);
        heroEl.style.setProperty('--sy', `${py.toFixed(0)}px`);
        if (nameEl) {
          const nr = nameEl.getBoundingClientRect();
          const ndx = (ev.clientX - (nr.left + nr.width / 2)) / innerWidth;
          const ndy = (ev.clientY - (nr.top + nr.height / 2)) / innerHeight;
          nameEl.style.setProperty('--dx', (1 - ndx * 2.6).toFixed(3));
          nameEl.style.setProperty('--dy', (1 - ndy * 1.6).toFixed(3));
        }
      }
    });
  });
  heroEl.addEventListener('pointerleave', () => {
    orb && orb.resetTilt();
    heroEl.style.setProperty('--sx', '72%');
    heroEl.style.setProperty('--sy', '46%');
    if (nameEl) {
      nameEl.style.setProperty('--dx', '1');
      nameEl.style.setProperty('--dy', '1');
    }
  });
}

// ---------- nút nam châm nhẹ (desktop finePointer, giới hạn ±5px, rAF) ----------
if (finePointer.matches && !reduceMotion.matches) {
  for (const btn of document.querySelectorAll('[data-magnetic]')) {
    let raf = 0;
    let ev = null;
    btn.addEventListener('pointermove', (e) => {
      ev = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = btn.getBoundingClientRect();
        const dx = ((ev.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 4.5;
        const dy = ((ev.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 3.5;
        btn.style.setProperty('--mag-x', `${dx.toFixed(1)}px`);
        btn.style.setProperty('--mag-y', `${dy.toFixed(1)}px`);
      });
    });
    btn.addEventListener('pointerleave', () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      btn.style.setProperty('--mag-x', '0px');
      btn.style.setProperty('--mag-y', '0px');
    });
  }
}

// ---------- ánh sáng spotlight trên các ô Bento & Donate ----------
if (finePointer.matches && !reduceMotion.matches) {
  for (const box of document.querySelectorAll('.bento-card, .donate-card')) {
    let raf = 0;
    let ev = null;
    box.addEventListener('pointermove', (e) => {
      ev = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = box.getBoundingClientRect();
        box.style.setProperty('--mx', `${(((ev.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
        box.style.setProperty('--my', `${(((ev.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
      });
    });
  }
}

// ---------- dòng chữ tự gõ ----------
const typing = document.querySelector('[data-typing]');
if (typing && !reduceMotion.matches) {
  const roles = JSON.parse(typing.dataset.roles);
  let r = 0;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  (async function loop() {
    await wait(2200);
    for (;;) {
      const text = roles[r];
      for (let i = text.length; i >= 0; i--) {
        typing.textContent = text.slice(0, i);
        await wait(28);
      }
      await wait(350);
      r = (r + 1) % roles.length;
      const next = roles[r];
      for (let i = 1; i <= next.length; i++) {
        typing.textContent = next.slice(0, i);
        await wait(65 + Math.random() * 40);
      }
      await wait(2400);
    }
  })();
}

// ---------- lọc dự án theo mảng, công nghệ & nút Hiện thêm / Thu gọn ----------
const workCards = [...document.querySelectorAll('[data-work-grid] .card')];
const filterPills = [...document.querySelectorAll('[data-filter]')];
const clearTechBtn = document.querySelector('[data-clear-tech]');
const moreWrap = document.querySelector('[data-more-wrap]');
const toggleMoreBtn = document.querySelector('[data-toggle-more]');
const moreLabelEl = toggleMoreBtn?.querySelector('[data-more-label]');
let activeCategory = 'all';
let activeTech = '';
let activeTechLabel = '';
let showAllProjects = false;

function syncMoreButton() {
  if (!moreWrap || !toggleMoreBtn) return;
  const isFiltered = activeCategory !== 'all' || Boolean(activeTech);
  moreWrap.hidden = isFiltered;
  toggleMoreBtn.setAttribute('aria-expanded', String(showAllProjects));
  if (moreLabelEl) {
    const extraCount = toggleMoreBtn.dataset.extraCount || '';
    const totalCount = toggleMoreBtn.dataset.totalCount || '';
    moreLabelEl.textContent = showAllProjects
      ? 'Show fewer projects'
      : `Show all ${totalCount} projects (+${extraCount} more)`;
  }
}

function applyWorkFilter(animate = true) {
  const isFiltered = activeCategory !== 'all' || Boolean(activeTech);
  let shownIdx = 0;
  for (const card of workCards) {
    const cats = (card.dataset.cats || '').split(' ');
    const techs = (card.dataset.techs || '').split(',');
    const matchCat = activeCategory === 'all' || cats.includes(activeCategory);
    const matchTech = !activeTech || techs.includes(activeTech);
    const isExtra = card.dataset.extra === 'true';
    const allowExtra = isFiltered || showAllProjects || !isExtra;
    const show = matchCat && matchTech && allowExtra;
    const wasHidden = card.hidden;
    card.hidden = !show;
    if (show) {
      card.classList.add('in');
      if (animate && !reduceMotion.matches && (wasHidden || isFiltered)) {
        card.classList.remove('pop-in');
        card.style.animationDelay = `${Math.min(shownIdx * 32, 180)}ms`;
        void card.offsetWidth;
        card.classList.add('pop-in');
      }
      shownIdx++;
    }
  }
  for (const pill of filterPills) {
    const isAct = !activeTech && pill.dataset.filter === activeCategory;
    pill.classList.toggle('active', isAct);
    pill.setAttribute('aria-pressed', String(isAct));
  }
  if (clearTechBtn) {
    if (activeTech) {
      clearTechBtn.hidden = false;
      clearTechBtn.textContent = `${activeTechLabel} ×`;
    } else {
      clearTechBtn.hidden = true;
    }
  }
  syncMoreButton();
}

toggleMoreBtn?.addEventListener('click', () => {
  playClick('ui');
  showAllProjects = !showAllProjects;
  applyWorkFilter(true);
});

syncMoreButton();

function setCategoryFilter(cat) {
  activeCategory = cat;
  activeTech = '';
  activeTechLabel = '';
  applyWorkFilter(true);
}

function setTechFilter(tech, label) {
  activeCategory = 'all';
  activeTech = tech;
  activeTechLabel = label;
  applyWorkFilter(true);
}

for (const pill of filterPills) {
  pill.addEventListener('click', () => {
    playClick('ui');
    setCategoryFilter(pill.dataset.filter);
  });
}
clearTechBtn?.addEventListener('click', () => {
  playClick('ui');
  setCategoryFilter('all');
});

for (const btn of document.querySelectorAll('[data-jump-filter]')) {
  btn.addEventListener('click', () => {
    playClick('ui');
    setCategoryFilter(btn.dataset.jumpFilter);
    document.getElementById('work')?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });
}

// ---------- thẻ dự án nghiêng 3D theo chuột (gộp qua rAF, không thrash chuột 1000Hz) ----------
if (finePointer.matches && !reduceMotion.matches) {
  for (const card of workCards) {
    let raf = 0;
    let last = null;
    card.addEventListener('pointermove', (e) => {
      last = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ev = last;
        const r = card.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width;
        const y = (ev.clientY - r.top) / r.height;
        const strength = card.classList.contains('card-wide') ? 3.5 : 6;
        card.classList.add('tilting');
        card.style.setProperty('--ry', `${((x - 0.5) * strength).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${((0.5 - y) * strength).toFixed(2)}deg`);
        card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      });
    });
    card.addEventListener('pointerleave', () => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      card.classList.remove('tilting');
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  }
}

// ---------- bàn phím công nghệ tương tác + gợn sóng phím kề + âm phím cơ ----------
const keyboard = document.querySelector('.kb');
const kbBar = document.querySelector('[data-kb-bar]');
if (keyboard) {
  const keys = [...keyboard.querySelectorAll('button.key')];
  let timer = null;
  let paused = false;

  const rippleFrom = (origin) => {
    if (reduceMotion.matches) return;
    const r0 = Number(origin.dataset.row);
    const c0 = Number(origin.dataset.col);
    for (const k of keys) {
      if (k === origin) continue;
      const dist = Math.abs(Number(k.dataset.row) - r0) + Math.abs(Number(k.dataset.col) - c0);
      if (dist === 1 || dist === 2) {
        setTimeout(() => {
          k.classList.add('ripple');
          setTimeout(() => k.classList.remove('ripple'), 160);
        }, dist * 55);
      }
    }
  };

  for (const key of keys) {
    key.addEventListener('click', () => {
      playClick('key');
      for (const other of keys) other.classList.toggle('selected', other === key);
      key.classList.add('down');
      setTimeout(() => key.classList.remove('down'), 170);
      rippleFrom(key);

      if (!kbBar) return;
      const tech = key.dataset.tech;
      const label = key.dataset.label;
      const count = Number(key.dataset.count || 0);
      kbBar.textContent = '';
      const info = document.createElement('span');
      info.className = 'mono';
      const strong = document.createElement('span');
      strong.className = 'accent';
      strong.textContent = label;
      info.append(
        strong,
        count
          ? ` · used in ${count} featured ${count === 1 ? 'project' : 'projects'}`
          : ' · part of daily engineering & deployment stack',
      );
      kbBar.appendChild(info);

      if (count > 0) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kb-action';
        btn.textContent = `Filter Work (${count}) ↑`;
        btn.addEventListener('click', () => {
          playClick('ui');
          setTechFilter(tech, label);
          document.getElementById('work')?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
        });
        kbBar.appendChild(btn);
      }
    });
  }

  if (!reduceMotion.matches) {
    const tap = () => {
      if (paused) return;
      const key = keys[Math.floor(Math.random() * keys.length)];
      key.classList.add('down');
      setTimeout(() => key.classList.remove('down'), 170);
    };
    keyboard.addEventListener('pointerenter', () => (paused = true));
    keyboard.addEventListener('pointerleave', () => (paused = false));
    new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = setInterval(tap, 460);
    }).observe(keyboard);
  }
}

// ---------- Lightbox xem ảnh 1:1 ----------
const lightbox = document.getElementById('lightbox');
if (lightbox) {
  const lbImg = document.getElementById('lb-img');
  const lbTitle = document.getElementById('lb-title');
  const lbSub = document.getElementById('lb-sub');
  const lbDesc = document.getElementById('lb-desc');
  const lbLink = document.getElementById('lb-link');

  for (const btn of document.querySelectorAll('[data-zoom-src]')) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playClick('ui');
      const card = btn.closest('.card');
      const linkEl = card?.querySelector('.card-link');
      const title = linkEl?.textContent?.trim() || '';
      lbImg.src = btn.dataset.zoomSrc;
      lbImg.alt = `Screenshot of ${title}`;
      lbTitle.textContent = title;
      lbSub.textContent = card?.querySelector('.repo')?.textContent?.trim() || '';
      lbDesc.textContent = card?.querySelector('.desc')?.textContent?.trim() || '';
      lbLink.href = linkEl?.getAttribute('href') || '#';
      lbLink.textContent = card?.querySelector('.status')?.textContent?.trim() || 'Open';
      lightbox.showModal();
    });
  }
}

// ---------- Donate VietQR tương tác (tải lười module QR khi đổi số tiền / lưu ảnh) ----------
const donateSec = document.querySelector('[data-donate]');
if (donateSec) {
  const qrBox = donateSec.querySelector('[data-qr-box]');
  const qrCaption = donateSec.querySelector('[data-qr-caption]');
  const presetBtns = [...donateSec.querySelectorAll('[data-qr-amount]')];
  const customInput = donateSec.querySelector('[data-qr-custom]');
  const noteInput = donateSec.querySelector('[data-qr-note]');
  const dlBtn = donateSec.querySelector('[data-qr-download]');
  const bin = donateSec.dataset.bin;
  const bank = donateSec.dataset.bank;
  const account = donateSec.dataset.account;
  const holder = donateSec.dataset.holder;
  const modPath = donateSec.dataset.qrMod;

  let currentAmount = 0;
  let qrModPromise = null;
  const loadQrMod = () => (qrModPromise ||= import(modPath));
  const fmtVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;

  async function refreshQr() {
    const mod = await loadQrMod();
    const note = mod.sanitizeNote(noteInput?.value || '');
    const payload = mod.buildVietQR({ bin, accountNumber: account, amount: currentAmount, note });
    if (qrBox) {
      qrBox.innerHTML = mod.renderQrSvg(payload, {
        cls: 'donate-qr-svg',
        ariaLabel: `VietQR ${bank} ${holder} ${account}`,
      });
    }
    if (qrCaption) {
      const parts = [currentAmount > 0 ? fmtVnd(currentAmount) : 'Open amount'];
      if (note) parts.push(note);
      parts.push('VietQR NAPAS 247');
      qrCaption.textContent = parts.join(' · ');
    }
    return { mod, payload, note };
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      playClick('ui');
      currentAmount = Number(btn.dataset.qrAmount || 0);
      for (const b of presetBtns) {
        const on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      }
      if (customInput) customInput.value = currentAmount > 0 ? String(currentAmount) : '';
      refreshQr();
    });
  }

  let inputTimer = null;
  customInput?.addEventListener('input', () => {
    const digits = customInput.value.replace(/\D/g, '').slice(0, 9);
    if (customInput.value !== digits) customInput.value = digits;
    currentAmount = Number(digits || 0);
    for (const b of presetBtns) {
      const on = Number(b.dataset.qrAmount || 0) === currentAmount;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    clearTimeout(inputTimer);
    inputTimer = setTimeout(refreshQr, 180);
  });

  noteInput?.addEventListener('input', () => {
    clearTimeout(inputTimer);
    inputTimer = setTimeout(refreshQr, 220);
  });

  dlBtn?.addEventListener('click', async () => {
    playClick('ui');
    try {
      const { mod, payload, note } = await refreshQr();
      const qr = mod.encodeQrMatrix(payload);
      const scale = 14;
      const pad = 48;
      const qrPx = qr.size * scale;
      const lines = [
        `${bank} · ${account}`,
        holder,
        currentAmount > 0 ? `${fmtVnd(currentAmount)}${note ? ` · ${note}` : ''}` : note || 'VietQR NAPAS 247',
      ];
      const width = qrPx + pad * 2;
      const height = qrPx + pad * 2 + 34 + lines.length * 36;
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fbfbfd';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = colors.accent || '#38BDF8';
      ctx.fillRect(0, 0, width, 10);
      ctx.fillStyle = '#0b1220';
      qr.data.forEach((row, y) =>
        row.forEach((on, x) => {
          if (on) ctx.fillRect(pad + x * scale, pad + y * scale, scale, scale);
        }),
      );
      ctx.textAlign = 'center';
      lines.forEach((line, i) => {
        ctx.font = i === 0 ? '700 26px "JetBrains Mono", monospace' : '500 21px "Be Vietnam Pro", sans-serif';
        ctx.fillStyle = i === 0 ? '#0b1220' : '#4a5568';
        ctx.fillText(line, width / 2, pad + qrPx + 48 + i * 36);
      });
      const url = c.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `vietqr-${account}${currentAmount > 0 ? `-${currentAmount}` : ''}.png`;
      a.click();
      showToast('Saved VietQR PNG');
    } catch {
      showToast('Could not export QR PNG');
    }
  });
}

// ---------- Copy Email & Bank Info ----------
for (const btn of document.querySelectorAll('[data-copy]')) {
  btn.addEventListener('click', async () => {
    playClick('ui');
    const value = btn.dataset.copy;
    try {
      await navigator.clipboard.writeText(value);
      btn.classList.add('copied');
      showToast(`Copied ${value}`);
      setTimeout(() => btn.classList.remove('copied'), 1800);
    } catch {
      showToast(value);
    }
  });
}

// ---------- Command Palette (Ctrl+K, parse JSON lười khi mở) ----------
const cmdDialog = document.getElementById('cmd');
const cmdInput = document.getElementById('cmd-input');
const cmdList = document.getElementById('cmd-list');
let cmdItems = null;
let cmdFiltered = [];
let cmdActive = 0;

function ensureCmdData() {
  if (cmdItems) return cmdItems;
  const el = document.getElementById('cmd-data');
  cmdItems = el ? JSON.parse(el.textContent) : [];
  return cmdItems;
}

function runCmdItem(item) {
  playClick('ui');
  cmdDialog.close();
  if (item.href) {
    window.open(item.href, '_blank', 'noopener,noreferrer');
    return;
  }
  if (item.action === 'jump') {
    const target = document.querySelector(item.value);
    if (target?.dataset.extra === 'true' && target.hidden) {
      showAllProjects = true;
      applyWorkFilter(false);
    }
    target?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  } else if (item.action === 'theme') {
    toggleTheme();
  } else if (item.action === 'sound') {
    toggleSound();
  } else if (item.action === 'copy') {
    navigator.clipboard?.writeText(item.value).then(() => showToast(`Copied ${item.value}`)).catch(() => showToast(item.value));
  } else if (item.action === 'filter') {
    setCategoryFilter(item.value);
    document.getElementById('work')?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }
}

function renderCmdList(query = '') {
  const q = query.trim().toLowerCase();
  const all = ensureCmdData();
  cmdFiltered = q
    ? all.filter((it) => `${it.title} ${it.sub || ''} ${it.keywords || ''} ${it.group}`.toLowerCase().includes(q))
    : all;
  cmdActive = 0;
  cmdList.textContent = '';
  if (!cmdFiltered.length) {
    const empty = document.createElement('p');
    empty.className = 'cmd-empty mono';
    empty.textContent = 'No matching command or project.';
    cmdList.appendChild(empty);
    return;
  }
  let lastGroup = '';
  cmdFiltered.forEach((it, idx) => {
    if (it.group !== lastGroup) {
      lastGroup = it.group;
      const g = document.createElement('div');
      g.className = 'cmd-group';
      g.textContent = lastGroup;
      cmdList.appendChild(g);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cmd-item${idx === 0 ? ' active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.dataset.idx = String(idx);
    const title = document.createElement('span');
    title.textContent = it.title;
    const sub = document.createElement('span');
    sub.className = 'cmd-sub';
    sub.textContent = it.sub || '';
    btn.append(title, sub);
    btn.addEventListener('click', () => runCmdItem(it));
    cmdList.appendChild(btn);
  });
}

function openCmd() {
  if (!cmdDialog) return;
  playClick('ui');
  cmdInput.value = '';
  renderCmdList('');
  cmdDialog.showModal();
  cmdInput.focus();
}

for (const btn of document.querySelectorAll('[data-open-cmd]')) {
  btn.addEventListener('click', openCmd);
}

cmdInput?.addEventListener('input', () => renderCmdList(cmdInput.value));
cmdInput?.addEventListener('keydown', (e) => {
  if (!cmdFiltered.length) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    playClick('key');
    cmdActive = (cmdActive + (e.key === 'ArrowDown' ? 1 : -1) + cmdFiltered.length) % cmdFiltered.length;
    const nodes = cmdList.querySelectorAll('.cmd-item');
    nodes.forEach((n, i) => n.classList.toggle('active', i === cmdActive));
    nodes[cmdActive]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    runCmdItem(cmdFiltered[cmdActive]);
  }
});

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    cmdDialog?.open ? cmdDialog.close() : openCmd();
  }
});

// Đóng hộp thoại bằng nút X hoặc bấm ra nền ngoài.
for (const dialog of document.querySelectorAll('dialog.modal')) {
  dialog.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}

// ---------- hiện dần khi cuộn tới, tiến độ cuộn & scroll-spy thanh điều hướng ----------
const revealer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        revealer.unobserve(entry.target);
      }
    }
  },
  { rootMargin: '0px 0px -8% 0px' },
);
document.querySelectorAll('.reveal').forEach((el) => revealer.observe(el));

const nav = document.querySelector('.nav');
const sentinel = document.querySelector('.hero');
if (nav && sentinel) {
  new IntersectionObserver(([entry]) => nav.classList.toggle('scrolled', entry.boundingClientRect.top < -10), {
    threshold: [0, 0.98],
  }).observe(sentinel);
}

if (nav) {
  let scrollRaf = 0;
  const updateProgress = () => {
    scrollRaf = 0;
    const max = document.documentElement.scrollHeight - innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    nav.style.setProperty('--scroll', ratio.toFixed(4));
  };
  addEventListener(
    'scroll',
    () => {
      if (!scrollRaf) scrollRaf = requestAnimationFrame(updateProgress);
    },
    { passive: true },
  );
  updateProgress();
}

const navLinks = new Map([...document.querySelectorAll('[data-nav]')].map((a) => [a.dataset.nav, a]));
const sections = [...document.querySelectorAll('section[id]')].filter((s) => navLinks.has(s.id));
if (sections.length) {
  const spy = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          for (const [id, link] of navLinks) link.classList.toggle('active', id === entry.target.id);
        }
      }
    },
    { rootMargin: '-30% 0px -60% 0px' },
  );
  sections.forEach((s) => spy.observe(s));
}
