/* 流程编排：开场 → 货架 → 选盒摇盒 → 拆盒 → 把玩 → 配对解锁 → 端盒 → 复刻 */
import { AUDIO, VOICE, PERSON, SITE, WORLDS, CORES, BOXES, UGC, SYS, sysOf } from './config.js';
import { Stage } from './stage.js';
import { Sound } from './audio.js';
import { makePoster } from './poster.js';
import { AvatarView, readTraits, TRAITS, OPTIONS, LOOK0 } from './avatar.js';
import { wait, isTouch } from './util.js';
import { setFigureAccent } from './figure.js';
import { shootPortraits } from './portraits.js';
import { fontsReady } from './fonts.js';
import { EGG_TEXT } from './eggs.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const sound = new Sound();
const STORE = 'mingzhu-verse.collected.v1';
const isWide = () => innerWidth > 760;
const HUE = { listen: '#4fc9f7', eat: '#ffbf4d', speak: '#ff7f86', ssr: '#49d7ab' };

/* 开场珍珠跳着的时候，把字体和立绘备好，再搭 3D 舞台 */
setFigureAccent(0xffb52e);
await fontsReady(EGG_TEXT);
const art = await shootPortraits().catch((err) => { console.error('立绘渲染失败', err); return null; });
const pic = (kind, id) => (art ? art[kind][id].toDataURL() : '');
// 有真模型的用模型拍的头像（assets/img/face/盒子id.webp），没有的现画
const FACE = Object.fromEntries(BOXES.map((b) => [b.id, b.model ? `assets/img/face/${b.id}.webp` : pic('bust', b.id)]));

const store = {
  load() { try { return new Set(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch { return new Set(); } },
  save(set) { try { localStorage.setItem(STORE, JSON.stringify([...set])); } catch { /* 无痕模式下忽略 */ } },
};

const state = {
  world: 'cyber',
  mode: 'intro',
  collected: store.load(),
  drawn: { cyber: new Set(), y2036: new Set() },
  forceSSR: false,
  pending: null,
  current: null,
  busy: false,
  bubbleIdx: -1,
  bubbleTimer: 0,
  pokeN: 0,
  shakeN: 0,
  after: null,
};

const setMode = (m) => { state.mode = m; body.dataset.mode = m; syncMusic(); };
/* 现实里的她（现实卡、结尾页、海报页）放电台配乐，其余时候放主舞台配乐 */
function syncMusic() {
  const real = state.mode === 'inspect' && document.querySelector('.p-tabs .on')?.dataset.tab === 'real' && pairUnlocked(state.current.core);
  sound.music(document.querySelector('.sheet.on') || real ? 'radio' : state.mode === 'intro' ? null : 'stage');
}
const pairUnlocked = (core) => BOXES.filter((b) => b.core === core).every((b) => state.collected.has(b.id));

/* ======================================================================
   3D 舞台
   ====================================================================== */
const hsLayer = $('#hotspots');
const bubble = $('#bubble');
let hsEls = [];

const stage = new Stage($('#gl'), {
  onPickBox: (i) => { if (state.mode === 'shelf' && !state.busy) pickBox(i); },
  onHoverBox: (i) => { if (i !== null) sound.hover(i); },
  onRattle: (p) => sound.rattle(p),
  onPoke: () => {
    const def = state.current;
    if (!def) return;
    sound.tick();
    const idx = state.pokeN++ % def.hotspots.length;
    setDrawer(false);
    say(idx, true);
  },
  onHotspots: (list) => {
    if (!list) { hsEls.forEach((el) => el.classList.add('off')); return; }
    list.forEach((p, i) => {
      const el = hsEls[i];
      if (!el) return;
      el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      el.classList.toggle('off', !p.visible);
      el.classList.toggle('r', p.x > innerWidth * 0.58);
    });
    if (state.bubbleIdx >= 0 && list[state.bubbleIdx]) placeBubble(list[state.bubbleIdx]);
  },
}, art);

/* ======================================================================
   开场
   ====================================================================== */
const intro = $('#intro');
if (art) intro.querySelectorAll('[data-cast]').forEach((el) => {
  const ids = BOXES.filter((b) => b.world === el.dataset.cast && b.rarity !== 'SSR').map((b) => b.id);
  const real = ids.every((id) => BOXES.find((b) => b.id === id).model);       // 三款都有真模型才换，免得两种画风混在一张卡上
  el.innerHTML = (real ? [ids[1], ids[0], ids[2]] : [ids[1], ids[2], ids[0]]).map((id, i) => `<img src="${real ? `assets/img/face/${id}-full.webp` : pic('body', id)}" alt=""${real && i === 1 ? ' style="z-index:3"' : ''}>`).join('');
});
requestAnimationFrame(() => intro.classList.add('ready'));
// 访客还在选宇宙的时候，先把音乐和欢迎语取回来，点进去就能响
setTimeout(() => { fetch(AUDIO.music.stage.src).then((r) => r.arrayBuffer()).catch(() => {}); [SYS.enter_cyber, SYS.enter_y2036].forEach((l) => l.src && sound.loadVoice(l.src)); }, 300);

intro.querySelectorAll('[data-enter]').forEach((btn) => btn.addEventListener('click', () => enter(btn.dataset.enter)));

async function enter(world) {
  if (intro.classList.contains('leaving')) return;
  sound.unlock();
  sound.setWorld(world);
  sound.toggle();
  intro.dataset.pick = world;
  intro.classList.add('leaving');
  applyWorld(world);
  stage.jumpToWorld(world);
  await wait(520);
  sound.whoosh(world);
  intro.classList.add('gone');
  setMode('shelf');
  renderShelfCopy();
  wait(700).then(() => { if (state.mode === 'shelf') announce(SYS[`enter_${state.world}`]); });
  warmVoices(world);
  nudgeSoon();
  await wait(1300);
  intro.remove();
}

/* 这个宇宙用得到的播报先取回来，播的时候不卡。等音乐先下完一会儿，再一个一个取，不和按钮、音乐抢网 */
let warmId = 0;
async function warmVoices(world) {
  const id = ++warmId;
  await new Promise((r) => setTimeout(r, 4000));
  if (world === 'cyber') ['ssr', 'ban', 'zhu', 'sleep', 'noroot', 'math', 'hush'].forEach((n) => { new Image().src = `assets/img/cyber/${n}.webp`; });
  else ['show', 'harbour'].forEach((n) => { new Image().src = `assets/img/y2036/${n}.webp`; });
  const B = BOXES.filter((b) => b.world === world);
  const list = [...B.flatMap((b) => [sysOf('hint', b).src, b.rarity === 'SSR' ? SYS.ssr.src : sysOf('open', b).src, b.voice]), ...B.flatMap((b) => b.hotspots.map((h) => h.voice)), ...Object.values(SYS).map((l) => l.src)];
  for (const src of new Set(list)) { if (id !== warmId) return; if (src) await sound.loadVoice(src); }
  // 电脑上顺手把模型也取回来（每款 2 MB 多），手机省流量，拆到再下
  if (!isTouch() && isWide()) for (const b of B) { if (id !== warmId) return; if (b.model) await fetch(b.model).then((r) => r.arrayBuffer()).catch(() => {}); }
}
/* 在货架前站着不动半分钟，系统会催一句，最多催两次 */
let nudgeTimer = 0, nudges = 0;
function nudgeSoon() {
  clearTimeout(nudgeTimer);
  if (nudges >= 2) return;
  nudgeTimer = setTimeout(() => {
    if (state.mode === 'shelf' && !document.hidden && !document.querySelector('.sheet.on')) { nudges++; announce(SYS.idle); }
    nudgeSoon();
  }, 30000);
}
addEventListener('pointerdown', () => { if (state.mode !== 'intro') nudgeSoon(); });

/* ======================================================================
   世界
   ====================================================================== */
function applyWorld(world) {
  state.world = world;
  body.dataset.world = world;
  sound.setWorld(world);
  document.querySelector('meta[name="theme-color"]').content = world === 'cyber' ? '#1b2fff' : '#ffe6c8';
  $('#switch').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.world === world)));
}

