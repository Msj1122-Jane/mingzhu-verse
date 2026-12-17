/* 从一张照片里读出捏小人要用的特征：肤色、发色、发型长短、刘海、眼镜、衣服颜色。
   全部在访客自己的浏览器里算，照片不上传、不保存；只看颜色和位置，不认人是谁。
   识别库 face-api（MIT）和两个小模型约 1.9 MB，选了照片才会下载。 */
const BASE = new URL('..', import.meta.url);
let lib = null;
async function load() {
  return lib ??= (async () => {
    const f = await import('./vendor/face-api/face-api.esm.js');
    for (const b of ['webgl', 'cpu']) { try { if (await f.tf.setBackend(b)) { await f.tf.ready(); break; } } catch { /* 换下一个 */ } }
    const dir = new URL('assets/face', BASE).href;
    await Promise.all([f.nets.tinyFaceDetector.loadFromUri(dir), f.nets.faceLandmark68Net.loadFromUri(dir)]);
    return f;
  })().catch((e) => { lib = null; throw e; });
}

export async function bitmapOf(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { try { return await createImageBitmap(file); } catch { return null; } }
}

/* ---- 颜色小工具 ---- */
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function lab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b), f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const medC = (px) => (px.length ? [0, 1, 2].map((k) => med(px.map((p) => p[k]))) : null);
const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; };
const hex = ([h, s, l]) => { const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 照片里的颜色偏灰偏暗，收进玩具的颜色范围；深浅保持原样，不美白 */
const toySkin = (c) => { const [h, s, l] = hsl(c), grey = s < 0.07; return hex([grey ? 0.062 : clamp(h > 0.5 ? 0.03 : h, 0.025, 0.09), grey ? 0.5 : clamp(s, 0.3, 0.68), clamp(l * 1.16, 0.24, 0.85)]); };   // 黑白照片没有肤色，只取深浅
const toyHair = (c) => { const [h, s, l] = hsl(c); return hex([h, clamp(s * 1.1, 0.05, 0.6), clamp(l, 0.12, 0.78)]); };
const toyCloth = (c) => { const [h, s, l] = hsl(c); return hex([h, s < 0.1 ? s : clamp(s * 1.3, 0.2, 0.85), clamp(l * 1.08, 0.14, 0.95)]); };

/* 把脸摆正、缩放到固定大小：两眼固定在 (160,220) 和 (240,220)，后面就能按位置取色 */
const CW = 400, CH = 640;
export async function readFace(file) {
  const bmp = await bitmapOf(file);
  if (!bmp) return { ok: false, why: 'open' };
  const f = await load();
  const k = Math.min(1, 720 / Math.max(bmp.width, bmp.height)), src = document.createElement('canvas');
  src.width = Math.round(bmp.width * k); src.height = Math.round(bmp.height * k);
  src.getContext('2d').drawImage(bmp, 0, 0, src.width, src.height);
  let hit = null;
  for (const inputSize of [416, 224, 608]) {
    hit = await f.detectSingleFace(src, new f.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.35 })).withFaceLandmarks();
    if (hit) break;
  }
  if (!hit) return { ok: false, why: 'face' };
  const P = hit.landmarks.positions, mid = (a, b) => { const q = P.slice(a, b); return [q.reduce((s, p) => s + p.x, 0) / q.length, q.reduce((s, p) => s + p.y, 0) / q.length]; };
  const L = mid(36, 42), R = mid(42, 48), ang = Math.atan2(R[1] - L[1], R[0] - L[0]), z = 80 / Math.hypot(R[0] - L[0], R[1] - L[1]);
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.translate(200, 220); g.rotate(-ang); g.scale(z, z); g.translate(-(L[0] + R[0]) / 2, -(L[1] + R[1]) / 2);
  g.drawImage(src, 0, 0);
  // 再摆正一张更大的，给捏脸用：两眼距离 150 像素
  const fc = document.createElement('canvas'), FU = 150; fc.width = fc.height = 640;
  const fg = fc.getContext('2d', { willReadFrequently: true }); fg.imageSmoothingQuality = 'high'; fg.translate(320, 260); fg.rotate(-ang); fg.scale(z * FU / 80 * k, z * FU / 80 * k); fg.translate(-(L[0] + R[0]) / 2 / k, -(L[1] + R[1]) / 2 / k); fg.drawImage(bmp, 0, 0);
  const D = g.getImageData(0, 0, CW, CH).data;
  const at = (x, y) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= CW || y >= CH) return null; const i = (y * CW + x) * 4; return D[i + 3] < 200 ? null : [D[i], D[i + 1], D[i + 2]]; };
  const area = (x0, x1, y0, y1, st = 3) => { const o = []; for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const p = at(x, y); if (p) o.push(p); } return o; };
  const ca = Math.cos(-ang), sa = Math.sin(-ang), cx = (L[0] + R[0]) / 2, cy = (L[1] + R[1]) / 2;
  const Q = P.map((p) => { const x = (p.x - cx) * z, y = (p.y - cy) * z; return [200 + x * ca - y * sa, 220 + x * sa + y * ca]; });
  const chin = Q[8][1], brow = Math.min(Q[19][1], Q[24][1]), jl = Q[2][0], jr = Q[14][0];

  // 肤色：两颊 + 鼻梁
  const bright = (a) => { const b = [...a].sort((p, q) => q[0] + q[1] + q[2] - p[0] - p[1] - p[2]); return b.slice(b.length * 0.08 | 0, b.length * 0.6 | 0); };      // 笑纹和阴影会把肤色带暗，只看亮的一半
  const skin = medC(bright([...area(Q[31][0] - 34, Q[31][0] - 12, Q[30][1] - 8, Q[33][1] + 10), ...area(Q[35][0] + 12, Q[35][0] + 34, Q[30][1] - 8, Q[33][1] + 10), ...area(194, 206, Q[28][1], Q[29][1] + 6)])) || [225, 185, 160];
  const skinL = lab(skin), isSkin = (p, t = 24) => { const q = lab(p); return Math.hypot((q[0] - skinL[0]) * 0.6, q[1] - skinL[1], q[2] - skinL[2]) < t; };

  // 额头往上找发际线，线上面一截就是头发
  const lines = [], hp = [];
  for (let x = 150; x <= 250; x += 5) {
    let y = brow - 10, run = 0;
    for (; y > 20; y -= 2) { const p = at(x, y); if (!p) { y = 0; break; } if (!isSkin(p)) { if (++run >= 4) break; } else run = 0; }
    if (y <= 20) continue;
    const line = y + 8; lines.push([x, brow - line]);
    for (let d = 8; d < 34; d += 3) { const p = at(x, line - d); if (p) hp.push(p); }
  }
  const bald = lines.length < 7;
  let hair = medC(hp) || [40, 34, 34];
  // 白发、浅发和皮肤太像时会一路找到背景上去：不像头发的颜色就换成紧贴额头上方那一截
  const hh = hsl(hair), bgc = medC([...area(4, 60, 10, 90, 8), ...area(CW - 60, CW - 4, 10, 90, 8)]);
  if (bgc && hh[1] > 0.3 && hh[0] > 0.15 && hh[0] < 0.92 && dist(lab(hair), lab(bgc)) < 30) { const c = medC(area(160, 240, brow - 84, brow - 64)) || [150, 142, 134], m = (c[0] + c[1] + c[2]) / 3; hair = c.map((v) => m * 1.08 + (v - m) * 0.3); }
  const hairL = lab(hair);
  const isHair = (p) => dist(lab(p), hairL) < 21 && !isSkin(p, 12);
  const frac = (x0, x1, y0, y1) => { const a = area(x0, x1, y0, y1); return a.length > 12 ? a.filter(isHair).length / a.length : 0; };

  // 刘海
  const open = med(lines.map((l) => l[1]).concat(0)), left = med(lines.filter((l) => l[0] < 190).map((l) => l[1]).concat(0)), right = med(lines.filter((l) => l[0] > 210).map((l) => l[1]).concat(0));
  const fringe = bald ? 'none' : open < 24 ? 'full' : open < 42 || Math.abs(left - right) > 26 ? 'side' : 'none';

  // 长短：看下巴两侧、肩膀两侧还有没有头发。背景和头发一个颜色时不敢乱猜
  const bg = [frac(0, 24, 40, 200), frac(CW - 24, CW, 40, 200)], clear = Math.max(...bg) < 0.5;
  const pair = (y0, y1, out, inn) => Math.max(frac(jl - out, jl + inn, y0, y1), frac(jr - inn, jr + out, y0, y1));
  const jaw = pair(Q[48][1] - 8, chin - 4, 40, -4), neck = pair(chin + 6, chin + 50, 46, 12), sho = pair(chin + 70, chin + 130, 60, 40);
  const wide = (frac(40, 88, 170, 300) + frac(312, 360, 170, 300)) / 2;      // 齐眼高度、离脸还很远的地方也是头发 = 蓬松
  const top = frac(175, 225, brow - 190, brow - 150), topSide = Math.max(frac(90, 130, brow - 190, brow - 150), frac(270, 310, brow - 190, brow - 150));
  let style = 'crop';      // 头发没过下巴、也没垂在两侧
  if (clear || jaw > 0.2) {
    if (jaw > 0.45 && sho > 0.34 && neck > 0.3) style = 'long';
    else if (clear && jaw > 0.45 && wide > 0.3) style = 'curly';
    else if (jaw > 0.6 || (jaw > 0.34 && neck > 0.22)) style = 'bob';
    else if (clear && top > 0.5 && topSide < 0.15) style = 'bun';
  }

  // 眼镜：镜框下沿会在脸颊上留一道横线，鼻梁中间也有一道；两处都有才算
  const Y = (x, y) => { const p = at(x, y); return p ? 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2] : 0; };
  const edge = (x, y0, y1) => { let m = 0; for (let y = y0; y < y1; y++) m = Math.max(m, Math.abs(Y(x, y + 3) - Y(x, y))); return m; };
  const low = [], nose = [];
  for (let x = 138; x <= 182; x += 4) { low.push(edge(x, 238, 272)); low.push(edge(400 - x, 238, 272)); }
  for (let x = 193; x <= 207; x += 2) nose.push(edge(x, 198, 226));
  const base = []; for (let x = 140; x <= 180; x += 5) base.push(edge(x, 276, 292), edge(400 - x, 276, 292));
  const lo = med(low), no = med(nose), bs = med(base), glass = lo > Math.max(15, bs * 2) && no > Math.max(13, bs * 1.6);
  let glasses = 'none';
  if (glass) { const dark = []; for (let x = 138; x <= 182; x += 4) for (const q of [x, 400 - x]) { let m = 255; for (let y = 238; y < 272; y++) m = Math.min(m, Y(q, y)); dark.push(m); } glasses = med(dark) < 78 ? 'black' : 'silver'; }

  // 衣服：下巴以下，去掉皮肤和头发
  const cl = area(90, 310, Math.min(CH - 60, chin + 95), CH, 5).filter((p) => !isSkin(p, 14) && !isHair(p));
  const all = area(90, 310, Math.min(CH - 60, chin + 95), CH, 5), cloth = cl.length > 40 ? medC(cl) : all.length > 60 ? medC(all) : null;
  bmp.close?.();
  return {
    ok: true,
    photo: { canvas: fc, cx: 320, cy: 260, unit: FU, q: Q.map(([x, y]) => [(x - 200) / 80, (y - 220) / 80]), glasses: glass, browHidden: !bald && open < 12 },
    look: { hair: style, fringe, glasses, skin: toySkin(skin), hairColor: toyHair(hair), ...(cloth ? { cloth: toyCloth(cloth) } : {}) },
    debug: { canvas: c, open, left, right, jaw, neck, sho, wide, top, topSide, bg, lo, no, bs, bald, score: hit.detection.score, skin, hair, cloth },
  };
}
