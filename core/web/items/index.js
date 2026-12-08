// Danh mục vật phẩm. Thêm vật phẩm mới: tạo file theo mẫu cigarette.js rồi đăng ký ở đây.
import { cigarette } from './cigarette.js';
import { oxygen } from './oxygen.js';
import { balloon } from './balloon.js';
import { P, rand } from './art.js';

export const ITEMS = { smoke: cigarette, oxygen, balloon };
export const ORDER = ['smoke', 'oxygen', 'balloon'];

// cảm xúc (payload cũ dùng emoji) -> chữ comic, không dùng emoji làm hình
const REACT = {
  '👋': { text: 'CHÀO!', fill: P.gold },
  '😂': { text: 'HA HA!', fill: P.cream },
  '❤️': { text: 'THƯƠNG!', fill: P.cream, heart: true },
  '🔥': { text: 'CHÁY!', fill: P.rust },
};

export function receive(stage, payload, from) {
  const kind = payload && payload.kind;
  if (ITEMS[kind === 'smoke' ? 'smoke' : kind]?.receive) return ITEMS[kind].receive(stage, payload, from);
  if (kind === 'react') {
    const r = REACT[payload.emoji] || { text: 'Ê!', fill: P.gold };
    const { w, h } = stage;
    stage.fx.comics.add('burst', w * rand(0.3, 0.7), h * rand(0.35, 0.6), { text: r.text, size: h * 0.075, life: 1.8, fill: r.fill, color: r.fill === P.cream ? P.rust : P.cream });
    for (let i = 0; i < 7; i++) {
      stage.fx.comics.add(r.heart ? 'heart' : 'star', w * rand(0.2, 0.8), h * rand(0.6, 0.95), { size: h * rand(0.025, 0.045), life: rand(1.6, 2.4), vy: -h * rand(0.08, 0.18), spin: rand(-2, 2), fill: P.gold });
    }
    if (!stage.muted) stage.sfx.blip(900, 0.08, 0.06);
    stage.toast(`${from.name}: ${r.text}`, 'react');
  }
}
