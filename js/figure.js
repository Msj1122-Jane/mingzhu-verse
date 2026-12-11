/* 程序化占位手办：同一个素体（Q 版脸、低马尾、银框方眼镜），按盒子换装、换道具、换姿势。
   团队交付 .glb 后，stage.js 会优先加载模型，这里只作为兜底。 */
import * as THREE from 'three';

const TAU = Math.PI * 2;

/* ---------- 材质体系：两个世界是两种“物质” ---------- */
/* 赛博系列的发光色，可由页面改写（发布页用霓虹红） */
let ACCENT = 0xd4ff3f;
export function setFigureAccent(hex) { ACCENT = hex; }
const accentRGBA = (a) => { const c = new THREE.Color(ACCENT); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };

export function materialKit(world) {
  if (world === 'cyber') {
    // 亮色软胶：颜色干净，反光收着
    const pvc = (color, rough = 0.32) => new THREE.MeshPhysicalMaterial({
      color, roughness: rough, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.4,
    });
    return {
      skin: new THREE.MeshPhysicalMaterial({ color: 0xf4d0bb, roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4, sheen: 0.4, sheenColor: new THREE.Color(0xffd9c4) }),
      hair: new THREE.MeshPhysicalMaterial({ color: 0x232433, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
      cloth: pvc(0x1a1c20, 0.45),
      cloth2: pvc(0x2b2f36, 0.4),
      shoe: pvc(0x26307a, 0.5),
      eye: new THREE.MeshBasicMaterial({ color: 0x0b0c0e }),
      shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      blush: new THREE.MeshBasicMaterial({ color: 0xff8f86, transparent: true, opacity: 0.32, depthWrite: false }),
      metal: new THREE.MeshPhysicalMaterial({ color: 0xd6dae0, metalness: 1, roughness: 0.18 }),
      lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.14, depthWrite: false }),
      glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(ACCENT).multiplyScalar(1.5), toneMapped: false }),
      glowSoft: new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
      white: new THREE.MeshBasicMaterial({ color: 0xe8f2ff, toneMapped: false }),
      dark: pvc(0x26307a, 0.5),
      prop: pvc(0x8fa2ff, 0.5),
    };
  }
  // 2036：哑光黏土 / 微缩模型质感
  const clay = (color, rough = 0.88) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  return {
    skin: clay(0xeccab3, 0.78),
    hair: clay(0x2c221d, 0.7),
    cloth: clay(0xd9d2c4),
    cloth2: clay(0x8c6f5a),
    shoe: clay(0x3b3430),
    eye: new THREE.MeshBasicMaterial({ color: 0x2a211c }),
    shine: new THREE.MeshBasicMaterial({ color: 0xfffaf2 }),
    blush: new THREE.MeshBasicMaterial({ color: 0xe5785e, transparent: true, opacity: 0.28, depthWrite: false }),
    metal: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.85, roughness: 0.32 }),
    lens: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.12, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0xe2512a }),
    glowSoft: new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.3, depthWrite: false }),
    white: clay(0xfaf6ee, 0.8),
    dark: clay(0x2e2a27, 0.7),
    prop: clay(0xb9a58c),
  };
}

const OUTFITS = {
  'cyber-listen': { cloth: 0xf3f5ff, cloth2: 0x35b6f0 },
  'cyber-eat': { cloth: 0xff8663, cloth2: 0xfff1dc },
  'cyber-speak': { cloth: 0xffc341, cloth2: 0x3346c9 },
  'cyber-ssr': { cloth: 0xf3f5ff, cloth2: 0x2fc792 },
  'y2036-listen': { cloth: 0x6e7f73, cloth2: 0xd9cdb8 },
  'y2036-eat': { cloth: 0xd98b4a, cloth2: 0xece3d2 },
  'y2036-speak': { cloth: 0x2f3a4f, cloth2: 0xf1ece2 },
  'y2036-ssr': { cloth: 0xa9b8a0, cloth2: 0xe9dfcc },
};

/* 手臂姿势：[前后 rx, 外展 rz]，负 rx 为向前抬 */
const POSES = {
  'cyber-listen': { l: [-0.55, 0.12], r: [-0.55, -0.12], tilt: 0.12 },
  'cyber-eat': { l: [-1.05, 0.42], r: [-1.05, -0.42], tilt: -0.08, sleep: true },
  'cyber-speak': { l: [-0.55, 0.25], r: [-1.5, -0.12], tilt: -0.05 },
  'cyber-ssr': { l: [0.1, 0.35], r: [-2.55, -0.25], tilt: 0.06 },
  'y2036-listen': { l: [-0.75, 0.2], r: [-0.95, -0.28], tilt: 0.1 },
  'y2036-eat': { l: [-1.05, 0.36], r: [-1.05, -0.36], tilt: -0.1, smile: true },
  'y2036-speak': { l: [-0.9, 0.3], r: [-0.45, -0.55], tilt: 0 },
  'y2036-ssr': { l: [-0.95, 0.42], r: [-0.95, -0.42], tilt: 0.14, smile: true },
};

