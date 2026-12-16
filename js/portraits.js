/* 包装盒上的剪影：用她本人的正面照。 */
const copy = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; };
const tint = (src, color) => { const c = copy(src), g = c.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c; };

export async function loadArt() {
  const im = new Image();
  // 最多等 3 秒，取不到就只印问号，不耽误开场
  await new Promise((ok, no) => { im.onload = ok; im.onerror = no; setTimeout(() => no(new Error('超时')), 3000); im.src = 'assets/img/face/mingzhu-front.webp?v=30'; });
  return { shadow: copy(im), tint };
}
