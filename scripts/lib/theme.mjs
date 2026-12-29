// Bảng màu chung cho mọi ảnh và trang web: Steel & Ice-Cyan đồng bộ với logo Wyatt.
// Mỗi SVG tự đổi sáng/tối theo cài đặt máy của người xem (prefers-color-scheme).

export const THEMES = {
  dark: {
    bg: '#0B0B0F',
    surface: '#11141B',
    raised: '#181D27',
    edge: '#050608',
    line: '#252C3A',
    text: '#E6ECF5',
    muted: '#8B96A8',
    faint: '#3A4456',
    accent: '#38BDF8',
    accentSoft: '#0EA5E9',
    accentDeep: '#0E273B',
    steelHi: '#DCE3EE',
    steelMid: '#7B8798',
    steelLo: '#2E3644',
  },
  light: {
    bg: '#F4F7FA',
    surface: '#FFFFFF',
    raised: '#F8FAFC',
    edge: '#B9C4D2',
    line: '#D7E0EB',
    text: '#0B1220',
    muted: '#526074',
    faint: '#A8B5C7',
    accent: '#0284C7',
    accentSoft: '#0EA5E9',
    accentDeep: '#E0F2FE',
    steelHi: '#334155',
    steelMid: '#64748B',
    steelLo: '#94A3B8',
  },
};

const toVars = (t) =>
  Object.entries(t)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';');

export function themeCss() {
  return `:root{${toVars(THEMES.dark)}}@media (prefers-color-scheme:light){:root{${toVars(THEMES.light)}}}`;
}

// Trộn màu theo tỉ lệ, để các lớp đùn khối 3D chuyển dần giữa hai tông.
export const mix = (a, b, pct) => `color-mix(in srgb,var(--${a}) ${pct}%,var(--${b}))`;
