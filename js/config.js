/* ==========================================================================
   明珠宇宙 · MINGZHU VERSE —— 内容与素材配置
   --------------------------------------------------------------------------
   团队只需要改这一个文件：
   · 文案：直接改中文字符串
   · 3D 模型：把 .glb 放进 assets/models/，把对应盒子的 model 填成路径
   · 语音：把 .mp3 放进 assets/voice/，填进 hotspots[].voice / reality.voice
   · 音效和配乐：放进 assets/audio/，在 AUDIO 里改文件名、音量、起止时间
   · 图片：真人照片、二维码放进 assets/img/，填进 PERSON
   留空（null）的素材会自动使用代码生成的占位效果，不会报错。
   ========================================================================== */

export const PERSON = {
  name: '韩明珠',
  nameEn: 'HAN MINGZHU',
  photo: null,            // 例：'assets/img/mingzhu.jpg'（竖版 3:4 最佳）
  qr: null,               // 例：'assets/img/wechat-qr.png'
  intro: [
    '低马尾，银框方眼镜。',
    '慢热，但熟了之后很抽象。',
    '擅长倾听，0.1 秒入睡，从不挑食。',
    '正在学着更松弛、更勇敢地表达自己。',
  ],
  closing: '平行宇宙里的她都很酷，但 001 号宇宙的这一个，就坐在你身边。',
  qrHint: '扫码加好友，备注「我拆到你了」',
};

export const SITE = {
  title: '明珠宇宙',
  titleEn: 'MINGZHU VERSE',
  slogan: '同一个她，换一个宇宙，照样发光。',
  ssrRate: 0.1,           // SSR 掉落率
};

/* 音效和配乐。vol 音量倍数（原文件响度差很多，这里拉平），from 从第几秒开始放，
   len 放多长，fade 结尾淡出；配乐 end 是循环点。时间单位都是秒。 */
export const AUDIO = {
  music: {
    stage: { src: 'assets/audio/bgm-stage.mp3', vol: 0.4, end: 160 },   // 主舞台
    radio: { src: 'assets/audio/bgm-radio.mp3', vol: 0.42, end: 193.9 },    // 现实卡、结尾页、海报页
  },
  sfx: {
    hover:     { src: 'assets/audio/hover.mp3', vol: 45, from: 0.88, len: 1.1, fade: 0.4 },     // 鼠标停在按钮 / 盲盒上
    tick:      { src: 'assets/audio/click.mp3', vol: 2.6, from: 0.215, len: 0.15, fade: 0.05 }, // 点按钮
    flip:      { src: 'assets/audio/click.mp3', vol: 2.6, from: 0.12, len: 1.2, fade: 0.4 },    // 切换宇宙 / 翻页
    shake:     { src: 'assets/audio/shake.mp3', vol: 0.7, from: 0.12, len: 1.45, fade: 0.15 },  // 摇一摇
    lidPop:    { src: 'assets/audio/lid-pop.mp3', vol: 6.5, from: 0.16, len: 1.5, fade: 0.4 },  // 盒盖弹开
    reveal:    { src: 'assets/audio/reveal.mp3', vol: 1.5, from: 0.4, len: 2.6, fade: 0.5 },   // 常规款揭晓
    revealSsr: { src: 'assets/audio/reveal-ssr.mp3', vol: 0.7, from: 0.03, len: 3.95, fade: 1 },// 隐藏款揭晓
    alert:     { src: 'assets/audio/alert-voice.mp3', vol: 1.6, from: 0.26, len: 3.4, fade: 0.1 },// 隐藏款警报
    shutter:   { src: 'assets/audio/shutter.mp3', vol: 0.8, from: 0.12, len: 3, fade: 0.2 },    // 海报出片
  },
};

/* 两个宇宙（系列） */
export const WORLDS = {
  cyber: {
    id: 'cyber',
    series: '01',
    name: '赛博纪元',
    nameEn: 'CYBER ERA',
    code: 'EARTH-2077',
    headline: '满级之后的她',
    headlineEn: 'SHE, MAXED OUT',
    tagline: '把她身上的每一个特质，放大到星际级别。',
  },
  y2036: {
    id: 'y2036',
    series: '02',
    name: '2036 · 十年后',
    nameEn: 'TEN YEARS LATER',
    code: 'ANNO 2036',
    headline: '十年后的她',
    headlineEn: 'SHE, IN TEN YEARS',
    tagline: '同样的特质，十年后真的可能成为的样子。',
  },
};