function renderShelfCopy() {
  const w = WORLDS[state.world];
  $('#scTitle').textContent = w.headline;
  $('#scTag').textContent = '摇一摇，看看掉出哪个明珠';
}

async function changeWorld(world) {
  if (world === state.world || state.busy || state.mode === 'intro') return;
  state.busy = true;
  closeSheets();
  hideBubble();
  clearHotspots();
  sound.toggle();
  sound.setWorld(world);
  sound.whoosh(world);
  const cur = $('#curtain');
  cur.className = world;
  $('#cName').textContent = WORLDS[world].name;
  cur.style.visibility = 'visible';
  const inFrames = [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }];
  await cur.animate(inFrames, { duration: 620, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' }).finished;
  if (state.pending && state.mode === 'focus') state.drawn[state.world].delete(state.pending.id);
  state.pending = null;
  state.current = null;
  applyWorld(world);
  stage.jumpToWorld(world);
  setMode('shelf');
  renderShelfCopy();
  renderDex(state.fresh);
  state.fresh = null;
  await wait(380);
  const outFrames = [{ clipPath: 'circle(75% at 50% 50%)', opacity: 1 }, { clipPath: 'circle(75% at 50% 50%)', opacity: 0 }];
  await cur.animate(outFrames, { duration: 500, easing: 'ease-out', fill: 'forwards' }).finished;
  cur.style.visibility = 'hidden';
  cur.getAnimations().forEach((a) => a.cancel());
  state.busy = false;
  warmVoices(world);
  announce(SYS[`enter_${world}`]);
}

$('#switch').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => changeWorld(b.dataset.world)));

/* ======================================================================
   选盒 → 摇 → 拆
   ====================================================================== */
function draw(world) {
  const list = BOXES.filter((b) => b.world === world);
  const ssrDef = list.find((b) => b.rarity === 'SSR');
  if (state.forceSSR) {
    state.forceSSR = false;
    body.classList.remove('force-ssr');
    state.drawn[world].add(ssrDef.id);
    return ssrDef;
  }
  let pool = list.filter((b) => !state.drawn[world].has(b.id));
  if (!pool.length) { state.drawn[world].clear(); pool = list; }
  const regs = pool.filter((b) => b.rarity !== 'SSR');
  const ssrIn = pool.includes(ssrDef);
  const pick = (ssrIn && (Math.random() < SITE.ssrRate || !regs.length)) ? ssrDef : regs[Math.floor(Math.random() * regs.length)];
  state.drawn[world].add(pick.id);
  return pick;
}