/* ---------- 小工具 ---------- */
export const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (rt, rb, h, mat, x, y, z, seg = 32) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
const sph = (r, mat, x, y, z, seg = 32) => mesh(new THREE.SphereGeometry(r, seg, Math.max(12, seg / 2)), mat, x, y, z);

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.canvas = c;
  t.userData.ctx = g;
  return t;
}

/* ---------- 素体 ---------- */
/* 韩明珠的长相。“测测我”会传入另一套，捏出访客自己的小人 */
const MINGZHU = { hair: 'low', fringe: 'full', glasses: 'silver' };
export function buildBody(pose, M, look = MINGZHU) {
  const g = new THREE.Group();
  g.name = 'body';

  // 腿与鞋
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CapsuleGeometry(0.095, 0.2, 6, 16), M.cloth2, s * 0.11, 0.2, 0));
    const shoe = sph(0.11, M.shoe, s * 0.11, 0.06, 0.035);
    shoe.scale.set(1, 0.62, 1.35);
    g.add(shoe);
  }

  // A 字躯干（卫衣 / 外套）
  const torsoPts = [
    [0.0, 0.3], [0.3, 0.33], [0.315, 0.4], [0.29, 0.6], [0.25, 0.78], [0.19, 0.88], [0.1, 0.93], [0.0, 0.94],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = mesh(new THREE.LatheGeometry(torsoPts, 48), M.cloth);
  g.add(torso);
  // 领口与衣摆细节
  const hem = mesh(new THREE.TorusGeometry(0.305, 0.022, 10, 48), M.cloth2, 0, 0.345, 0);
  hem.rotation.x = Math.PI / 2;
  g.add(hem);
  g.add(cyl(0.085, 0.1, 0.1, M.skin, 0, 0.95, 0));

  // 手臂：以肩为轴心，方便摆姿势、挂道具
  const arms = {};
  for (const [side, s] of [['l', -1], ['r', 1]]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.25, 0.83, 0);
    const upper = mesh(new THREE.CapsuleGeometry(0.072, 0.24, 6, 14), M.cloth, 0, -0.17, 0);
    arm.add(upper);
    const cuff = mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20), M.cloth2, 0, -0.31, 0);
    cuff.rotation.x = Math.PI / 2;
    arm.add(cuff);
    arm.add(sph(0.072, M.skin, 0, -0.37, 0, 20));
    const hand = new THREE.Object3D();
    hand.position.set(0, -0.4, 0);
    arm.add(hand);
    arm.rotation.set(pose[side][0], 0, pose[side][1]);
    g.add(arm);
    arms[side] = { arm, hand };
  }

  // 头
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 1.3, 0);
  head.rotation.z = pose.tilt;
  g.add(head);
  const skull = sph(0.4, M.skin, 0, 0, 0, 48);
  skull.scale.set(1.06, 0.96, 1);
  head.add(skull);

  buildHair(head, M, look);

  // 脸：眼睛、高光、腮红、嘴
  for (const s of [-1, 1]) {
    if (pose.sleep || pose.smile) {
      const arc = mesh(new THREE.TorusGeometry(0.045, 0.011, 6, 18, Math.PI), M.eye, s * 0.135, -0.03, 0.385);
      arc.rotation.z = pose.sleep ? Math.PI : 0;
      head.add(arc);
    } else {
      const eye = sph(0.047, M.eye, s * 0.135, -0.03, 0.375, 20);
      eye.scale.set(0.9, 1.3, 0.5);
      head.add(eye);
      head.add(sph(0.014, M.shine, s * 0.135 + 0.014, 0.0, 0.398, 10));
    }
    const blush = mesh(new THREE.CircleGeometry(0.055, 24), M.blush, s * 0.235, -0.12, 0.33);
    blush.lookAt(s * 0.235 * 3, -0.12, 1.2);
    blush.castShadow = false;
    head.add(blush);
  }
  const mouth = mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 14, Math.PI), M.eye, 0, -0.15, 0.385);
  mouth.rotation.z = Math.PI;
  head.add(mouth);

  buildGlasses(head, M, look.glasses);

  return { group: g, head, arms, pose };
}

