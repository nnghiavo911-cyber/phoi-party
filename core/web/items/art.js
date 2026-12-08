// Bộ công cụ vẽ dùng chung cho mọi vật phẩm — style Retro Western Cartoon.
// Viền mực vừa phải, đổ bóng bằng mảng màu (cel shading), grain nhẹ.

export const P = {
  cream: '#F2E4C9',
  ink: '#29241F',
  rust: '#B94332',
  gold: '#D5A044',
  teal: '#648B83',
  leather: '#795139',
};

// các sắc độ suy ra từ bảng màu gốc (chỉ pha sáng/tối, không thêm màu mới)
export const S = {
  creamLight: '#FBF4E4',
  creamShade: '#DCC7A0',
  creamDeep: '#C4AB80',
  rustLight: '#D7644C',
  rustDark: '#8C3226',
  goldLight: '#EBC678',
  goldDark: '#A9792E',
  tealLight: '#93B3AA',
  tealDark: '#476660',
  leatherLight: '#9A6C4D',
  leatherDark: '#573A29',
  ash: '#A39B8E',
  ashLight: '#CBC3B5',
  ashDark: '#6F675C',
  emberHot: '#FFD58A',
  ember: '#F08A3E',
};

export const FONT = '"Rockwell Extra Bold", "Rockwell", "American Typewriter", "Georgia", serif';

export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// ------------------------------------------------------------------ grain
const grainCache = new WeakMap();
function grainCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = 192;
  const g = c.getContext('2d');
  const img = g.createImageData(192, 192);
  // nhiễu hạt mịn + vài đốm to hơn như mực in cũ
  for (let i = 0; i < img.data.length; i += 4) {
    const r = Math.random();
    if (r < 0.16) { img.data[i] = 41; img.data[i + 1] = 36; img.data[i + 2] = 31; img.data[i + 3] = 40 + Math.random() * 70; }
    else if (r > 0.9) { img.data[i] = 251; img.data[i + 1] = 244; img.data[i + 2] = 228; img.data[i + 3] = 30 + Math.random() * 60; }
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = 'rgba(41,36,31,.22)';
  for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(Math.random() * 192, Math.random() * 192, rand(0.6, 1.6), 0, 6.283); g.fill(); }
  return c;
}
export function grainPattern(g) {
  let p = grainCache.get(g);
  if (!p) { p = g.createPattern(grainCanvas(), 'repeat'); grainCache.set(g, p); }
  return p;
}
/** Phủ grain lên vùng `path` (một Path2D hoặc hàm vẽ path). */
export function grain(g, path, alpha = 0.55, scale = 1) {
  g.save();
  if (path instanceof Path2D) g.clip(path); else { g.beginPath(); path(g); g.clip(); }
  g.globalAlpha = alpha;
  g.fillStyle = grainPattern(g);
  const m = g.getTransform();
  // giữ hạt grain cỡ cố định trên màn hình dù vật phẩm được phóng to
  const sx = Math.hypot(m.a, m.b) || 1;
  g.scale(scale / sx, scale / sx);
  g.fillRect(-6000, -6000, 12000, 12000);
  g.restore();
}