let typeTimer = 0;
function typeInto(el, text, speed = 32) {
  clearInterval(typeTimer);
  el.textContent = '';
  let i = 0;
  typeTimer = setInterval(() => {
    el.textContent = text.slice(0, ++i);
    if (i >= text.length) clearInterval(typeTimer);
  }, speed);
}

async function pickBox(i) {
  state.busy = true;
  sound.tick();
  const def = draw(state.world);
  sound.stopVoice();
  state.pending = def;
  state.shakeN = 0;
  setMode('focus');
  $('#fHint').textContent = '';
  if (!window.DeviceMotionEvent?.requestPermission) listenMotion();
  resetHold();
  const slow = setTimeout(() => { if (state.mode === 'focus') $('#fHint').textContent = '她在路上了，稍等一下'; }, 3200);   // 模型下载慢时给个交代
  await stage.focus(i, def);
  clearTimeout(slow);
  if (state.mode === 'focus') typeInto($('#fHint'), def.hint, 34);
  state.busy = false;
}

let shookAt = 0;
function shakeNow() {
  const now = performance.now();
  if (now - shookAt < 700) return;
  shookAt = now;
  navigator.vibrate?.(60);
  stage.shakeBox(1);
  sound.shake();
  if (!state.pending || state.mode !== 'focus') return;
  // 第一下念线索；摇个没完就提醒一句；中间几下只响盒子
  const n = state.shakeN++, line = n % 4 === 3 ? SYS.shake_again : sysOf('hint', state.pending);
  typeInto($('#fHint'), line.text, 40);
  if (n % 4 === 0 || n % 4 === 3) { sound.stopVoice(); setTimeout(() => { if (state.mode === 'focus') announce(line, false); }, 650); }
}
$('#btnShake').addEventListener('click', () => { listenMotion(); shakeNow(); });

/* 手机：真的晃手机就能摇盒子。苹果手机要先在点击里问一次授权，问不到就继续用按钮 */
let motionOn = false, jolts = [];
function listenMotion() {
  const D = window.DeviceMotionEvent;
  if (motionOn || !D || !isTouch()) return;
  motionOn = true;
  const on = () => addEventListener('devicemotion', (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || state.mode !== 'focus' || state.busy) return;
    const f = Math.abs(Math.hypot(a.x || 0, a.y || 0, a.z || 0) - 9.8), now = performance.now();
    if (f > 8) jolts.push(now);
    jolts = jolts.filter((t) => now - t < 600);
    if (jolts.length >= 3) { jolts = []; shakeNow(); }
  });
  if (D.requestPermission) D.requestPermission().then((r) => { if (r === 'granted') on(); }).catch(() => {});
  else on();
}
/* 电脑：按住鼠标快速左右甩，也算摇 */
let swing = null;
addEventListener('pointerdown', (e) => { swing = state.mode === 'focus' && !e.target.closest?.('button,a') ? { x: e.clientX, dir: 0, turns: [] } : null; });
addEventListener('pointermove', (e) => {
  if (!swing || state.mode !== 'focus') return;
  const dx = e.clientX - swing.x;
  if (Math.abs(dx) < 36) return;
  const dir = Math.sign(dx), now = performance.now();
  if (swing.dir && dir !== swing.dir) swing.turns = [...swing.turns.filter((t) => now - t < 900), now];
  swing.dir = dir; swing.x = e.clientX;
  if (swing.turns.length >= 2) { swing.turns = []; shakeNow(); }
});
['pointerup', 'pointercancel'].forEach((n) => addEventListener(n, () => { swing = null; }));
$('#btnBack').addEventListener('click', () => {
  if (state.pending) state.drawn[state.world].delete(state.pending.id);
  backToShelf();
});

/* 长按拆盒：按住蓄力，松手回弹 */
const hold = $('#btnOpen');
const holdFill = $('#holdFill');
let holdP = 0, holdOn = false, holdRaf = 0, holdLast = 0, rattleAcc = 0;
function resetHold() { holdP = 0; holdOn = false; renderHold(); }
function renderHold() {
  holdFill.style.strokeDashoffset = String(339.3 * (1 - holdP));
  hold.classList.toggle('holding', holdOn);
}
function holdLoop(now) {
  const dt = Math.min(0.05, (now - holdLast) / 1000);
  holdLast = now;
  holdP = Math.max(0, Math.min(1, holdP + (holdOn ? dt / 1 : -dt / 0.35)));
  renderHold();
  if (holdOn) {
    rattleAcc += dt;
    if (rattleAcc > 0.14 - holdP * 0.08) { rattleAcc = 0; sound.rattle(0.25 + holdP * 0.6); stage.shakeBox(0.25 + holdP * 0.6); }
  }
  if (holdP >= 1) { holdOn = false; renderHold(); openBox(); return; }
  if (holdOn || holdP > 0) holdRaf = requestAnimationFrame(holdLoop);
}
hold.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'focus' || state.busy) return;
  e.preventDefault();
  hold.setPointerCapture?.(e.pointerId);
  holdOn = true;
  holdLast = performance.now();
  cancelAnimationFrame(holdRaf);
  holdRaf = requestAnimationFrame(holdLoop);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => hold.addEventListener(ev, () => { holdOn = false; }));
hold.addEventListener('contextmenu', (e) => e.preventDefault());