/* 头发。low 是她的低马尾；其余给访客用：short 短发 / bob 齐耳 / long 披肩 / tail 高马尾 / bun 丸子头 / curly 卷发 */
function buildHair(head, M, { hair, fringe }) {
  const shell = (phi, len, t0, t1, rr = 0.434) => { const m = mesh(new THREE.SphereGeometry(rr, 48, 24, phi, len, t0, t1), M.hair, 0, 0.008, 0); m.scale.set(1.06, 0.98, 1.02); head.add(m); return m; };
  const roll = (rr, len, x, y, z, rx = 0, rz = 0) => { const m = mesh(new THREE.CapsuleGeometry(rr, len, 8, 18), M.hair, x, y, z); m.rotation.set(rx, 0, rz); head.add(m); return m; };
  const ball = (rr, x, y, z, mt = M.hair) => { const m = sph(rr, mt, x, y, z, 20); head.add(m); return m; };
  // 发帽 + 后脑 + 两侧补到鬓角：正面看不到头皮
  const drop = { short: 0.6, bob: 0.82, long: 0.82 }[hair] ?? 0.78;
  const side = { short: 0.5, bob: 0.72, long: 0.72, tail: 0.54, bun: 0.54 }[hair] ?? 0.6;
  const cap = mesh(new THREE.SphereGeometry(0.43, 48, 24, 0, TAU, 0, Math.PI * 0.36), M.hair, 0, 0.012, 0);
  cap.scale.set(1.06, 0.98, 1.02); head.add(cap);
  const back = mesh(new THREE.SphereGeometry(0.432, 48, 24, Math.PI, Math.PI, 0, Math.PI * drop), M.hair, 0, 0, -0.01);
  back.scale.set(1.06, 0.97, 1.03); head.add(back);
  for (const a of [Math.PI - 0.62, -0.3]) shell(a, 0.92, 0, Math.PI * side).position.y = 0.006;
  // 刘海：一整片贴合额头，边缘干净
  if (fringe === 'full') { const f = shell(Math.PI / 2 - 1.0, 2.0, Math.PI * 0.2, Math.PI * 0.24, 0.438); f.position.set(0, 0.012, 0.004); }
  else if (fringe === 'side') { const f = shell(Math.PI / 2 - 0.98, 1.96, Math.PI * 0.16, Math.PI * 0.21, 0.442); f.position.set(0.012, 0.03, 0.004); f.rotation.z = -0.24; }

  if (hair === 'low') {
    for (const s of [-1, 1]) roll(0.055, 0.22, s * 0.39, -0.08, 0.06, 0, s * 0.12);
    ball(0.055, 0, -0.27, -0.33, M.cloth2);
    roll(0.085, 0.26, 0, -0.45, -0.39, 0.28);
    ball(0.07, 0, -0.62, -0.45).scale.set(0.9, 1.3, 0.9);
  } else if (hair === 'short') {
    // 头顶几撮往上翘的短发
    [[-0.17, 0.37, 0.06, 0.95, 0.12], [0.0, 0.42, 0.05, 1.15, 0.14], [0.16, 0.39, 0.04, 1.35, 0.13], [0.06, 0.4, -0.14, 1.1, 0.15]].forEach(([x, y, z, rz, r]) => { const m = mesh(new THREE.ConeGeometry(r, 0.3, 24, 6), M.hair, x, y, z); m.rotation.z = rz - 1.5; m.scale.z = 1.25; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + 0.15) / 0.3; p.setX(i, p.getX(i) + k * k * 0.13); } m.geometry.computeVertexNormals(); head.add(m); });
    for (const s of [-1, 1]) roll(0.035, 0.08, s * 0.405, -0.03, 0.08);
  } else if (hair === 'bob') {
    for (const s of [-1, 1]) { const m = roll(0.1, 0.26, s * 0.4, -0.16, -0.02, 0, s * 0.08); m.scale.z = 1.7; }
    const m = roll(0.1, 0.46, 0, -0.27, -0.27, 0, Math.PI / 2); m.scale.z = 1.4;
  } else if (hair === 'long') {
    for (const s of [-1, 1]) { const m = roll(0.095, 0.6, s * 0.4, -0.34, -0.02, 0, s * 0.05); m.scale.z = 1.5; }
    const m = roll(0.27, 0.46, 0, -0.42, -0.27, 0.04); m.scale.z = 0.5;
  } else if (hair === 'tail') {
    for (const s of [-1, 1]) roll(0.035, 0.12, s * 0.41, -0.05, 0.1, 0, s * 0.08);
    ball(0.07, 0.17, 0.36, -0.22, M.cloth2);
    roll(0.11, 0.16, 0.31, 0.38, -0.27, 0, 1.0);
    roll(0.1, 0.34, 0.5, 0.13, -0.28, 0, 0.22);
    ball(0.075, 0.55, -0.12, -0.27).scale.set(0.9, 1.5, 0.9);
  } else if (hair === 'bun') {
    for (const s of [-1, 1]) roll(0.035, 0.12, s * 0.41, -0.05, 0.1, 0, s * 0.08);
    ball(0.17, 0, 0.5, -0.06);
    const t = mesh(new THREE.TorusGeometry(0.1, 0.03, 10, 28), M.cloth2, 0, 0.4, -0.04); t.rotation.x = Math.PI / 2; head.add(t);
  } else if (hair === 'curly') {
    for (let i = 0; i < 64; i++) {                // 在头上均匀撒一圈小卷，让开脸
      const y = 1 - (i / 63) * 1.5, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (z > 0.15 && y < 0.5) continue;
      ball(0.115 + (i % 3) * 0.012, x * 0.43, y * 0.4 + 0.02, z * 0.41);
    }
  }
}