/* 4 个人格内核：两个系列共享，集齐同内核的一对解锁「001 现实卡」 */
export const CORES = {
  listen: {
    index: '01', name: '会倾听', nameEn: 'THE LISTENER',
    reality: {
      title: '她真的会听',
      text: '看起来话不多，但你说的每一句她都记得。想找人说说话、又怕打扰别人的时候，可以找她。',
      voice: null,
    },
  },
  eat: {
    index: '02', name: '能吃能睡', nameEn: 'THE RECHARGER',
    reality: {
      title: '0.1 秒入睡是真的',
      text: '沾枕头 0.1 秒入睡，嘴馋、饭量大、从不挑食。全班最省心的饭搭子，约饭不用纠结吃什么。',
      voice: null,
    },
  },
  speak: {
    index: '03', name: '想表达', nameEn: 'THE SPEAKER',
    reality: {
      title: '她正在练习',
      text: '现在的她还在学怎么和新朋友相处，有时也会焦虑。如果你主动和她打招呼，就是在帮她点这个技能点。',
      voice: null,
    },
  },
  ssr: {
    index: '04', name: '慢热但抽象', nameEn: 'THE SLOW BURN',
    reality: {
      title: '慢热不是冷',
      text: '第一印象一本正经，熟了才发现她脑子里自带弹幕库。慢热不是冷，是在等你多聊两句。',
      voice: null,
    },
  },
};

/* 8 款盲盒
   hotspots：模型上的可点击热点。pos 为模型坐标（模型会被自动缩放到高 2 个单位、脚底在 0）。
   用代码占位模型时，pos 已与占位造型对齐；换成 .glb 后按新模型微调即可。 */