const ssrEl = $('#ssr');
function flash(strength) {
  $('#flash').animate([{ opacity: strength }, { opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
}

async function openBox() {
  if (state.busy || !state.pending) return;
  state.busy = true;
  sound.stopVoice();
  const def = state.pending;
  const ssr = def.rarity === 'SSR';
  setMode('opening');
  hideBubble();
  await stage.open(ssr, {
    charge: () => sound.charge(ssr ? 1.5 : 0.95, ssr),
    ssrPause: () => { sound.ssrPause(); ssrEl.className = 'on'; },
    burst: () => {
      sound.burst(ssr);
      flash(ssr ? 0.95 : state.world === 'cyber' ? 0.5 : 0.35);
      if (ssr) {
        ssrEl.className = 'on show';
        setTimeout(() => { ssrEl.className = 'on show out'; }, 1900);
        setTimeout(() => { ssrEl.className = ''; }, 2700);
      }
    },
  });
  state.pending = null;
  state.current = def;
  state.pokeN = 1;
  fillPanel(def);
  buildHotspots(def);
  setMode('inspect');
  setDrawer(false);
  framePanel();
  collect(def);
  // 先报幕，再轮到她开口；中途戳了别的就不抢话
  const free = () => state.current === def && state.mode === 'inspect' && state.bubbleIdx < 0;
  setTimeout(async () => {
    if (!free()) return;
    const ms = await announce(ssr ? SYS.ssr : sysOf('open', def), false);
    setTimeout(() => { if (free()) say(0); }, ms ? ms + 150 : 300);
  }, ssr ? 2400 : 700);
  state.busy = false;
}

async function backToShelf() {
  if (state.busy || state.mode === 'shelf' || state.mode === 'intro') return;
  state.busy = true;
  closeSheets();
  hideBubble();
  clearHotspots();
  sound.tick();
  setMode('shelf');
  renderShelfCopy();
  renderDex(state.fresh);
  state.fresh = null;
  state.current = null;
  state.pending = null;
  await stage.backToShelf();
  state.busy = false;
}

$('#btnAgain').addEventListener('click', backToShelf);
$('#btnOther').addEventListener('click', () => changeWorld(state.world === 'cyber' ? 'y2036' : 'cyber'));

/* ======================================================================
   把玩：热点 + 语音气泡
   ====================================================================== */
function buildHotspots(def) {
  clearHotspots();
  hsEls = def.hotspots.map((h, i) => {
    const b = document.createElement('button');
    b.className = `hs off${h.voice ? ' vo' : ''}`;
    if (h.voice) sound.loadVoice(h.voice);
    b.setAttribute('aria-label', h.label);
    b.innerHTML = `<span>${h.label}</span>`;
    b.addEventListener('click', () => { sound.tick(); stage.poke(); setDrawer(false); say(i, true); });
    hsLayer.appendChild(b);
    return b;
  });
  // 手机没有悬停：刚拆开的几秒把每个点的名字亮出来
  hsLayer.classList.add('hint');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => hsLayer.classList.remove('hint'), 7000);
}
let hintTimer = 0;
function clearHotspots() { hsLayer.innerHTML = ''; hsEls = []; }

/* 系统播报：念出来，同时在顶上亮字幕 */
async function announce(line, caption = true) {
  const ms = await sound.sys(line);
  if (ms && caption) toast(line.text, ms + 500, true);
  return ms;
}

/* 赛博纪元的全息弹窗：戳一下就在人旁边投出来 */
const holo = $('#holo');
let holoTimer = 0;
function showHolo(card, ms = 3600, right = false) {
  clearTimeout(holoTimer);
  if (!card) { holo.className = ''; return; }
  const im = holo.firstElementChild;
  im.onload = () => { holo.className = ''; void holo.offsetWidth; holo.className = `on ${card}${right ? ' rt' : ''}`; };
  im.src = `assets/img/${state.world}/${card}.webp`;
  holoTimer = setTimeout(() => { holo.className = ''; }, ms);
}

/* 说一句话。有配音时：气泡晚 0.3 秒出来，逐字跟着人声走，说完闪一下再收。
   前后有系统播报的，气泡先变成深色显示播报，再换回她的话 */
function say(idx, zoom = false) {
  const def = state.current;
  if (!def) return;
  const h = def.hotspots[idx];
  const job = state.sayJob = {};
  state.bubbleIdx = idx;
  clearInterval(typeTimer);
  clearTimeout(state.bubbleTimer);
  bubble.classList.remove('done', 'sys', 'ai');
  $('#bTxt').textContent = '';
  stage.playEgg(idx);
  stage.lookAtSpot(zoom ? idx : -1);
  const alive = () => state.sayJob === job && state.current === def;
  const later = (ms, fn) => { state.bubbleTimer = setTimeout(() => { if (alive()) fn(); }, ms); };
  const type = (text, ms, kind) => {
    const chars = [...text];
    let i = 0;
    clearInterval(typeTimer);
    $('#bTxt').textContent = '';
    bubble.classList.toggle('sys', kind === 'sys');
    bubble.classList.toggle('ai', kind === 'ai');
    bubble.classList.add('on');
    typeTimer = setInterval(() => {
      $('#bTxt').textContent = chars.slice(0, ++i).join('');
      if (i >= chars.length) clearInterval(typeTimer);
    }, ms / chars.length);
  };
  const end = () => { bubble.classList.add('done'); later(1500, () => { hideBubble(); afterTalk(); }); };
  sound.speak(h.line, h.voice, h.pre, h.post).then((r) => {
    if (!alive() || !r) return;
    const main = r.main || h.line.length * 58 + 3200;
    showHolo(h.card, r.lead + main + 900, zoom && h.pos[0] > 0.1);   // 投在人让出来的那一侧
    const pre = r.lead && SYS[h.pre]?.text, post = r.tail && SYS[h.post]?.text;
    if (pre) type(pre, Math.max(600, r.lead - 700), 'sys');
    later(r.lead + 300, () => {
      type(h.line, Math.min(main - 700, h.line.length * 170), h.ai && r.voiced && 'ai');
      later(main - 350, () => {
        if (!post) { end(); return; }
        type(post, Math.max(600, r.tail - 600), 'sys');
        later(r.tail + 200, end);
      });
    });
  });
}
/* 她说完之后补一条播报，比如配对成功 */
function afterTalk() {
  const line = state.after;
  state.after = null;
  if (line && state.mode === 'inspect') announce(line);
}
function hideBubble() {
  bubble.classList.remove('on', 'done', 'sys', 'ai');
  showHolo(null);
  state.bubbleIdx = -1;
  state.sayJob = null;
  clearInterval(typeTimer);
  clearTimeout(state.bubbleTimer);
  stage.lookAtSpot(-1);
  sound.stopVoice();
}
function placeBubble(p) {
  // 手机：贴在资料卡上沿，只盖住底座，不挡脸
  if (!isWide()) {
    const top = $('#panel').getBoundingClientRect().top - bubble.offsetHeight - 10;
    bubble.style.left = '12px'; bubble.style.top = `${Math.max(72, top)}px`;
    return;
  }
  const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
  let x = p.x + 26, y = p.y - bh - 18;
  const maxX = isWide() ? innerWidth - Math.min(400, innerWidth * 0.34) - 60 - bw : innerWidth - bw - 10;
  const mid = (innerWidth - Math.min(400, innerWidth * 0.34) - 60) / 2;
  if (x > maxX || (p.x < mid - 60 && p.x - bw - 26 > 10)) x = p.x - bw - 26;   // 左边的道具往左弹，不挡脸
  x = Math.max(10, Math.min(x, innerWidth - bw - 10));
  y = Math.max(72, Math.min(y, innerHeight - bh - 90));
  bubble.style.left = `${x}px`;
  bubble.style.top = `${y}px`;
}

/* ======================================================================
   档案面板
   ====================================================================== */
function fillPanel(def) {
  const rar = $('#pRar');
  rar.textContent = def.rarity === 'SSR' ? '隐藏款' : '常规款';
  rar.classList.toggle('ssr', def.rarity === 'SSR');
  $('#pCore').textContent = `人格核心 · ${CORES[def.core].name}`;
  $('#pName').textContent = def.name;
  $('#pDoss').textContent = def.dossier;
  const ul = $('#pStats');
  ul.innerHTML = def.stats.map(([k, v]) => `<li><span>${k}</span><span class="v">${v}</span><span class="meter" style="--v:0"></span></li>`).join('');
  setTimeout(() => ul.querySelectorAll('.meter').forEach((m, i) => m.style.setProperty('--v', def.stats[i][1])), 700);
  setTab('verse');
  renderReal(def);
}

/* 001 现实卡：包装背面的说明书 */
const manual = ({ title, spec, use, warn }, no) => `<div class="man"><div class="man-h"><small>人类使用说明书 · 001-${no}</small><h3>${title}</h3></div>
  <dl><dt>出厂规格</dt><dd>${spec}</dd><dt>最佳用法</dt><dd>${use}</dd><dt class="w">危险警告</dt><dd>${warn}</dd></dl>
  <div class="man-f" aria-hidden="true"><i class="bar"></i><b>严禁点<br>折耳根</b></div></div>`;
const MAN_NO = { eat: 'A', listen: 'B', speak: 'C', ssr: 'D' };

function renderReal(def) {
  const core = CORES[def.core];
  const pane = $('#pReal');
  if (pairUnlocked(def.core)) {
    pane.innerHTML = `<div class="real">${manual(core.reality, MAN_NO[def.core])}${core.reality.voice ? `<button class="btn" id="playReal">${core.reality.ai ? '听听这句' : '听她自己说'}${core.reality.ai ? '<i class="tag">AI 复刻</i>' : ''}</button><p class="said" id="said"></p>` : ''}</div>`;
    pane.querySelector('#playReal')?.addEventListener('click', () => { hideBubble(); sound.speak('', core.reality.voice); pane.querySelector('#said').textContent = `“${core.reality.line}”`; });
  } else {
    const other = BOXES.find((b) => b.core === def.core && b.world !== def.world);
    const ow = WORLDS[other.world].name.split(' ')[0];
    pane.innerHTML = `<div class="real"><h3>还差另一个她</h3><p>「${core.name}」的她，在${ow}宇宙还有一款。拆到那一款，就能解锁她的人类使用说明书。</p><button class="btn" id="goPair">去${ow}找她</button></div>`;
    pane.querySelector('#goPair').addEventListener('click', () => changeWorld(other.world));
  }
}

function setTab(tab) {
  document.querySelectorAll('.p-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  document.querySelectorAll('.p-pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === tab));
  syncMusic();
}
document.querySelectorAll('.p-tabs button').forEach((b) => b.addEventListener('click', () => { sound.toggle(); setTab(b.dataset.tab); }));

/* ======================================================================
   收集与图鉴
   ====================================================================== */
function collect(def) {
  const had = state.collected.has(def.id);
  state.collected.add(def.id);
  store.save(state.collected);
  renderDex();
  state.fresh = def.id;
  if (!had && pairUnlocked(def.core)) {
    renderReal(def);
    setTimeout(() => {
      toast(`集齐一对「${CORES[def.core].name}」，解锁人类使用说明书`);
      sound.unlock001();
      state.after = SYS.pair;
    }, def.rarity === 'SSR' ? 3000 : 1500);
  }
}

function renderDex(popId) {
  $('#dex').innerHTML = BOXES.map((b) => {
    const has = state.collected.has(b.id);
    return `<span class="slot${has ? ' has' : ''}${b.rarity === 'SSR' ? ' ssr' : ''}${b.id === popId ? ' pop' : ''}" style="--c:${HUE[b.core]}" title="${has ? b.name : '还没拆到'}">${has ? `<img src="${FACE[b.id]}" alt="${b.name}">` : '?'}</span>`;
  }).join('');
  $('#cntBox').textContent = state.collected.size;
}

let toastTimer = 0;
function toast(msg, ms = 3200, sys = false) {
  const t = $('#toast');
  t.classList.toggle('sys', sys);
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

/* ======================================================================
   端盒：真人页
   ====================================================================== */
function openFinale() {
  if (state.mode === 'intro') return;
  hideBubble();
  sound.unlock001();
  const photo = $('#fnPhoto');
  photo.innerHTML = '';
  const im = new Image();
  im.alt = PERSON.name;
  im.src = PERSON.photo || 'assets/img/face/y2036-eat-full.webp';       // 没放照片时用手办全身照
  im.classList.toggle('toon', !PERSON.photo);
  photo.appendChild(im);
  $('#fnName').textContent = PERSON.name;
  $('#fnIntro').innerHTML = PERSON.intro.map((l) => `<li>${l}</li>`).join('');
  // 双子卡槽：正面是同一颗核心的两款，翻过来是说明书
  $('#fnCards').innerHTML = ['eat', 'listen', 'speak', 'ssr'].map((k) => {
    const two = BOXES.filter((x) => x.core === k);
    return `<div class="mc" role="button" tabindex="0" aria-label="翻开${CORES[k].name}的说明书" style="--c:${HUE[k]}"><div class="mc-in">
      <div class="mc-a"><div class="twin">${two.map((x) => `<span><img src="${FACE[x.id]}" alt="${x.name}"></span>`).join('<i></i>')}</div><b>${CORES[k].name}</b><p>${two.map((x) => x.name).join('<br>')}</p><em>点一下，看说明书</em></div>
      <div class="mc-b">${manual(CORES[k].reality, MAN_NO[k])}</div></div></div>`;
  }).join('');
  $('#fnNote').textContent = `${VOICE.ai ? '带“AI 复刻”标注的台词，经韩明珠本人同意，由 AI 模仿她的声音念出；其余台词是她本人录的。' : ''}${VOICE.sys ? '系统播报是 AI 声音。' : ''}${VOICE.ai || VOICE.sys ? 'AI 语音由 OmniVoice 生成，其中用到 Boson Higgs Audio 2 和 Meta Llama 3 的技术，仅作非商业用途。' : ''}赛博纪元的城市和两个宇宙的弹窗画面，由组员用 AI 生成后修改。`;
  $('#fnClose').textContent = PERSON.closing;
  const qr = $('#fnQr');
  qr.innerHTML = '';
  if (PERSON.qr) { const q = new Image(); q.alt = '微信二维码'; q.src = PERSON.qr; qr.appendChild(q); }
  else qr.textContent = '放二维码';             // 明确的占位，不伪造二维码
  $('#fnQrHint').textContent = PERSON.qrHint;
  $('#finale').classList.add('on');
  syncMusic();
  $('#finale').scrollTop = 0;
  if (PERSON.voice) {
    photo.onclick = () => sound.speak('', PERSON.voice);
    sound.loadVoice(PERSON.voice);
    clearTimeout(byeTimer);
    byeTimer = setTimeout(async () => {
      const here = () => $('#finale').classList.contains('on');
      const ms = here() ? await announce(SYS.take) : 0;
      byeTimer = setTimeout(() => { if (here()) photo.onclick(); }, ms + 250);
    }, 700);
  }
}
let byeTimer = 0;

const flipCard = (e) => { const c = e.target.closest('.mc'); if (c) { c.classList.toggle('on'); sound.toggle(); } };
$('#fnCards').addEventListener('click', flipCard);
$('#fnCards').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipCard(e); } });
$('#btnTake').addEventListener('click', () => { sound.tick(); openFinale(); });