export function ink(g, width, color = P.ink) {
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

// ------------------------------------------------------------------ ống phối cảnh (điếu thuốc, cổ bóng…)
/**
 * Ống tròn nhìn theo phối cảnh: đầu gần P0 (bán kính R0, to vì gần mắt) tới
 * đầu xa P1 (R1). Nội suy đúng phối cảnh: độ sâu z ~ 1/R tuyến tính theo t.
 */
export function tube(P0, R0, P1, R1, fore = 0.34) {
  const dx = P1.x - P0.x, dy = P1.y - P0.y;
  const L = Math.hypot(dx, dy) || 1;
  const d = { x: dx / L, y: dy / L };
  const n = { x: -d.y, y: d.x };
  const R = (t) => 1 / ((1 - t) / R0 + t / R1);
  const at = (t) => {
    const r = R(t);
    return { x: ((1 - t) * P0.x / R0 + t * P1.x / R1) * r, y: ((1 - t) * P0.y / R0 + t * P1.y / R1) * r, r };
  };
  /** điểm trên vòng tròn mặt cắt tại t; k = cos(góc) ∈ [-1,1] ngang thân, side=+1 nửa gần mắt */
  const ring = (t, k, side = 1) => {
    const c = at(t);
    const kk = clamp(k, -1, 1);
    const s = Math.sqrt(1 - kk * kk) * side;
    return { x: c.x + n.x * c.r * kk - d.x * c.r * fore * s, y: c.y + n.y * c.r * kk - d.y * c.r * fore * s };
  };
  /** path dải từ t0..t1, phần ngang thân k0..k1 (biên là cung elip — trông tròn khối) */
  const band = (g, t0, t1, k0 = -1, k1 = 1, steps = 10) => {
    for (let i = 0; i <= steps; i++) {
      const k = k0 + (k1 - k0) * (i / steps);
      const p = ring(t0, k);
      if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    }
    for (let i = 0; i <= steps; i++) {
      const k = k1 + (k0 - k1) * (i / steps);
      const p = ring(t1, k);
      g.lineTo(p.x, p.y);
    }
    g.closePath();
  };
  /** cung mặt cắt (đường viền vòng) tại t */
  const arc = (g, t, k0 = -1, k1 = 1, jag = 0, seed = 0) => {
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const k = k0 + (k1 - k0) * (i / steps);
      const p = ring(t, k);
      const j = jag ? Math.sin(i * 2.7 + seed) * jag + Math.sin(i * 5.3 + seed * 2) * jag * 0.5 : 0;
      if (i === 0) g.moveTo(p.x + d.x * j, p.y + d.y * j); else g.lineTo(p.x + d.x * j, p.y + d.y * j);
    }
  };
  /** elip đầu ống tại t (thấy được toàn bộ mặt cắt) */
  const cap = (g, t, scale = 1) => {
    const c = at(t);
    const ang = Math.atan2(n.y, n.x);
    g.ellipse(c.x, c.y, c.r * scale, c.r * fore * scale, ang, 0, Math.PI * 2);
  };
  /** điểm trong toạ độ thân ống (t dọc, k ngang) — để vẽ hoa văn theo phối cảnh */
  const point = (t, k) => { const c = at(t); return { x: c.x + n.x * c.r * k, y: c.y + n.y * c.r * k, r: c.r }; };
  return { at, R, ring, band, arc, cap, point, d, n, fore };
}

// ------------------------------------------------------------------ chữ comic
export function comicBurst(g, x, y, r, spikes = 12, fill = P.gold, rot = 0) {
  g.save();
  g.translate(x, y); g.rotate(rot);
  g.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const rr = i % 2 ? r * 0.72 : r * (1 + ((i * 7) % 5) * 0.03);
    const px = Math.cos(a) * rr * 1.25, py = Math.sin(a) * rr;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill; g.fill();
  ink(g, Math.max(2, r * 0.07));
  g.restore();
}

export function comicText(g, text, x, y, size, { fill = P.cream, stroke = P.ink, rot = 0, shadow = true } = {}) {
  g.save();
  g.translate(x, y); g.rotate(rot);
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (shadow) { g.fillStyle = stroke; g.fillText(text, size * 0.06, size * 0.08); }
  g.strokeStyle = stroke; g.lineWidth = Math.max(2, size * 0.14);
  g.strokeText(text, 0, 0);
  g.fillStyle = fill; g.fillText(text, 0, 0);
  g.restore();
}

/** Mũ cao bồi — logo, icon menu bar. */
export function hat(g, x, y, w, { fill = P.leather, band = P.rust, line = P.ink, light = S.leatherLight } = {}) {
  const s = w / 64;
  g.save();
  g.translate(x - 32 * s, y - 20 * s); g.scale(s, s);
  g.lineJoin = 'round';
  const brim = new Path2D('M3 27 C 8 35, 56 35, 61 27 C 63 24, 59 21.5, 54.5 24.5 C 47 29, 17 29, 9.5 24.5 C 5 21.5, 1 24, 3 27 Z');
  const crown = new Path2D('M17.5 25.5 C 16 15, 19.5 5, 26 5 C 29 5, 30 8.5, 32 8.5 C 34 8.5, 35 5, 38 5 C 44.5 5, 48 15, 46.5 25.5 C 40 28, 24 28, 17.5 25.5 Z');
  const bandP = new Path2D('M18.2 20.5 C 25 23.2, 39 23.2, 45.8 20.5 L 46.5 25.5 C 40 28, 24 28, 17.5 25.5 Z');
  g.fillStyle = fill; g.fill(brim); g.fill(crown);
  g.fillStyle = light; g.fill(new Path2D('M21 21 C 20.5 13, 22.5 7.5, 26 7 C 24.5 10, 23.8 15, 24 22 Z'));
  g.fillStyle = band; g.fill(bandP);
  g.strokeStyle = line; g.lineWidth = 2.6;
  g.stroke(brim); g.stroke(crown); g.stroke(bandP);
  g.restore();
}