export const BOXES = [
  /* ---------------- 系列一 · 赛博纪元 ---------------- */
  {
    id: 'cyber-listen', world: 'cyber', core: 'listen', rarity: 'R',
    name: '情绪解码师', nameEn: 'EMOTION DECODER',
    hint: '晃起来很安静，但握在手里，能感觉到一阵很轻的信号在跳。',
    dossier: '她能解码每一个表情包背后的疲惫。全城的情绪信号，最后都会汇到她的控制台。',
    stats: [['共情力', 99], ['察觉情绪', 96], ['讲大道理', 4]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '耳朵', line: '信号已接通，你说，我在。', voice: null },
      { pos: [0.62, 1.05, 0.38], label: '声波屏', line: '检测到一条没发出去的消息。要不要说给我听？', voice: null },
    ],
  },
  {
    id: 'cyber-eat', world: 'cyber', core: 'eat', rarity: 'R',
    name: '星舰续航官', nameEn: 'STARSHIP RECHARGE OFFICER',
    hint: '晃起来沉甸甸的，好像装着一整顿火锅，还有均匀的呼吸声。',
    dossier: '0.1 秒进入休眠，任何补给都能 100% 转化成能量。舰上最高效的成员，没有之一。',
    stats: [['入睡速度', 100], ['饭量', 98], ['挑食值', 0]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '睡脸', line: 'Zzz……开饭了叫我。', voice: null },
      { pos: [0, 0.98, 0.55], label: '能量碗', line: '这碗能量，转化率 100%。再来一碗。', voice: null },
    ],
  },
  {
    id: 'cyber-speak', world: 'cyber', core: 'speak', rarity: 'R',
    name: '星际辩论冠军', nameEn: 'INTERSTELLAR DEBATE CHAMPION',
    hint: '盒子在微微发烫，里面好像有人在打腹稿。',
    dossier: '她一开口，全场安静。星际联赛三连冠，从不发抖，拒绝人也不内疚。',
    stats: [['表达力', 99], ['临场反应', 95], ['社恐值', 0]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '发言', line: '谢谢主席。对方辩友，你还有什么不服？', voice: null },
      { pos: [0.38, 0.5, 0.82], label: '辩论台', line: '掉落：搞钱满级体验卡。比肩马斯克，下课铃响时失效。', voice: null },
    ],
  },
  {
    id: 'cyber-ssr', world: 'cyber', core: 'ssr', rarity: 'SSR',
    name: '机械猫军团指挥官', nameEn: 'MECHA-CAT COMMANDER',
    hint: '里面传来一阵很整齐的……喵？',
    dossier: '看起来最安静的那个，其实统治着整个星系的猫。慢热，但一旦熟了，整个军团都听她的。',
    stats: [['统治力', 99], ['抽象指数', 97], ['第一印象', 12]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '指挥官', line: '喵。（翻译：我们熟了。）', voice: null },
      { pos: [0.78, 0.32, 0.5], label: '机械猫', line: '军团第 7 号报告：指挥官今天心情很好。', voice: null },
    ],
  },

  /* ---------------- 系列二 · 2036 十年后 ---------------- */
  {
    id: 'y2036-listen', world: 'y2036', core: 'listen', rarity: 'R',
    name: '深夜播客主理人', nameEn: 'LATE-NIGHT PODCAST HOST',
    hint: '晃一晃，好像听见有人很小声地说：“欢迎收听。”',
    dossier: '十年后，她做了一档深夜播客，专门听普通人讲自己的小事。第 300 期，依然准时开麦。',
    stats: [['倾听', 97], ['陪伴感', 95], ['打断别人', 3]],
    model: null,
    hotspots: [
      { pos: [0, 1.66, 0.25], label: '耳机', line: '欢迎收听明珠夜谈，今天想聊点什么？', voice: null },
      { pos: [0.42, 1.0, 0.62], label: '话筒', line: '这期的主角是你。慢慢说，我们不赶时间。', voice: null },
    ],
  },
  {
    id: 'y2036-eat', world: 'y2036', core: 'eat', rarity: 'R',
    name: '百万粉丝探店博主', nameEn: 'FOOD EXPLORER, 1M FOLLOWERS',
    hint: '有烤串的香味从缝里飘出来。',
    dossier: '从不挑食，所以吃遍了整座城。粉丝说，她的视频最下饭。',
    stats: [['探店数', 96], ['饭量', 98], ['踩雷率', 2]],
    model: null,
    hotspots: [
      { pos: [-0.36, 1.85, 0.2], label: '烤串', line: '这家能吃。那家也能吃。都能吃。', voice: null },
      { pos: [0.42, 1.02, 0.48], label: '云台', line: '家人们，今天这家，我给满分。', voice: null },
    ],
  },
  {
    id: 'y2036-speak', world: 'y2036', core: 'speak', rarity: 'R',
    name: '品牌公关总监', nameEn: 'HEAD OF PUBLIC RELATIONS',
    hint: '盒子里传来翻动提词卡的声音。',
    dossier: '十年后，她站在发布会台上替品牌说话，台下坐满记者。那个慢热的女孩，把话练成了底气。',
    stats: [['控场', 94], ['应变', 96], ['紧张', 8]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '发言', line: '这个问题问得好，我来回应一下。', voice: null },
      { pos: [-0.06, 0.98, 0.4], label: '工牌', line: '入职第 10 年 · 年终奖已到账。', voice: null },
    ],
  },
  {
    id: 'y2036-ssr', world: 'y2036', core: 'ssr', rarity: 'SSR',
    name: '流浪猫救助站站长', nameEn: 'HEAD OF THE CAT SHELTER',
    hint: '盒子在轻轻动……里面不止一个小东西。',
    dossier: '慢热的人只对一种生物秒熟：猫。十年后，她有了自己的救助站，门牌写着“明珠猫猫之家”。',
    stats: [['猫缘', 100], ['温柔', 96], ['社交电量', 35]],
    model: null,
    hotspots: [
      { pos: [0, 1.62, 0.3], label: '站长', line: '新来的？先领养一只再说话。', voice: null },
      { pos: [0, 0.95, 0.5], label: '怀里的猫', line: '它叫“慢热”，熟了以后很黏人。', voice: null },
    ],
  },
];

/* UGC 复刻生成器：标签 → 内核 → 不同宇宙的职业 */
export const UGC = {
  frame: { cyber: null, y2036: null },   // 可选：1080×1440 透明包装框 PNG，留空则用代码绘制
  tags: [
    { label: '擅长倾听', core: 'listen' }, { label: '人形树洞', core: 'listen' },
    { label: '0.1 秒入睡', core: 'eat' },  { label: '干饭搭子', core: 'eat' },
    { label: '想更会表达', core: 'speak' }, { label: '小组兜底', core: 'speak' },
    { label: '慢热', core: 'ssr' },        { label: '熟了很抽象', core: 'ssr' },
  ],
  jobs: {
    listen: { cyber: '情绪解码师', y2036: '深夜播客主理人' },
    eat:    { cyber: '星舰续航官', y2036: '探店博主' },
    speak:  { cyber: '星际辩论冠军', y2036: '品牌公关总监' },
    ssr:    { cyber: '机械猫指挥官', y2036: '猫猫救助站站长' },
  },
};