/* ======================================================================
   UGC 复刻
   ====================================================================== */
const ugc = { tags: [], skin: 'cyber', file: null, look: { ...LOOK0 }, traits: [], view: null };
const ugTags = () => (ugc.tags.length ? ugc.tags : [UGC.tags.find((t) => t.trait === ugc.traits[0]) || UGC.tags[2]]);
let moldTimer = 0;
/* 长相、标签、描述任何一样变了，就重新捏一次 */
function mold(soon = 0) {
  clearTimeout(moldTimer);
  moldTimer = setTimeout(() => {
    if (!$('#ugc').classList.contains('on')) return;
    ugc.view ??= new AvatarView($('#ugGl'));
    ugc.traits = readTraits(ugc.tags.map((t) => t.trait), $('#ugWords').value);
    ugc.view.set({ look: ugc.look, traits: ugc.traits, world: ugc.skin });
    ugc.view.start();
    $('#ugBox').dataset.skin = ugc.skin;
    const said = readTraits([], $('#ugWords').value).filter((k) => ugc.traits.includes(k));
    $('#ugHit').textContent = said.length ? `捏进去了：${said.map((k) => TRAITS[k].name).join('、')}` : $('#ugWords').value.trim() ? '没找到能做成道具的词，试试写爱好、宠物或口头禅。这句话会印在通行证上。' : '';
  }, soon);
}
$('#ugName').addEventListener('input', () => { $('#ugNick').textContent = $('#ugName').value.trim() || '你的名字'; });
$('#ugWords').addEventListener('input', () => mold(450));
$('#ugTags').innerHTML = UGC.tags.map((t, i) => `<button type="button" data-i="${i}">${t.label}</button>`).join('');
$('#ugTags').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const t = UGC.tags[+b.dataset.i];
  const k = ugc.tags.indexOf(t);
  if (k >= 0) ugc.tags.splice(k, 1);
  else { if (ugc.tags.length >= 3) { toast('最多选 3 个标签'); return; } ugc.tags.push(t); }
  sound.tick();
  [...$('#ugTags').children].forEach((el) => el.classList.toggle('on', ugc.tags.includes(UGC.tags[+el.dataset.i])));
  mold();
});
$('.ug-skin').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  ugc.skin = b.dataset.skin;
  sound.tick();
  document.querySelectorAll('.ug-skin button').forEach((x) => x.classList.toggle('on', x === b));
  mold();
});
/* 手动微调 */
const KNOB = { hair: '发型', fringe: '刘海', glasses: '眼镜', hairColor: '发色', skin: '肤色', cloth: '衣服' };
function renderKnobs() {
  $('#ugKnobs').innerHTML = Object.entries(KNOB).map(([k, name]) => {
    const color = typeof OPTIONS[k][0] === 'string', now = ugc.look[k];
    const list = color ? [...new Set([ugc.seen?.[k], ...OPTIONS[k]].filter(Boolean))].map((c) => `<button type="button" class="dot${c === now ? ' on' : ''}" data-k="${k}" data-v="${c}" style="--d:${c}" aria-label="${name} ${c === ugc.seen?.[k] ? '照片里的颜色' : c}"></button>`)
      : OPTIONS[k].map(([v, t]) => `<button type="button" class="${v === now ? 'on' : ''}" data-k="${k}" data-v="${v}">${t}</button>`);
    return `<div class="ug-f"><span>${name}</span><div class="ug-tags">${list.join('')}</div></div>`;
  }).join('');
}
$('#ugKnobs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  ugc.look[b.dataset.k] = b.dataset.v;
  sound.tick(); renderKnobs(); mold();
});
renderKnobs();
/* 照片：在本机读出特征，直接换到小人身上 */
let photoJob = 0;
$('#ugPhoto').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const job = ++photoJob, seen = $('#ugSeen');
  ugc.file = file;
  $('#ugPhotoName').textContent = '换一张照片';
  seen.textContent = '正在看照片…第一次要多等几秒';
  $('#ugBox').classList.add('busy');
  try {
    const r = await (await import('./face.js')).readFace(file);
    if (job !== photoJob) return;
    if (!r.ok) { seen.textContent = r.why === 'open' ? '这张照片打不开，换成 JPG 或 PNG 试试。' : '没找到正脸。换一张正面、亮一点的，或者在下面自己捏。'; $('#ugMore').open = true; return; }
    ugc.seen = r.look;
    ugc.look = { ...ugc.look, ...r.look };
    const nm = (k) => OPTIONS[k].find((o) => o[0] === ugc.look[k])[1];
    seen.textContent = `看到了：${nm('hair')}、${nm('fringe')}、${nm('glasses')}，${r.look.cloth ? '发色、肤色和衣服颜色' : '发色和肤色'}也照着配了。头发扎起来的，在下面改一下发型。`;
    renderKnobs(); mold();
    sound.toggle();
  } catch (err) {
    console.error('照片识别失败', err);
    if (job === photoJob) { seen.textContent = '识别工具没下载完整，检查网络后重新选一次照片，或者在下面自己捏。'; $('#ugMore').open = true; }
  } finally { if (job === photoJob) $('#ugBox').classList.remove('busy'); e.target.value = ''; }
});
$('#ugForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  document.activeElement?.blur?.();
  const go = $('#ugGo');
  go.disabled = true;
  go.textContent = '正在打印…';
  try {
    clearTimeout(moldTimer); mold(); await wait(60);
    $('#ugImg').src = await makePoster({ name: $('#ugName').value, words: $('#ugWords').value, file: ugc.file, tags: ugTags(), skin: ugc.skin, figure: ugc.view.shot() });
    $('#ugSave').textContent = isWide() ? '右键保存图片，发给朋友' : '长按图片保存，发到朋友圈';
    $('#ugc').classList.add('done');
    ugc.view.stop();
    sound.shutter();
    setTimeout(() => { if ($('#ugc').classList.contains('on')) announce(SYS.pass); }, 1300);
  } catch (err) {
    console.error(err);
    toast('打印机卡纸了，换一张照片试试');
  } finally {
    go.disabled = false;
    go.textContent = '打印我的平行宇宙通行证';
  }
});
$('#ugEdit').addEventListener('click', () => { sound.tick(); $('#ugc').classList.remove('done'); ugc.view?.start(); });
$('#btnUgc2').addEventListener('click', () => $('#btnUgc').click());
$('#btnUgc').addEventListener('click', () => {
  $('#ugc').classList.remove('done');
  sound.stopVoice();
  $('#finale').classList.remove('on');
  $('#ugc').classList.add('on');
  syncMusic();
  $('#ugc').scrollTop = 0;
  mold(30);
});