/* 眼镜：silver 银框方形（她在所有宇宙都不变的识别点）/ black 黑框方形 / round 圆框 / none 不戴 */
function buildGlasses(head, M, kind) {
  if (!kind || kind === 'none') return;
  const glasses = new THREE.Group();
  glasses.position.set(0, -0.03, 0.415);
  const t = kind === 'black' ? 0.022 : 0.016, F = kind === 'black' ? new THREE.MeshStandardMaterial({ color: 0x1b1c24, roughness: 0.4 }) : M.metal;
  for (const s of [-1, 1]) {
    const cx = s * 0.135, w = 0.2, h = 0.15;
    if (kind === 'round') glasses.add(mesh(new THREE.TorusGeometry(0.096, 0.0085, 10, 40), F, cx, 0, 0));
    else {
      glasses.add(box(w, t, t, F, cx, h / 2, 0));
      glasses.add(box(w, t, t, F, cx, -h / 2, 0));
      glasses.add(box(t, h + t, t, F, cx - w / 2, 0, 0));
      glasses.add(box(t, h + t, t, F, cx + w / 2, 0, 0));
    }
    const lens = mesh(kind === 'round' ? new THREE.CircleGeometry(0.094, 32) : new THREE.PlaneGeometry(w, h), M.lens, cx, 0, -0.002);
    lens.castShadow = false;
    glasses.add(lens);
    const temple = box(t, t, 0.36, F, s * 0.236, 0.05, -0.18);
    temple.rotation.y = s * 0.12;
    glasses.add(temple);
  }
  glasses.add(box(0.07, t, t, F, 0, 0.03, 0));
  head.add(glasses);
}

/* ---------- 道具 ---------- */
/* 悬浮小屏：圆角白底，深色圆头柱子 */
function holoPanel(M, w, h, kind) {
  const tex = canvasTexture(512, 320, () => {});
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const g = tex.userData.ctx;
  const ink = '#26307a', acc = accentRGBA(1);
  const pill = (x, y, pw, ph, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, pw, ph, Math.min(pw, ph) / 2); g.fill(); };
  const draw = (t) => {
    g.clearRect(0, 0, 512, 320);
    g.fillStyle = '#ffffff';
    g.beginPath(); g.roundRect(4, 4, 504, 312, 64); g.fill();
    g.fillStyle = ink;
    if (kind === 'wave') {
      for (let i = 0; i < 11; i++) {
        const v = Math.abs(Math.sin(i * 0.55 + t * 3.1) * Math.sin(i * 0.37 + t * 1.3)) * 170 + 26;
        pill(52 + i * 38, 160 - v / 2, 24, v, i % 3 === 1 ? acc : ink);
      }
    } else if (kind === 'jump') {
      g.font = '700 130px "MZ Round", sans-serif';
      g.fillText('1.2米', 44, 170);
      g.font = '500 44px "MZ Round", sans-serif';
      g.fillText('跳远 · 尺子量的', 50, 232);
      pill(46, 258, 420, 26, '#e3e7ff');
      pill(46, 258, 420 * (0.3 + 0.05 * Math.sin(t * 3)), 26, acc);
    } else if (kind === 'sleep') {
      g.font = '700 130px "MZ Round", sans-serif';
      g.fillText('23:00', 48, 176);
      g.font = '500 48px "MZ Round", sans-serif';
      g.fillText('准时断电', 54, 256);
    } else {
      // 其余当作台词气泡：字跟着笑声抖
      g.font = '700 130px "MZ Round", sans-serif';
      g.textAlign = 'center';
      [...kind].forEach((ch, i, all) => g.fillText(ch, 256 + (i - (all.length - 1) / 2) * 136, 206 + Math.sin(t * 7 + i) * 12));
    }
    tex.needsUpdate = true;
  };
  draw(0);
  p.userData.draw = draw;
  return p;
}

/* 脑洞档案盒：亮色盒盖，正面贴着“未实施” */
function ideaBox(M, scale = 1) {
  const g = new THREE.Group();
  g.add(box(0.34, 0.24, 0.24, M.dark, 0, 0.12, 0));
  g.add(box(0.37, 0.05, 0.27, M.prop, 0, 0.265, 0));
  const tag = mesh(new THREE.PlaneGeometry(0.27, 0.12), new THREE.MeshBasicMaterial({ map: signTexture(['未实施'], { w: 360, h: 160, bg: '#ffffff', fg: '#26307a', size: 0.5 }), toneMapped: false }), 0, 0.12, 0.122);
  g.add(tag);
  g.scale.setScalar(scale);
  return g;
}

