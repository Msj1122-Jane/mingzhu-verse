/* 访客的小人：和韩明珠同一个真模型（assets/avatar/doll.glb），按特征换发色、肤色、衣服、眼镜和发型。
   模型分区由 tools/avatar_parts.py 生成。坐标：脚踩 y=0，头顶约 y=2，脸朝 +Z。 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let kit = null;

/* 只下载一次：模型约 1.2 MB，分区图约 0.15 MB */
export function loadDoll() {
  return kit ??= (async () => {
    const [gltf, mask] = await Promise.all([
      new GLTFLoader().loadAsync('assets/avatar/doll.glb?v=33'),
      new THREE.TextureLoader().loadAsync('assets/avatar/mask.png?v=33'),
    ]);
    mask.flipY = false; mask.colorSpace = THREE.NoColorSpace; mask.anisotropy = 4;
    const geo = {}; let map = null;
    gltf.scene.traverse((o) => { if (o.isMesh) { geo[o.name] = o.geometry; map = o.material.map; } });
    map.anisotropy = 8;
    // 量化过的法线和位置摊开成普通数组，后面才好改
    const b = geo.body, n = b.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = V();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(b.attributes.position, i).toArray(P, i * 3);
      v.fromBufferAttribute(b.attributes.normal, i).normalize().toArray(N, i * 3);
    }
    // 每个顶点是不是头发
    const c = document.createElement('canvas'), s = c.width = c.height = 1024, g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(mask.image, 0, 0, s, s);
    const D = g.getImageData(0, 0, s, s).data, uv = b.attributes.uv, isHair = new Uint8Array(n);
    for (let i = 0; i < n; i++) isHair[i] = D[((Math.min(s - 1, uv.getY(i) * s | 0)) * s + Math.min(s - 1, uv.getX(i) * s | 0)) * 4] > 127 && P[i * 3 + 1] > 0.75 ? 1 : 0;
    // 只留和头顶连着的头发；帽子上零星的误判不算
    const id = b.index.array, weld = new Map(), of = new Int32Array(n);
    for (let i = 0; i < n; i++) { const q = `${Math.round(P[i * 3] * 5e3)},${Math.round(P[i * 3 + 1] * 5e3)},${Math.round(P[i * 3 + 2] * 5e3)}`; if (!weld.has(q)) weld.set(q, weld.size); of[i] = weld.get(q); }
    const up = Int32Array.from({ length: weld.size }, (_, i) => i), root = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
    for (let i = 0; i < id.length; i += 3) for (const [p, q] of [[0, 1], [1, 2]]) if (isHair[id[i + p]] && isHair[id[i + q]]) up[root(of[id[i + p]])] = root(of[id[i + q]]);
    const size = new Map(); for (let i = 0; i < n; i++) if (isHair[i]) { const r = root(of[i]); size.set(r, (size.get(r) || 0) + 1); }
    const main = [...size].sort((x, y) => y[1] - x[1])[0][0]; for (let i = 0; i < n; i++) if (isHair[i] && root(of[i]) !== main) isHair[i] = 0;
    return { uv, index: { body: b.index, tail: geo.tail.index, band: geo.band.index, glass: geo.glass.index, patch: geo.patch.index }, P, N, isHair, map, mask, shell: shellOf(P, b.index.array) };
  })().catch((e) => { kit = null; throw e; });
}