function closeSheets() { intro.classList.remove('under'); if (document.querySelector('.sheet.on')) sound.stopVoice(); document.querySelectorAll('.sheet.on').forEach((s) => s.classList.remove('on')); ugc.view?.stop(); syncMusic(); }
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => { sound.tick(); closeSheets(); }));

/* ======================================================================
   声音、键盘暗门、尺寸
   ====================================================================== */
/* 浏览器要求先有一次点击才能出声 */
['pointerdown', 'touchend', 'click'].forEach((ev) => addEventListener(ev, () => sound.unlock(), { capture: true }));   // 微信和旧版 iOS 只认抬手
document.addEventListener('pointerover', (e) => {
  const b = e.target.closest?.('button, a, label');
  if (e.pointerType === 'mouse' && b && !b.contains(e.relatedTarget)) sound.hover();
});
$('#mute').addEventListener('click', (e) => {
  sound.unlock();
  const off = !e.currentTarget.classList.contains('off');
  e.currentTarget.classList.toggle('off', off);
  if (off) sound.stopVoice();
  sound.setMuted(off);
  if (off && state.world === 'cyber' && state.mode !== 'intro') showHolo('hush', 1800);   // 静音：勿言
});

/* 讲台上用：让下一盒必出隐藏款。按 Shift+S（或 H），手机上连点三下左上角标志；右下角会亮一个小点，只有自己看得懂 */
function forceNext() { state.forceSSR = !state.forceSSR; body.classList.toggle('force-ssr', state.forceSSR); }
let taps = 0, tapT = 0;
$('.brand').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  clearTimeout(tapT);
  if (++taps >= 3) { taps = 0; forceNext(); return; }
  tapT = setTimeout(() => { taps = 0; location.href = $('.brand').href; }, 360);
});
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input')) return;
  const k = e.key.toLowerCase();
  if (k === 'h' || (k === 's' && e.shiftKey)) forceNext();
  else if (k === '1') changeWorld('cyber');
  else if (k === '2') changeWorld('y2036');
  else if (k === 'escape') { if (document.querySelector('.sheet.on')) closeSheets(); else backToShelf(); }
  else if (k === ' ' && state.mode === 'focus') { e.preventDefault(); openBox(); }
  else if (k === 'p') openFinale();
  else if (k === 'f') { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }
  else if (k === 'r' && e.shiftKey) { state.collected.clear(); store.save(state.collected); renderDex(); toast('图鉴已清空'); }
});

