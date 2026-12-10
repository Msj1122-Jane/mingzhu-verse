/* 画布上的字不会自动等字体：先把要用到的字取回来，再开始画。最多等 4 秒，取不到就用系统字体。 */
const BASE = '哈我去准时断电米跳远尺子量的未实施今晚爆满明珠脱口秀探店早八画展跑完有橘子到此游维港平行通证第号开关门晚时明珠宇宙赛博纪元十年后 · 随机一款隐藏你会是什么入睡耗时的小明珠猫猫之家人格盲盒0123456789%.?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz/—';
export function fontsReady(text = '') {
  const t = BASE + text;
  const load = Promise.all([500, 700].map((w) => document.fonts.load(`${w} 40px "MZ Round"`, t))).catch(() => {});
  return Promise.race([load, new Promise((r) => setTimeout(r, 4000))]);
}
