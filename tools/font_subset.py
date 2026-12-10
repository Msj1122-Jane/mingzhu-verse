"""把全站实际用到的字合并成两个小字体文件，首屏不用再下载一百多个切片。
改了文案后跑一次：uv run --no-project --python 3.12 --with fonttools --with brotli python tools/font_subset.py
没收进来的字（比如访客输入的生僻昵称）仍会自动去取原来的切片。"""
import re, io
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.merge import Merger
ROOT = Path(__file__).resolve().parent.parent; F = ROOT / 'fonts'; MARK = '/* ==== 全站用字合集'
txt = ''.join(p.read_text('utf-8') for p in [ROOT / 'index.html', ROOT / 'play.html', *(ROOT / 'js').glob('*.js')] if p.name != 'launch.js')
need = {ord(c) for c in txt if ord(c) > 32} | set(range(0x20, 0x7F)) | {0xA0, 0xB7}
css = (F / 'round-all.css').read_text('utf-8')   # 原始的全部切片清单，不要改它
def rng(s):
    for a in s.split(','):
        a = a.strip()[2:].split('-'); yield from range(int(a[0], 16), int(a[-1], 16) + 1)
def fmt(cps):
    r = []
    for c in sorted(cps):
        if r and c == r[-1][1] + 1: r[-1][1] = c
        else: r.append([c, c])
    return ','.join(f'U+{a:X}' + (f'-{b:X}' if b > a else '') for a, b in r)
faces = [(m[1], m[2], set(rng(m[3]))) for m in re.finditer(r"@font-face\{font-family:'MZ Round';font-weight:([\d ]+);.*?url\('([^']+)'\).*?unicode-range:([^;}]+)", css)]
have = {}
out = MARK + '（tools/font_subset.py 生成，放在最后所以优先用它）==== */\n'
for w in sorted({f[0] for f in faces}):
    fs = [f for f in faces if f[0] == w]
    if not fs: continue
    got, parts, tmp = set(), [], F / '_tmp'; tmp.mkdir(exist_ok=True)
    for i, (_, url, cps) in enumerate(reversed(fs)):
        font = TTFont(F / url); use = (need & cps & set(font.getBestCmap() or {})) - got
        if not use: continue
        got |= use; o = Options(); o.layout_features = []; o.hinting = False; o.notdef_outline = True; o.name_IDs = ['*']
        s = Subsetter(o); s.populate(unicodes=use); s.subset(font); font.flavor = None
        for t in ('GSUB', 'GPOS', 'GDEF', 'vhea', 'vmtx', 'VORG', 'DSIG'): 
            if t in font: del font[t]
        p = tmp / f'{i}.ttf'; font.save(p); parts.append(str(p))
    m = Merger().merge(parts); m.flavor = 'woff2'; name = f"round/site-{w.split()[0]}.woff2"; m.save(F / name)
    for p in tmp.iterdir(): p.unlink()
    tmp.rmdir(); have[w] = got
    out += f"@font-face{{font-family:'MZ Round';font-weight:{w};font-display:swap;src:url('{name}') format('woff2');unicode-range:" + fmt(got) + '}\n'
    print(w, len(got), '字', (F / name).stat().st_size // 1024, 'KB，缺', ''.join(chr(c) for c in sorted(need - got))[:60])
# 合集里有的字从切片范围里去掉，否则浏览器会两边都下载
def cut(m):
    w = re.search(r'font-weight:([\d ]+);', m[0])[1]; left = set(rng(re.search(r'unicode-range:([^;}]+)', m[0])[1])) - have.get(w, set())
    return re.sub(r'unicode-range:[^;}]+', lambda _: 'unicode-range:' + fmt(left), m[0]) if left else ''
css = re.sub(r"@font-face\{font-family:'MZ Round'[^}]*\}", cut, css)
(F / 'round.css').write_text(re.sub(r'\n{2,}', '\n', css) + out, 'utf-8')
