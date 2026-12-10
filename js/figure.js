/* 程序化占位手办：同一个素体（Q 版脸、低马尾、银框方眼镜），按盒子换装、换道具、换姿势。
   团队交付 .glb 后，stage.js 会优先加载模型，这里只作为兜底。 */
import * as THREE from 'three';

const TAU = Math.PI * 2;

/* ---------- 材质体系：两个世界是两种“物质” ---------- */
/* 赛博系列的发光色，可由页面改写（发布页用霓虹红） */
let ACCENT = 0xd4ff3f;
export function setFigureAccent(hex) { ACCENT = hex; }
const accentRGBA = (a) => { const c = new THREE.Color(ACCENT); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; };

function materialKit(world) {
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
  'y2036-eat': { l: [-2.55, 0.25], r: [-1.1, -0.35], tilt: -0.1, smile: true },
  'y2036-speak': { l: [-0.9, 0.3], r: [-0.45, -0.55], tilt: 0 },
  'y2036-ssr': { l: [-0.95, 0.42], r: [-0.95, -0.42], tilt: 0.14, smile: true },
};

/* ---------- 小工具 ---------- */
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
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
function buildBody(id, M) {
  const pose = POSES[id];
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

  // 头发：顶部发帽 + 后脑 + 两侧鬓发 + 低马尾
  const cap = mesh(new THREE.SphereGeometry(0.43, 48, 24, 0, TAU, 0, Math.PI * 0.36), M.hair, 0, 0.012, 0);
  cap.scale.set(1.06, 0.98, 1.02);
  head.add(cap);
  const back = mesh(new THREE.SphereGeometry(0.432, 48, 24, Math.PI, Math.PI, 0, Math.PI * 0.78), M.hair, 0, 0.0, -0.01);
  back.scale.set(1.06, 0.97, 1.03);
  head.add(back);
  // 两侧补齐到鬓角：从正面看不到头皮，也没有细边
  for (const a of [Math.PI - 0.62, -0.3]) {
    const side = mesh(new THREE.SphereGeometry(0.434, 24, 20, a, 0.92, 0, Math.PI * 0.6), M.hair, 0, 0.006, 0);
    side.scale.set(1.06, 0.98, 1.02);
    head.add(side);
  }
  for (const s of [-1, 1]) {
    const lock = mesh(new THREE.CapsuleGeometry(0.055, 0.22, 6, 12), M.hair, s * 0.39, -0.08, 0.06);
    lock.rotation.z = s * 0.12;
    head.add(lock);
  }
  // 刘海：一整片贴合额头的发帘，边缘干净
  const fringe = mesh(new THREE.SphereGeometry(0.438, 64, 12, Math.PI / 2 - 1.0, 2.0, Math.PI * 0.2, Math.PI * 0.24), M.hair, 0, 0.012, 0.004);
  fringe.scale.set(1.06, 0.98, 1.02);
  head.add(fringe);
  const tie = sph(0.055, M.cloth2, 0, -0.27, -0.33, 16);
  head.add(tie);
  const tail = mesh(new THREE.CapsuleGeometry(0.085, 0.26, 6, 16), M.hair, 0, -0.45, -0.39);
  tail.rotation.x = 0.28;
  head.add(tail);
  const tip = sph(0.07, M.hair, 0, -0.62, -0.45, 16);
  tip.scale.set(0.9, 1.3, 0.9);
  head.add(tip);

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

  // 银框方形眼镜（所有宇宙都不变的识别点）
  const glasses = new THREE.Group();
  glasses.position.set(0, -0.03, 0.415);
  const t = 0.016;
  for (const s of [-1, 1]) {
    const cx = s * 0.135, w = 0.2, h = 0.15;
    glasses.add(box(w, t, t, M.metal, cx, h / 2, 0));
    glasses.add(box(w, t, t, M.metal, cx, -h / 2, 0));
    glasses.add(box(t, h + t, t, M.metal, cx - w / 2, 0, 0));
    glasses.add(box(t, h + t, t, M.metal, cx + w / 2, 0, 0));
    const lens = mesh(new THREE.PlaneGeometry(w, h), M.lens, cx, 0, -0.002);
    lens.castShadow = false;
    glasses.add(lens);
    const temple = box(t, t, 0.36, M.metal, s * 0.236, 0.05, -0.18);
    temple.rotation.y = s * 0.12;
    glasses.add(temple);
  }
  glasses.add(box(0.07, t, t, M.metal, 0, 0.03, 0));
  head.add(glasses);

  return { group: g, head, arms, pose };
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
    } else if (kind === 'logic') {
      const v = Math.min(100, Math.floor(60 + ((t * 25) % 60)));
      g.font = '700 130px "MZ Round", sans-serif';
      g.fillText(`${v}%`, 44, 180);
      pill(46, 226, 420, 36, '#e3e7ff');
      pill(46, 226, 420 * (v / 100), 36, acc);
    } else if (kind === 'sleep') {
      g.font = '700 130px "MZ Round", sans-serif';
      g.fillText('0.1秒', 48, 176);
      g.font = '500 48px "MZ Round", sans-serif';
      g.fillText('入睡', 54, 256);
    }
    tex.needsUpdate = true;
  };
  draw(0);
  p.userData.draw = draw;
  return p;
}