/* 水墨虾：一张宣纸，两只虾 */
function shrimpPaper() {
  return canvasTexture(480, 640, (g, w, h) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, w, h);
    const ink = (a) => `rgba(38,36,34,${a})`;
    const shrimp = (x, y, s, r) => {
      g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); g.lineCap = 'round';
      // 虾身：六节，一节比一节小，往下弯
      for (let i = 0; i < 6; i++) {
        const a = i * 0.27, cx = 34 + i * 27, cy = i * i * 3.4;
        g.save(); g.translate(cx, cy); g.rotate(a);
        g.fillStyle = ink(0.5 - i * 0.03); g.beginPath(); g.ellipse(0, 0, 17 - i * 0.6, 25 - i * 2.6, 0, 0, 7); g.fill();
        g.strokeStyle = ink(0.45); g.lineWidth = 3;
        if (i < 5) { g.beginPath(); g.moveTo(-2, 20 - i * 2); g.lineTo(-10, 42 - i * 2); g.stroke(); }
        g.restore();
      }
      g.fillStyle = ink(0.6);
      for (const a of [0.9, 1.5]) { g.save(); g.translate(186, 98); g.rotate(a); g.beginPath(); g.ellipse(20, 0, 24, 8, 0, 0, 7); g.fill(); g.restore(); }
      // 虾头和眼睛
      g.fillStyle = ink(0.68); g.beginPath(); g.moveTo(26, -25); g.quadraticCurveTo(-30, -26, -62, -4); g.quadraticCurveTo(-30, 26, 26, 26); g.closePath(); g.fill();
      g.fillStyle = ink(0.95); for (const e of [-14, 10]) { g.beginPath(); g.ellipse(-40, e, 9, 5, 0, 0, 7); g.fill(); }
      // 长钳和虾须
      g.strokeStyle = ink(0.75); g.lineWidth = 5;
      for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-30, d * 18); g.lineTo(-84, d * 52); g.lineTo(-150, d * 40); g.stroke(); g.lineWidth = 7; g.beginPath(); g.moveTo(-150, d * 40); g.lineTo(-184, d * 34); g.stroke(); g.lineWidth = 5; }
      g.strokeStyle = ink(0.5); g.lineWidth = 2.4;
      for (const d of [-1, 1]) { g.beginPath(); g.moveTo(-58, d * 4); g.bezierCurveTo(-130, d * 4, -120, d * 110, 40, d * 120); g.stroke(); }
      g.restore();
    };
    shrimp(250, 190, 1, -0.2); shrimp(220, 440, 0.86, 0.35);
    g.fillStyle = '#d8402a'; g.beginPath(); g.roundRect(w - 92, h - 100, 52, 60, 8); g.fill();
    g.fillStyle = '#fff'; g.font = '700 34px "MZ Round",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('珠', w - 66, h - 69);
  });
}