/* 信息面板占掉的那块屏幕，让镜头把人物让到剩下的空间正中 */
function framePanel() {
  if (isWide()) { stage.setInset(null); return stage.setPanelOffset(Math.min(400, innerWidth * 0.34) / 2 + 20, 0); }
  const open = panel.classList.contains('open');
  const peek = $('.p-tabs').offsetTop - 2;
  panel.style.setProperty('--peek', `${peek}px`);
  stage.setPanelOffset(0, 0);
  stage.setInset({ T: 72, B: open ? panel.offsetHeight + 8 : peek + 34, open });
}

/* 手机的底部抽屉：平时只露名字和按钮，上滑或点一下拉开档案 */
const panel = $('#panel');
function setDrawer(open) {
  if (isWide()) return;
  if (open) hideBubble();
  panel.classList.toggle('open', open);
  $('#pGrip').setAttribute('aria-expanded', String(open));
  $('#pGrip span').textContent = open ? '收起' : '上滑看档案';
  if (!open) $('.p-body').scrollTop = 0;
  if (state.mode === 'inspect') framePanel();
}
let drag = null;
panel.addEventListener('pointerdown', (e) => {
  if (isWide() || e.target.closest('.p-actions, .p-tabs, .p-body')) return;
  drag = { y: e.clientY, dy: 0, open: panel.classList.contains('open') };
  panel.setPointerCapture(e.pointerId);
});
panel.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.dy = e.clientY - drag.y;
  const range = panel.offsetHeight - $('.p-tabs').offsetTop;
  const y = Math.max(0, Math.min(range, (drag.open ? 0 : range) + drag.dy));
  panel.style.transition = 'none';
  panel.style.transform = `translateY(${y}px)`;
});
const dropDrawer = () => {
  if (!drag) return;
  const { dy, open } = drag;
  drag = null;
  panel.style.transition = panel.style.transform = '';
  setDrawer(Math.abs(dy) < 8 ? !open : dy < 0);      // 没怎么动就当点了一下
};
panel.addEventListener('pointerup', dropDrawer);
panel.addEventListener('pointercancel', dropDrawer);
$('#pGrip').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDrawer(!panel.classList.contains('open')); } });

addEventListener('resize', () => {
  if (state.mode === 'inspect') framePanel();
});

renderDex();
applyWorld('cyber');

/* 从发布页「生成我的盲盒」跳过来时，直接打开复刻生成器 */
if (location.hash === '#ugc') { intro.classList.add('under'); $('#btnUgc').click(); }
if (new URLSearchParams(location.search).has('debug')) window.__play = { stage, state, openBox, sound };