function mechaCat(M, scale = 1) {
  const g = new THREE.Group();
  g.add(box(0.26, 0.17, 0.36, M.dark, 0, 0.12, 0));
  g.add(box(0.2, 0.17, 0.16, M.dark, 0, 0.26, 0.15));
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.045, 0.09, 4), M.dark, s * 0.06, 0.38, 0.15);
    ear.rotation.y = Math.PI / 4;
    g.add(ear);
    g.add(box(0.04, 0.02, 0.01, M.glow, s * 0.05, 0.27, 0.235));
    for (const z of [-0.12, 0.12]) g.add(box(0.05, 0.06, 0.05, M.prop, s * 0.09, 0.03, z));
  }
  const tail = box(0.03, 0.03, 0.2, M.glow, 0, 0.22, -0.25);
  tail.rotation.x = -0.7;
  g.add(tail);
  g.scale.setScalar(scale);
  return g;
}

function clayCat(M, color, scale = 1) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const g = new THREE.Group();
  const body = sph(0.17, mat, 0, 0.14, 0, 24);
  body.scale.set(1, 0.8, 1.25);
  g.add(body);
  const head = sph(0.13, mat, 0, 0.29, 0.14, 24);
  g.add(head);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.045, 0.08, 12), mat, s * 0.07, 0.4, 0.13);
    ear.rotation.z = -s * 0.25;
    g.add(ear);
    const eye = mesh(new THREE.TorusGeometry(0.018, 0.006, 6, 12, Math.PI), M.eye, s * 0.05, 0.3, 0.26);
    g.add(eye);
  }
  const tail = mesh(new THREE.CapsuleGeometry(0.03, 0.2, 4, 8), mat, 0, 0.18, -0.24);
  tail.rotation.x = -0.9;
  g.add(tail);
  g.scale.setScalar(scale);
  return g;
}