function signTexture(lines, opts = {}) {
  const { w = 512, h = 160, bg = '#f3ede2', fg = '#1e1c18', accent = '#e2512a', size = 0.32 } = opts;
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.round(h * size)}px "MZ Round",sans-serif`;
    g.fillText(lines[0], w / 2, h * (lines[1] ? 0.42 : 0.52));
    if (lines[1]) {
      g.fillStyle = accent;
      g.font = `600 ${Math.round(h * 0.14)}px "MZ Round",sans-serif`;
      g.fillText(lines[1], w / 2, h * 0.76);
    }
  });
}

function buildProps(id, M, body, ticks, anchors) {
  const g = new THREE.Group();
  const { arms } = body;
  const set = (name, x, y, z) => anchors[name] = new THREE.Vector3(x, y, z);

  switch (id) {
    case 'cyber-listen': {
      // 说相声的桌子（折扇、醒木、话筒）+ 两个台词气泡 + 现场笑声
      const slab = box(1.0, 0.05, 0.36, M.dark, 0, 0.72, 0.5);
      g.add(slab);
      const edge = box(1.0, 0.012, 0.012, M.glow, 0, 0.75, 0.68);
      g.add(edge);
      g.add(box(0.14, 0.05, 0.08, M.prop, -0.32, 0.79, 0.52));
      g.add(cyl(0.01, 0.01, 0.16, M.metal, 0.3, 0.83, 0.55, 10));
      g.add(sph(0.045, M.glow, 0.3, 0.93, 0.55, 18));
      const panels = [];
      for (const [x, ry, s, kind] of [[-0.66, 0.55, 0.8, '哈哈哈'], [0.66, -0.55, 0.8, '我去'], [0, 0, 0.62, 'wave']]) {
        const p = holoPanel(M, 0.62 * s, 0.39 * s, kind);
        p.position.set(x, x === 0 ? 2.05 : 1.08, x === 0 ? -0.1 : 0.32);
        p.rotation.y = ry;
        g.add(p);
        panels.push(p);
      }
      let acc = 0;
      ticks.push((t, dt) => {
        acc += dt;
        if (acc > 1 / 20) { acc = 0; panels.forEach((p, i) => p.userData.draw(t + i)); }
        slab.position.y = 0.72 + Math.sin(t * 1.4) * 0.015;
      });
      break;
    }
    case 'cyber-eat': {
      // 一盘韭黄炒鸡蛋 + 半透明睡眠舱 + 23:00 断电牌 + 漂浮 Zzz
      const bowlPts = [[0.0, 0], [0.12, 0.005], [0.2, 0.06], [0.23, 0.15], [0.235, 0.16]].map(([r, y]) => new THREE.Vector2(r, y));
      const bowl = mesh(new THREE.LatheGeometry(bowlPts, 40), M.cloth2);
      bowl.material = M.cloth2.clone();
      bowl.material.side = THREE.DoubleSide;
      bowl.position.set(0, 0.86, 0.42);
      g.add(bowl);
      const food = mesh(new THREE.CircleGeometry(0.215, 40), M.glow, 0, 1.005, 0.42);
      food.rotation.x = -Math.PI / 2;
      g.add(food);
      const egg = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.6 }), chive = new THREE.MeshStandardMaterial({ color: 0xa9cf5a, roughness: 0.6 });
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4, rr = 0.045 * Math.sqrt(i), y = 1.06 - rr * 0.22;
        const bit = i % 2 ? mesh(new THREE.CapsuleGeometry(0.011, 0.1, 4, 8), chive, Math.cos(a) * rr, y, 0.42 + Math.sin(a) * rr) : sph(0.045, egg, Math.cos(a) * rr, y - 0.015, 0.42 + Math.sin(a) * rr, 14);
        if (i % 2) bit.rotation.set(Math.PI / 2 - 0.2, 0, a * 1.7); else bit.scale.set(1.2, 0.6, 0.9);
        g.add(bit);
      }
      const pod = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.72, 1.15, 8, 40),
        new THREE.MeshPhysicalMaterial({ color: 0xbfd8ff, roughness: 0.05, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 })
      );
      pod.position.set(0, 1.12, -0.1);
      g.add(pod);
      const podRim = mesh(new THREE.TorusGeometry(0.74, 0.008, 8, 80), M.glow, 0, 0.42, -0.1);
      podRim.rotation.x = Math.PI / 2;
      g.add(podRim);
      const sign = holoPanel(M, 0.62, 0.39, 'sleep');
      sign.position.set(0.58, 2.12, -0.2);
      sign.rotation.y = -0.35;
      g.add(sign);
      const zs = [];
      const zTex = canvasTexture(128, 128, (c) => {
        c.fillStyle = accentRGBA(1);
        c.font = '700 96px "MZ Round",sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('Z', 64, 70);
      });
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, color: new THREE.Color(1.6, 1.6, 1.6), transparent: true, toneMapped: false, depthWrite: false }));
        s.scale.setScalar(0.16);
        g.add(s);
        zs.push(s);
      }
      ticks.push((t) => {
        zs.forEach((s, i) => {
          const p = (t * 0.35 + i / 3) % 1;
          s.position.set(-0.32 - p * 0.25, 1.75 + p * 0.6, 0.15);
          s.material.opacity = Math.sin(p * Math.PI);
          s.scale.setScalar(0.1 + p * 0.12);
        });
        food.material.color.setHex(ACCENT).multiplyScalar(1.7 + Math.sin(t * 3) * 0.25);
      });
      break;
    }
    case 'cyber-speak': {
      // 领奖台（放橘子）+ 跳远成绩牌
      const pod = box(0.62, 0.62, 0.34, M.dark, 0.38, 0.31, 0.62);
      g.add(pod);
      g.add(box(0.62, 0.012, 0.012, M.glow, 0.38, 0.63, 0.79));
      g.add(box(0.012, 0.62, 0.012, M.glow, 0.07, 0.31, 0.79));
      g.add(box(0.012, 0.62, 0.012, M.glow, 0.69, 0.31, 0.79));
      const screen = holoPanel(M, 0.9, 0.56, 'jump');
      screen.position.set(-0.78, 1.72, -0.2);
      screen.rotation.y = 0.2;
      g.add(screen);
      let acc = 0;
      ticks.push((t, dt) => { acc += dt; if (acc > 0.1) { acc = 0; screen.userData.draw(t); } });
      break;
    }
    case 'cyber-ssr': {
      // 环绕的脑洞档案盒，手里举着灯泡
      const ring = new THREE.Group();
      const n = 6;
      for (let i = 0; i < n; i++) {
        const c = ideaBox(M, 0.95);
        const a = (i / n) * TAU;
        c.position.set(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78);
        c.rotation.y = a;
        ring.add(c);
      }
      g.add(ring);
      const bulb = new THREE.Group();
      bulb.add(cyl(0.035, 0.04, 0.08, M.metal, 0, -0.06, 0, 16));
      bulb.add(sph(0.1, M.glow, 0, -0.18, 0, 24));
      arms.r.hand.add(bulb);
      ticks.push((t) => { ring.rotation.y = t * 0.22; });
      break;
    }
    case 'y2036-listen': {
      // 脱口秀：桌面话筒 + 爆满灯牌
      const desk = box(1.15, 0.06, 0.48, M.prop, 0, 0.66, 0.55);
      g.add(desk);
      for (const x of [-0.5, 0.5]) g.add(box(0.05, 0.66, 0.05, M.prop, x, 0.33, 0.55));
      g.add(cyl(0.012, 0.012, 0.32, M.metal, 0.42, 0.85, 0.62, 10));
      const mic = mesh(new THREE.CapsuleGeometry(0.06, 0.1, 6, 16), M.dark, 0.42, 1.06, 0.62);
      g.add(mic);
      const grill = mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 20), M.metal, 0.42, 1.06, 0.62);
      grill.rotation.x = Math.PI / 2;
      g.add(grill);
      const signMat = new THREE.MeshBasicMaterial({ map: signTexture(['今晚爆满'], { bg: '#e2512a', fg: '#fff6ea', w: 256, h: 96 }) });
      const sign = mesh(new THREE.PlaneGeometry(0.42, 0.16), signMat, -0.62, 2.0, -0.3);
      sign.rotation.y = 0.35;
      g.add(sign);
      const poster = mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshStandardMaterial({ map: signTexture(['明珠脱口秀', 'SOLD OUT'], { w: 512, h: 160 }), roughness: 0.9 }), 0.5, 1.95, -0.35);
      poster.rotation.y = -0.3;
      g.add(poster);
      ticks.push((t) => { signMat.color.setScalar(0.85 + 0.15 * Math.sin(t * 2.2)); });
      break;
    }
    case 'y2036-eat': {
      // 双手端着大碗面 + 奖牌 + 小摊招牌
      const pts = [[0.0, 0], [0.12, 0.0], [0.22, 0.08], [0.28, 0.2]].map(([r, y]) => new THREE.Vector2(r, y));
      const bowlMat = M.white.clone(); bowlMat.side = THREE.DoubleSide;
      g.add(mesh(new THREE.LatheGeometry(pts, 40), bowlMat, 0, 0.82, 0.44));
      const rim = mesh(new THREE.TorusGeometry(0.28, 0.012, 8, 48), M.glow, 0, 1.02, 0.44); rim.rotation.x = Math.PI / 2; g.add(rim);
      const noodle = new THREE.MeshStandardMaterial({ color: 0xf3cf7a, roughness: 0.7 });
      const soup = mesh(new THREE.CircleGeometry(0.255, 40), new THREE.MeshStandardMaterial({ color: 0xd98a3d, roughness: 0.5 }), 0, 0.99, 0.44); soup.rotation.x = -Math.PI / 2; g.add(soup);
      for (let i = 0; i < 7; i++) { const n = mesh(new THREE.TorusGeometry(0.05 + (i % 3) * 0.035, 0.013, 8, 24), noodle, Math.cos(i * 2.1) * 0.08, 1.0 + i * 0.006, 0.44 + Math.sin(i * 2.1) * 0.08); n.rotation.x = Math.PI / 2 + Math.sin(i) * 0.2; g.add(n); }
      for (const s of [-1, 1]) { const st = cyl(0.01, 0.01, 0.46, M.prop, 0.2 + s * 0.018, 1.14, 0.4, 8); st.rotation.set(0.1, 0, -0.62); g.add(st); }
      const medal = cyl(0.06, 0.06, 0.012, new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 0.7, roughness: 0.35 }), 0.15, 0.72, 0.29, 24);
      medal.rotation.x = Math.PI / 2 - 0.25;
      g.add(medal);
      const awning = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        awning.add(box(0.2, 0.02, 0.34, i % 2 ? M.white : M.glow, -0.5 + i * 0.2, 0, 0));
      }
      awning.position.set(0, 2.25, -0.55);
      awning.rotation.x = 0.35;
      g.add(awning);
      const sign = mesh(new THREE.PlaneGeometry(0.7, 0.22), new THREE.MeshStandardMaterial({ map: signTexture(['明珠探店', '早八开门 · 晚十关门']), roughness: 0.9 }), 0, 2.02, -0.62);
      g.add(sign);
      break;
    }
    case 'y2036-speak': {
      // 画展台（放橘子）+ 水墨虾 + 画笔 + 马拉松号码布
      const lect = new THREE.Group();
      lect.add(box(0.56, 0.66, 0.36, M.prop, 0, 0.33, 0));
      lect.add(box(0.62, 0.04, 0.42, M.white, 0, 0.68, 0));
      lect.add(mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshStandardMaterial({ map: signTexture(['明珠画展', 'EXHIBITION 2036'], { w: 512, h: 170 }), roughness: 0.9 }), 0, 0.45, 0.181));
      lect.position.set(0.4, 0, 0.66);
      lect.rotation.y = -0.25;
      g.add(lect);
      const easel = new THREE.Group();
      easel.add(box(0.66, 0.86, 0.03, M.prop, 0, 1.06, -0.02));
      easel.add(mesh(new THREE.PlaneGeometry(0.6, 0.8), new THREE.MeshStandardMaterial({ map: shrimpPaper(), roughness: 0.95 }), 0, 1.06, 0.002));
      for (const s of [-1, 1]) { const leg = cyl(0.016, 0.016, 0.72, M.prop, s * 0.24, 0.33, 0, 8); leg.rotation.z = s * 0.12; easel.add(leg); }
      easel.position.set(-0.74, 0, -0.12);
      easel.rotation.y = 0.28;
      g.add(easel);
      const brush = new THREE.Group();
      brush.add(cyl(0.013, 0.013, 0.36, M.prop, 0, 0.02, 0, 10));
      const tip = mesh(new THREE.ConeGeometry(0.026, 0.1, 14), M.dark, 0, 0.24, 0); brush.add(tip);
      brush.rotation.set(1.5, 0, 0.4);
      arms.l.hand.add(brush);
      const bib = mesh(new THREE.PlaneGeometry(0.28, 0.18), new THREE.MeshStandardMaterial({ map: signTexture(['2036', '跑完有橘子'], { w: 420, h: 270, size: 0.42, bg: '#ffffff' }), roughness: 0.8 }), -0.04, 0.68, 0.3);
      bib.rotation.x = -0.17;
      g.add(bib);
      break;
    }
    case 'y2036-ssr': {
      // 相机 + 立在脚边的旅行包 + 行李箱 + 身后的维港楼群
      const cam = new THREE.Group();
      cam.add(box(0.26, 0.17, 0.1, M.dark, 0, 0, 0));
      cam.add(box(0.09, 0.04, 0.08, M.dark, 0, 0.1, 0));
      const lens = cyl(0.06, 0.06, 0.08, M.metal, 0, 0, 0.08, 24); lens.rotation.x = Math.PI / 2; cam.add(lens);
      cam.position.set(0, 0.8, 0.46);
      g.add(cam);
      const bag = new THREE.Group();
      const bagMat = new THREE.MeshStandardMaterial({ color: 0xe2703f, roughness: 0.85 }), pocket = new THREE.MeshStandardMaterial({ color: 0xf2a35e, roughness: 0.85 });
      const main = mesh(new THREE.CapsuleGeometry(0.2, 0.24, 8, 24), bagMat, 0, 0.32, 0); main.scale.set(1, 1, 0.72); bag.add(main);
      const front = mesh(new THREE.CapsuleGeometry(0.12, 0.08, 8, 20), pocket, 0, 0.2, 0.1); front.rotation.z = Math.PI / 2; front.scale.set(1, 1, 0.6); bag.add(front);
      bag.add(mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 20, Math.PI), M.dark, 0, 0.63, 0));
      [[-0.07, 0.43, 0x2fa36b], [0.07, 0.47, 0xffd23f], [0.03, 0.36, 0x3b6fd4]].forEach(([x, y, c]) => { const b = cyl(0.036, 0.036, 0.014, new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }), x, y, 0.145, 24); b.rotation.x = Math.PI / 2; bag.add(b); });
      bag.position.set(0.66, 0, 0.36); bag.rotation.y = -0.2;
      g.add(bag);
      const trunk = new THREE.Group();
      trunk.add(box(0.36, 0.5, 0.2, new THREE.MeshStandardMaterial({ color: 0x5b8f86, roughness: 0.8 }), 0, 0.3, 0));
      for (const x of [-0.1, 0, 0.1]) trunk.add(box(0.014, 0.46, 0.21, M.white, x, 0.3, 0));
      for (const x of [-0.11, 0.11]) { trunk.add(cyl(0.01, 0.01, 0.24, M.metal, x * 0.8, 0.66, -0.04, 8)); trunk.add(sph(0.035, M.dark, x, 0.035, 0, 12)); }
      trunk.add(box(0.2, 0.03, 0.03, M.dark, 0, 0.79, -0.04));
      trunk.position.set(-0.66, 0, 0.22); trunk.rotation.y = 0.3;
      g.add(trunk);
      const night = new THREE.MeshStandardMaterial({ color: 0xc9b59a, roughness: 0.95 });
      [[-0.72, 1.0, 0.2], [-0.48, 1.5, 0.2], [-0.24, 1.15, 0.18], [0.24, 1.3, 0.2], [0.48, 1.75, 0.18], [0.7, 1.1, 0.2]].forEach(([x, hh, ww], i) => {
        g.add(box(ww, hh, 0.16, night, x, hh / 2, -0.62));
        for (let y = 0.25; y < hh - 0.1; y += 0.17) for (const k of [-1, 1]) if ((i * 7 + Math.round(y * 10) + k) % 3) g.add(box(0.045, 0.06, 0.01, M.glowWin ??= new THREE.MeshBasicMaterial({ color: 0xfff0b8 }), x + k * ww * 0.22, y, -0.535));
      });
      const sign = mesh(new THREE.PlaneGeometry(0.78, 0.22), new THREE.MeshStandardMaterial({ map: signTexture(['明珠到此一游', 'VICTORIA HARBOUR']), roughness: 0.9 }), 0, 2.08, -0.6);
      g.add(sign);
      ticks.push((t) => { cam.position.y = 0.8 + Math.sin(t * 1.6) * 0.012; });
      break;
    }
  }
  return g;
}

/* ---------- 对外接口 ---------- */
export function buildFigure(boxDef) {
  const { id, world } = boxDef;
  const M = materialKit(world);
  const o = OUTFITS[id];
  if (o) {
    M.cloth = M.cloth.clone(); M.cloth.color.setHex(o.cloth);
    M.cloth2 = M.cloth2.clone(); M.cloth2.color.setHex(o.cloth2);
  }
  const root = new THREE.Group();
  root.name = `figure-${id}`;
  const ticks = [];
  const anchors = {};
  const body = buildBody(POSES[id], M);
  root.add(body.group);
  root.add(buildProps(id, M, body, ticks, anchors));

  // 呼吸感待机
  const head = body.head;
  const baseTilt = head.rotation.z;
  ticks.push((t) => {
    body.group.position.y = Math.sin(t * 1.8) * 0.008;
    head.rotation.z = baseTilt + Math.sin(t * 0.9) * 0.03;
    head.rotation.y = Math.sin(t * 0.6) * 0.06;
  });

  return {
    root,
    tick: (t, dt) => { for (const f of ticks) f(t, dt); },
    materials: Object.values(M),
  };
}