/* 头和肩膀的外形：每个方向、每个高度离中轴多远。新头发贴着它长，才不会穿模 */
const AN = 32, YN = 30, Y0 = 0.6, Y1 = 2.0, CZ = -0.03;
function shellOf(P, id) {
  const bins = Array.from({ length: AN * YN }, () => []), used = new Set(id);
  for (const i of used) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2] - CZ; if (y < Y0 || y >= Y1) continue;
    const a = Math.floor(((Math.atan2(x, z) / 6.28318 + 1) % 1) * AN) % AN, h = Math.floor((y - Y0) / (Y1 - Y0) * YN);
    bins[h * AN + a].push(Math.hypot(x, z));
  }
  let g = bins.map((l) => { if (l.length < 3) return NaN; l.sort((p, q) => p - q); return l[Math.floor(l.length * 0.7)]; });
  const at = (h, a) => g[Math.max(0, Math.min(YN - 1, h)) * AN + ((a % AN) + AN) % AN];
  const near = (h, a, all) => { let s = 0, w = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = at(h + i, a + j); if (q === q) { const k = (i || j) ? 1 : all; s += q * k; w += k; } } return w ? s / w : NaN; };
  for (let k = 0; k < 6; k++) g = g.map((q, i) => (q === q ? q : near(i / AN | 0, i % AN, 0)));
  for (let k = 0; k < 2; k++) g = g.map((q, i) => near(i / AN | 0, i % AN, 2));
  return (ang, y) => {      // 双线性取值；ang：0 正前方，π 正后方
    const a = ((ang / 6.28318 + 2) % 1) * AN - 0.5, h = Math.max(0, Math.min(YN - 1.001, (y - Y0) / (Y1 - Y0) * YN - 0.5)), a0 = Math.floor(a), h0 = Math.floor(h), fa = a - a0, fh = h - h0;
    return (at(h0, a0) * (1 - fa) + at(h0, a0 + 1) * fa) * (1 - fh) + (at(h0 + 1, a0) * (1 - fa) + at(h0 + 1, a0 + 1) * fa) * fh;
  };
}