function signTexture(lines, opts = {}) {
  const { w = 512, h = 160, bg = '#f3ede2', fg = '#1e1c18', accent = '#e2512a' } = opts;
  return canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${Math.round(h * 0.32)}px "MZ Round",sans-serif`;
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
      // 悬浮控制台 + 三块弧形声波屏
      const slab = box(1.0, 0.05, 0.36, M.dark, 0, 0.72, 0.5);
      g.add(slab);
      const edge = box(1.0, 0.012, 0.012, M.glow, 0, 0.75, 0.68);
      g.add(edge);
      const panels = [];
      for (const [x, ry, s] of [[-0.66, 0.55, 0.8], [0.66, -0.55, 0.8], [0, 0, 0.62]]) {
        const p = holoPanel(M, 0.62 * s, 0.39 * s, 'wave');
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
      // 能量碗 + 半透明睡眠舱 + 0.1s 霓虹 + 漂浮 Zzz
      const bowlPts = [[0.0, 0], [0.12, 0.005], [0.2, 0.06], [0.23, 0.15], [0.235, 0.16]].map(([r, y]) => new THREE.Vector2(r, y));
      const bowl = mesh(new THREE.LatheGeometry(bowlPts, 40), M.cloth2);
      bowl.material = M.cloth2.clone();
      bowl.material.side = THREE.DoubleSide;
      bowl.position.set(0, 0.86, 0.42);
      g.add(bowl);
      const food = mesh(new THREE.CircleGeometry(0.215, 40), M.glow, 0, 1.005, 0.42);
      food.rotation.x = -Math.PI / 2;
      g.add(food);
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
      // 发光辩论台 + 背后大屏
      const pod = box(0.62, 0.62, 0.34, M.dark, 0.38, 0.31, 0.62);
      g.add(pod);
      g.add(box(0.62, 0.012, 0.012, M.glow, 0.38, 0.63, 0.79));
      g.add(box(0.012, 0.62, 0.012, M.glow, 0.07, 0.31, 0.79));
      g.add(box(0.012, 0.62, 0.012, M.glow, 0.69, 0.31, 0.79));
      const screen = holoPanel(M, 0.9, 0.56, 'logic');
      screen.position.set(-0.78, 1.72, -0.2);
      screen.rotation.y = 0.2;
      g.add(screen);
      let acc = 0;
      ticks.push((t, dt) => { acc += dt; if (acc > 0.1) { acc = 0; screen.userData.draw(t); } });
      break;
    }
    case 'cyber-ssr': {
      // 环绕的机械猫军团
      const ring = new THREE.Group();
      const n = 6;
      for (let i = 0; i < n; i++) {
        const c = mechaCat(M, 0.85);
        const a = (i / n) * TAU;
        c.position.set(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78);
        c.rotation.y = a + Math.PI / 2;
        ring.add(c);
      }
      g.add(ring);
      // 指挥棒
      const baton = box(0.03, 0.03, 0.5, M.glow, 0, 0, -0.2);
      arms.r.hand.add(baton);
      ticks.push((t) => { ring.rotation.y = t * 0.22; });
      break;
    }
    case 'y2036-listen': {
      // 头戴耳机 + 桌面话筒 + ON AIR 灯牌
      const band = mesh(new THREE.TorusGeometry(0.45, 0.028, 10, 40, Math.PI), M.dark, 0, 0.05, 0);
      body.head.add(band);
      for (const s of [-1, 1]) {
        const cup = cyl(0.11, 0.11, 0.08, M.dark, s * 0.45, -0.02, 0, 28);
        cup.rotation.z = Math.PI / 2;
        body.head.add(cup);
        const pad = cyl(0.085, 0.085, 0.02, M.cloth2, s * 0.405, -0.02, 0, 28);
        pad.rotation.z = Math.PI / 2;
        body.head.add(pad);
      }
      const desk = box(1.15, 0.06, 0.48, M.prop, 0, 0.66, 0.55);
      g.add(desk);
      for (const x of [-0.5, 0.5]) g.add(box(0.05, 0.66, 0.05, M.prop, x, 0.33, 0.55));
      g.add(cyl(0.012, 0.012, 0.32, M.metal, 0.42, 0.85, 0.62, 10));
      const mic = mesh(new THREE.CapsuleGeometry(0.06, 0.1, 6, 16), M.dark, 0.42, 1.06, 0.62);
      g.add(mic);
      const grill = mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 20), M.metal, 0.42, 1.06, 0.62);
      grill.rotation.x = Math.PI / 2;
      g.add(grill);
      const signMat = new THREE.MeshBasicMaterial({ map: signTexture(['ON AIR'], { bg: '#e2512a', fg: '#fff6ea', w: 256, h: 96 }) });
      const sign = mesh(new THREE.PlaneGeometry(0.42, 0.16), signMat, -0.62, 2.0, -0.3);
      sign.rotation.y = 0.35;
      g.add(sign);
      const poster = mesh(new THREE.PlaneGeometry(0.62, 0.2), new THREE.MeshStandardMaterial({ map: signTexture(['明珠夜谈', 'EP.300'], { w: 512, h: 160 }), roughness: 0.9 }), 0.5, 1.95, -0.35);
      poster.rotation.y = -0.3;
      g.add(poster);
      ticks.push((t) => { signMat.color.setScalar(0.85 + 0.15 * Math.sin(t * 2.2)); });
      break;
    }
    case 'y2036-eat': {
      // 举着烤串 + 手机云台 + 百万粉丝奖牌 + 小摊招牌
      const skewer = new THREE.Group();
      skewer.add(cyl(0.008, 0.008, 0.5, M.prop, 0, -0.2, 0, 8));
      const meatMat = new THREE.MeshStandardMaterial({ color: 0x9a4a2a, roughness: 0.65 });
      for (let i = 0; i < 3; i++) {
        const m = box(0.085, 0.07, 0.085, meatMat, 0, -0.32 - i * 0.1, 0);
        m.rotation.y = i * 0.6;
        skewer.add(m);
      }
      skewer.rotation.x = Math.PI;
      arms.l.hand.add(skewer);
      const gimbal = new THREE.Group();
      gimbal.add(cyl(0.022, 0.026, 0.22, M.dark, 0, -0.08, 0, 14));
      const phone = box(0.18, 0.1, 0.012, M.dark, 0, 0.06, 0);
      gimbal.add(phone);
      const scr = mesh(new THREE.PlaneGeometry(0.16, 0.085), new THREE.MeshBasicMaterial({ color: 0xffc28a }), 0, 0.06, -0.008);
      scr.rotation.y = Math.PI;
      gimbal.add(scr);
      gimbal.rotation.x = Math.PI - 1.1;
      arms.r.hand.add(gimbal);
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
      const sign = mesh(new THREE.PlaneGeometry(0.7, 0.22), new THREE.MeshStandardMaterial({ map: signTexture(['明珠探店', '1,000,000 FOLLOWERS']), roughness: 0.9 }), 0, 2.02, -0.62);
      g.add(sign);
      break;
    }
    case 'y2036-speak': {
      // 发布会讲台 + 话筒 + 提词卡 + 工牌
      const lect = new THREE.Group();
      lect.add(box(0.56, 0.66, 0.36, M.prop, 0, 0.33, 0));
      lect.add(box(0.62, 0.04, 0.42, M.white, 0, 0.68, 0));
      const plate = mesh(new THREE.PlaneGeometry(0.36, 0.12), new THREE.MeshStandardMaterial({ map: signTexture(['新闻发布会', 'PRESS 2036'], { w: 512, h: 170 }), roughness: 0.9 }), 0, 0.45, 0.181);
      lect.add(plate);
      lect.add(cyl(0.008, 0.008, 0.3, M.metal, 0.12, 0.83, 0.05, 8));
      lect.add(sph(0.04, M.dark, 0.12, 0.99, 0.08, 14));
      lect.position.set(0.4, 0, 0.66);
      lect.rotation.y = -0.25;
      g.add(lect);
      const card = box(0.16, 0.22, 0.008, M.white, 0, -0.04, 0.03);
      card.rotation.x = -0.6;
      arms.l.hand.add(card);
      const lanyard = mesh(new THREE.TorusGeometry(0.16, 0.008, 6, 30, Math.PI), M.glow, 0, 1.05, 0.12);
      lanyard.rotation.z = Math.PI;
      lanyard.rotation.x = -0.35;
      g.add(lanyard);
      const badge = mesh(new THREE.PlaneGeometry(0.11, 0.15), new THREE.MeshStandardMaterial({ map: signTexture(['明珠', 'PR · 10Y'], { w: 160, h: 220 }), roughness: 0.8 }), -0.06, 0.82, 0.31);
      badge.rotation.x = -0.2;
      g.add(badge);
      break;
    }
    case 'y2036-ssr': {
      // 怀里一只猫 + 脚边猫群 + 猫屋门牌
      const held = clayCat(M, 0xe8a25e, 0.85);
      held.position.set(0, 0.78, 0.34);
      held.rotation.y = 0.2;
      g.add(held);
      const cats = [[0xf2efe8, -0.72, 0.35, 0.8], [0x3a3330, 0.74, 0.2, -0.6], [0x9c958c, -0.45, -0.55, 0.3], [0xe8a25e, 0.55, 0.65, -0.9]];
      for (const [c, x, z, ry] of cats) {
        const k = clayCat(M, c, 0.75);
        k.position.set(x, 0, z);
        k.rotation.y = ry;
        g.add(k);
      }
      const house = new THREE.Group();
      house.add(box(0.5, 0.38, 0.42, M.white, 0, 0.19, 0));
      const roof = mesh(new THREE.CylinderGeometry(0.0, 0.42, 0.24, 4), M.glow, 0, 0.5, 0);
      roof.rotation.y = Math.PI / 4;
      house.add(roof);
      house.add(box(0.16, 0.2, 0.01, M.dark, 0, 0.1, 0.211));
      house.position.set(-0.55, 0, -0.55);
      house.rotation.y = 0.5;
      g.add(house);
      const sign = mesh(new THREE.PlaneGeometry(0.78, 0.22), new THREE.MeshStandardMaterial({ map: signTexture(['明珠猫猫之家', 'CAT SHELTER · EST. 2036']), roughness: 0.9 }), 0.15, 2.08, -0.6);
      g.add(sign);
      ticks.push((t) => { held.rotation.z = Math.sin(t * 1.6) * 0.05; });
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
  const body = buildBody(id, M);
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
