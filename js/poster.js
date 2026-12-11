/* UGC 复刻生成器：纯前端 Canvas 合成，照片不上传。
   若 config.UGC.frame 提供了 1080×1920 的包装框 PNG，会叠在最上层；否则由代码绘制。 */
import { UGC } from './config.js';
import { bitmapOf } from './face.js';
import { fontsReady } from './fonts.js';

const W = 1080, H = 1920;
const FONT = '"MZ Round", "PingFang SC", "Microsoft YaHei", sans-serif';
const SKIN = {
  cyber: { bg: '#1b2fff', moon: '#5d78ff', fg: '#ffffff', dim: '#ced5ff', main: '#ffbf4d', mainInk: '#0d1233', chip: '#ffffff', chipInk: '#0d1233', label: '赛博纪元', city: 'assets/img/cyber/city.webp' },
  y2036: { bg: '#ffe0bb', moon: '#fff3df', fg: '#3a2417', dim: '#87664e', main: '#ee6f4c', mainInk: '#ffffff', chip: '#ffffff', chipInk: '#3a2417', label: '2036 · 十年后' },
};

const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

function hashNo(s) {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return String(100 + (h % 900));
}

export async function makePoster({ name, words = '', file, tags, skin, figure }) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const K = SKIN[skin];
  const nick = (name || '').trim().slice(0, 10) || '你的名字';
  const no = hashNo(nick + skin);
  const cores = tags.map((t) => t.core);
  const lead = cores[0] || 'ssr';
  const job = UGC.jobs[lead][skin];
  const line = words.trim();
  await fontsReady(line + nick + job + K.label + tags.map((t) => t.label).join('') + '平行宇宙通行证建议立刻约饭别点折耳根可以一起给自己开复盘会还差一个食堂橘子的距离与韩明珠抽象脑电波契合度全宇宙只有这一只出品%，…');
  const text = (str, x, y, size, color, weight = 500, align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(str, x, y); };

  g.fillStyle = K.bg; g.fillRect(0, 0, W, H);
  text('明珠宇宙', 80, 124, 44, K.fg, 700);
  text('平行宇宙通行证', W - 80, 100, 32, K.dim, 500, 'right');
  text(`NO.2026-${no}`, W - 80, 144, 34, K.fg, 700, 'right');

  // 窗口：照片，或者和内核对应的那个她
  const wx = 80, wy = 176, ww = W - 160, wh = 1010;
  g.save();
  g.beginPath(); g.roundRect(wx, wy, ww, wh, 72); g.clip();
  g.fillStyle = K.moon; g.fillRect(wx, wy, ww, wh);
  if (K.city) {
    const im = await loadImg(K.city).catch(() => null);
    if (im) { const ih = wh * 0.72, iw = ih * im.width / im.height; g.drawImage(im, W / 2 - iw / 2, wy + wh - ih, iw, ih); }
  }
  // 站台 + 按访客特征捏出来的小人
  g.fillStyle = K.main; g.beginPath(); g.ellipse(W / 2, wy + wh - 66, 372, 78, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(W / 2, wy + wh - 92, 372, 74, 0, 0, 7); g.fill();
  if (figure) g.drawImage(figure, wx, wy - 22, ww, ww * figure.height / figure.width);
  g.restore();
  // 照片缩成角上的一枚小贴纸，和小人对着看
  const bmp = file && await bitmapOf(file);
  if (bmp) {
    const R = 104, px = wx + ww - R - 34, py = wy + R + 34;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, R + 10, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(px, py, R, 0, 7); g.clip();
    const s = Math.max(2 * R / bmp.width, 2 * R / bmp.height), iw = bmp.width * s, ih = bmp.height * s;
    g.drawImage(bmp, px - iw / 2, py - R - (ih - 2 * R) * 0.28, iw, ih);
    g.restore(); bmp.close?.();
  }

  // 名字、职业
  let size = 116;
  g.font = `700 ${size}px ${FONT}`;
  const nw = g.measureText(nick).width;
  if (nw > W - 160) size = Math.floor(size * (W - 160) / nw);
  text(nick, 80, 1330, size, K.fg, 700);
  text(`${K.label} · ${job}`, 80, 1404, 42, K.dim);

  // 内核标签
  let tx = 80;
  g.font = `700 34px ${FONT}`;
  const widths = tags.map((t) => g.measureText(t.label).width + 56);
  tags.forEach((t, i) => {
    g.fillStyle = i ? K.chip : K.main;
    g.beginPath(); g.roundRect(tx, 1446, widths[i], 72, 36); g.fill();
    text(t.label, tx + 28, 1494, 34, i ? K.chipInk : K.mainInk, 700);
    tx += widths[i] + 14;
  });
  // 玩笑匹配度：同一个名字和标签永远算出同一个数
  const match = 61 + (Number(hashNo(nick + tags.map((t) => t.label).join(''))) * 7) % 39;
  const word = match >= 90 ? '建议立刻约饭，别点折耳根' : match >= 76 ? '可以一起给自己开复盘会' : '还差一个食堂橘子的距离';
  g.fillStyle = K.moon; g.beginPath(); g.roundRect(80, 1570, W - 160, 190, 56); g.fill();
  text(`${match}%`, 124, 1700, 104, K.fg, 700);
  text('与韩明珠抽象脑电波契合度', 400, 1652, 34, K.fg, 700);
  text(word, 400, 1708, 32, K.fg);
  g.font = `500 32px ${FONT}`;
  let note = line || '全宇宙只有这一只'; while (g.measureText(note).width > 640) note = note.slice(0, -2) + '…';
  text(note, 80, 1838, 32, K.dim);
  text('明珠宇宙出品', W - 80, 1838, 32, K.dim, 500, 'right');

  if (UGC.frame[skin]) {
    try { g.drawImage(await loadImg(UGC.frame[skin]), 0, 0, W, H); } catch { /* 无框图则保持代码绘制 */ }
  }
  return c.toDataURL('image/jpeg', 0.92);
}