/* ---- 换色：保留原贴图的明暗和纹理，只换底色 ---- */
const lin = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
const BASE = { hair: lin(56, 41, 37), skin: lin(214, 156, 130), coat: lin(196, 181, 181), pants: lin(77, 64, 63) };
const glsl = (c) => `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`;
function skinned(k, col, allHair) {
  const m = new THREE.MeshStandardMaterial({ map: k.map, userData: { keep: true }, roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uMask = { value: k.mask };
    for (const n of ['hair', 'skin', 'coat', 'pants']) s.uniforms['c_' + n] = { value: col[n] };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aY; varying float vY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvY = aY;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uMask; uniform vec3 c_hair, c_skin, c_coat, c_pants; varying float vY;
      float lumi(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
      vec3 dye(vec3 src, vec3 base, vec3 to, float k){ float r = lumi(src) / lumi(base); return to * pow(clamp(r, .04, 6.), k); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 q = ${allHair ? 'vec3(1., 0., 0.)' : 'texture2D(uMask, vMapUv).rgb'}, s0 = diffuseColor.rgb;
        vec3 hairC = dye(s0, ${glsl(BASE.hair)}, c_hair, mix(.95, .42, smoothstep(.02, .35, lumi(c_hair))));
        vec3 pantC = dye(s0, ${glsl(BASE.pants)}, c_pants, .75);
        vec3 coatC = dye(s0, ${glsl(BASE.coat)}, c_coat, 1.05);
        vec3 skinC = c_skin * pow(clamp(s0 / ${glsl(BASE.skin)}, 0., 1.25), vec3(.85));
        diffuseColor.rgb = mix(s0, vY < .69 ? pantC : hairC, q.r);
        diffuseColor.rgb = mix(diffuseColor.rgb, skinC, q.g * (1. - q.r));
        diffuseColor.rgb = mix(diffuseColor.rgb, coatC, q.b * (1. - q.r)); }`);
  };
  m.customProgramCacheKey = () => 'doll' + (allHair ? 1 : 0);
  return m;
}

/* ---- 发束：扁一点的长条，中间鼓、末端收尖，和原模型的碎发一个长相 ---- */
let strandMap = null;
function strands() {
  if (strandMap) return strandMap;
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, 256, 64);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) { const l = 95 + rnd() * 130 | 0; g.fillStyle = `rgba(${l},${l},${l},${0.25 + rnd() * 0.4})`; g.fillRect(rnd() * 256, 0, 0.8 + rnd() * 3.4, 64); }
  const v = g.createLinearGradient(0, 64, 0, 0); v.addColorStop(0, 'rgba(0,0,0,.28)'); v.addColorStop(0.12, 'rgba(255,255,255,.1)'); v.addColorStop(0.26, 'rgba(255,255,255,.5)'); v.addColorStop(0.42, 'rgba(255,255,255,.06)'); v.addColorStop(0.75, 'rgba(255,255,255,.16)'); v.addColorStop(1, 'rgba(0,0,0,.1)');
  g.fillStyle = v; g.fillRect(0, 0, 256, 64);      // 头顶一圈光泽
  strandMap = new THREE.CanvasTexture(c); strandMap.colorSpace = THREE.NoColorSpace; strandMap.wrapS = strandMap.wrapT = THREE.RepeatWrapping; strandMap.anisotropy = 8;
  return strandMap;
}
function clump(pts, w, th, { seg = 22, root = 0.55, tip = 0.02, cz = CZ } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), K = 12, pos = [], uv = [], id = [], p = V(), t = V(), out = V(), side = V();
  for (let i = 0; i <= seg; i++) {
    const s = i / seg; curve.getPointAt(s, p); curve.getTangentAt(s, t);
    out.set(p.x, (p.y - 1.5) * Math.max(0, Math.min(1, (p.y - 1.5) / 0.3)), p.z - cz); out.addScaledVector(t, -out.dot(t)).normalize(); side.crossVectors(t, out);
    const k = (s < 0.35 ? root + (1 - root) * Math.sin(s / 0.35 * 1.5708) : 1) * (s > 0.5 ? Math.max(tip, Math.pow(1 - Math.pow((s - 0.5) / 0.5, 1.9), 0.8)) : 1);
    for (let j = 0; j <= K; j++) {
      const a = j / K * 6.28318, cs = Math.cos(a), sn = Math.sin(a);
      const x = cs * w * k, y = (sn * th + (sn > 0 ? Math.cos(cs * 9.4) * th * 0.13 : 0)) * Math.max(k, 0.12);
      pos.push(p.x + side.x * x + out.x * y, p.y + side.y * x + out.y * y, p.z + side.z * x + out.z * y); uv.push(cs * 0.5 * Math.min(1, w * 9) + pts[0].x * 3 + pts[pts.length - 1].x * 2, s);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j, b = a + K + 1; id.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals();
  // 接缝处法线对齐，免得看到一条线
  const n = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * (K + 1), b = a + K; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
const wob = (i, k = 1) => Math.sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1;      // 固定的“随机”，同一个人每次都一样

/* 各种发型。on(角度, 高度, 往外多少) 给出贴着头的一个点；角度 π 是正后方 */
function hairParts(style, fringe, shell) {
  const g = [], on = (a, y, o = 0.015) => { const r = y > 1.93 ? shell(a, 1.93) * Math.sqrt(Math.max(0, (2.03 - y) / 0.1)) : shell(a, y); return V(Math.sin(a) * (r + o), y, CZ + Math.cos(a) * (r + o)); };
  // 从头顶往下披：n 束，张开 ±span，尾端高度 end(离正后方多远 0–1)
  const drape = (n, span, end, { w = 0.085, th = 0.026, o = 0.012, curl = 0, top = 1.97, flare = 0.02 } = {}) => {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, a = Math.PI + u * span, y1 = end(Math.abs(u)) + wob(i) * 0.05, e = Math.max(0, Math.abs(u) - 0.45) / 0.55, t1 = top - e * e * 0.4, pts = [], off = o + (i % 2) * 0.014, m = curl ? 16 : 8;
      for (let s = 0; s <= m; s++) {
        const q = s / m, y = t1 + (y1 - t1) * q, c = curl ? Math.max(0, (q - 0.3) / 0.7) * curl : 0, ph = q * 19 + i * 2.1;
        const p = on(a + wob(i, 2) * 0.05 * q + Math.sin(ph) * c / 0.4, Math.min(y, 1.99), -0.03 + (off + 0.03) * Math.min(1, q * 4.5) + q * q * flare + Math.max(0, Math.cos(ph)) * c); pts.push(p);
      }
      g.push(clump(pts, w * (1 + wob(i, 3) * 0.18), th, { seg: curl ? 46 : 26 }));
    }
  };
  // 往上梳：从后颈发际线收到头顶
  const sweep = (to, n = 13) => { for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, a = Math.PI + u * 1.5, pts = []; for (let s = 0; s <= 7; s++) { const q = s / 7, y = 1.275 + (to.y - 1.275) * q; pts.push(on(Math.PI + (a - Math.PI) * (1 - q * q * 0.85), y, 0.008 + (i % 2) * 0.008)); } pts.push(to.clone()); g.push(clump(pts, 0.088, 0.022, { root: 0.35, tip: 0.45 })); } };
  if (style === 'short') drape(15, 1.75, (u) => 1.2 + u * 0.12, { w: 0.08 });
  if (style === 'bob') { drape(17, 2.0, (u) => 1.13 + u * 0.05, { w: 0.088, flare: 0.035 }); drape(8, 1.75, () => 1.17, { w: 0.09, o: 0.004 }); }
  if (style === 'long') { drape(19, 2.02, (u) => 0.82 + u * 0.1, { w: 0.088, o: 0.016, flare: 0.05 }); drape(12, 1.8, () => 0.9, { w: 0.1, o: 0.006, flare: 0.045 }); }
  if (style === 'curly') { drape(17, 2.1, (u) => 1.02 + u * 0.06, { w: 0.07, th: 0.04, o: 0.03, curl: 0.05, flare: 0.05 }); drape(11, 1.9, () => 1.1, { w: 0.1, th: 0.035, o: 0.012, curl: 0.03 }); }
  if (style === 'tail') sweep(V(0, 1.86, -0.36));
  if (style === 'bun') {
    const c = V(0, 2.02, -0.17); sweep(V(0, 1.9, -0.2));
    for (let i = 0; i < 9; i++) { const pts = [], t0 = i / 9 * 6.28318; for (let s = 0; s <= 10; s++) { const q = s / 10, la = -1.15 + q * 2.5, an = t0 + q * 2.6, r = 0.15; pts.push(V(c.x + Math.cos(la) * Math.cos(an) * r, c.y + Math.sin(la) * r * 0.86, c.z + Math.cos(la) * Math.sin(an) * r)); } g.push(clump(pts, 0.062, 0.03, { cz: c.z, root: 0.7, tip: 0.3 })); }
    const core = new THREE.SphereGeometry(0.145, 24, 18); core.scale(1, 0.86, 1); core.translate(c.x, c.y, c.z); g.push(core);
  }
  if (fringe === 'full') for (let i = 0; i < 11; i++) {
    const u = i / 10 * 2 - 1, a = u * 0.66, pts = []; for (let s = 0; s <= 6; s++) { const q = s / 6; pts.push(on(a * (0.45 + 0.55 * q), 1.95 + (1.555 - Math.abs(u) * 0.05 + wob(i) * 0.012 - 1.95) * q, 0.004 + (i % 2) * 0.01)); } g.push(clump(pts, 0.052, 0.02, { root: 0.5, tip: 0.42 }));
  }
  return g;
}

/* 手臂：原模型双手垂着。要拿东西时，把一侧小臂绕手肘抬起来 */
const ELBOW = V(0.315, 0.9, 0.0);
function bend(P, N, hold) {
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = V(), n = V(), o = V(), R = [-1.75, 0.0, hold === 'both' ? -0.5 : -0.12], sides = hold === 'both' ? [1, -1] : [1];
  for (const s of sides) for (let i = 0; i < P.length; i += 3) {
    const x = P[i] * s, y = P[i + 1]; if (y > 1.02 || y < 0.55 || x < 0.245 + Math.max(0, y - 0.72) * 0.0) continue;
    const t = THREE.MathUtils.smoothstep(1.0 - y, 0, 0.2); if (!t) continue;
    e.set(R[0] * t, R[1] * t * s, R[2] * t * s); q.setFromEuler(e); o.set(ELBOW.x * s, ELBOW.y, ELBOW.z);
    p.fromArray(P, i).sub(o).applyQuaternion(q).add(o).toArray(P, i); n.fromArray(N, i).applyQuaternion(q).toArray(N, i);
  }
}

const GOLD = () => new THREE.MeshStandardMaterial({ color: 0xd8b26a, metalness: 0.85, roughness: 0.28 });
function roundGlasses() {
  const g = new THREE.Group(), m = GOLD(), bar = (a, b, r = 0.0075) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 10), m); c.position.copy(a).lerp(b, 0.5); c.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(c); };
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.0075, 14, 56), m); r.position.set(s * 0.144, 1.447, 0.352); r.rotation.y = s * 0.3; g.add(r);
    bar(V(s * 0.238, 1.475, 0.322), V(s * 0.33, 1.485, 0.05));
  }
  bar(V(-0.05, 1.466, 0.382), V(0.05, 1.466, 0.382)); return g;
}

/* hold：null 双手垂下 / 'hand' 举起一只手 / 'both' 双手捧 */
export function makeDoll(k, look, hold = null) {
  const root = new THREE.Group(), C = (c) => new THREE.Color(c), col = { hair: C(look.hairColor), skin: C(look.skin).multiplyScalar(0.8), coat: C(look.cloth), pants: C(look.pants) };
  const P = k.P.slice(), N = k.N.slice(), style = look.hair;
  const mat = skinned(k, col);
  if (style === 'short') for (let i = 0; i < P.length; i += 3) if (k.isHair[i / 3] && P[i + 2] > -0.12 && P[i + 1] < 1.4 && P[i + 1] > 1.1) P[i + 1] = 1.4 - (1.4 - P[i + 1]) * 0.42;
  const index = { ...k.index };
  if (style === 'short') { const a = k.index.body.array, out = []; for (let i = 0; i < a.length; i += 3) { const d = [0, 1, 2].map((j) => P[a[i + j] * 3 + 1] - k.P[a[i + j] * 3 + 1]); if (Math.max(...d) - Math.min(...d) < 0.03) out.push(a[i], a[i + 1], a[i + 2]); } index.body = new THREE.BufferAttribute(new Uint16Array(out), 1); }
  const aY = new Float32Array(P.length / 3); for (let i = 0; i < aY.length; i++) aY[i] = k.P[i * 3 + 1];
  if (hold) bend(P, N, hold);
  const attr = (a, n) => new THREE.BufferAttribute(a, n), pa = attr(P, 3), na = attr(N, 3), ya = attr(aY, 1);
  const part = (name, m = mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('uv', k.uv); g.setAttribute('aY', ya); g.setIndex(index[name]); const o = new THREE.Mesh(g, m); root.add(o); return o; };
  const tailMat = skinned(k, col, true);
  part('body');
  if (style === 'low') { part('tail', tailMat); part('band'); }
  if (style !== 'low') {      // 拆掉马尾后，补上帽子和后颈
    part('patch');
    const ball = (m, sx, sy, sz, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); o.scale.set(sx, sy, sz); o.position.set(0, y, z); root.add(o); };
    ball(new THREE.MeshStandardMaterial({ color: col.hair.clone().multiplyScalar(0.5), roughness: 0.9 }), 0.29, 0.13, 0.22, 1.375, -0.13);      // 头发底下
  }
  if (style === 'tail') {      // 同一条马尾和发圈，挪到头顶后面
    const h = new THREE.Group(), from = V(0, 1.27, -0.25); h.position.set(0, 1.86, -0.4); h.rotation.x = 0.5;
    for (const n of ['tail', 'band']) { const o = part(n, n === 'tail' ? tailMat : mat); o.position.copy(from).negate(); h.add(o); } h.scale.set(1.15, 1.25, 1.15); root.add(h);
  }
  const hm = new THREE.MeshStandardMaterial({ map: strands(), userData: { keep: true }, color: col.hair.clone().multiplyScalar(1 / 0.45), roughness: 0.78, side: THREE.DoubleSide });
  for (const g of hairParts(style, look.fringe, k.shell)) root.add(new THREE.Mesh(g, hm));
  if (look.glasses === 'silver') part('glass');
  else if (look.glasses === 'black') { const m = new THREE.MeshStandardMaterial({ color: 0x17161c, roughness: 0.3, side: THREE.DoubleSide }); part('glass', m); }
  else if (look.glasses === 'round') root.add(roundGlasses());
  // 脚下一圈软影子
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.8), new THREE.MeshBasicMaterial({ map: blob(), userData: { keep: true }, transparent: true, depthWrite: false, toneMapped: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.004, 0.04); root.add(sh);
  return { root };
}
let blobMap = null;
function blob() {
  if (blobMap) return blobMap;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  r.addColorStop(0, 'rgba(18,20,60,.5)'); r.addColorStop(0.5, 'rgba(18,20,60,.24)'); r.addColorStop(1, 'rgba(18,20,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return blobMap = new THREE.CanvasTexture(c);
}
