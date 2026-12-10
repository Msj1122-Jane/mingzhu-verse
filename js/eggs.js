/* 彩蛋道具：config.js 里热区写了 prop 的，就在手办旁边摆一个小道具，戳它会放配音。
   每个道具返回 { root, tick(t), play() }；play 在被戳时触发一小段动作。 */
import * as THREE from 'three';
import { canvasTexture } from './figure.js';

export const EGG_TEXT = '折耳根检测到珠善之水手歌单跑调预警《》…';
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const add = (g, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
const face = (w, h, draw, size = 512) => new THREE.MeshBasicMaterial({ map: canvasTexture(size, Math.round(size * h / w), draw), transparent: true, side: THREE.DoubleSide, toneMapped: false });
const text = (g, s, x, y, px, color) => { g.fillStyle = color; g.font = `700 ${px}px "MZ Round",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };

const MAKE = {
  /* 折耳根警报牌 */
  zheergen(g) {
    add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.5, 12), mat(0xffffff), 0, 0.25, 0);
    const b = add(g, new THREE.PlaneGeometry(0.5, 0.4), face(0.5, 0.4, (c, w, h) => {
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 80); c.fill();
      c.fillStyle = '#ff5f6d'; c.beginPath(); c.roundRect(26, 26, w - 52, h - 52, 62); c.fill();
      text(c, '检测到', w / 2, h * 0.31, 66, '#fff'); text(c, '折耳根', w / 2, h * 0.63, 124, '#fff');
    }), 0, 0.62, 0.02);
    return { tick: (t, k) => { b.rotation.z = Math.sin(t * 22) * 0.14 * k; b.scale.setScalar(1 + k * 0.12); } };
  },
  /* 折扇 */
  fan(g) {
    const R = 0.42, a0 = Math.PI * 0.12, a1 = Math.PI * 0.76;
    const paper = add(g, new THREE.RingGeometry(0.15, R, 48, 1, a0, a1), face(1, 1, (c, w, h) => {
      c.fillStyle = '#fff6e4'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#e9d3ad'; c.lineWidth = 4;
      for (let i = 0; i <= 12; i++) { const a = a0 + (a1 * i) / 12; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * w, h / 2 - Math.sin(a) * h); c.stroke(); }
      [['珠', 2.16], ['善', 1.571], ['之', 0.98]].forEach(([s, a]) => {
        c.save(); c.translate(w / 2 + Math.cos(a) * w * 0.345, h / 2 - Math.sin(a) * h * 0.345); c.rotate(Math.PI / 2 - a); text(c, s, 0, 0, 100, '#26307a'); c.restore();
      });
    }));
    const ribs = new THREE.Group(); g.add(ribs);
    for (let i = 0; i <= 6; i++) {
      const a = a0 + (a1 * i) / 6, side = i === 0 || i === 6;
      const r = add(ribs, new THREE.BoxGeometry(side ? 0.43 : 0.17, side ? 0.022 : 0.012, 0.012), mat(0x9a5b34), Math.cos(a) * (side ? 0.215 : 0.085), Math.sin(a) * (side ? 0.215 : 0.085), -0.006);
      r.rotation.z = a;
    }
    add(g, new THREE.SphereGeometry(0.022, 16, 12), mat(0xffbf4d));
    return { tick: (t, k) => { g.rotation.z = g.userData.rz + Math.sin(t * 1.3) * 0.03 + Math.sin(t * 9) * 0.16 * k; paper.position.z = 0; } };
  },
  /* 食堂送的橘子 */
  orange(g) {
    const o = new THREE.Group(); g.add(o);
    add(o, new THREE.SphereGeometry(0.13, 32, 24), mat(0xff9226, { roughness: 0.5 })).scale.y = 0.92;
    add(o, new THREE.CylinderGeometry(0.008, 0.011, 0.04, 8), mat(0x5b7a35), 0, 0.13, 0);
    const leaf = add(o, new THREE.SphereGeometry(0.05, 16, 10), mat(0x5fb04a), 0.05, 0.14, 0);
    leaf.scale.set(1, 0.16, 0.5); leaf.rotation.z = 0.35;
    return { tick: (t, k) => { o.position.y = Math.abs(Math.sin(t * 7)) * 0.16 * k; o.rotation.z = Math.sin(t * 7) * 0.3 * k; } };
  },
  /* 《水手》歌单 */
  song(g) {
    const b = add(g, new THREE.PlaneGeometry(0.46, 0.3), face(0.46, 0.3, (c, w, h) => {
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 70); c.fill();
      text(c, '《水手》', w / 2, h * 0.36, 104, '#26307a');
      c.fillStyle = '#ffbf4d'; c.beginPath(); c.roundRect(w * 0.2, h * 0.6, w * 0.6, h * 0.24, 40); c.fill();
      text(c, '跑调预警', w / 2, h * 0.725, 52, '#26307a');
    }));
    return { tick: (t, k) => { b.position.y = Math.sin(t * 1.5) * 0.015; b.rotation.z = Math.sin(t * 6) * 0.12 * k; } };
  },
  /* 脑洞气泡 */
  bubble(g) {
    const m = mat(0xffffff, { emissive: 0x8fa2ff, emissiveIntensity: 0.18 });
    const c = new THREE.Group(); g.add(c);
    [[0, 0, 0.15], [-0.15, -0.02, 0.11], [0.15, -0.02, 0.12], [-0.07, 0.09, 0.11], [0.08, 0.09, 0.11]].forEach(([x, y, r]) => add(c, new THREE.SphereGeometry(r, 24, 18), m, x, y, 0));
    const dots = [-0.09, 0, 0.09].map((x) => add(c, new THREE.SphereGeometry(0.024, 14, 10), mat(0x26307a), x, 0.01, 0.15));
    add(g, new THREE.SphereGeometry(0.045, 16, 12), m, 0.17, -0.2, 0.02); add(g, new THREE.SphereGeometry(0.027, 14, 10), m, 0.23, -0.29, 0.03);
    return { tick: (t, k) => { c.scale.setScalar(1 + Math.sin(t * 2) * 0.02 + k * 0.15); dots.forEach((d, i) => { d.position.y = 0.01 + Math.max(0, Math.sin(t * 5 - i * 0.8)) * 0.035; }); } };
  },
  /* 抢来的麦克风 */
  mic(g) {
    const m = new THREE.Group(); g.add(m);
    add(m, new THREE.CylinderGeometry(0.042, 0.028, 0.27, 24), mat(0x26307a), 0, 0, 0);
    add(m, new THREE.TorusGeometry(0.052, 0.014, 12, 28), mat(0xffbf4d), 0, 0.14, 0).rotation.x = Math.PI / 2;
    add(m, new THREE.SphereGeometry(0.082, 28, 20), mat(0xe9ecf8, { metalness: 0.35, roughness: 0.45 }), 0, 0.2, 0);
    const n = [['♪', 0.16, '#ee6f4c'], ['♫', -0.15, '#466abb']].map(([c, x, col]) => { const o = add(g, new THREE.PlaneGeometry(0.16, 0.16), face(1, 1, (k, w, h) => { k.fillStyle = col; k.font = `700 ${w * 0.8}px "Apple Symbols","Segoe UI Symbol",sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(c, w / 2, h / 2); }, 128), x, 0.3, 0.04); o.castShadow = false; return o; });
    return { tick: (t, k) => { m.rotation.z = -0.35 + Math.sin(t * 1.4) * 0.05 + Math.sin(t * 12) * 0.22 * k; n.forEach((o, i) => { const p = (t * 0.5 + i * 0.5) % 1; o.position.y = 0.2 + p * 0.3; o.scale.setScalar(Math.max(0.001, Math.sin(p * Math.PI) * (0.6 + k * 0.6))); }); } };
  },
  /* 半雨半晴的云：戳一下就放晴 */
  cloud(g) {
    const wet = new THREE.Color(0x93a5d8), dry = new THREE.Color(0xffffff);
    const m = mat(0x93a5d8), sunM = mat(0xffc23d, { emissive: 0xffa91f, emissiveIntensity: 0.45 }), rainM = mat(0x46c8ff, { emissive: 0x1f9fe0, emissiveIntensity: 0.4 });
    const sun = add(g, new THREE.SphereGeometry(0.12, 24, 18), sunM, 0.12, 0.1, -0.08);
    [[0, 0, 0.12], [-0.13, -0.02, 0.09], [0.13, -0.03, 0.09], [-0.05, 0.07, 0.09]].forEach(([x, y, r]) => add(g, new THREE.SphereGeometry(r, 24, 18), m, x, y, 0));
    const rain = [-0.12, -0.04, 0.04, 0.12].map((x) => add(g, new THREE.CapsuleGeometry(0.01, 0.04, 4, 8), rainM, x, -0.2, 0));
    let clear = 0, sunny = false;
    return {
      play() { sunny = true; },
      tick(t) {
        clear += ((sunny ? 1 : 0) - clear) * 0.06;
        m.color.lerpColors(wet, dry, clear);
        sun.position.set(0.12 + clear * 0.05, 0.1 + clear * 0.12, -0.08); sun.scale.setScalar(1 + clear * 0.45);
        rain.forEach((d, i) => { const p = (t * 1.3 + i * 0.27) % 1; d.position.y = -0.13 - p * 0.2; d.scale.setScalar(Math.max(0.001, (1 - clear) * Math.sin(p * Math.PI))); });
      },
    };
  },
};

export function makeEgg({ type, at, s = 1, ry = 0, rz = 0 }) {
  const root = new THREE.Group();
  root.name = `egg-${type}`;
  root.userData.rz = rz;
  const egg = MAKE[type](root);
  root.position.set(...at); root.scale.setScalar(s); root.rotation.set(0, ry, rz);
  let kick = 0, last = 0;
  return {
    root,
    play() { kick = 1; egg.play?.(); },
    tick(t) { kick *= Math.exp(-Math.min(0.1, Math.max(0, t - last)) * 1.6); last = t; egg.tick(t, kick); },
  };
}
